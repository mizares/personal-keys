//! Vault file access: native picker, remembered vault and raw read.
//!
//! Rust alone holds the path: no command takes one, and neither the path nor the
//! OS error text reaches the frontend or the logs. Read only: nothing here
//! writes to the vault or its folder.

use serde::{Deserialize, Serialize};
use std::fs;
use std::io::{self, ErrorKind};
use std::path::{Path, PathBuf};
use std::sync::{Mutex, MutexGuard};
use tauri::ipc::Response;
use tauri::{AppHandle, Manager, State, WebviewWindow};
use tauri_plugin_dialog::DialogExt;

/// Preferences file inside `app_config_dir()`.
const PREFERENCES_FILE: &str = "preferences.json";
/// Sibling written first and renamed over `PREFERENCES_FILE`.
const PREFERENCES_TMP_FILE: &str = "preferences.json.tmp";

/// Non-secret data kept across launches (security.md §2).
#[derive(Default, Serialize, Deserialize)]
#[serde(default, rename_all = "camelCase")]
struct Preferences {
    last_vault_path: Option<PathBuf>,
}

/// What the frontend knows about the current vault: its file name only.
#[derive(Serialize)]
pub struct VaultFile {
    name: String,
}

impl VaultFile {
    fn from_path(path: &Path) -> Self {
        let name = path.file_name().unwrap_or_default();
        Self {
            name: name.to_string_lossy().into_owned(),
        }
    }
}

/// Path of the current vault: remembered from the last launch or picked in this one.
#[derive(Default)]
pub struct VaultFileState {
    path: Mutex<Option<PathBuf>>,
}

impl VaultFileState {
    fn lock(&self) -> MutexGuard<'_, Option<PathBuf>> {
        self.path.lock().unwrap_or_else(|e| e.into_inner())
    }
}

/// Fills the state from the saved preferences. Never fails: without readable
/// preferences there is no current vault.
pub fn load(app: &AppHandle) {
    let Ok(dir) = app.path().app_config_dir() else {
        return;
    };
    *app.state::<VaultFileState>().lock() = load_path(&dir);
}

/// Remembered vault path; `None` if preferences are missing, unreadable or corrupt.
fn load_path(dir: &Path) -> Option<PathBuf> {
    let bytes = fs::read(dir.join(PREFERENCES_FILE)).ok()?;
    serde_json::from_slice::<Preferences>(&bytes)
        .ok()?
        .last_vault_path
}

/// Writes the preferences atomically (temporary file plus rename).
fn save_path(dir: &Path, path: &Path) -> io::Result<()> {
    let preferences = Preferences {
        last_vault_path: Some(path.to_path_buf()),
    };
    let json = serde_json::to_vec(&preferences)?;
    fs::create_dir_all(dir)?;
    let tmp = dir.join(PREFERENCES_TMP_FILE);
    let saved = fs::write(&tmp, json).and_then(|()| fs::rename(&tmp, dir.join(PREFERENCES_FILE)));
    if saved.is_err() {
        let _ = fs::remove_file(&tmp);
    }
    saved
}

/// Fixed error code for a failed read.
fn error_code(kind: ErrorKind) -> &'static str {
    match kind {
        ErrorKind::NotFound => "not-found",
        ErrorKind::PermissionDenied => "permission-denied",
        _ => "read-failed",
    }
}

fn read(path: &Path) -> Result<Vec<u8>, &'static str> {
    fs::read(path).map_err(|e| error_code(e.kind()))
}

/// Opens the native picker as a sheet on the calling window. The selected file
/// becomes the current vault and is remembered; cancelling changes nothing.
#[tauri::command]
pub async fn pick_vault_file(
    app: AppHandle,
    window: WebviewWindow,
    state: State<'_, VaultFileState>,
) -> Result<Option<VaultFile>, String> {
    // Blocking is safe here: async commands run off the main thread.
    let Some(picked) = app
        .dialog()
        .file()
        .set_parent(&window)
        .add_filter("KeePass", &["kdbx"])
        .blocking_pick_file()
    else {
        return Ok(None);
    };
    let path = picked.into_path().map_err(|_| "pick-failed".to_string())?;
    let file = VaultFile::from_path(&path);

    let mut current = state.lock();
    let saved = app
        .path()
        .app_config_dir()
        .is_ok_and(|dir| save_path(&dir, &path).is_ok());
    if !saved {
        // Never log the path or the OS error.
        eprintln!("vault-file: could not save preferences");
    }
    *current = Some(path);
    Ok(Some(file))
}

/// Current vault, without touching the file.
#[tauri::command]
pub async fn current_vault(state: State<'_, VaultFileState>) -> Result<Option<VaultFile>, String> {
    Ok(state.lock().as_deref().map(VaultFile::from_path))
}

