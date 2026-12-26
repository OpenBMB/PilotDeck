use base64::{engine::general_purpose::STANDARD, Engine};
use cap_std::{ambient_authority, fs::Dir};
use serde_json::{json, Value};
use sha2::{Digest, Sha256};
use std::{
    io::{Read, Write},
    path::{Component, Path, PathBuf},
    time::UNIX_EPOCH,
};

const SCAN_LIMIT: &str = "file scan limit exceeded";
pub const MAX_FILE: usize = 10 * 1024 * 1024;
pub fn hash(bytes: &[u8]) -> String {
    format!("{:x}", Sha256::digest(bytes))
}
pub fn text<'a>(v: &'a Value, key: &str) -> Result<&'a str, String> {
    v.get(key)
        .and_then(Value::as_str)
        .ok_or_else(|| format!("missing string: {key}"))
}
fn relative(root: &Path, input: &str) -> Result<PathBuf, String> {
    let path = Path::new(input);
    let rel = if path.is_absolute() {
        path.strip_prefix(root)
            .map_err(|_| "path is outside workspace")?
    } else {
        path
    };
    if rel.components().any(|c| {
        matches!(
            c,
            Component::ParentDir | Component::RootDir | Component::Prefix(_)
        )
    }) {
        return Err("path is outside workspace".into());
    }
    Ok(if rel.as_os_str().is_empty() {
        PathBuf::from(".")
    } else {
        rel.to_path_buf()
    })
}
fn metadata(meta: cap_std::fs::Metadata) -> Value {
    use cap_std::fs::MetadataExt;
    json!({"type": if meta.is_dir() {"directory"} else if meta.is_file() {"file"} else {"other"},
        "size": meta.len(), "mode": meta.mode(), "mtimeMs": meta.modified().ok().and_then(|t| t.into_std().duration_since(UNIX_EPOCH).ok()).map(|d| d.as_millis() as u64).unwrap_or(0)})
}
fn read(dir: &Dir, path: &Path) -> Result<Vec<u8>, String> {
    read_limited(dir, path, MAX_FILE)
}

fn read_limited(dir: &Dir, path: &Path, limit: usize) -> Result<Vec<u8>, String> {
    // A concurrent rename can replace a scanned file with a FIFO.
    use cap_std::fs::OpenOptionsExt;
    let mut options = cap_std::fs::OpenOptions::new();
    options.read(true).custom_flags(libc::O_NONBLOCK);
    let mut file = dir.open_with(path, &options).map_err(err)?;
    if !file.metadata().map_err(err)?.is_file() {
        return Err("not a regular file".into());
    }
    let mut data = Vec::new();
    Read::by_ref(&mut file)
        .take((limit + 1) as u64)
        .read_to_end(&mut data)
        .map_err(err)?;
    if data.len() > limit {
        return Err(if limit == MAX_FILE {
            "file exceeds 10 MiB limit"
        } else {
            "remote instruction limit exceeded"
        }
        .into());
    }
    Ok(data)
}
pub fn err(e: impl std::fmt::Display) -> String {
    e.to_string()
}

pub fn excluded_directory(name: &str) -> bool {
    matches!(
        name,
        ".git"
            | ".pilotdeck"
            | ".tmp"
            | "node_modules"
            | ".venv"
            | "venv"
            | "dist"
            | "build"
            | "coverage"
            | ".next"
            | ".cache"
            | "__pycache__"
    )
}

