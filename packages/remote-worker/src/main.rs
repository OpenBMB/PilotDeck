mod files;
mod processes;
mod server;
mod watches;

use std::{io, path::PathBuf};

fn main() -> Result<(), Box<dyn std::error::Error>> {
    let args: Vec<String> = std::env::args().collect();
    if args.get(1).map(String::as_str) == Some("--version") {
        println!("pilotdeck-worker {} protocol=1", env!("CARGO_PKG_VERSION"));
        return Ok(());
    }
    if args.len() != 4 {
        return Err(
            "usage: pilotdeck-worker connect|serve <absolute-server-directory> <sha256>".into(),
        );
    }
    let root = PathBuf::from(&args[2]);
    let generation = &args[3];
    if !root.is_absolute() {
        return Err("server directory must be absolute".into());
    }
    if generation.len() != 64
        || !generation
            .bytes()
            .all(|b| b.is_ascii_digit() || (b'a'..=b'f').contains(&b))
    {
        return Err("generation must be a lowercase SHA-256 hash".into());
    }
    match args.get(1).map(String::as_str) {
        Some("serve") => server::serve(&root, generation)?,
        Some("connect") => server::connect(&root, generation)?,
        _ => {
            return Err(io::Error::new(
                io::ErrorKind::InvalidInput,
                "usage: pilotdeck-worker connect|serve <absolute-server-directory> <sha256>",
            )
            .into())
        }
    }
    Ok(())
}
