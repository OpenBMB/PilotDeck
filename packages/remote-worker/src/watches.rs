use crate::{files, server::random_id};
use notify::{Config, Event, EventKind, RecommendedWatcher, RecursiveMode, Watcher};
use serde_json::{json, Value};
use std::{
    collections::HashMap,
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
}
struct RootWatch {
    _watcher: RecommendedWatcher,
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
                // Bound initial recursive registration; never traverse symbolic links.
                check_tree(&root)?;
                let changes = Arc::new((
                    Mutex::new(Changes {
                        revision: 0,
                        error: None,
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
                            _ => {}
                        }
                        wake.notify_all();
                    },
                    Config::default().with_follow_symlinks(false),
                )
                .map_err(files::err)?;
                watcher
                    .watch(&root, RecursiveMode::Recursive)
                    .map_err(files::err)?;
                let watch = Arc::new(RootWatch {
                    _watcher: watcher,
                    changes,
                    generation: random_id(),
                    touched: Mutex::new(Instant::now()),
                });
                roots.insert(root.clone(), watch.clone());
                watch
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
        let (change, _) = wake
            .wait_timeout_while(change, Duration::from_millis(wait), |s| {
                s.error.is_none() && token(s.revision) == cursor
            })
            .unwrap();
        if let Some(error) = &change.error {
            return Err(error.clone());
        }
        let next = token(change.revision);
        Ok(json!({"cursor": next, "changed": next != cursor}))
    }
}
fn check_tree(root: &Path) -> Result<(), String> {
    let mut stack = vec![(root.to_path_buf(), 0)];
    let mut count = 0;
    let start = Instant::now();
    while let Some((path, depth)) = stack.pop() {
        if depth > 64 || count > 100_000 || start.elapsed() > Duration::from_secs(5) {
            return Err("filesystem watch tree limit exceeded".into());
        }
        for entry in std::fs::read_dir(path).map_err(files::err)? {
            let entry = entry.map_err(files::err)?;
            count += 1;
            if count > 100_000 {
                return Err("filesystem watch tree limit exceeded".into());
            }
            if entry.file_type().map_err(files::err)?.is_dir() {
                stack.push((entry.path(), depth + 1));
            }
        }
    }
    Ok(())
}