/// Raw bytes of the current vault, read from disk on every call.
#[tauri::command]
pub async fn read_vault_file(state: State<'_, VaultFileState>) -> Result<Response, String> {
    let path = state.lock().clone().ok_or_else(|| "no-vault".to_string())?;
    // An online-only Drive file is downloaded during the read: keep it off the
    // async workers.
    let bytes = tauri::async_runtime::spawn_blocking(move || read(&path))
        .await
        .map_err(|_| "read-failed".to_string())??;
    Ok(Response::new(bytes))
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::sync::atomic::{AtomicU32, Ordering};

    /// Unique directory under the system temp dir, removed on drop.
    struct TempDir(PathBuf);

    impl TempDir {
        fn new() -> Self {
            static NEXT: AtomicU32 = AtomicU32::new(0);
            let dir = std::env::temp_dir().join(format!(
                "personal-keys-vault-file-{}-{}",
                std::process::id(),
                NEXT.fetch_add(1, Ordering::SeqCst)
            ));
            fs::create_dir_all(&dir).unwrap();
            Self(dir)
        }
    }

    impl Drop for TempDir {
        fn drop(&mut self) {
            let _ = fs::remove_dir_all(&self.0);
        }
    }

    #[test]
    fn preferences_round_trip_keeps_spaces_and_accents() {
        let dir = TempDir::new();
        let vault = Path::new("/Users/test/Mi unidad/Bóveda señal.kdbx");
        save_path(&dir.0, vault).unwrap();
        assert_eq!(load_path(&dir.0).as_deref(), Some(vault));
        assert_eq!(VaultFile::from_path(vault).name, "Bóveda señal.kdbx");
    }

    #[test]
    fn saving_again_replaces_the_remembered_vault() {
        let dir = TempDir::new();
        save_path(&dir.0, Path::new("/tmp/a.kdbx")).unwrap();
        save_path(&dir.0, Path::new("/tmp/b.kdbx")).unwrap();
        assert_eq!(load_path(&dir.0), Some(PathBuf::from("/tmp/b.kdbx")));
    }

    #[test]
    fn preferences_use_the_documented_key() {
        let dir = TempDir::new();
        save_path(&dir.0, Path::new("/tmp/a.kdbx")).unwrap();
        let json = fs::read_to_string(dir.0.join(PREFERENCES_FILE)).unwrap();
        assert_eq!(json, r#"{"lastVaultPath":"/tmp/a.kdbx"}"#);
    }

    #[test]
    fn missing_preferences_give_no_vault() {
        let dir = TempDir::new();
        assert_eq!(load_path(&dir.0), None);
    }

    #[test]
    fn corrupt_or_empty_preferences_give_no_vault() {
        let dir = TempDir::new();
        for content in ["", "not json", r#"{"lastVaultPath": 3}"#, "{}"] {
            fs::write(dir.0.join(PREFERENCES_FILE), content).unwrap();
            assert_eq!(load_path(&dir.0), None, "content: {content:?}");
        }
    }

    #[test]
    fn saving_creates_the_directory_and_leaves_no_tmp() {
        let dir = TempDir::new();
        let nested = dir.0.join("missing").join("config");
        save_path(&nested, Path::new("/tmp/a.kdbx")).unwrap();
        assert!(nested.join(PREFERENCES_FILE).is_file());
        assert!(!nested.join(PREFERENCES_TMP_FILE).exists());
    }

    #[test]
    fn failed_save_leaves_no_tmp() {
        let dir = TempDir::new();
        // A directory in place of the preferences file makes the rename fail.
        fs::create_dir(dir.0.join(PREFERENCES_FILE)).unwrap();
        assert!(save_path(&dir.0, Path::new("/tmp/a.kdbx")).is_err());
        assert!(!dir.0.join(PREFERENCES_TMP_FILE).exists());
    }

    #[test]
    fn io_errors_map_to_fixed_codes() {
        assert_eq!(error_code(ErrorKind::NotFound), "not-found");
        assert_eq!(error_code(ErrorKind::PermissionDenied), "permission-denied");
        assert_eq!(error_code(ErrorKind::UnexpectedEof), "read-failed");
        assert_eq!(error_code(ErrorKind::Other), "read-failed");
    }

    #[test]
    fn read_returns_the_current_bytes() {
        let dir = TempDir::new();
        let file = dir.0.join("vault.kdbx");
        fs::write(&file, [0x03, 0xd9, 0xa2, 0x9a]).unwrap();
        assert_eq!(read(&file), Ok(vec![0x03, 0xd9, 0xa2, 0x9a]));
        fs::write(&file, [1]).unwrap();
        assert_eq!(read(&file), Ok(vec![1]));
    }

    #[test]
    fn reading_a_missing_file_gives_not_found() {
        let dir = TempDir::new();
        assert_eq!(read(&dir.0.join("gone.kdbx")), Err("not-found"));
    }
}
