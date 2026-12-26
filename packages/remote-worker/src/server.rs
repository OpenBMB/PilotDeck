use crate::{files, processes::Processes};
use serde::Deserialize;
use serde_json::{json, Value};
use sha2::{Digest, Sha256};
use std::{
    collections::{HashMap, HashSet, VecDeque},
    fs,
    io::{self, BufRead, BufReader, Read, Write},
    os::unix::{
        fs::{MetadataExt, OpenOptionsExt, PermissionsExt},
        net::{UnixListener, UnixStream},
        process::CommandExt,
    },
    path::Path,
    process::{Command, Stdio},
    sync::{
        atomic::{AtomicUsize, Ordering},
        Arc, Mutex,
    },
    time::{Duration, Instant},
};

const FRAME_LIMIT: usize = 15 * 1024 * 1024;
#[derive(Deserialize)]
struct Request {
    id: String,
    method: String,
    #[serde(default)]
    params: Value,
    epoch: Option<String>,
}
#[derive(Default)]
struct Ledger {
    results: HashMap<String, (String, Value)>,
    order: VecDeque<String>,
    seen: HashSet<[u8; 32]>,
}
struct Server {
    epoch: String,
    processes: Processes,
    watches: crate::watches::Watches,
    mutations: Mutex<Ledger>,
    file_writes: Mutex<()>,
    process_writes: Mutex<()>,
    activity: Mutex<Instant>,
    clients: AtomicUsize,
    requests: AtomicUsize,
}
pub fn random_id() -> String {
    let mut bytes = [0u8; 16];
    fs::File::open("/dev/urandom")
        .unwrap()
        .read_exact(&mut bytes)
        .unwrap();
    bytes.iter().map(|b| format!("{b:02x}")).collect()
}
fn secure_state(path: &Path) -> io::Result<()> {
    fs::create_dir_all(path)?;
    let info = fs::symlink_metadata(path)?;
    if !info.is_dir() || info.uid() != unsafe { libc::getuid() } {
        return Err(io::Error::new(
            io::ErrorKind::PermissionDenied,
            "state directory must be owned by current user",
        ));
    }
    fs::set_permissions(path, fs::Permissions::from_mode(0o700))
}
pub fn connect(root: &Path, generation: &str) -> io::Result<()> {
    secure_state(root)?;
    let state = root.join("run").join(&generation[..20]);
    let logs = root.join("logs").join(&generation[..20]);
    secure_state(&state)?;
    secure_state(&logs)?;
    let socket = state.join("worker.sock");
    let stream = match UnixStream::connect(&socket) {
        Ok(stream) => stream,
        Err(_) => {
            let log = fs::OpenOptions::new()
                .create(true)
                .append(true)
                .mode(0o600)
                .open(logs.join("worker.log"))?;
            let mut cmd = Command::new(std::env::current_exe()?);
            cmd.arg("serve")
                .arg(root)
                .arg(generation)
                .stdin(Stdio::null())
                .stdout(Stdio::null())
                .stderr(log);
            unsafe {
                cmd.pre_exec(|| {
                    if libc::setsid() < 0 {
                        return Err(io::Error::last_os_error());
                    }
                    Ok(())
                });
            }
            let mut child = cmd.spawn()?;
            // Reap if this short-lived proxy remains connected for a long time.
            std::thread::spawn(move || {
                let _ = child.wait();
            });
            let mut connected = None;
            for _ in 0..100 {
                if let Ok(stream) = UnixStream::connect(&socket) {
                    connected = Some(stream);
                    break;
                }
                std::thread::sleep(Duration::from_millis(50));
            }
            connected.ok_or_else(|| {
                io::Error::new(io::ErrorKind::TimedOut, "worker did not become ready")
            })?
        }
    };
    let mut upstream = stream.try_clone()?;
    std::thread::spawn(move || {
        let _ = io::copy(&mut io::stdin().lock(), &mut upstream);
        let _ = upstream.shutdown(std::net::Shutdown::Write);
    });
    // stdout is a pipe under SSH. Flush each chunk rather than waiting for
    // the proxy to exit or its userspace buffer to fill.
    let mut downstream = &stream;
    let mut output = io::stdout().lock();
    let mut buffer = [0u8; 8192];
    loop {
        let count = downstream.read(&mut buffer)?;
        if count == 0 {
            break;
        }
        output.write_all(&buffer[..count])?;
        output.flush()?;
    }
    Ok(())
}
pub fn serve(root: &Path, generation: &str) -> io::Result<()> {
    secure_state(root)?;
    let state = root.join("run").join(&generation[..20]);
    secure_state(&state)?;
    // An OS lock, rather than a stale PID file, serializes concurrent bootstrap.
    let lock = fs::OpenOptions::new()
        .create(true)
        .truncate(false)
        .write(true)
        .open(state.join("worker.lock"))?;
    use std::os::fd::AsRawFd;
    if unsafe { libc::flock(lock.as_raw_fd(), libc::LOCK_EX | libc::LOCK_NB) } != 0 {
        return Ok(());
    }
    let socket = state.join("worker.sock");
    let _ = fs::remove_file(&socket);
    let listener = UnixListener::bind(&socket)?;
    fs::set_permissions(&socket, fs::Permissions::from_mode(0o600))?;
    listener.set_nonblocking(true)?;
    let server = Arc::new(Server {
        epoch: random_id(),
        processes: Processes::new(),
        watches: crate::watches::Watches::default(),
        mutations: Mutex::new(Ledger::default()),
        file_writes: Mutex::new(()),
        process_writes: Mutex::new(()),
        activity: Mutex::new(Instant::now()),
        clients: AtomicUsize::new(0),
        requests: AtomicUsize::new(0),
    });
    let mut last_reap = Instant::now();
    loop {
        match listener.accept() {
            Ok((stream, _)) => {
                if server.clients.load(Ordering::Relaxed) >= 16 {
                    drop(stream);
                    continue;
                }
                server.clients.fetch_add(1, Ordering::Relaxed);
                stream.set_nonblocking(false)?;
                stream.set_write_timeout(Some(Duration::from_secs(30)))?;
                *server.activity.lock().unwrap() = Instant::now();
                let server = server.clone();
                std::thread::spawn(move || {
                    let _ = client(stream, server.clone());
                    server.clients.fetch_sub(1, Ordering::Relaxed);
                });
            }
            Err(e) if e.kind() == io::ErrorKind::WouldBlock => {
                std::thread::sleep(Duration::from_millis(50))
            }
            Err(e) => return Err(e),
        }
        if last_reap.elapsed() > Duration::from_secs(30) {
            server.processes.reap();
            server.watches.reap();
            last_reap = Instant::now();
        }
        if server.processes.active() == 0
            && server.activity.lock().unwrap().elapsed() > Duration::from_secs(600)
        {
            break;
        }
    }
    fs::remove_file(socket)?;
    Ok(())
}
fn client(stream: UnixStream, server: Arc<Server>) -> io::Result<()> {
    let mut reader = BufReader::new(stream.try_clone()?);
    let output = Arc::new(Mutex::new(stream));
    loop {
        let mut frame = Vec::new();
        let n = reader
            .by_ref()
            .take((FRAME_LIMIT + 1) as u64)
            .read_until(b'\n', &mut frame)?;
        if n == 0 {
            break;
        }
        if n > FRAME_LIMIT || frame.last() != Some(&b'\n') {
            return Err(io::Error::new(
                io::ErrorKind::InvalidData,
                "frame too large",
            ));
        }
        let request: Request = serde_json::from_slice(&frame)?;
        if request.id.is_empty() || request.id.len() > 128 {
            return Err(io::Error::new(
                io::ErrorKind::InvalidData,
                "invalid request id",
            ));
        }
        *server.activity.lock().unwrap() = Instant::now();
        if server.requests.fetch_add(1, Ordering::Relaxed) >= 64 {
            server.requests.fetch_sub(1, Ordering::Relaxed);
            let mut output = output.lock().unwrap();
            serde_json::to_writer(
                &mut *output,
                &json!({"id": request.id, "error": {"message": "worker concurrency limit reached"}}),
            )?;
            output.write_all(b"\n")?;
            continue;
        }
        let server = server.clone();
        let output = output.clone();
        std::thread::spawn(move || {
            let response = match server.dispatch(&request) {
                Ok(value) => json!({"id": request.id, "result": value}),
                Err(error) => json!({"id": request.id, "error": {"message": error}}),
            };
            // Never emit a partial JSON frame and then append another response.
            // Count blocked writers against the concurrency bound too.
            let mut frame = serde_json::to_vec(&response).unwrap();
            if frame.len() >= FRAME_LIMIT {
                let fallback = if request.method == "fs.checkpoint" {
                    json!({"id": request.id, "result": {"limited": true}})
                } else {
                    json!({"id": request.id, "error": {"message": "response too large; narrow the request"}})
                };
                frame = serde_json::to_vec(&fallback).unwrap();
            }
            frame.push(b'\n');
            let mut output = output.lock().unwrap();
            if output.write_all(&frame).is_err() {
                let _ = output.shutdown(std::net::Shutdown::Both);
            }
            server.requests.fetch_sub(1, Ordering::Relaxed);
        });
    }
    Ok(())
}
impl Server {
    fn dispatch(&self, req: &Request) -> Result<Value, String> {
        if req.method == "hello" {
            return Ok(
                json!({"pid": std::process::id(), "protocol": 1, "version": env!("CARGO_PKG_VERSION"), "epoch": self.epoch, "platform": std::env::consts::OS, "arch": std::env::consts::ARCH, "home": std::env::var("HOME").unwrap_or_default(), "capabilities": ["files", "search", "exec", "pty", "resume"]}),
            );
        }
        if req.epoch.as_deref() != Some(&self.epoch) {
            return Err("WORKER_RESTARTED: previous operations must not be replayed".into());
        }
        if req.method == "process.reconcileSpawn" {
            // Serialize with the original spawn. If a replacement connection
            // overtakes the old one, fence the late request before claiming
            // that no writer exists. A retained process outlives ledger results.
            let _guard = self.process_writes.lock().unwrap();
            let id = files::text(&req.params, "operationId")?;
            let identity = Sha256::digest(id.as_bytes()).into();
            let mut mutations = self.mutations.lock().unwrap();
            if mutations.seen.len() < 262_144 {
                mutations.seen.insert(identity);
            }
            drop(mutations);
            return self.processes.dispatch(&req.method, &req.params);
        }
        if req.method == "operation.status" {
            return Ok(self
                .mutations
                .lock()
                .unwrap()
                .results
                .get(files::text(&req.params, "operationId")?)
                .map(|(_, v)| v.clone())
                .unwrap_or(json!({"unknown": true})));
        }
        let write = matches!(
            req.method.as_str(),
            "fs.write"
                | "fs.mkdir"
                | "fs.remove"
                | "fs.removeTree"
                | "fs.rename"
                | "process.spawn"
                | "process.input"
                | "process.close"
        );
        if write {
            // Serialize conflicting writes, but a slow filesystem sync must not
            // hold the process cancellation or operation-status locks.
            let _guard = if req.method.starts_with("fs.") {
                self.file_writes.lock().unwrap()
            } else {
                self.process_writes.lock().unwrap()
            };
            let fingerprint = files::hash(
                serde_json::to_string(&json!([req.method, req.params]))
                    .unwrap()
                    .as_bytes(),
            );
            let mut mutations = self.mutations.lock().unwrap();
            if let Some((previous, result)) = mutations.results.get(&req.id) {
                if previous != &fingerprint {
                    return Err("operation id reused with different arguments".into());
                }
                return match result.get("error").and_then(Value::as_str) {
                    Some(e) => Err(e.into()),
                    None => Ok(result["result"].clone()),
                };
            }
            let identity: [u8; 32] = Sha256::digest(req.id.as_bytes()).into();
            if mutations.seen.contains(&identity) {
                return Err(
                    "OPERATION_EXPIRED: result expired; this operation will never be replayed"
                        .into(),
                );
            }
            if mutations.seen.len() >= 262_144 {
                return Err(
                    "operation ledger full; reconnect after the idle worker shuts down".into(),
                );
            }
            mutations.seen.insert(identity);
            drop(mutations);
            let result = self.call(req);
            let mut mutations = self.mutations.lock().unwrap();
            mutations.order.push_back(req.id.clone());
            if mutations.order.len() > 4096 {
                if let Some(old) = mutations.order.pop_front() {
                    mutations.results.remove(&old);
                }
            }
            mutations.results.insert(
                req.id.clone(),
                (
                    fingerprint,
                    match &result {
                        Ok(v) => json!({"result": v}),
                        Err(e) => json!({"error": e}),
                    },
                ),
            );
            result
        } else {
            self.call(req)
        }
    }
    fn call(&self, req: &Request) -> Result<Value, String> {
        if req.method == "process.spawn" {
            let mut params = req.params.clone();
            params
                .as_object_mut()
                .ok_or("invalid process parameters")?
                .insert("operationId".into(), json!(req.id));
            self.processes.dispatch(&req.method, &params)
        } else if req.method == "fs.watch" {
            self.watches.read(&req.params)
        } else if req.method.starts_with("fs.") {
            files::dispatch(&req.method, &req.params)
        } else if req.method.starts_with("process.") {
            self.processes.dispatch(&req.method, &req.params)
        } else {
            Err(format!("unknown method: {}", req.method))
        }
    }
}
