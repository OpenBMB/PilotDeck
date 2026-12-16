use crate::files::{err, text};
use base64::{engine::general_purpose::STANDARD, Engine};
use portable_pty::{native_pty_system, CommandBuilder, PtySize};
use serde_json::{json, Value};
use std::os::unix::process::CommandExt;
use std::{
    collections::HashMap,
    io::{Read, Write},
    process::{Command, Stdio},
    sync::{Arc, Condvar, Mutex},
    time::{Duration, Instant},
};

const BUFFER: usize = 256 * 1024;
#[derive(Default)]
struct Output {
    data: Vec<u8>,
    start: u64,
}
impl Output {
    fn append(&mut self, bytes: &[u8]) {
        self.data.extend_from_slice(bytes);
        if self.data.len() > BUFFER {
            let drop = self.data.len() - BUFFER;
            self.data.drain(..drop);
            self.start += drop as u64;
        }
    }
    fn read(&self, offset: u64, max_bytes: usize) -> Value {
        let actual = offset
            .max(self.start)
            .min(self.start + self.data.len() as u64);
        let from = (actual - self.start) as usize;
        let end = (from + max_bytes.min(32 * 1024)).min(self.data.len());
        json!({"data": STANDARD.encode(&self.data[from..end]), "nextOffset": self.start + end as u64,
            "totalBytes": self.start + self.data.len() as u64,
            "truncated": offset < self.start, "hasMore": end < self.data.len()})
    }
}
struct State {
    stdout: Output,
    stderr: Output,
    combined: Option<Output>,
    exit: Option<i32>,
    closing: bool,
    touched: Instant,
}
pub struct Process {
    operation_id: String,
    pid: Option<i32>,
    started_at: u64,
    task: bool,
    project: Option<String>,
    owner: String,
    root: String,
    state: Mutex<State>,
    changed: Condvar,
    input: Mutex<Option<std::sync::mpsc::SyncSender<Vec<u8>>>>,
    master: Mutex<Option<Box<dyn portable_pty::MasterPty + Send>>>,
    kill: Mutex<Box<dyn FnMut() + Send>>,
}
impl Process {
    fn close(&self) {
        let mut state = self.state.lock().unwrap();
        state.closing = true;
        if state.exit.is_none() {
            (self.kill.lock().unwrap())();
        }
    }
}
pub struct Processes {
    records: Mutex<HashMap<String, Arc<Process>>>,
}
impl Processes {
    pub fn new() -> Self {
        Self {
            records: Mutex::new(HashMap::new()),
        }
    }
    pub fn active(&self) -> usize {
        self.records
            .lock()
            .unwrap()
            .values()
            .filter(|p| p.state.lock().unwrap().exit.is_none())
            .count()
    }
    pub fn reap(&self) {
        let mut records = self.records.lock().unwrap();
        for record in records.values() {
            let s = record.state.lock().unwrap();
            let expired = s.exit.is_none() && s.touched.elapsed() > Duration::from_secs(1800);
            drop(s);
            if expired {
                (record.kill.lock().unwrap())();
            }
        }
        records.retain(|_, p| {
            let s = p.state.lock().unwrap();
            s.exit.is_none() || s.touched.elapsed() < Duration::from_secs(1800)
        });
    }
    pub fn dispatch(&self, method: &str, p: &Value) -> Result<Value, String> {
        if method == "process.tasks" {
            // Read-only project summary. No commands, output, session IDs or
            // lease renewal. Control and output still require the owning session.
            let project = text(p, "project")?;
            let root = std::fs::canonicalize(text(p, "root")?).map_err(err)?;
            let records = self.records.lock().unwrap();
            let tasks: Vec<_> = records.iter().filter(|(_, record)| record.task
                && record.project.as_deref() == Some(project) && std::path::Path::new(&record.root) == root)
                .map(|(id, record)| {
                    let state = record.state.lock().unwrap();
                    json!({"id": id, "pid": record.pid, "startedAt": record.started_at, "exitCode": state.exit})
                }).collect();
            return Ok(json!({"tasks":tasks}));
        }
        let owner = text(p, "owner")?;
        if owner.is_empty() || owner.len() > 512 {
            return Err("invalid process owner".into());
        }
        if method == "process.reconcileSpawn" {
            let operation_id = text(p, "operationId")?;
            let found = self
                .records
                .lock()
                .unwrap()
                .iter()
                .find(|(_, record)| record.owner == owner && record.operation_id == operation_id)
                .map(|(id, record)| (id.clone(), record.clone()));
            // The server serializes reconciliation with spawn and fences a
            // late request. Stop here even when the return path is stalled.
            if let Some((id, record)) = found {
                if p["stop"].as_bool() == Some(true) {
                    record.close();
                }
                return Ok(json!({"processId": id}));
            }
            return Ok(json!({"processId": null}));
        }
        if method == "process.list" || method == "process.touch" {
            let records = self.records.lock().unwrap();
            return Ok(
                json!({"processes": records.iter().filter(|(_, p)| p.owner == owner).map(|(id, p)| {
                let mut s = p.state.lock().unwrap(); s.touched = Instant::now();
                json!({"id": id, "root": p.root, "pid": p.pid, "startedAt": p.started_at,
                "kind": if p.task { "task" } else if s.combined.is_some() { "command" } else { "terminal" }, "exitCode": s.exit, "status": if s.exit.is_some() {"exited"} else {"running"}})
            }).collect::<Vec<_>>()}),
            );
        }
        if method == "process.spawn" {
            return self.spawn(p, owner);
        }
        let id = text(p, "processId")?;
        let record = self
            .records
            .lock()
            .unwrap()
            .get(id)
            .cloned()
            .ok_or("PROCESS_GONE: process is no longer available")?;
        if record.owner != owner {
            return Err("process does not belong to this session".into());
        }
        record.state.lock().unwrap().touched = Instant::now();
        match method {
            "process.read" => {
                let out = p["stdoutOffset"].as_u64().unwrap_or(0);
                let error = p["stderrOffset"].as_u64().unwrap_or(0);
                let state = record.state.lock().unwrap();
                let (state, _) = record
                    .changed
                    .wait_timeout_while(
                        state,
                        Duration::from_millis(p["waitMs"].as_u64().unwrap_or(0).min(30_000)),
                        |s| {
                            s.exit.is_none()
                                && s.stdout.start + s.stdout.data.len() as u64 <= out
                                && s.stderr.start + s.stderr.data.len() as u64 <= error
                        },
                    )
                    .unwrap();
                Ok(
                    json!({"processId": id, "stdout": state.stdout.read(out, 32 * 1024), "stderr": state.stderr.read(error, 32 * 1024),
                    "exitCode": state.exit, "status": if state.exit.is_some() {"exited"} else {"running"}}),
                )
            }
            "process.output" => {
                let offset = p["offset"].as_u64().unwrap_or(0);
                let max_bytes = p["maxBytes"].as_u64().unwrap_or(32 * 1024).min(32 * 1024) as usize;
                let wait_for_exit = p["waitForExit"].as_bool().unwrap_or(false);
                let (state, _) = record
                    .changed
                    .wait_timeout_while(
                        record.state.lock().unwrap(),
                        Duration::from_millis(p["waitMs"].as_u64().unwrap_or(0).min(30_000)),
                        |s| {
                            let output = s.combined.as_ref().unwrap_or(&s.stdout);
                            s.exit.is_none()
                                && (wait_for_exit
                                    || output.start + output.data.len() as u64 <= offset)
                        },
                    )
                    .unwrap();
                let output = state.combined.as_ref().unwrap_or(&state.stdout);
                Ok(
                    json!({"processId": id, "output": output.read(offset, max_bytes),
                    "exitCode": state.exit, "status": if state.exit.is_some() {"exited"} else {"running"}}),
                )
            }
            "process.input" => {
                {
                    let state = record.state.lock().unwrap();
                    if state.exit.is_some() || state.closing {
                        return Err("PROCESS_EXITED: input rejected".into());
                    }
                }
                let bytes = STANDARD.decode(text(p, "data")?).map_err(err)?;
                if bytes.len() > 64 * 1024 {
                    return Err("input exceeds 64 KiB".into());
                }
                let mut input = record.input.lock().unwrap();
                let writer = input.as_mut().ok_or("process has no interactive input")?;
                writer.try_send(bytes).map_err(|_| {
                    "terminal input queue is full or closed; wait for output before sending more"
                })?;
                Ok(json!({}))
            }
            "process.resize" => {
                let rows = p["rows"]
                    .as_u64()
                    .filter(|v| *v > 0 && *v <= 1000)
                    .ok_or("invalid rows")? as u16;
                let cols = p["cols"]
                    .as_u64()
                    .filter(|v| *v > 0 && *v <= 1000)
                    .ok_or("invalid columns")? as u16;
                let master = record.master.lock().unwrap();
                master
                    .as_ref()
                    .ok_or("not an interactive terminal")?
                    .resize(PtySize {
                        rows,
                        cols,
                        pixel_width: 0,
                        pixel_height: 0,
                    })
                    .map_err(err)?;
                Ok(json!({}))
            }
            "process.close" => {
                record.close();
                Ok(json!({}))
            }
            _ => Err(format!("unknown process method: {method}")),
        }
    }
    fn spawn(&self, p: &Value, owner: &str) -> Result<Value, String> {
        let root = std::fs::canonicalize(text(p, "root")?).map_err(err)?;
        let cwd =
            std::fs::canonicalize(p["cwd"].as_str().unwrap_or(text(p, "root")?)).map_err(err)?;
        if !cwd.starts_with(&root) || !cwd.is_dir() {
            return Err("cwd is outside workspace".into());
        }
        let command = text(p, "command")?;
        if command.is_empty() || command.len() > 128 * 1024 {
            return Err("invalid command".into());
        }
        let operation_id = text(p, "operationId")?.to_owned();
        let started_at = std::time::UNIX_EPOCH
            .elapsed()
            .unwrap_or_default()
            .as_millis() as u64;
        let project = p["project"]
            .as_str()
            .filter(|id| !id.is_empty() && id.len() <= 128)
            .map(String::from);
        let mut records = self.records.lock().unwrap();
        if records.len() >= 256 {
            let oldest = records
                .iter()
                .filter(|(_, p)| p.state.lock().unwrap().exit.is_some())
                .max_by_key(|(_, p)| p.state.lock().unwrap().touched.elapsed())
                .map(|(id, _)| id.clone());
            if let Some(id) = oldest {
                records.remove(&id);
            }
        }
        if records.len() >= 256
            || records
                .values()
                .filter(|p| p.state.lock().unwrap().exit.is_none())
                .count()
                >= 32
            || records
                .values()
                .filter(|p| p.owner == owner && p.state.lock().unwrap().exit.is_none())
                .count()
                >= 8
        {
            return Err("process limit reached".into());
        }
        let id = crate::server::random_id();
        let shell = std::env::var("SHELL")
            .ok()
            .filter(|s| s.starts_with('/'))
            .unwrap_or_else(|| "/bin/sh".into());
        let record: Arc<Process>;
        if p["pty"].as_bool().unwrap_or(false) {
            let pair = native_pty_system()
                .openpty(PtySize {
                    rows: 30,
                    cols: 120,
                    pixel_width: 0,
                    pixel_height: 0,
                })
                .map_err(err)?;
            let mut cmd = CommandBuilder::new(shell);
            cmd.args(["-c", command]);
            cmd.cwd(&cwd);
            cmd.env("TERM", "xterm-256color");
            let mut child = pair.slave.spawn_command(cmd).map_err(err)?;
            drop(pair.slave);
            let reader = pair.master.try_clone_reader().map_err(err)?;
            let writer = pair.master.take_writer().map_err(err)?;
            let mut killer = child.clone_killer();
            let pid = child.process_id().map(|id| id as i32);
            record = Arc::new(Process {
                operation_id,
                pid,
                started_at,
                task: false,
                project,
                owner: owner.into(),
                root: root.to_string_lossy().into(),
                state: Mutex::new(State {
                    stdout: Output::default(),
                    stderr: Output::default(),
                    combined: None,
                    exit: None,
                    closing: false,
                    touched: Instant::now(),
                }),
                changed: Condvar::new(),
                input: Mutex::new(Some(input_queue(writer))),
                master: Mutex::new(Some(pair.master)),
                kill: Mutex::new(Box::new(move || {
                    if let Some(pid) = pid {
                        kill_owned_session(pid);
                    }
                    let _ = killer.kill();
                })),
            });
            let output_thread = pump(reader, record.clone(), false);
            let wait_record = record.clone();
            std::thread::spawn(move || {
                let status = child.wait().map(|s| s.exit_code() as i32).unwrap_or(-1);
                let _ = output_thread.join();
                finish(&wait_record, status);
            });
        } else {
            let mut cmd = Command::new(shell);
            cmd.args(["-c", command])
                .current_dir(&cwd)
                .stdin(Stdio::null())
                .stdout(Stdio::piped())
                .stderr(Stdio::piped());
            // Give every command its own session. Programs such as GNU timeout
            // and interactive shells create additional process groups inside it.
            unsafe {
                cmd.pre_exec(|| {
                    if libc::setsid() < 0 {
                        return Err(std::io::Error::last_os_error());
                    }
                    Ok(())
                });
            }
            let mut child = cmd.spawn().map_err(err)?;
            let pid = child.id() as i32;
            record = Arc::new(Process {
                operation_id,
                pid: Some(pid),
                started_at,
                task: p["task"].as_bool().unwrap_or(false),
                project,
                owner: owner.into(),
                root: root.to_string_lossy().into(),
                state: Mutex::new(State {
                    stdout: Output::default(),
                    stderr: Output::default(),
                    combined: Some(Output::default()),
                    exit: None,
                    closing: false,
                    touched: Instant::now(),
                }),
                changed: Condvar::new(),
                input: Mutex::new(None),
                master: Mutex::new(None),
                kill: Mutex::new(Box::new(move || kill_owned_session(pid))),
            });
            let stdout_thread = pump(child.stdout.take().unwrap(), record.clone(), false);
            let stderr_thread = pump(child.stderr.take().unwrap(), record.clone(), true);
            let wait_record = record.clone();
            std::thread::spawn(move || {
                let code = child.wait().ok().and_then(|s| s.code()).unwrap_or(-1);
                let _ = stdout_thread.join();
                let _ = stderr_thread.join();
                finish(&wait_record, code);
            });
        }
        if let Some(timeout) = p["timeoutMs"].as_u64() {
            if timeout > 0 {
                let weak = Arc::downgrade(&record);
                std::thread::spawn(move || {
                    if let Some(p) = weak.upgrade() {
                        let (s, _) = p
                            .changed
                            .wait_timeout_while(
                                p.state.lock().unwrap(),
                                Duration::from_millis(timeout.min(86_400_000)),
                                |s| s.exit.is_none(),
                            )
                            .unwrap();
                        if s.exit.is_none() {
                            (p.kill.lock().unwrap())();
                        }
                    }
                });
            }
        }
        records.insert(id.clone(), record);
        Ok(json!({"processId": id}))
    }
}
fn kill_owned_session(leader: i32) {
    // Killing only -leader misses foreground jobs and timeout's separate group.
    // Inspect before killing the launcher, while descendant ancestry is intact.
    #[cfg(target_os = "linux")]
    if let Ok(entries) = std::fs::read_dir("/proc") {
        let processes: Vec<(i32, i32, i32)> = entries
            .filter_map(Result::ok)
            .filter_map(|entry| {
                let pid: i32 = entry.file_name().to_str()?.parse().ok()?;
                let stat = std::fs::read_to_string(entry.path().join("stat")).ok()?;
                // comm may contain spaces and parentheses; fields after it are
                // state, ppid, pgrp, session, ...
                let fields: Vec<&str> = stat.rsplit_once(") ")?.1.split_whitespace().collect();
                Some((
                    pid,
                    fields.get(1)?.parse().ok()?,
                    fields.get(3)?.parse().ok()?,
                ))
            })
            .collect();
        let mut owned = std::collections::HashSet::from([leader]);
        for &(pid, _, session) in &processes {
            if session == leader {
                owned.insert(pid);
            }
        }
        loop {
            let previous = owned.len();
            for &(pid, parent, _) in &processes {
                if owned.contains(&parent) {
                    owned.insert(pid);
                }
            }
            if owned.len() == previous {
                break;
            }
        }
        for pid in owned.into_iter().filter(|pid| *pid != leader) {
            unsafe {
                libc::kill(pid, libc::SIGKILL);
            }
        }
    }
    unsafe {
        libc::kill(-leader, libc::SIGKILL);
        libc::kill(leader, libc::SIGKILL);
    }
}
fn pump(
    mut reader: impl Read + Send + 'static,
    record: Arc<Process>,
    stderr: bool,
) -> std::thread::JoinHandle<()> {
    std::thread::spawn(move || {
        let mut buffer = [0; 8192];
        loop {
            match reader.read(&mut buffer) {
                Ok(0) | Err(_) => break,
                Ok(n) => {
                    let mut state = record.state.lock().unwrap();
                    // A single append order gives task output one replayable byte
                    // cursor even when stdout and stderr arrive independently.
                    if let Some(output) = state.combined.as_mut() {
                        output.append(&buffer[..n]);
                    }
                    if stderr {
                        state.stderr.append(&buffer[..n]);
                    } else {
                        state.stdout.append(&buffer[..n]);
                    }
                    record.changed.notify_all();
                }
            }
        }
    })
}
fn finish(p: &Process, code: i32) {
    let mut state = p.state.lock().unwrap();
    state.exit = Some(code);
    p.input.lock().unwrap().take();
    p.master.lock().unwrap().take();
    p.changed.notify_all();
}

fn input_queue(mut writer: Box<dyn Write + Send>) -> std::sync::mpsc::SyncSender<Vec<u8>> {
    let (sender, receiver) = std::sync::mpsc::sync_channel::<Vec<u8>>(4);
    std::thread::spawn(move || {
        while let Ok(bytes) = receiver.recv() {
            if writer
                .write_all(&bytes)
                .and_then(|_| writer.flush())
                .is_err()
            {
                break;
            }
        }
    });
    sender
}