// All paths are resolved by a directory capability. Symlink traversal cannot
// escape the registered workspace, including between validation and opening.
pub fn dispatch(method: &str, p: &Value) -> Result<Value, String> {
    let root = std::fs::canonicalize(text(p, "root")?).map_err(err)?;
    let dir = Dir::open_ambient_dir(&root, ambient_authority()).map_err(err)?;
    let path = relative(&root, p.get("path").and_then(Value::as_str).unwrap_or("."))?;
    match method {
        "fs.instructions" => instructions(&dir, p),
        "fs.lstat" => Ok(metadata(dir.symlink_metadata(&path).map_err(err)?)),
        "fs.stat" => Ok(metadata(dir.metadata(&path).map_err(err)?)),
        "fs.realpath" => {
            // The capability represents its own root as ".". Strip that
            // component when publishing an absolute directory identity.
            let canonical: PathBuf = root
                .join(dir.canonicalize(&path).map_err(err)?)
                .components()
                .collect();
            Ok(json!({"path": canonical.to_string_lossy()}))
        }
        "fs.list" => {
            // The picker requests a page. Keep the all-or-error contract for
            // callers which need a complete listing. Count raw entries so
            // inaccessible links cannot stall or repeat a page.
            let page = p.get("limit").and_then(Value::as_u64);
            let limit = page.unwrap_or(10_000).clamp(1, 10_000) as usize;
            let offset = p["offset"].as_u64().unwrap_or(0) as usize;
            let mut entries = Vec::new();
            let mut iter = dir.read_dir(&path).map_err(err)?.skip(offset);
            for entry in iter.by_ref().take(limit) {
                let entry = entry.map_err(err)?;
                let name = entry.file_name().to_string_lossy().to_string();
                // Do not follow an out-of-workspace symlink to get metadata.
                if let Ok(meta) = dir.metadata(path.join(&name)) {
                    let mut value = metadata(meta);
                    value["name"] = json!(name);
                    entries.push(value);
                }
            }
            let more = iter.next().transpose().map_err(err)?.is_some();
            if more && page.is_none() {
                return Err("directory entry limit exceeded".into());
            }
            entries.sort_by_key(|v| v["name"].as_str().unwrap_or("").to_owned());
            let mut result = json!({"entries": entries});
            if more {
                result["nextOffset"] = json!(offset + limit);
            }
            Ok(result)
        }
        "fs.fingerprint" => {
            let meta = dir.symlink_metadata(&path).map_err(err)?;
            let mut digest = Sha256::new();
            if meta.is_symlink() {
                use std::os::unix::ffi::OsStrExt;
                digest.update(dir.read_link(&path).map_err(err)?.as_os_str().as_bytes());
            } else if meta.is_file() {
                let mut file = dir.open(&path).map_err(err)?;
                let mut buffer = [0u8; 32 * 1024];
                loop {
                    let size = file.read(&mut buffer).map_err(err)?;
                    if size == 0 {
                        break;
                    }
                    digest.update(&buffer[..size]);
                }
            } else if !meta.is_dir() {
                return Err("unsupported Git entry type".into());
            }
            let info = metadata(meta);
            digest.update(info.to_string().as_bytes());
            Ok(json!({"version": format!("{:x}", digest.finalize()), "type": info["type"]}))
        }
        "fs.read" => {
            let data = read(&dir, &path)?;
            Ok(json!({"data": STANDARD.encode(&data), "version": hash(&data)}))
        }
        "fs.write" => {
            if dir.symlink_metadata(&path).is_ok_and(|m| m.is_symlink()) {
                return Err("Writing through a symbolic link is not supported".into());
            }
            let bytes = STANDARD.decode(text(p, "data")?).map_err(err)?;
            if bytes.len() > MAX_FILE {
                return Err("file exceeds 10 MiB limit".into());
            }
            let expected = p
                .get("expectedVersion")
                .ok_or("expectedVersion is required (null means create only)")?;
            let previous = match read(&dir, &path) {
                Ok(data) => Some(data),
                Err(_) if dir.symlink_metadata(&path).is_err() => None,
                Err(e) => return Err(e),
            };
            let version = previous.as_ref().map(|b| hash(b));
            if expected.as_str() != version.as_deref()
                || (!expected.is_null() && !expected.is_string())
            {
                return Err("FILE_CONFLICT: file changed since it was read".into());
            }
            let parent = path
                .parent()
                .filter(|p| !p.as_os_str().is_empty())
                .unwrap_or(Path::new("."));
            let parent_dir = dir.open_dir(parent).map_err(err)?;
            let temp = format!(".pilotdeck-write-{}", crate::server::random_id());
            let mut options = cap_std::fs::OpenOptions::new();
            options.write(true).create_new(true);
            let mut output = parent_dir.open_with(&temp, &options).map_err(err)?;
            let result = (|| {
                output.write_all(&bytes).map_err(err)?;
                output.sync_all().map_err(err)?;
                if let Some(mode) = p["mode"].as_u64() {
                    use cap_std::fs::PermissionsExt;
                    output
                        .set_permissions(cap_std::fs::Permissions::from_mode((mode as u32) & 0o777))
                        .map_err(err)?;
                } else if let Ok(meta) = dir.metadata(&path) {
                    output.set_permissions(meta.permissions()).map_err(err)?;
                }
                if expected.is_null() {
                    parent_dir
                        .hard_link(
                            &temp,
                            &parent_dir,
                            path.file_name().ok_or("invalid filename")?,
                        )
                        .map_err(err)?;
                    parent_dir.remove_file(&temp).map_err(err)?;
                } else {
                    if hash(&read(&dir, &path)?) != expected.as_str().unwrap_or("") {
                        return Err("FILE_CONFLICT: file changed during write".into());
                    }
                    parent_dir
                        .rename(
                            &temp,
                            &parent_dir,
                            path.file_name().ok_or("invalid filename")?,
                        )
                        .map_err(err)?;
                }
                Ok(json!({"version": hash(&bytes)}))
            })();
            if result.is_err() {
                let _ = parent_dir.remove_file(&temp);
            }
            result
        }
        "fs.mkdir" => {
            // The picker must distinguish a new child from an existing directory.
            if p.get("exclusive").and_then(Value::as_bool) == Some(true) {
                return match dir.create_dir(&path) {
                    Ok(()) => Ok(json!({"created": true})),
                    Err(e) if e.kind() == std::io::ErrorKind::AlreadyExists => {
                        Ok(json!({"created": false}))
                    }
                    Err(e) => Err(err(e)),
                };
            }
            dir.create_dir_all(&path).map_err(err)?;
            Ok(json!({"path": root.join(path).to_string_lossy()}))
        }
        "fs.remove" => {
            if path == Path::new(".") {
                return Err("cannot remove workspace root".into());
            }
            let expected = text(p, "expectedVersion")?;
            let bytes = read(&dir, &path)?;
            if hash(&bytes) != expected {
                return Err("FILE_CONFLICT: file changed since it was read".into());
            }
            dir.remove_file(path).map_err(err)?;
            Ok(json!({}))
        }
        "fs.removeTree" => {
            if path == Path::new(".")
                || path
                    .components()
                    .any(|part| part.as_os_str() == ".git" || part.as_os_str() == ".pilotdeck")
            {
                return Err("protected directory".into());
            }
            dir.remove_dir_all(path).map_err(err)?;
            Ok(json!({}))
        }
        "fs.rename" => {
            let to = relative(&root, text(p, "destination")?)?;
            if dir.symlink_metadata(&to).is_ok() {
                return Err("destination exists".into());
            }
            if path == Path::new(".") || to == Path::new(".") {
                return Err("cannot rename workspace root".into());
            }
            dir.rename(path, &dir, to).map_err(err)?;
            Ok(json!({}))
        }
        "fs.scan" | "fs.checkpoint" | "fs.search" => {
            let query = p.get("query").and_then(Value::as_str).unwrap_or("");
            let regex = if method == "fs.search" {
                Some(regex::Regex::new(query).map_err(err)?)
            } else {
                None
            };
            let mut output = Vec::new();
            let mut count = 0;
            let deadline = std::time::Instant::now() + std::time::Duration::from_secs(10);
            let scan = walk(
                method == "fs.checkpoint",
                &dir,
                &path,
                &regex,
                &mut output,
                &mut count,
                deadline,
                0,
                p["includeDirs"].as_bool().unwrap_or(false),
            );
            if method == "fs.checkpoint" {
                // A partial tree must never look like a complete snapshot with deletions.
                if scan.as_ref().is_err_and(|error| error == SCAN_LIMIT) {
                    return Ok(json!({"limited": true}));
                }
                scan?;
                checkpoint(&dir, &mut output, p, deadline)?;
            } else {
                scan?;
            }
            Ok(json!({"entries": output}))
        }
        _ => Err(format!("unknown file method: {method}")),
    }
}
fn walk(
    snapshot: bool,
    dir: &Dir,
    path: &Path,
    regex: &Option<regex::Regex>,
    output: &mut Vec<Value>,
    count: &mut usize,
    deadline: std::time::Instant,
    depth: usize,
    include_dirs: bool,
) -> Result<(), String> {
    if depth > 64 || *count > 100_000 || std::time::Instant::now() > deadline {
        return Err(SCAN_LIMIT.into());
    }
    if dir.symlink_metadata(path).map_err(err)?.is_file() {
        let display = path.strip_prefix(".").unwrap_or(path).to_string_lossy();
        if let Some(pattern) = regex {
            let bytes = read(dir, path)?;
            if let Ok(content) = std::str::from_utf8(&bytes) {
                for (i, line) in content.lines().enumerate() {
                    if pattern.is_match(line) {
                        output.push(json!({"path": display, "line": i+1, "text": line.chars().take(2000).collect::<String>()}));
                    }
                    if output.len() >= 5000 {
                        return Err("search result limit exceeded; narrow the query".into());
                    }
                }
            }
        } else {
            let mut value = metadata(dir.metadata(path).map_err(err)?);
            value["path"] = json!(display);
            output.push(value);
        }
        return Ok(());
    }
    for entry in dir.read_dir(path).map_err(err)? {
        *count += 1;
        if *count > 100_000 || std::time::Instant::now() > deadline {
            return Err(SCAN_LIMIT.into());
        }
        let entry = entry.map_err(err)?;
        let name = entry.file_name();
        let name = name.to_string_lossy();
        let excluded = [
            ".tmp",
            ".git",
            ".pilotdeck",
            "node_modules",
            ".venv",
            "dist",
            "build",
            "__pycache__",
        ]
        .contains(&name.as_ref());
        if name == ".git" || (!snapshot && excluded) {
            continue;
        }
        let child = path.join(name.as_ref());
        // Do not follow directory symlinks during recursive walks.
        let meta = dir.symlink_metadata(&child).map_err(err)?;
        if meta.is_symlink() {
            continue;
        }
        let display = child
            .strip_prefix(".")
            .unwrap_or(&child)
            .to_string_lossy()
            .to_string();
        if meta.is_dir() {
            // Checkpoint exclusions are directory names. A regular file such
            // as a build script named "build" still needs change tracking.
            if snapshot && excluded_directory(&name) {
                continue;
            }
            if include_dirs && regex.is_none() {
                let mut value = metadata(meta);
                value["path"] = json!(display);
                output.push(value);
            }
            walk(
                snapshot,
                dir,
                &child,
                regex,
                output,
                count,
                deadline,
                depth + 1,
                include_dirs,
            )?;
        } else if meta.is_file() {
            if let Some(pattern) = regex {
                if let Ok(bytes) = read(dir, &child) {
                    if let Ok(content) = std::str::from_utf8(&bytes) {
                        for (i, line) in content.lines().enumerate() {
                            if pattern.is_match(line) {
                                output.push(json!({"path": display, "line": i+1, "text": line.chars().take(2000).collect::<String>()}));
                            }
                            if output.len() >= 5000 {
                                return Err("search result limit exceeded; narrow the query".into());
                            }
                        }
                    }
                }
            } else {
                let stamp = snapshot.then(|| fingerprint(&meta));
                let mut value = metadata(meta);
                if let Some(stamp) = stamp {
                    value["stamp"] = json!(stamp);
                }
                value["path"] = json!(display);
                output.push(value);
            }
        }
    }
    Ok(())
}

