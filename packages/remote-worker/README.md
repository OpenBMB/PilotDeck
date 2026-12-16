# PilotDeck Linux Worker

A static Rust executable providing directory-scoped file operations, regular-expression search, finite processes and persistent PTYs over a private Unix socket. The desktop reaches the socket through an OpenSSH stdio proxy; there is no public listener, remote model runtime, Node.js dependency or extension host.

- `src/main.rs`: `serve`, `connect` and `--version` entry points.
- `src/server.rs`: authenticated-user socket ownership, bootstrap lock, RPC framing, bounded concurrency, mutation deduplication and idle shutdown.
- `src/files.rs`: capability-based path resolution, bounded reads/scans, conditional instruction snapshots, checkpoint fingerprints and previews, expected-version writes and atomic publication.
- `src/watches.rs`: bounded native directory watches, subtree exclusions, manual refresh fallback, revision cursors and idle watch cleanup.
- `src/processes.rs`: PTY/process ownership, project task summaries, start reconciliation, bounded output/input, exit observation, resize, cancellation and reconnect leases.

The desktop installs the Worker in `~/.pilotdeck-server/bin/<sha256>/`. `connect|serve <absolute-server-directory> <sha256>` uses `run/<short-hash>/` for the socket/lock and `logs/<short-hash>/` for daemon logs. There is no legacy-path discovery or migration; local developer tests pass an isolated server directory.

Release targets are Linux x64 and ARM64, built with musl using the locked Cargo dependencies. The Worker runs with the SSH user's permissions. File capability checks prevent file RPC paths from escaping their root; shell programs have the SSH user's normal permissions and are not sandboxed by that root.

Run `node scripts/build-remote-worker.mjs x64` or `arm64` from the repository root with Docker available. Cross-architecture Docker execution requires binfmt/QEMU; CI builds on native runners. The script writes ignored `resources/remote-worker` assets, checks ELF architecture/static linkage and size budgets, and includes dependency licenses. Desktop packaging requires both targets and verifies the manifest.

For native development, run `cargo build --release --locked --manifest-path packages/remote-worker/Cargo.toml`, then `pnpm test:remote-worker` using Node 22. macOS native builds are a test harness only, not a supported remote target. The [reference](../../docs/remote-workspaces.md) specifies protocol/lifetime behavior and opt-in SSH checks.
