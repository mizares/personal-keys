fn main() {
  tauri_build::try_build(
    tauri_build::Attributes::new()
      .app_manifest(tauri_build::AppManifest::new().commands(&[
        "copy_secret",
        "open_url",
        "pick_vault_file",
        "current_vault",
        "read_vault_file",
      ])),
  )
  .expect("failed to run tauri-build");
}