// Shell changes are observations, never restore authority. Keep their previews
// bounded independently of explicit, version-checked file tool backups.
fn fingerprint(meta: &cap_std::fs::Metadata) -> String {
    use cap_std::fs::MetadataExt;
    hash(
        format!(
            "{}:{}:{}:{}:{}:{}:{}:{}",
            meta.dev(),
            meta.ino(),
            meta.len(),
            meta.mode(),
            meta.mtime(),
            meta.mtime_nsec(),
            meta.ctime(),
            meta.ctime_nsec()
        )
        .as_bytes(),
    )
}
// Check only known instruction paths. A negative result has a version too.
// Use the directory capability for both enumeration and reads, including links.
fn instructions(dir: &Dir, params: &Value) -> Result<Value, String> {
    use std::io::ErrorKind::NotFound;
    let rules = Path::new(".pilotdeck/rules");
    let mut names = Vec::new();
    match dir.read_dir(rules) {
        Ok(entries) => {
            for (index, entry) in entries.enumerate() {
                if index >= 10_000 {
                    return Err("directory entry limit exceeded".into());
                }
                let name = entry.map_err(err)?.file_name();
                if name.to_str().is_some_and(|name| name.ends_with(".md")) {
                    names.push(name);
                }
            }
        }
        Err(e) if e.kind() == NotFound => {}
        Err(e) => return Err(err(e)),
    }
    names.sort_unstable();
    let mut files = Vec::new();
    let mut count = 0;
    let paths = [
        PathBuf::from("PILOTDECK.md"),
        PathBuf::from(".pilotdeck/PILOTDECK.md"),
    ]
    .into_iter()
    .chain(names.into_iter().map(|name| rules.join(name)))
    .chain([PathBuf::from("PILOTDECK.local.md")]);
    for path in paths {
        let rule = path.starts_with(rules);
        if rule && count >= 100 {
            continue;
        }
        match dir.metadata(&path) {
            Ok(meta) if meta.is_file() => {
                if rule {
                    count += 1;
                }
                files.push((path, fingerprint(&meta)));
            }
            Ok(_) if rule => {}
            Ok(_) => return Err("not a regular instruction file".into()),
            Err(e) if e.kind() == NotFound => {}
            Err(e) => return Err(err(e)),
        }
    }
    let version = hash(&serde_json::to_vec(&files).map_err(err)?);
    if params["known"].as_str() == Some(&version) {
        return Ok(json!({"version": version}));
    }
    // Match the original JS string length budget, bounding bytes even for UTF-8.
    let mut remaining = 128_000usize;
    let mut entries = Vec::new();
    for (path, stamp) in files {
        let data = read_limited(dir, &path, remaining * 3)?;
        if fingerprint(&dir.metadata(&path).map_err(err)?) != stamp {
            return Err("instruction file changed during read".into());
        }
        let content = String::from_utf8_lossy(&data);
        remaining = remaining
            .checked_sub(content.encode_utf16().count())
            .ok_or("remote instruction limit exceeded")?;
        entries.push(json!({"path": path, "content": content}));
    }
    Ok(json!({"version": version, "entries": entries}))
}

