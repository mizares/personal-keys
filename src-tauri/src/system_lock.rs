//! System lock signal (security.md §4): tells the frontend that the user left
//! the session (sleep, screen lock, fast user switch).
//!
//! Signal only: the `system-lock` event carries a diagnostic reason and the
//! frontend locks on any occurrence. No lock logic lives here.

use tauri::AppHandle;

/// Registers the macOS observers. Must run on the main thread (`.setup`).
/// No-op on other platforms.
#[cfg(not(target_os = "macos"))]
pub fn register(_app: &AppHandle) -> Result<(), Box<dyn std::error::Error>> {
    Ok(())
}

#[cfg(target_os = "macos")]
pub use platform::register;

#[cfg(target_os = "macos")]
mod platform {
    use super::*;
    use objc2::rc::Retained;
    use objc2::runtime::AnyObject;
    use objc2::{DefinedClass, MainThreadMarker, MainThreadOnly, define_class, msg_send, sel};
    use objc2_app_kit::{
        NSWorkspace, NSWorkspaceSessionDidResignActiveNotification, NSWorkspaceWillSleepNotification,
    };
    use objc2_foundation::{
        NSDistributedNotificationCenter, NSNotification, NSNotificationSuspensionBehavior,
        NSObject, NSString,
    };
    use tauri::Emitter;

    /// Distributed notification posted when the screen locks (undocumented but stable).
    const SCREEN_LOCKED: &str = "com.apple.screenIsLocked";

    struct Ivars {
        app: AppHandle,
    }

    define_class!(
        // SAFETY: `NSObject` has no subclassing requirements and the class
        // does not implement `Drop`.
        #[unsafe(super(NSObject))]
        #[thread_kind = MainThreadOnly]
        #[name = "PKSystemLockObserver"]
        #[ivars = Ivars]
        struct Observer;

        impl Observer {
            #[unsafe(method(systemLockNotification:))]
            fn system_lock_notification(&self, notification: &NSNotification) {
                let reason = reason_for(&notification.name());
                if let Err(e) = self.ivars().app.emit_to("main", "system-lock", reason) {
                    // Never log the payload.
                    eprintln!("system-lock emit failed: {e}");
                }
            }
        }
    );

    /// Maps a notification name to the diagnostic reason. Unknown names cannot
    /// happen (only three are registered); the fallback still emits so the
    /// frontend locks anyway.
    fn reason_for(name: &NSString) -> &'static str {
        // SAFETY: AppKit globals are immutable `NSString` constants.
        let (sleep, session) = unsafe {
            (
                NSWorkspaceWillSleepNotification,
                NSWorkspaceSessionDidResignActiveNotification,
            )
        };
        if name == sleep {
            "sleep"
        } else if name == session {
            "session-switch"
        } else if name.to_string() == SCREEN_LOCKED {
            "screen-lock"
        } else {
            "unknown"
        }
    }

    /// Subscribes the observer to sleep, screen lock and session switch.
    /// Fails closed: without the observers the app would never lock on sleep,
    /// so startup must abort.
    pub fn register(app: &AppHandle) -> Result<(), Box<dyn std::error::Error>> {
        let Some(mtm) = MainThreadMarker::new() else {
            return Err("system-lock: register must run on the main thread".into());
        };
        let observer: Retained<Observer> = {
            let this = mtm.alloc::<Observer>().set_ivars(Ivars { app: app.clone() });
            // SAFETY: `NSObject`'s `init` is valid on a freshly allocated instance.
            unsafe { msg_send![super(this), init] }
        };
        let selector = sel!(systemLockNotification:);
        let target: &AnyObject = &observer;

        // SAFETY: the observer responds to `selector`, which takes one
        // `NSNotification`; the notification names are valid `NSString`s.
        unsafe {
            let workspace_center = NSWorkspace::sharedWorkspace().notificationCenter();
            workspace_center.addObserver_selector_name_object(
                target,
                selector,
                Some(NSWorkspaceWillSleepNotification),
                None,
            );
            workspace_center.addObserver_selector_name_object(
                target,
                selector,
                Some(NSWorkspaceSessionDidResignActiveNotification),
                None,
            );
            // Distributed notifications are suspended while the app is inactive
            // or hidden unless delivery is immediate; the block API has no such
            // option, hence the selector API.
            NSDistributedNotificationCenter::defaultCenter()
                .addObserver_selector_name_object_suspensionBehavior(
                    target,
                    selector,
                    Some(&NSString::from_str(SCREEN_LOCKED)),
                    None,
                    NSNotificationSuspensionBehavior::DeliverImmediately,
                );
        }

        // Both centers keep unretained references to selector observers:
        // dropping it would leave dangling pointers. Leaked on purpose, it
        // lives for the whole process (no unregister: the app exits with it).
        std::mem::forget(observer);
        Ok(())
    }
}
