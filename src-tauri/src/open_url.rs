//! Opens a web URL in the default browser.
//!
//! Only `http` and `https` URLs with a host are accepted: other schemes can
//! launch programs or other apps. The URL is never logged or put in an error.

/// Parses `input` and returns it only if it is an `http`/`https` URL with a host.
#[cfg(any(target_os = "macos", test))]
fn parse_web_url(input: &str) -> Option<tauri::Url> {
    let url = tauri::Url::parse(input).ok()?;
    (matches!(url.scheme(), "http" | "https") && url.has_host()).then_some(url)
}

#[cfg(target_os = "macos")]
pub mod platform {
    use super::*;
    use crate::main_thread::on_main;
    use objc2_app_kit::NSWorkspace;
    use objc2_foundation::{NSString, NSURL};
    use tauri::AppHandle;

    #[tauri::command]
    pub async fn open_url(app: AppHandle, url: String) -> Result<(), String> {
        let url = parse_web_url(&url).ok_or_else(|| "unsupported-url".to_string())?;
        // The parsed URL is opened, never the original text: what was validated.
        let opened = on_main(&app, move || {
            NSURL::URLWithString(&NSString::from_str(url.as_str()))
                .is_some_and(|ns_url| NSWorkspace::sharedWorkspace().openURL(&ns_url))
        })
        .map_err(|_| "open-failed".to_string())?;
        opened.then_some(()).ok_or_else(|| "open-failed".to_string())
    }
}

#[cfg(not(target_os = "macos"))]
pub mod platform {
    #[tauri::command]
    pub async fn open_url(_url: String) -> Result<(), String> {
        Err("unsupported".to_string())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn accepts_web_urls() {
        for input in [
            "http://example.com",
            "https://example.com",
            "HTTPS://example.com",
            "https://example.com:8443/path",
            "https://example.com/?q=a%20b",
            "https://example.com/#section",
            "https://bóveda.example/señal",
        ] {
            assert!(parse_web_url(input).is_some(), "rejected: {input}");
        }
    }

    #[test]
    fn keeps_query_and_fragment() {
        let url = parse_web_url("https://example.com/?q=a%20b#c").unwrap();
        assert_eq!(url.as_str(), "https://example.com/?q=a%20b#c");
    }

    #[test]
    fn rejects_everything_else() {
        for input in [
            "",
            "ejemplo.test",
            "file:///System/Applications/Calculator.app",
            "javascript:alert(1)",
            "data:text/html,hola",
            "cmd://calc",
            "mailto:test@example.com",
            "personal-keys://open",
            "https://",
        ] {
            assert!(parse_web_url(input).is_none(), "accepted: {input}");
        }
    }
}
