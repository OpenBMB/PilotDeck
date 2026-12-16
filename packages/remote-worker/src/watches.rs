use crate::{files, server::random_id};
use notify::{Config, Event, EventKind, RecommendedWatcher, RecursiveMode, Watcher};
use serde_json::{json, Value};
use std::{
    collections::{HashMap, HashSet},
    path::{Path, PathBuf},
    sync::{Arc, Condvar, Mutex},
    time::{Duration, Instant},
};

#[derive(Default)]
pub struct Watches {
    roots: Mutex<HashMap<PathBuf, Arc<RootWatch>>>,
}
struct Changes {
    revision: u64,
    error: Option<String>,
    added: HashSet<PathBuf>,
}
struct RootWatch {
    watcher: Mutex<RecommendedWatcher>,
    changes: Arc<(Mutex<Changes>, Condvar)>,
    generation: String,
    touched: Mutex<Instant>,
}
impl Watches {
    pub fn reap(&self) {
        self.roots.lock().unwrap().retain(|_, watch| {
            Arc::strong_count(watch) > 1
                || watch.touched.lock().unwrap().elapsed() < Duration::from_secs(60)
        });
    }
    pub fn read(&self, params: &Value) -> Result<Value, String> {
        let root = std::fs::canonicalize(files::text(params, "root")?).map_err(files::err)?;
        if !root.is_dir() {
            return Err("watch root is not a directory".into());
        }
        // A watch is optional. The client checks project access separately
        // before reporting a healthy connection in manual refresh mode.
        match self.observe(root, params) {
            Ok(change) => Ok(change),
            Err(reason) if reason == "Watched directory moved or disappeared" => Err(reason),
            Err(reason) => Ok(json!({"manual": true, "reason": reason})),
        }
    }
    fn observe(&self, root: PathBuf, params: &Value) -> Result<Value, String> {
        let watch = {
            let mut roots = self.roots.lock().unwrap();
            if roots
                .get(&root)
                .is_some_and(|w| w.changes.0.lock().unwrap().error.is_some())
            {
                roots.remove(&root);
            }
            if let Some(watch) = roots.get(&root) {
                watch.clone()
            } else {
                roots.retain(|_, w| {
                    Arc::strong_count(w) > 1
                        || w.touched.lock().unwrap().elapsed() < Duration::from_secs(60)
                });
                if roots.len() >= 16 {
                    return Err("filesystem watch limit reached".into());
                }

                // A large project must not block reads or reaping of other watches.
                drop(roots);
                let changes = Arc::new((
                    Mutex::new(Changes {
                        revision: 0,
                        error: None,
                        added: HashSet::new(),
                    }),
                    Condvar::new(),
                ));
                let state = changes.clone();
                let event_root = root.clone();
                let mut watcher = RecommendedWatcher::new(
                    move |event: notify::Result<Event>| {
                        if event
                            .as_ref()
                            .is_ok_and(|e| matches!(e.kind, EventKind::Access(_)))
                        {
                            return;
                        }
                        let (lock, wake) = &*state;
                        let mut change = lock.lock().unwrap();
                        change.revision += 1;
                        match event {
                            Err(error) => change.error = Some(error.to_string()),
                            Ok(event)
                                if event.paths.contains(&event_root)
                                    && matches!(
                                        event.kind,
                                        EventKind::Remove(_)
                                            | EventKind::Modify(notify::event::ModifyKind::Name(_))
                                    ) =>
                            {
                                change.error = Some("Watched directory moved or disappeared".into())
                            }
                            Ok(event)
                                if matches!(
                                    event.kind,
                                    EventKind::Create(
                                        notify::event::CreateKind::Folder
                                            | notify::event::CreateKind::Any
                                    ) | EventKind::Modify(notify::event::ModifyKind::Name(
                                        notify::event::RenameMode::To
                                            | notify::event::RenameMode::Both
                                            | notify::event::RenameMode::Any
                                    ))
                                ) =>
                            {
                                // Register new subtrees from the RPC thread, never from
                                // notify's callback (watch() waits on its event loop).
                                if let Some(path) = event.paths.last() {
                                    if change.added.len() < 4096 {
                                        change.added.insert(path.clone());
                                    } else {
                                        change.error =
                                            Some("filesystem watch tree limit exceeded".into());
                                    }
                                }
                            }
                            _ => {}
                        }
                        wake.notify_all();
                    },
                    Config::default().with_follow_symlinks(false),
                )
                .map_err(files::err)?;
                watch_tree(&mut watcher, &root, vec![root.clone()])?;
                let watch = Arc::new(RootWatch {
                    watcher: Mutex::new(watcher),
                    changes,
                    generation: random_id(),
                    touched: Mutex::new(Instant::now()),
                });
                let mut roots = self.roots.lock().unwrap();
                if roots.len() >= 16 && !roots.contains_key(&root) {
                    return Err("filesystem watch limit reached".into());
                }
                roots.entry(root.clone()).or_insert(watch).clone()
            }
        };
        *watch.touched.lock().unwrap() = Instant::now();
        let token = |revision| format!("{}:{revision}", watch.generation);
        let cursor = params.get("cursor").and_then(Value::as_str).unwrap_or("");
        let wait = params
            .get("waitMs")
            .and_then(Value::as_u64)
            .unwrap_or(15000)
            .min(20000);
        let (lock, wake) = &*watch.changes;
        let change = lock.lock().unwrap();
        let (mut change, _) = wake
            .wait_timeout_while(change, Duration::from_millis(wait), |s| {
                s.error.is_none() && token(s.revision) == cursor
            })
            .unwrap();
        if let Some(error) = &change.error {
            return Err(error.clone());
        }
        let next = token(change.revision);
        let added = std::mem::take(&mut change.added);
        drop(change);
        if !added.is_empty() {
            let result = watch_tree(
                &mut watch.watcher.lock().unwrap(),
                &root,
                added.into_iter().collect(),
            );
            if let Err(error) = result {
                // A later subscriber must not reuse an incomplete registration.
                lock.lock().unwrap().error = Some(error.clone());
                wake.notify_all();
                return Err(error);
            }
        }
        Ok(json!({"cursor": next, "changed": next != cursor}))
    }
}
// A recursive notify watch would traverse even the excluded subtrees. Register
// directories as we walk, with the parent watched before reading its children.
fn watch_tree(
    watcher: &mut RecommendedWatcher,
    root: &Path,
    mut stack: Vec<PathBuf>,
) -> Result<(), String> {
    let mut count = 0;
    let start = Instant::now();
    let limit = "filesystem watch tree limit exceeded";
    while let Some(path) = stack.pop() {
        let Ok(relative) = path.strip_prefix(root) else {
            continue;
        };
        if relative
            .iter()
            .any(|name| files::excluded_directory(&name.to_string_lossy()))
        {
            continue;
        }
        if relative.components().count() > 64 || start.elapsed() > Duration::from_secs(5) {
            return Err(limit.into());
        }
        if path != root {
            match std::fs::symlink_metadata(&path) {
                Ok(meta) if !meta.is_dir() => continue,
                Err(e) if e.kind() == std::io::ErrorKind::NotFound => continue,
                Err(e) => return Err(files::err(e)),
                _ => {}
            }
            if std::fs::canonicalize(&path).map_err(files::err)? != path {
                continue;
            }
        }
        watcher
            .watch(&path, RecursiveMode::NonRecursive)
            .map_err(files::err)?;
        for entry in std::fs::read_dir(&path).map_err(files::err)? {
            let entry = entry.map_err(files::err)?;
            count += 1;
            if count > 100_000 || start.elapsed() > Duration::from_secs(5) {
                return Err(limit.into());
            }
            if entry.file_type().map_err(files::err)?.is_dir() {
                stack.push(entry.path());
            }
        }
    }
    Ok(())
}
