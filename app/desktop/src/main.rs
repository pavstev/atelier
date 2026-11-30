// Starts the Atelier window; it remembers its size and place between runs. All the work is in the web app and the Rust core (wasm) inside it. One native command: the battery text for the full screen status pill.

use std::io::Read;
use std::process::{Command, Stdio};
use std::time::{Duration, Instant};

/// How long `pmset` may take before the battery is left out.
const PMSET_WAIT: Duration = Duration::from_secs(2);

/// The text of `pmset -g batt`, or None when it cannot run. The page parses it
/// (`app/web/src/features/desktop/status.ts`); a Mac without a battery has no battery line in it.
/// It runs on a blocking thread, off the main thread and the async workers.
#[tauri::command]
async fn battery() -> Option<String> {
    tauri::async_runtime::spawn_blocking(read_battery)
        .await
        .ok()
        .flatten()
}

/// Runs `pmset -g batt` and gives up after `PMSET_WAIT`. Its output is a few lines, so the pipe
/// never fills while it waits.
fn read_battery() -> Option<String> {
    let mut child = Command::new("/usr/bin/pmset")
        .args(["-g", "batt"])
        .stdout(Stdio::piped())
        .stderr(Stdio::null())
        .spawn()
        .ok()?;
    let start = Instant::now();
    loop {
        match child.try_wait().ok()? {
            Some(status) if status.success() => {
                let mut text = String::new();
                child.stdout.take()?.read_to_string(&mut text).ok()?;
                return Some(text);
            }
            Some(_) => return None,
            None if start.elapsed() > PMSET_WAIT => {
                let _ = child.kill();
                let _ = child.wait();
                return None;
            }
            None => std::thread::sleep(Duration::from_millis(20)),
        }
    }
}

fn main() {
    tauri::Builder::default()
        .plugin(tauri_plugin_window_state::Builder::default().build())
        .invoke_handler(tauri::generate_handler![battery])
        .run(tauri::generate_context!())
        .expect("could not start Atelier");
}
