//! Concealed clipboard with auto-clear (security.md §3).
//!
//! The value is written to the general pasteboard and never kept: whether the
//! pasteboard "still holds our copy" is decided by `NSPasteboard.changeCount`.

use std::sync::Mutex;
use std::sync::atomic::AtomicU64;

/// Delay before the pasteboard is cleared after a copy.
#[cfg(target_os = "macos")]
const CLEAR_AFTER: std::time::Duration = std::time::Duration::from_secs(20);

/// Pasteboard type that tells clipboard managers to skip the item (nspasteboard.org).
#[cfg(target_os = "macos")]
const CONCEALED_TYPE: &str = "org.nspasteboard.ConcealedType";

/// Latest copy made by the app: `(generation, changeCount right after writing)`.
#[derive(Default)]
pub struct ClipboardState {
    latest: Mutex<Option<(u64, isize)>>,
    generation: AtomicU64,
}

#[cfg(target_os = "macos")]
pub mod platform {
    use super::*;
    use objc2_app_kit::{NSPasteboard, NSPasteboardContentsOptions, NSPasteboardTypeString};
    use objc2_foundation::{NSData, NSString};
    use std::sync::atomic::Ordering;
    use std::sync::mpsc;
    use tauri::{AppHandle, Manager};

    /// Runs `f` on the main thread (AppKit requirement) and returns its result.
    fn on_main<R: Send + 'static>(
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

    /// Writes `value` concealed and current-host-only; returns the resulting `changeCount`.
    fn write(value: &str) -> Result<isize, String> {
        let pasteboard = NSPasteboard::generalPasteboard();
        pasteboard.prepareForNewContentsWithOptions(NSPasteboardContentsOptions::CurrentHostOnly);
        // SAFETY: `NSPasteboardTypeString` is an immutable AppKit global.
        let string_type = unsafe { NSPasteboardTypeString };
        let written = pasteboard.setString_forType(&NSString::from_str(value), string_type)
            && pasteboard
                .setData_forType(Some(&NSData::new()), &NSString::from_str(CONCEALED_TYPE));
        if !written {
            // Never leave a secret on the pasteboard unconcealed and without a timer.
            pasteboard.clearContents();
            return Err("write-failed".to_string());
        }
        Ok(pasteboard.changeCount())
    }

    /// Clears the pasteboard if it still holds the copy of `generation`
    /// (any latest copy when `None`). Must run on the main thread.
    fn clear_if_current(state: &ClipboardState, generation: Option<u64>) {
        let mut latest = state.latest.lock().unwrap_or_else(|e| e.into_inner());
        let Some((current, change_count)) = *latest else {
            return;
        };
        if generation.is_some_and(|g| g != current) {
            return;
        }
        let pasteboard = NSPasteboard::generalPasteboard();
        if pasteboard.changeCount() == change_count {
            pasteboard.clearContents();
        }
        *latest = None;
    }

    #[tauri::command]
    pub async fn copy_secret(app: AppHandle, value: String) -> Result<(), String> {
        let handle = app.clone();
        let generation = on_main(&app, move || {
            let managed = handle.state::<ClipboardState>();
            let change_count = write(&value)?;
            drop(value);
            let generation = managed.generation.fetch_add(1, Ordering::SeqCst) + 1;
            *managed.latest.lock().unwrap_or_else(|e| e.into_inner()) =
                Some((generation, change_count));
            Ok::<u64, String>(generation)
        })??;

        let handle = app.clone();
        std::thread::spawn(move || {
            std::thread::sleep(CLEAR_AFTER);
            let inner = handle.clone();
            let _ = handle.run_on_main_thread(move || {
                clear_if_current(&inner.state::<ClipboardState>(), Some(generation));
            });
        });
        Ok(())
    }

    /// Clears the latest copy on exit if the pasteboard still holds it.
    pub fn clear_on_exit(app: &AppHandle) {
        clear_if_current(&app.state::<ClipboardState>(), None);
    }
}

#[cfg(not(target_os = "macos"))]
pub mod platform {
    #[tauri::command]
    pub async fn copy_secret(_value: String) -> Result<(), String> {
        Err("unsupported".to_string())
    }

    pub fn clear_on_exit(_app: &tauri::AppHandle) {}
}