fn checkpoint(
    dir: &Dir,
    entries: &mut [Value],
    params: &Value,
    deadline: std::time::Instant,
) -> Result<(), String> {
    let known: std::collections::HashSet<_> = params["known"]
        .as_array()
        .into_iter()
        .flatten()
        .take(1024)
        .filter_map(Value::as_str)
        .collect();
    let mut budget = 1024 * 1024;
    let mut previews = 0;
    // Stable order so a filesystem's enumeration order cannot create edits.
    entries.sort_unstable_by(|a, b| a["path"].as_str().cmp(&b["path"].as_str()));
    for entry in entries {
        let size = entry["size"].as_u64().unwrap_or(u64::MAX);
        if size > 500_000 || size > budget || previews >= 1024 {
            continue;
        }
        if std::time::Instant::now() > deadline {
            // Remaining entries still have their complete metadata stamps.
            break;
        }
        budget -= size;
        previews += 1;
        let path = Path::new(text(entry, "path")?);
        let Ok(bytes) = read(dir, path) else {
            entry["unstable"] = json!(true);
            continue;
        };
        let Ok(meta) = dir.symlink_metadata(path) else {
            continue;
        };
        if !meta.is_file() || bytes.len() as u64 != size || entry["stamp"] != fingerprint(&meta) {
            entry["unstable"] = json!(true);
            continue;
        }
        let version = hash(&bytes);
        if !known.contains(version.as_str()) {
            entry["data"] = json!(STANDARD.encode(&bytes));
        }
        entry["version"] = json!(version);
    }
    Ok(())
}
