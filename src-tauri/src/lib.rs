mod clipboard;
#[cfg(target_os = "macos")]
mod main_thread;
mod open_url;
mod system_lock;
mod vault_file;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
  tauri::Builder::default()
    .plugin(tauri_plugin_dialog::init())
    .manage(clipboard::ClipboardState::default())
    .manage(vault_file::VaultFileState::default())
    .invoke_handler(tauri::generate_handler![
      clipboard::platform::copy_secret,
      open_url::platform::open_url,
      vault_file::pick_vault_file,
      vault_file::current_vault,
      vault_file::read_vault_file
    ])
    .setup(|app| {
      // Release only: exclude the main window from screenshots, recordings and
      // screen sharing. Fail-closed: any error aborts startup.
      #[cfg(not(debug_assertions))]
      {
        use tauri::Manager;
        app
          .get_webview_window("main")
          .ok_or("main window not found: cannot enable content protection")?
          .set_content_protected(true)?;
      }
      #[cfg(debug_assertions)]
      let _ = app;
      // Debug and release: emit `system-lock` on sleep, screen lock and user switch.
      system_lock::register(app.handle())?;
      // Remembered vault; never fails startup.
      vault_file::load(app.handle());
      Ok(())
    })
    .build(tauri::generate_context!())
    .expect("error while building tauri application")
    .run(|app, event| {
      if let tauri::RunEvent::Exit = event {
        clipboard::platform::clear_on_exit(app);
      }
    });
}
