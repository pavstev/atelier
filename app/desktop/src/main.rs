// Starts the Atelier window; it remembers its size and place between runs. All the work is in the web app and the Rust core (wasm) inside it. One native command: the battery text for the full screen status pill.
// The window is made here, not by the config, so it can take downloads: a saved file (Print PDF)
// goes to the Downloads folder under its own name. Without the handler the web view drops it.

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

/// Asks GitHub for a newer version. When there is one, asks the owner in a native dialog. Yes
/// downloads, installs and restarts. No network, a bad answer or any error: it does nothing, and
/// the page never hears of it. One request to GitHub; no photo or setting is sent.
async fn check_for_update(app: tauri::AppHandle) {
    let _ = try_update(app).await;
}

async fn try_update(app: tauri::AppHandle) -> Result<(), Box<dyn std::error::Error>> {
    use tauri_plugin_dialog::{DialogExt, MessageDialogButtons};
    use tauri_plugin_updater::UpdaterExt;

    let Some(update) = app.updater()?.check().await? else {
        return Ok(());
    };
    let text = format!(
        "Atelier {} is ready. Install it and restart?",
        update.version
    );
    let (ask, mut answer) = tauri::async_runtime::channel(1);
    app.dialog()
        .message(text)
        .title("Atelier update")
        .buttons(MessageDialogButtons::OkCancelCustom(
            "Install and restart".into(),
            "Not now".into(),
        ))
        .show(move |yes| {
            let _ = ask.try_send(yes);
        });
    if answer.recv().await != Some(true) {
        return Ok(());
    }
    update.download_and_install(|_, _| {}, || {}).await?;
    app.restart()
}

fn main() {
    tauri::Builder::default()
        .plugin(tauri_plugin_window_state::Builder::default().build())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .invoke_handler(tauri::generate_handler![battery])
        .setup(|app| {
            let config = app
                .config()
                .app
                .windows
                .iter()
                .find(|w| w.label == "main")
                .cloned()
                .ok_or("tauri.conf.json has no main window")?;
            tauri::WebviewWindowBuilder::from_config(app.handle(), &config)?
                // allow every download; wry saves it in Downloads and never overwrites a file
                .on_download(|_, _| true)
                .build()?;
            // after the window exists; off the main thread, so the window never waits for the network
            tauri::async_runtime::spawn(check_for_update(app.handle().clone()));
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("could not start Atelier");
}
