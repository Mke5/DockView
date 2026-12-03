use std::path::PathBuf;
use std::sync::atomic::{AtomicBool, Ordering};
use tauri::{AppHandle, Runtime, State};

#[cfg(target_os = "linux")]
const AUTOSTART_FILE_NAME: &str = "com.mke5.dock.desktop";
#[cfg(target_os = "windows")]
const WINDOWS_RUN_KEY: &str = r"HKCU\Software\Microsoft\Windows\CurrentVersion\Run";
#[cfg(target_os = "windows")]
const WINDOWS_RUN_VALUE: &str = "DockView";

/// Window preferences shared between the frontend settings screen and the
/// native window event loop.
pub struct WindowPrefs {
    pub minimize_to_tray: AtomicBool,
}

impl Default for WindowPrefs {
    fn default() -> Self {
        Self {
            minimize_to_tray: AtomicBool::new(true),
        }
    }
}

// ─── Autostart paths ──────────────────────────────────────────────────────────

#[cfg(target_os = "linux")]
fn autostart_path() -> Option<PathBuf> {
    let base = std::env::var_os("XDG_CONFIG_HOME")
        .map(PathBuf::from)
        .or_else(|| std::env::var_os("HOME").map(|home| PathBuf::from(home).join(".config")))?;
    Some(base.join("autostart").join(AUTOSTART_FILE_NAME))
}

#[cfg(target_os = "macos")]
fn autostart_path() -> Option<PathBuf> {
    let home = std::env::var_os("HOME")?;
    Some(
        PathBuf::from(home)
            .join("Library")
            .join("LaunchAgents")
            .join("com.mke5.dock.plist"),
    )
}

#[cfg(not(any(target_os = "linux", target_os = "macos")))]
fn autostart_path() -> Option<PathBuf> {
    None
}

fn current_exe() -> Result<PathBuf, String> {
    std::env::current_exe().map_err(|e| format!("Could not resolve executable path: {e}"))
}

// ─── Autostart implementations ────────────────────────────────────────────────

#[cfg(target_os = "linux")]
fn enable_autostart() -> Result<(), String> {
    let path = autostart_path().ok_or("Could not resolve the autostart directory")?;
    if let Some(dir) = path.parent() {
        std::fs::create_dir_all(dir).map_err(|e| e.to_string())?;
    }
    let exe = current_exe()?;
    let entry = format!(
        "[Desktop Entry]\n\
         Type=Application\n\
         Name=DockView\n\
         Comment=Local Docker control surface\n\
         Exec=\"{}\"\n\
         Terminal=false\n\
         X-GNOME-Autostart-enabled=true\n",
        exe.display()
    );
    std::fs::write(&path, entry).map_err(|e| e.to_string())
}

#[cfg(target_os = "linux")]
fn disable_autostart() -> Result<(), String> {
    let Some(path) = autostart_path() else {
        return Ok(());
    };
    match std::fs::remove_file(path) {
        Ok(()) => Ok(()),
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => Ok(()),
        Err(e) => Err(e.to_string()),
    }
}

#[cfg(target_os = "macos")]
fn enable_autostart() -> Result<(), String> {
    let path = autostart_path().ok_or("Could not resolve the LaunchAgents directory")?;
    if let Some(dir) = path.parent() {
        std::fs::create_dir_all(dir).map_err(|e| e.to_string())?;
    }
    let exe = current_exe()?;
    let plist = format!(
        "<?xml version=\"1.0\" encoding=\"UTF-8\"?>\n\
         <!DOCTYPE plist PUBLIC \"-//Apple//DTD PLIST 1.0//EN\" \
         \"http://www.apple.com/DTDs/PropertyList-1.0.dtd\">\n\
         <plist version=\"1.0\">\n\
         <dict>\n\
           <key>Label</key><string>com.mke5.dock</string>\n\
           <key>ProgramArguments</key><array><string>{}</string></array>\n\
           <key>RunAtLoad</key><true/>\n\
         </dict>\n\
         </plist>\n",
        exe.display()
    );
    std::fs::write(&path, plist).map_err(|e| e.to_string())?;
    let _ = std::process::Command::new("launchctl")
        .arg("load")
        .arg("-w")
        .arg(&path)
        .status();
    Ok(())
}

#[cfg(target_os = "macos")]
fn disable_autostart() -> Result<(), String> {
    let Some(path) = autostart_path() else {
        return Ok(());
    };
    let _ = std::process::Command::new("launchctl")
        .arg("unload")
        .arg("-w")
        .arg(&path)
        .status();
    match std::fs::remove_file(path) {
        Ok(()) => Ok(()),
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => Ok(()),
        Err(e) => Err(e.to_string()),
    }
}

#[cfg(target_os = "windows")]
fn enable_autostart() -> Result<(), String> {
    let exe = current_exe()?;
    let output = std::process::Command::new("reg")
        .args([
            "add",
            WINDOWS_RUN_KEY,
            "/v",
            WINDOWS_RUN_VALUE,
            "/t",
            "REG_SZ",
            "/d",
            &format!("\"{}\"", exe.display()),
            "/f",
        ])
        .output()
        .map_err(|e| e.to_string())?;
    if output.status.success() {
        Ok(())
    } else {
        Err(String::from_utf8_lossy(&output.stderr).to_string())
    }
}

#[cfg(target_os = "windows")]
fn disable_autostart() -> Result<(), String> {
    let output = std::process::Command::new("reg")
        .args(["delete", WINDOWS_RUN_KEY, "/v", WINDOWS_RUN_VALUE, "/f"])
        .output()
        .map_err(|e| e.to_string())?;
    if output.status.success() {
        Ok(())
    } else {
        // Deleting a value that does not exist is not an error for this UI.
        Ok(())
    }
}

#[cfg(not(any(target_os = "linux", target_os = "macos", target_os = "windows")))]
fn enable_autostart() -> Result<(), String> {
    Err("Start on login is not supported on this platform".into())
}

#[cfg(not(any(target_os = "linux", target_os = "macos", target_os = "windows")))]
fn disable_autostart() -> Result<(), String> {
    Ok(())
}

#[cfg(any(target_os = "linux", target_os = "macos"))]
fn autostart_enabled() -> bool {
    autostart_path().is_some_and(|p| p.exists())
}

#[cfg(target_os = "windows")]
fn autostart_enabled() -> bool {
    std::process::Command::new("reg")
        .args(["query", WINDOWS_RUN_KEY, "/v", WINDOWS_RUN_VALUE])
        .output()
        .is_ok_and(|out| out.status.success())
}

#[cfg(not(any(target_os = "linux", target_os = "macos", target_os = "windows")))]
fn autostart_enabled() -> bool {
    false
}

// ─── Commands ─────────────────────────────────────────────────────────────────

#[tauri::command]
pub fn set_autostart(enabled: bool) -> Result<(), String> {
    if enabled {
        enable_autostart()
    } else {
        disable_autostart()
    }
}

#[tauri::command]
pub fn get_autostart() -> bool {
    autostart_enabled()
}

#[tauri::command]
pub fn set_minimize_to_tray(state: State<'_, WindowPrefs>, enabled: bool) {
    state.minimize_to_tray.store(enabled, Ordering::Relaxed);
}

#[tauri::command]
pub fn set_tray_visible<R: Runtime>(app: AppHandle<R>, visible: bool) -> Result<(), String> {
    if let Some(tray) = app.tray_by_id("main") {
        tray.set_visible(visible).map_err(|e| e.to_string())?;
    }
    Ok(())
}
