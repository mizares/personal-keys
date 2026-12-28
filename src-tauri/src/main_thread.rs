//! Main thread dispatch for the commands that call AppKit.

use std::sync::mpsc;
use tauri::AppHandle;

/// Runs `f` on the main thread (AppKit requirement) and returns its result.
pub(crate) fn on_main<R: Send + 'static>(
    app: &AppHandle,
    f: impl FnOnce() -> R + Send + 'static,
) -> Result<R, String> {
    let (tx, rx) = mpsc::channel();
    app.run_on_main_thread(move || {
        let _ = tx.send(f());
    })
    .map_err(|_| "main-thread-unavailable".to_string())?;
    rx.recv().map_err(|_| "main-thread-unavailable".to_string())
}
