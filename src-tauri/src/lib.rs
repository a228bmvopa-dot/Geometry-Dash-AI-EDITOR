use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::collections::HashMap;
use std::fs;
use std::io::Write;
use std::net::Ipv4Addr;
use std::path::{Component, Path, PathBuf};
use std::process::{Command, Stdio};
use std::sync::Mutex;
use std::time::{Duration, Instant, SystemTime, UNIX_EPOCH};
use sysinfo::{get_current_pid, System};
use tauri::menu::{Menu, MenuItem};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::webview::{NewWindowResponse, PageLoadEvent};
use tauri::{
    AppHandle, Emitter, Manager, PhysicalPosition, WebviewUrl, WebviewWindowBuilder, WindowEvent,
};
use url::Url;

#[cfg(target_os = "windows")]
use std::os::windows::process::CommandExt;

#[cfg(target_os = "windows")]
const CREATE_NO_WINDOW: u32 = 0x0800_0000;

fn apply_no_window(cmd: &mut Command) {
    #[cfg(target_os = "windows")]
    {
        cmd.creation_flags(CREATE_NO_WINDOW);
    }
    #[cfg(not(target_os = "windows"))]
    {
        let _ = cmd;
    }
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct WidgetOpenState {
    lesson: bool,
    tasks: bool,
}

#[derive(Debug, Clone, Copy, Serialize, Deserialize)]
struct SavedPosition {
    x: i32,
    y: i32,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct WidgetBoundsMap {
    lesson: Option<SavedPosition>,
    tasks: Option<SavedPosition>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct DesktopSettings {
    launch_at_login: bool,
    start_in_background: bool,
    close_to_tray: bool,
    deep_seek_always_on_top: bool,
    main_always_on_top: bool,
    widgets_always_on_top: bool,
    #[serde(default)]
    widgets_open: WidgetOpenState,
    #[serde(default)]
    widget_bounds: WidgetBoundsMap,
    #[serde(default)]
    pc_folder: String,
    #[serde(default)]
    google_email: String,
}

impl Default for DesktopSettings {
    fn default() -> Self {
        Self {
            launch_at_login: false,
            start_in_background: false,
            close_to_tray: false,
            deep_seek_always_on_top: false,
            main_always_on_top: false,
            widgets_always_on_top: true,
            widgets_open: WidgetOpenState::default(),
            widget_bounds: WidgetBoundsMap::default(),
            pc_folder: String::new(),
            google_email: String::new(),
        }
    }
}

#[derive(Debug, Default, Deserialize)]
#[serde(rename_all = "camelCase")]
struct DesktopSettingsPatch {
    launch_at_login: Option<bool>,
    start_in_background: Option<bool>,
    close_to_tray: Option<bool>,
    deep_seek_always_on_top: Option<bool>,
    main_always_on_top: Option<bool>,
    widgets_always_on_top: Option<bool>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct DesktopWidgetState {
    lesson_open: bool,
    tasks_open: bool,
    widgets_always_on_top: bool,
    deep_seek_always_on_top: bool,
    deep_seek_open: bool,
}

struct AppState {
    started_at: Instant,
    settings: Mutex<DesktopSettings>,
    widget_data: Mutex<Option<Value>>,
    settings_path: PathBuf,
    ai_data_dir: PathBuf,
    desktop_log_path: PathBuf,
}

fn append_desktop_log(path: &Path, message: &str) {
    if let Some(parent) = path.parent() {
        let _ = fs::create_dir_all(parent);
    }
    let clean_msg: String = message.replace(['\r', '\n'], " ").chars().take(400).collect();
    let line = format!("[{}] {}\n", now_epoch_secs(), clean_msg);
    let mut existing = fs::read_to_string(path).unwrap_or_default();
    existing.push_str(&line);
    // Cap log file around 48 KB so it stays light and fast to copy.
    if existing.len() > 48_000 {
        let mut cut = existing.len() - 40_000;
        while cut < existing.len() && !existing.is_char_boundary(cut) {
            cut += 1;
        }
        if let Some(nl) = existing[cut..].find('\n') {
            cut += nl + 1;
        }
        existing = existing[cut..].to_string();
    }
    let _ = fs::write(path, existing);
}

fn shutdown_app_cleanly(app: &AppHandle) {
    if let Some(state) = app.try_state::<AppState>() {
        append_desktop_log(&state.desktop_log_path, "shutdown_app_cleanly start");
    }
    // Destroy all secondary WebView2 windows first so no orphaned AI/widget window hangs on exit.
    for (label, win) in app.webview_windows() {
        if label != "main" {
            let _ = win.destroy();
        }
    }
    if let Some(main) = app.get_webview_window("main") {
        let _ = main.destroy();
    }
    app.exit(0);
}

const AI_PROVIDERS: [(&str, &str, &str, &[&str]); 4] = [
    (
        "deepseek",
        "DeepSeek — Нейросети",
        "https://chat.deepseek.com/",
        &["chat.deepseek.com"],
    ),
    (
        "gemini",
        "Gemini — Нейросети",
        "https://gemini.google.com/",
        &["gemini.google.com"],
    ),
    (
        "claude",
        "Claude — Нейросети",
        "https://claude.ai/",
        &["claude.ai"],
    ),
    (
        "chatgpt",
        "ChatGPT — Нейросети",
        "https://chatgpt.com/",
        &["chatgpt.com", "chat.openai.com"],
    ),
];

const ALLOWED_NAV_TABS: [&str; 6] = [
    "today",
    "todayTasks",
    "schedule",
    "lectures",
    "homework",
    "settings",
];

fn now_epoch_secs() -> String {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_secs().to_string())
        .unwrap_or_else(|_| "0".to_string())
}

fn load_settings(path: &Path) -> DesktopSettings {
    fs::read_to_string(path)
        .ok()
        .and_then(|s| serde_json::from_str::<DesktopSettings>(&s).ok())
        .unwrap_or_default()
}

fn save_settings(path: &Path, settings: &DesktopSettings) {
    if let Some(parent) = path.parent() {
        let _ = fs::create_dir_all(parent);
    }
    if let Ok(json_str) = serde_json::to_string_pretty(settings) {
        let _ = fs::write(path, json_str);
    }
}

fn apply_launch_at_login(enabled: bool, start_in_background: bool) {
    #[cfg(target_os = "windows")]
    {
        const RUN_KEY: &str = r"HKCU\Software\Microsoft\Windows\CurrentVersion\Run";
        const VALUE_NAME: &str = "DnevnikDZ";
        if enabled {
            if let Ok(exe_path) = std::env::current_exe() {
                let cmd_val = if start_in_background {
                    format!("\"{}\" --hidden", exe_path.to_string_lossy())
                } else {
                    format!("\"{}\"", exe_path.to_string_lossy())
                };
                let mut cmd = Command::new("reg");
                cmd.args([
                    "add",
                    RUN_KEY,
                    "/v",
                    VALUE_NAME,
                    "/t",
                    "REG_SZ",
                    "/d",
                    &cmd_val,
                    "/f",
                ]);
                apply_no_window(&mut cmd);
                let _ = cmd.status();
            }
        } else {
            let mut cmd = Command::new("reg");
            cmd.args(["delete", RUN_KEY, "/v", VALUE_NAME, "/f"]);
            apply_no_window(&mut cmd);
            let _ = cmd.status();
        }
    }
    #[cfg(not(target_os = "windows"))]
    {
        let _ = (enabled, start_in_background);
    }
}

fn copy_text_to_clipboard(text: &str, max_chars: usize) -> bool {
    if text.trim().is_empty() {
        return false;
    }
    let clipped: String = text.chars().take(max_chars).collect();
    #[cfg(target_os = "windows")]
    {
        let mut cmd = Command::new("powershell");
        cmd.args([
            "-NoProfile",
            "-NonInteractive",
            "-Command",
            "[Console]::InputEncoding = [System.Text.Encoding]::UTF8; Set-Clipboard -Value ([Console]::In.ReadToEnd())",
        ])
        .stdin(Stdio::piped())
        .stdout(Stdio::null())
        .stderr(Stdio::null());
        apply_no_window(&mut cmd);

        if let Ok(mut child) = cmd.spawn() {
            if let Some(mut stdin) = child.stdin.take() {
                let _ = stdin.write_all(clipped.as_bytes());
            }
            return child.wait().map(|s| s.success()).unwrap_or(false);
        }
        return false;
    }
    #[cfg(not(target_os = "windows"))]
    {
        let _ = clipped;
        false
    }
}

fn detect_windows_gpus() -> Vec<String> {
    #[cfg(target_os = "windows")]
    {
        let mut cmd = Command::new("powershell");
        cmd.args([
            "-NoProfile",
            "-NonInteractive",
            "-Command",
            "Get-CimInstance Win32_VideoController | ForEach-Object { $_.Name }",
        ])
        .stdout(Stdio::piped())
        .stderr(Stdio::null());
        apply_no_window(&mut cmd);

        if let Ok(output) = cmd.output() {
            if output.status.success() {
                let stdout = String::from_utf8_lossy(&output.stdout);
                return stdout
                    .lines()
                    .map(|l| l.trim().to_string())
                    .filter(|l| !l.is_empty())
                    .take(4)
                    .collect();
            }
        }
    }
    Vec::new()
}

fn ai_window_label(provider: &str) -> String {
    format!("ai-{}", provider)
}

fn find_provider(
    provider: &str,
) -> Option<(&'static str, &'static str, &'static str, &'static [&'static str])> {
    AI_PROVIDERS
        .iter()
        .copied()
        .find(|(id, _, _, _)| *id == provider)
}

fn is_allowed_host(host: &str, allowed: &[&str]) -> bool {
    let h = host.to_lowercase();
    allowed.iter().any(|domain| h == *domain)
}

fn sanitize_ai_target_url(provider: &str, raw_url: Option<&str>) -> Option<String> {
    let raw = raw_url?.trim();
    if raw.is_empty() {
        return None;
    }
    let (_, _, _, allowed_hosts) = find_provider(provider)?;
    let parsed = Url::parse(raw).ok()?;
    if parsed.scheme() != "https" || !parsed.username().is_empty() || parsed.password().is_some() {
        return None;
    }
    let host = parsed.host_str()?;
    if !is_allowed_host(host, allowed_hosts) {
        return None;
    }
    Some(parsed.to_string())
}

fn is_auth_allowed_host(host: &str) -> bool {
    let h = host.to_lowercase();
    const DOMAINS: [&str; 23] = [
        "deepseek.com",
        "google.com",
        "google.ru",
        "gstatic.com",
        "googleusercontent.com",
        "googleapis.com",
        "ggpht.com",
        "youtube.com",
        "claude.ai",
        "anthropic.com",
        "chatgpt.com",
        "openai.com",
        "oaistatic.com",
        "oaiusercontent.com",
        "auth0.com",
        "apple.com",
        "live.com",
        "msauth.net",
        "msftauth.net",
        "cloudflare.com",
        "hcaptcha.com",
        "recaptcha.net",
        "arkoselabs.com",
    ];
    if h == "microsoftonline.com"
        || h.ends_with(".microsoftonline.com")
        || h == "funcaptcha.com"
        || h.ends_with(".funcaptcha.com")
    {
        return true;
    }
    DOMAINS
        .iter()
        .any(|d| h == *d || h.ends_with(&format!(".{}", d)))
}

fn is_allowed_ai_navigation(url: &Url) -> bool {
    match url.scheme() {
        // WebView2 emits internal about:blank/data/blob navigations during startup and SPA flows.
        "about" | "data" | "blob" => true,
        "https" => url
            .host_str()
            .map(is_auth_allowed_host)
            .unwrap_or(false),
        _ => false,
    }
}

fn is_specific_ai_chat_url(provider: &str, parsed: &Url) -> bool {
    if parsed.scheme() != "https" || !parsed.username().is_empty() || parsed.password().is_some() {
        return false;
    }
    let Some(host) = parsed.host_str() else {
        return false;
    };
    let Some((_, _, _, allowed)) = find_provider(provider) else {
        return false;
    };
    if !is_allowed_host(host, allowed) {
        return false;
    }
    let p = parsed.path().to_lowercase();
    for blocked in [
        "/sign_in",
        "/sign_up",
        "/login",
        "/logout",
        "/auth",
        "/accounts",
        "/settings",
        "/privacy",
        "/terms",
    ] {
        if p.contains(blocked) {
            return false;
        }
    }
    match provider {
        "deepseek" => p.starts_with("/a/chat/s/") && p.len() > "/a/chat/s/".len(),
        "gemini" => {
            (p.contains("/app/") || p.contains("/share/"))
                && !p.ends_with("/app/")
                && !p.ends_with("/share/")
        }
        "claude" => p.starts_with("/chat/") && p.len() > "/chat/".len(),
        "chatgpt" => p.contains("/c/") && !p.ends_with("/c/"),
        _ => false,
    }
}

fn open_url_in_system_browser(raw: &str, https_only: bool) -> Result<(), String> {
    let parsed = Url::parse(raw.trim()).map_err(|_| "Некорректный URL".to_string())?;
    let scheme = parsed.scheme();
    if !parsed.username().is_empty() || parsed.password().is_some() {
        return Err("Ссылки с учетными данными запрещены".to_string());
    }
    let allowed = if https_only {
        scheme == "https"
    } else {
        scheme == "http" || scheme == "https"
    };
    if !allowed {
        return Err("Неподдерживаемый протокол ссылки".to_string());
    }
    let url_str = parsed.as_str();
    #[cfg(target_os = "windows")]
    {
        let mut cmd = Command::new("rundll32");
        cmd.args(["url.dll,FileProtocolHandler", url_str]);
        apply_no_window(&mut cmd);
        cmd.spawn().map_err(|e| e.to_string())?;
        return Ok(());
    }
    #[cfg(not(target_os = "windows"))]
    {
        Command::new("xdg-open")
            .arg(url_str)
            .spawn()
            .map_err(|e| e.to_string())?;
        Ok(())
    }
}

fn widget_state_snapshot(
    app: &AppHandle,
    state: &AppState,
    exclude_label: Option<&str>,
) -> DesktopWidgetState {
    let settings = state.settings.lock().unwrap_or_else(|e| e.into_inner());
    let is_win_visible = |label: &str| -> bool {
        if exclude_label == Some(label) {
            return false;
        }
        app.get_webview_window(label)
            .and_then(|w| w.is_visible().ok())
            .unwrap_or(false)
    };
    DesktopWidgetState {
        lesson_open: is_win_visible("widget-lesson"),
        tasks_open: is_win_visible("widget-tasks"),
        widgets_always_on_top: settings.widgets_always_on_top,
        deep_seek_always_on_top: settings.deep_seek_always_on_top,
        deep_seek_open: is_win_visible(&ai_window_label("deepseek")),
    }
}

fn emit_widget_state(app: &AppHandle, state: &AppState, exclude_label: Option<&str>) {
    let snap = widget_state_snapshot(app, state, exclude_label);
    let _ = app.emit("dnevnik:desktop-widget-state", &snap);
}

fn emit_deepseek_status(app: &AppHandle, force_closed: bool) {
    let open = if force_closed {
        false
    } else {
        app.get_webview_window(&ai_window_label("deepseek"))
            .and_then(|w| w.is_visible().ok())
            .unwrap_or(false)
    };
    let _ = app.emit(
        "dnevnik:deepseek-status-changed",
        json!({
            "available": true,
            "embeddedSupported": false,
            "signedIn": false,
            "windowOpen": open,
            "embeddedOpen": false
        }),
    );
}

fn resolve_safe_path(
    root: &str,
    rel_path: &str,
    must_exist: bool,
) -> Result<(PathBuf, PathBuf), String> {
    if root.trim().is_empty() {
        return Err("Папка ПК не выбрана.".to_string());
    }
    let root_canon =
        fs::canonicalize(root).map_err(|_| "Выбранная папка недоступна.".to_string())?;
    let trimmed = rel_path.trim().replace('\\', "/");
    let rel = Path::new(trimmed.trim_start_matches('/'));
    for comp in rel.components() {
        match comp {
            Component::ParentDir | Component::RootDir | Component::Prefix(_) => {
                return Err("Выход за пределы выбранной папки запрещён.".to_string());
            }
            _ => {}
        }
    }
    let candidate = if trimmed.is_empty() || trimmed == "." {
        root_canon.clone()
    } else {
        root_canon.join(rel)
    };
    if must_exist {
        let canon = fs::canonicalize(&candidate).map_err(|_| "Путь не найден.".to_string())?;
        if !canon.starts_with(&root_canon) {
            return Err("Выход за пределы выбранной папки запрещён.".to_string());
        }
        Ok((root_canon, canon))
    } else {
        let parent = candidate
            .parent()
            .ok_or_else(|| "Некорректный путь файла.".to_string())?;
        fs::create_dir_all(parent).map_err(|e| e.to_string())?;
        let parent_canon = fs::canonicalize(parent).map_err(|e| e.to_string())?;
        if !parent_canon.starts_with(&root_canon) {
            return Err("Выход за пределы выбранной папки запрещён.".to_string());
        }
        let file_name = candidate
            .file_name()
            .ok_or_else(|| "Некорректное имя файла.".to_string())?;
        Ok((root_canon, parent_canon.join(file_name)))
    }
}

fn is_allowed_local_host_url(raw_url: &str) -> Option<String> {
    let trimmed = raw_url.trim();
    if trimmed.is_empty() {
        return None;
    }
    let parsed = Url::parse(trimmed).ok()?;
    if parsed.scheme() != "http" && parsed.scheme() != "https" {
        return None;
    }
    if !parsed.username().is_empty() || parsed.password().is_some() {
        return None;
    }
    let host = parsed.host_str()?.to_lowercase();
    let allowed = if host == "localhost"
        || host == "::1"
        || host == "[::1]"
        || host.ends_with(".local")
    {
        true
    } else if let Ok(ip) = host.parse::<Ipv4Addr>() {
        let [a, b, _, _] = ip.octets();
        a == 127 || a == 10 || (a == 192 && b == 168) || (a == 172 && (16..=31).contains(&b))
    } else {
        false
    };
    if !allowed {
        return None;
    }
    let origin = parsed.origin().ascii_serialization();
    if origin == "null" {
        return None;
    }
    let path = parsed.path().trim_end_matches('/');
    Some(format!("{}{}", origin, path))
}

fn validate_local_ai_url(base_url: &str, suffix: &str) -> Result<String, String> {
    let safe_base = is_allowed_local_host_url(base_url).ok_or_else(|| {
        "Разрешены только локальные адреса (localhost / 127.0.0.1 / локальная сеть).".to_string()
    })?;
    let full = format!("{}{}", safe_base, suffix);
    let parsed =
        Url::parse(&full).map_err(|_| "Некорректный адрес локального сервера.".to_string())?;
    Ok(parsed.to_string())
}

fn open_or_show_widget_window(
    app: &AppHandle,
    state: &AppState,
    widget_type: &str,
    focus: bool,
) -> bool {
    let (label, url_path, title, w, h) = match widget_type {
        "lesson" => (
            "widget-lesson",
            "index.html?widget=lesson",
            "Текущая пара",
            340.0,
            165.0,
        ),
        "tasks" => (
            "widget-tasks",
            "index.html?widget=tasks",
            "Ближайшие задачи",
            340.0,
            260.0,
        ),
        _ => return false,
    };

    if let Some(win) = app.get_webview_window(label) {
        let _ = win.show();
        if focus {
            let _ = win.set_focus();
        }
        return true;
    }

    let (always_on_top, saved_pos) = {
        let s = state.settings.lock().unwrap_or_else(|e| e.into_inner());
        let pos = if widget_type == "lesson" {
            s.widget_bounds.lesson
        } else {
            s.widget_bounds.tasks
        };
        (s.widgets_always_on_top, pos)
    };

    let mut builder = WebviewWindowBuilder::new(app, label, WebviewUrl::App(url_path.into()))
        .title(title)
        .inner_size(w, h)
        .decorations(false)
        .always_on_top(always_on_top)
        .skip_taskbar(true);

    if let Some(pos) = saved_pos {
        builder = builder.position(pos.x as f64, pos.y as f64);
    }

    match builder.build() {
        Ok(win) => {
            if let Some(pos) = saved_pos {
                let _ = win.set_position(PhysicalPosition::new(pos.x, pos.y));
            }
            true
        }
        Err(_) => false,
    }
}

fn walk_local_ai_dir(
    dir: &Path,
    rel_prefix: &str,
    depth: u32,
    file_names: &mut Vec<String>,
    context_files: &mut Vec<Value>,
) {
    const SKIP_DIRS: [&str; 6] = [
        "node_modules",
        ".git",
        "__pycache__",
        ".venv",
        "venv",
        "dist",
    ];
    if depth > 2 || file_names.len() >= 200 {
        return;
    }
    let Ok(entries) = fs::read_dir(dir) else {
        return;
    };
    for entry in entries.flatten() {
        if file_names.len() >= 200 {
            break;
        }
        let name = entry.file_name().to_string_lossy().to_string();
        if SKIP_DIRS.contains(&name.as_str()) {
            continue;
        }
        let rel = if rel_prefix.is_empty() {
            name.clone()
        } else {
            format!("{}/{}", rel_prefix, name)
        };
        let path = entry.path();
        if path.is_dir() {
            walk_local_ai_dir(&path, &rel, depth + 1, file_names, context_files);
        } else if path.is_file() {
            file_names.push(rel.clone());
            let lower = name.to_lowercase();
            let is_readable_text = lower == "modelfile"
                || lower.starts_with("modelfile.")
                || lower == "config.json"
                || lower == "requirements.txt"
                || lower.ends_with(".md")
                || lower.ends_with(".txt")
                || lower.ends_with(".prompt")
                || lower.ends_with(".system");
            if is_readable_text && context_files.len() < 8 {
                if let Ok(meta) = entry.metadata() {
                    if meta.len() <= 256 * 1024 {
                        if let Ok(content) = fs::read_to_string(&path) {
                            let excerpt: String = content.chars().take(8000).collect();
                            context_files.push(json!({
                                "name": rel,
                                "size": meta.len(),
                                "excerpt": excerpt
                            }));
                        }
                    }
                }
            }
        }
    }
}

#[tauri::command]
fn get_desktop_settings(state: tauri::State<'_, AppState>) -> DesktopSettings {
    state
        .settings
        .lock()
        .unwrap_or_else(|e| e.into_inner())
        .clone()
}

#[tauri::command]
fn update_desktop_settings(
    app: AppHandle,
    state: tauri::State<'_, AppState>,
    patch: DesktopSettingsPatch,
) -> DesktopSettings {
    let (updated, login_changed, ds_top_patch, main_top_patch, widgets_top_patch) = {
        let mut settings = state.settings.lock().unwrap_or_else(|e| e.into_inner());
        let mut login_changed = false;
        if let Some(v) = patch.launch_at_login {
            settings.launch_at_login = v;
            login_changed = true;
        }
        if let Some(v) = patch.start_in_background {
            settings.start_in_background = v;
            if settings.launch_at_login {
                login_changed = true;
            }
        }
        if let Some(v) = patch.close_to_tray {
            settings.close_to_tray = v;
        }
        if let Some(v) = patch.deep_seek_always_on_top {
            settings.deep_seek_always_on_top = v;
        }
        if let Some(v) = patch.main_always_on_top {
            settings.main_always_on_top = v;
        }
        if let Some(v) = patch.widgets_always_on_top {
            settings.widgets_always_on_top = v;
        }
        save_settings(&state.settings_path, &settings);
        (
            settings.clone(),
            login_changed,
            patch.deep_seek_always_on_top,
            patch.main_always_on_top,
            patch.widgets_always_on_top,
        )
    };
    // Perform registry and Win32 window calls outside the settings Mutex to avoid re-entrant deadlocks.
    if login_changed {
        apply_launch_at_login(updated.launch_at_login, updated.start_in_background);
    }
    if let Some(v) = ds_top_patch {
        if let Some(ds) = app.get_webview_window(&ai_window_label("deepseek")) {
            let _ = ds.set_always_on_top(v);
        }
    }
    if let Some(v) = main_top_patch {
        if let Some(main) = app.get_webview_window("main") {
            let _ = main.set_always_on_top(v);
        }
    }
    if let Some(v) = widgets_top_patch {
        for label in ["widget-lesson", "widget-tasks"] {
            if let Some(w) = app.get_webview_window(label) {
                let _ = w.set_always_on_top(v);
            }
        }
    }
    emit_widget_state(&app, &state, None);
    updated
}

#[tauri::command]
fn get_diagnostics(state: tauri::State<'_, AppState>) -> Value {
    let mut sys = System::new_all();
    sys.refresh_memory();
    let total_mb = sys.total_memory() / (1024 * 1024);
    let free_mb = sys.available_memory() / (1024 * 1024);
    let used_mb = total_mb.saturating_sub(free_mb);
    let used_pct = if total_mb > 0 {
        ((used_mb as f64 / total_mb as f64) * 100.0).round() as u64
    } else {
        0
    };
    let rss_mb = get_current_pid()
        .ok()
        .and_then(|pid| {
            sys.refresh_processes(sysinfo::ProcessesToUpdate::Some(&[pid]), true);
            sys.process(pid).map(|p| p.memory() / (1024 * 1024))
        })
        .unwrap_or(0);

    json!({
        "appVersion": env!("CARGO_PKG_VERSION"),
        "electronVersion": "Tauri v2 (WebView2)",
        "chromeVersion": "WebView2",
        "nodeVersion": "Rust",
        "platform": std::env::consts::OS,
        "arch": std::env::consts::ARCH,
        "uptimeSec": state.started_at.elapsed().as_secs(),
        "processMemory": {
            "rssMB": rss_mb,
            "heapUsedMB": rss_mb,
            "heapTotalMB": rss_mb,
            "externalMB": 0
        },
        "systemMemory": {
            "totalMB": total_mb,
            "freeMB": free_mb,
            "usedPercent": used_pct
        }
    })
}

#[tauri::command]
async fn quit_app(app: AppHandle) -> Result<(), String> {
    shutdown_app_cleanly(&app);
    Ok(())
}

#[tauri::command]
fn get_desktop_log(state: tauri::State<'_, AppState>) -> Value {
    let path_str = state.desktop_log_path.to_string_lossy().to_string();
    match fs::read_to_string(&state.desktop_log_path) {
        Ok(content) => json!({ "ok": true, "log": content, "path": path_str }),
        Err(_) => json!({ "ok": true, "log": "", "path": path_str }),
    }
}

#[tauri::command]
async fn save_text_file(filename: String, content: String) -> Result<Value, String> {
    let safe_name: String = filename
        .chars()
        .filter(|c| c.is_ascii_alphanumeric() || matches!(c, '.' | '-' | '_'))
        .take(120)
        .collect();
    let default_name = if safe_name.is_empty() {
        "dnevnik-dz-logs.txt".to_string()
    } else {
        safe_name
    };
    let Some(target) = rfd::FileDialog::new()
        .set_title("Сохранить логи сессии Дневник ДЗ")
        .set_file_name(&default_name)
        .add_filter("Текстовый файл", &["txt"])
        .save_file()
    else {
        return Ok(json!({ "ok": false, "canceled": true }));
    };
    match fs::write(&target, content) {
        Ok(()) => Ok(json!({
            "ok": true,
            "path": target.to_string_lossy().to_string()
        })),
        Err(err) => Ok(json!({ "ok": false, "error": err.to_string() })),
    }
}

#[tauri::command]
fn set_main_always_on_top(
    app: AppHandle,
    state: tauri::State<'_, AppState>,
    enabled: bool,
) -> Value {
    {
        let mut settings = state.settings.lock().unwrap_or_else(|e| e.into_inner());
        settings.main_always_on_top = enabled;
        save_settings(&state.settings_path, &settings);
    }
    if let Some(main) = app.get_webview_window("main") {
        let _ = main.set_always_on_top(enabled);
    }
    json!({ "ok": true, "alwaysOnTop": enabled })
}

#[tauri::command]
fn get_main_always_on_top(app: AppHandle, state: tauri::State<'_, AppState>) -> Value {
    let always_on_top = app
        .get_webview_window("main")
        .and_then(|w| w.is_always_on_top().ok())
        .unwrap_or_else(|| {
            state
                .settings
                .lock()
                .unwrap_or_else(|e| e.into_inner())
                .main_always_on_top
        });
    json!({ "alwaysOnTop": always_on_top })
}

#[tauri::command]
fn open_external_url(url: String) -> Value {
    match open_url_in_system_browser(&url, true) {
        Ok(()) => json!({ "ok": true }),
        Err(_) => json!({ "ok": false }),
    }
}

fn open_ai_window_impl(
    app: &AppHandle,
    state: &AppState,
    provider: &str,
    target_url: Option<&str>,
) -> Value {
    let Some((id, title, default_url, _)) = find_provider(provider) else {
        return json!({ "ok": false, "error": "Неизвестная нейросеть." });
    };
    let safe_target = sanitize_ai_target_url(id, target_url);
    let final_url_str = safe_target
        .clone()
        .unwrap_or_else(|| default_url.to_string());

    let Ok(parsed_url) = Url::parse(&final_url_str) else {
        return json!({ "ok": false, "error": "Некорректный URL нейросети." });
    };

    let label = ai_window_label(id);
    if let Some(win) = app.get_webview_window(&label) {
        let _ = win.unminimize();
        let _ = win.show();
        let _ = win.set_focus();
        if safe_target.is_some() {
            let _ = win.navigate(parsed_url);
        }
        emit_widget_state(app, state, None);
        if id == "deepseek" {
            emit_deepseek_status(app, false);
        }
        return json!({ "ok": true });
    }

    let always_on_top = {
        let s = state.settings.lock().unwrap_or_else(|e| e.into_inner());
        id == "deepseek" && s.deep_seek_always_on_top
    };
    let data_dir = state.ai_data_dir.clone();
    let _ = fs::create_dir_all(&data_dir);
    let provider_for_load = id.to_string();
    let app_for_load = app.clone();

    let log_path_for_nav = state.desktop_log_path.clone();
    let log_path_for_popup = state.desktop_log_path.clone();
    let built = WebviewWindowBuilder::new(app, &label, WebviewUrl::External(parsed_url))
        .title(title)
        .inner_size(1040.0, 760.0)
        .min_inner_size(480.0, 520.0)
        .always_on_top(always_on_top)
        .data_directory(data_dir)
        .on_navigation(move |url| {
            if is_allowed_ai_navigation(url) {
                return true;
            }
            let host_info = url
                .host_str()
                .map(|h| format!("{}://{}", url.scheme(), h))
                .unwrap_or_else(|| url.scheme().to_string());
            append_desktop_log(
                &log_path_for_nav,
                &format!("ai-nav external: {}", host_info),
            );
            if url.scheme() == "http" || url.scheme() == "https" {
                let _ = open_url_in_system_browser(url.as_str(), false);
            }
            false
        })
        // Keep Google/OAuth popups inside the shared WebView2 session so login works on the first click.
        .on_new_window(move |url, _features| {
            let host_info = url
                .host_str()
                .map(|h| format!("{}://{}", url.scheme(), h))
                .unwrap_or_else(|| url.scheme().to_string());
            if is_allowed_ai_navigation(&url) {
                append_desktop_log(
                    &log_path_for_popup,
                    &format!("ai-popup allow: {}", host_info),
                );
                return NewWindowResponse::Allow;
            }
            append_desktop_log(
                &log_path_for_popup,
                &format!("ai-popup external: {}", host_info),
            );
            if url.scheme() == "http" || url.scheme() == "https" {
                let _ = open_url_in_system_browser(url.as_str(), false);
            }
            NewWindowResponse::Deny
        })
        .on_page_load(move |window, payload| {
            if matches!(payload.event(), PageLoadEvent::Finished) {
                let url = payload.url();
                if is_specific_ai_chat_url(&provider_for_load, url) {
                    let title = window.title().unwrap_or_default();
                    let _ = app_for_load.emit(
                        "dnevnik:ai-chat-visited",
                        json!({
                            "providerId": provider_for_load,
                            "url": url.as_str(),
                            "title": title,
                            "updatedAt": now_epoch_secs()
                        }),
                    );
                }
            }
        })
        .center()
        .build();

    match built {
        Ok(win) => {
            append_desktop_log(&state.desktop_log_path, &format!("ai-open ok: {}", label));
            let _ = win.show();
            let _ = win.set_focus();
            emit_widget_state(app, state, None);
            if id == "deepseek" {
                emit_deepseek_status(app, false);
            }
            json!({ "ok": true })
        }
        Err(err) => {
            let msg = err.to_string();
            append_desktop_log(
                &state.desktop_log_path,
                &format!("ai-open err ({}): {}", label, msg),
            );
            eprintln!("[Dnevnik DZ] Failed to open AI window ({}): {}", label, msg);
            let _ = app.emit(
                "dnevnik:ai-window-error",
                json!({ "provider": id, "error": msg }),
            );
            json!({ "ok": false, "error": msg })
        }
    }
}

// Must be async on Windows so WebviewWindowBuilder::build() never deadlocks WebView2's UI thread.
#[tauri::command]
async fn open_ai_window(
    app: AppHandle,
    state: tauri::State<'_, AppState>,
    provider: String,
    target_url: Option<String>,
) -> Result<Value, String> {
    Ok(open_ai_window_impl(&app, &state, &provider, target_url.as_deref()))
}

#[tauri::command]
async fn hide_ai_window(
    app: AppHandle,
    state: tauri::State<'_, AppState>,
    provider: String,
) -> Result<Value, String> {
    if find_provider(&provider).is_none() {
        return Ok(json!({ "ok": false }));
    }
    let label = ai_window_label(&provider);
    if let Some(win) = app.get_webview_window(&label) {
        let _ = win.hide();
    }
    emit_widget_state(&app, &state, Some(&label));
    if provider == "deepseek" {
        emit_deepseek_status(&app, true);
    }
    Ok(json!({ "ok": true }))
}

#[tauri::command]
async fn toggle_ai_window(
    app: AppHandle,
    state: tauri::State<'_, AppState>,
    provider: String,
) -> Result<Value, String> {
    if find_provider(&provider).is_none() {
        return Ok(json!({ "ok": false, "visible": false }));
    }
    let label = ai_window_label(&provider);
    if let Some(win) = app.get_webview_window(&label) {
        let visible = win.is_visible().unwrap_or(false);
        if visible {
            let _ = win.hide();
            emit_widget_state(&app, &state, Some(&label));
            if provider == "deepseek" {
                emit_deepseek_status(&app, true);
            }
            return Ok(json!({ "ok": true, "visible": false }));
        }
        let _ = win.unminimize();
        let _ = win.show();
        let _ = win.set_focus();
        emit_widget_state(&app, &state, None);
        if provider == "deepseek" {
            emit_deepseek_status(&app, false);
        }
        return Ok(json!({ "ok": true, "visible": true }));
    }
    let res = open_ai_window_impl(&app, &state, &provider, None);
    let ok = res.get("ok").and_then(|v| v.as_bool()).unwrap_or(false);
    let err = res.get("error").and_then(|v| v.as_str()).unwrap_or("");
    if ok {
        Ok(json!({ "ok": true, "visible": true }))
    } else {
        Ok(json!({ "ok": false, "visible": false, "error": err }))
    }
}

#[tauri::command]
async fn close_ai_window(
    app: AppHandle,
    state: tauri::State<'_, AppState>,
    provider: String,
) -> Result<Value, String> {
    if find_provider(&provider).is_none() {
        return Ok(json!({ "ok": false }));
    }
    let label = ai_window_label(&provider);
    if let Some(win) = app.get_webview_window(&label) {
        let _ = win.close();
    }
    emit_widget_state(&app, &state, Some(&label));
    if provider == "deepseek" {
        emit_deepseek_status(&app, true);
    }
    Ok(json!({ "ok": true }))
}

#[tauri::command]
fn rename_ai_chat_in_provider(
    app: AppHandle,
    provider: String,
    url: String,
    title: String,
) -> Value {
    if find_provider(&provider).is_none() {
        return json!({ "ok": false, "reason": "Неизвестная нейросеть." });
    }
    let clean_title: String = title.trim().chars().take(100).collect();
    if clean_title.is_empty() {
        return json!({ "ok": false, "reason": "Пустое название." });
    }
    let Some(win) = app.get_webview_window(&ai_window_label(&provider)) else {
        return json!({
            "ok": false,
            "reason": "Окно нейросети закрыто — название обновлено в списке дневника."
        });
    };
    if let Some(target_safe) = sanitize_ai_target_url(&provider, Some(&url)) {
        let target_base = target_safe.split('?').next().unwrap_or(&target_safe);
        let current_url = win.url().map(|u| u.to_string()).unwrap_or_default();
        if !current_url.starts_with(target_base) {
            return json!({
                "ok": false,
                "reason": "Этот чат сейчас не открыт в окне нейросети — название обновлено в списке дневника."
            });
        }
    }
    let escaped = serde_json::to_string(&clean_title).unwrap_or_else(|_| "\"\"".to_string());
    let script = format!(
        "(function(nextTitle) {{ try {{ if (document && document.title) {{ document.title = nextTitle; }} const input = document.querySelector('input[type=\"text\"]:focus, input[aria-label*=\"name\" i], input[aria-label*=\"назван\" i]'); if (input) {{ const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set; setter.call(input, nextTitle); input.dispatchEvent(new Event('input', {{ bubbles: true }})); input.dispatchEvent(new KeyboardEvent('keydown', {{ key: 'Enter', bubbles: true }})); }} }} catch (e) {{}} }})({});",
        escaped
    );
    match win.eval(&script) {
        Ok(()) => json!({ "ok": true }),
        Err(_) => json!({
            "ok": false,
            "reason": "Не удалось обратиться к окну нейросети; название сохранено в дневнике."
        }),
    }
}

#[tauri::command]
fn get_deepseek_status(app: AppHandle) -> Value {
    let open = app
        .get_webview_window(&ai_window_label("deepseek"))
        .and_then(|w| w.is_visible().ok())
        .unwrap_or(false);
    json!({
        "available": true,
        "embeddedSupported": false,
        "signedIn": false,
        "windowOpen": open,
        "embeddedOpen": false
    })
}

#[tauri::command]
async fn deepseek_send(
    app: AppHandle,
    state: tauri::State<'_, AppState>,
    text: String,
) -> Result<Value, String> {
    let copied = copy_text_to_clipboard(&text, 100_000);
    let opened = open_ai_window_impl(&app, &state, "deepseek", None);
    let ok = opened.get("ok").and_then(|v| v.as_bool()).unwrap_or(false);
    Ok(json!({ "ok": ok, "copied": copied }))
}

#[tauri::command]
fn deepseek_logout(app: AppHandle, state: tauri::State<'_, AppState>) -> Value {
    let mut cleared_live = false;
    for (label, win) in app.webview_windows() {
        if label.starts_with("ai-") {
            let _ = win.clear_all_browsing_data();
            cleared_live = true;
            if label == "ai-deepseek" {
                if let Ok(url) = Url::parse("https://chat.deepseek.com/") {
                    let _ = win.navigate(url);
                }
            }
        }
    }
    if !cleared_live {
        let _ = fs::remove_dir_all(&state.ai_data_dir);
    }
    emit_deepseek_status(&app, false);
    json!({ "ok": true })
}

#[tauri::command]
async fn ai_send_context(
    app: AppHandle,
    state: tauri::State<'_, AppState>,
    provider: String,
    text: String,
) -> Result<Value, String> {
    if find_provider(&provider).is_none() {
        return Ok(json!({ "ok": false, "copied": false }));
    }
    let copied = copy_text_to_clipboard(&text, 100_000);
    let opened = open_ai_window_impl(&app, &state, &provider, None);
    let ok = opened.get("ok").and_then(|v| v.as_bool()).unwrap_or(false);
    Ok(json!({ "ok": ok, "copied": copied }))
}

#[tauri::command]
fn get_ai_statuses(app: AppHandle) -> Value {
    let mut map: HashMap<&str, Value> = HashMap::new();
    for (id, _, _, _) in AI_PROVIDERS {
        let open = app
            .get_webview_window(&ai_window_label(id))
            .and_then(|w| w.is_visible().ok())
            .unwrap_or(false);
        map.insert(
            id,
            json!({
                "signedIn": false,
                "accountLabel": "",
                "source": "none",
                "windowOpen": open,
                "updatedAt": now_epoch_secs()
            }),
        );
    }
    json!(map)
}

#[tauri::command]
async fn set_desktop_widget_open(
    app: AppHandle,
    state: tauri::State<'_, AppState>,
    widget_type: String,
    open: bool,
) -> Result<DesktopWidgetState, String> {
    if widget_type != "lesson" && widget_type != "tasks" {
        return Ok(widget_state_snapshot(&app, &state, None));
    }

    {
        let mut s = state.settings.lock().unwrap_or_else(|e| e.into_inner());
        if widget_type == "lesson" {
            s.widgets_open.lesson = open;
        } else {
            s.widgets_open.tasks = open;
        }
        save_settings(&state.settings_path, &s);
    }

    let label = if widget_type == "lesson" {
        "widget-lesson"
    } else {
        "widget-tasks"
    };

    if open {
        open_or_show_widget_window(&app, &state, &widget_type, true);
    } else if let Some(win) = app.get_webview_window(label) {
        let _ = win.hide();
    }

    let exclude = if open { None } else { Some(label) };
    let snap = widget_state_snapshot(&app, &state, exclude);
    let _ = app.emit("dnevnik:desktop-widget-state", &snap);
    Ok(snap)
}

#[tauri::command]
fn get_desktop_widget_state(
    app: AppHandle,
    state: tauri::State<'_, AppState>,
) -> DesktopWidgetState {
    widget_state_snapshot(&app, &state, None)
}

#[tauri::command]
fn set_widgets_always_on_top(
    app: AppHandle,
    state: tauri::State<'_, AppState>,
    enabled: bool,
) -> DesktopWidgetState {
    {
        let mut settings = state.settings.lock().unwrap_or_else(|e| e.into_inner());
        settings.widgets_always_on_top = enabled;
        save_settings(&state.settings_path, &settings);
    }
    for label in ["widget-lesson", "widget-tasks"] {
        if let Some(win) = app.get_webview_window(label) {
            let _ = win.set_always_on_top(enabled);
        }
    }
    let snap = widget_state_snapshot(&app, &state, None);
    let _ = app.emit("dnevnik:desktop-widget-state", &snap);
    snap
}

#[tauri::command]
fn reset_desktop_widget_positions(
    app: AppHandle,
    state: tauri::State<'_, AppState>,
) -> DesktopWidgetState {
    {
        let mut settings = state.settings.lock().unwrap_or_else(|e| e.into_inner());
        settings.widget_bounds = WidgetBoundsMap::default();
        save_settings(&state.settings_path, &settings);
    }
    for (idx, label) in ["widget-lesson", "widget-tasks"].iter().enumerate() {
        if let Some(win) = app.get_webview_window(label) {
            let _ = win.set_position(tauri::LogicalPosition::new(
                40.0,
                40.0 + (idx as f64) * 190.0,
            ));
        }
    }
    widget_state_snapshot(&app, &state, None)
}

#[tauri::command]
fn sync_desktop_widget_data(app: AppHandle, state: tauri::State<'_, AppState>, payload: Value) {
    {
        let mut data = state.widget_data.lock().unwrap_or_else(|e| e.into_inner());
        *data = Some(payload.clone());
    }
    let _ = app.emit("dnevnik:desktop-widget-data", &payload);
}

#[tauri::command]
fn get_desktop_widget_data(state: tauri::State<'_, AppState>) -> Option<Value> {
    state
        .widget_data
        .lock()
        .unwrap_or_else(|e| e.into_inner())
        .clone()
}

#[tauri::command]
fn focus_main_tab(app: AppHandle, tab: String) -> Value {
    if let Some(main) = app.get_webview_window("main") {
        let _ = main.unminimize();
        let _ = main.show();
        let _ = main.set_focus();
    }
    if ALLOWED_NAV_TABS.contains(&tab.as_str()) {
        let _ = app.emit("dnevnik:navigate-tab", tab);
    }
    json!({ "ok": true })
}

#[tauri::command]
fn get_google_status(state: tauri::State<'_, AppState>) -> Value {
    let settings = state.settings.lock().unwrap_or_else(|e| e.into_inner());
    let shared_active = state.ai_data_dir.exists();
    json!({
        "available": true,
        "signedIn": !settings.google_email.is_empty(),
        "email": settings.google_email,
        "sharedSessionActive": shared_active
    })
}

#[tauri::command]
async fn login_google(app: AppHandle, state: tauri::State<'_, AppState>) -> Result<Value, String> {
    let label = "ai-google";
    if let Some(win) = app.get_webview_window(label) {
        let _ = win.unminimize();
        let _ = win.show();
        let _ = win.set_focus();
        return Ok(json!({ "ok": true }));
    }
    let Ok(parsed_url) = Url::parse("https://accounts.google.com/ServiceLogin?hl=ru") else {
        return Ok(json!({ "ok": false, "error": "Некорректный URL входа Google." }));
    };
    let data_dir = state.ai_data_dir.clone();
    let _ = fs::create_dir_all(&data_dir);
    let log_path_for_nav = state.desktop_log_path.clone();
    let log_path_for_popup = state.desktop_log_path.clone();
    let built = WebviewWindowBuilder::new(&app, label, WebviewUrl::External(parsed_url))
        .title("Google — Вход в общую сессию")
        .inner_size(560.0, 680.0)
        .data_directory(data_dir)
        .on_navigation(move |url| {
            if is_allowed_ai_navigation(url) {
                return true;
            }
            let host_info = url
                .host_str()
                .map(|h| format!("{}://{}", url.scheme(), h))
                .unwrap_or_else(|| url.scheme().to_string());
            append_desktop_log(
                &log_path_for_nav,
                &format!("google-nav external: {}", host_info),
            );
            if url.scheme() == "http" || url.scheme() == "https" {
                let _ = open_url_in_system_browser(url.as_str(), false);
            }
            false
        })
        .on_new_window(move |url, _features| {
            let host_info = url
                .host_str()
                .map(|h| format!("{}://{}", url.scheme(), h))
                .unwrap_or_else(|| url.scheme().to_string());
            if is_allowed_ai_navigation(&url) {
                append_desktop_log(
                    &log_path_for_popup,
                    &format!("google-popup allow: {}", host_info),
                );
                return NewWindowResponse::Allow;
            }
            append_desktop_log(
                &log_path_for_popup,
                &format!("google-popup external: {}", host_info),
            );
            if url.scheme() == "http" || url.scheme() == "https" {
                let _ = open_url_in_system_browser(url.as_str(), false);
            }
            NewWindowResponse::Deny
        })
        .center()
        .build();
    match built {
        Ok(win) => {
            append_desktop_log(&state.desktop_log_path, "google-login ok");
            let _ = win.show();
            let _ = win.set_focus();
            Ok(json!({ "ok": true }))
        }
        Err(err) => {
            let msg = err.to_string();
            append_desktop_log(
                &state.desktop_log_path,
                &format!("google-login err: {}", msg),
            );
            eprintln!("[Dnevnik DZ] Failed to open Google login window: {}", msg);
            Ok(json!({ "ok": false, "error": msg }))
        }
    }
}

#[tauri::command]
fn set_google_account_email(
    app: AppHandle,
    state: tauri::State<'_, AppState>,
    email: String,
) -> Value {
    let cleaned: String = email.trim().chars().take(120).collect();
    {
        let mut settings = state.settings.lock().unwrap_or_else(|e| e.into_inner());
        settings.google_email = cleaned.clone();
        save_settings(&state.settings_path, &settings);
    }
    let payload = json!({
        "available": true,
        "signedIn": !cleaned.is_empty(),
        "email": cleaned,
        "sharedSessionActive": state.ai_data_dir.exists()
    });
    let _ = app.emit("dnevnik:google-status-changed", &payload);
    payload
}

#[tauri::command]
fn logout_google(app: AppHandle, state: tauri::State<'_, AppState>) -> Value {
    if let Some(win) = app.get_webview_window("ai-google") {
        let _ = win.clear_all_browsing_data();
        let _ = win.close();
    }
    set_google_account_email(app, state, String::new())
}

#[tauri::command]
fn pc_get_folder(state: tauri::State<'_, AppState>) -> Value {
    let settings = state.settings.lock().unwrap_or_else(|e| e.into_inner());
    json!({ "folder": settings.pc_folder })
}

#[tauri::command]
async fn pc_select_folder(state: tauri::State<'_, AppState>) -> Result<Value, String> {
    if let Some(folder) = rfd::FileDialog::new()
        .set_title("Выберите учебную папку для работы с нейросетями")
        .pick_folder()
    {
        let path_str = folder.to_string_lossy().to_string();
        let mut settings = state.settings.lock().unwrap_or_else(|e| e.into_inner());
        settings.pc_folder = path_str.clone();
        save_settings(&state.settings_path, &settings);
        return Ok(json!({ "ok": true, "folder": path_str }));
    }
    let current = state
        .settings
        .lock()
        .unwrap_or_else(|e| e.into_inner())
        .pc_folder
        .clone();
    Ok(json!({ "ok": false, "folder": current }))
}

#[tauri::command]
fn pc_clear_folder(state: tauri::State<'_, AppState>) -> Value {
    let mut settings = state.settings.lock().unwrap_or_else(|e| e.into_inner());
    settings.pc_folder.clear();
    save_settings(&state.settings_path, &settings);
    json!({ "ok": true, "folder": "" })
}

#[tauri::command]
fn pc_list_files(state: tauri::State<'_, AppState>, rel_path: Option<String>) -> Value {
    let root = state
        .settings
        .lock()
        .unwrap_or_else(|e| e.into_inner())
        .pc_folder
        .clone();
    let rel_str = rel_path.unwrap_or_default();
    let (_, target) = match resolve_safe_path(&root, &rel_str, true) {
        Ok(pair) => pair,
        Err(err) => return json!({ "ok": false, "error": err }),
    };
    let entries = match fs::read_dir(&target) {
        Ok(e) => e,
        Err(err) => return json!({ "ok": false, "error": err.to_string() }),
    };
    let mut items: Vec<Value> = Vec::new();
    for entry in entries.flatten().take(120) {
        let name = entry.file_name().to_string_lossy().to_string();
        let is_dir = entry.file_type().map(|t| t.is_dir()).unwrap_or(false);
        items.push(json!({ "name": name, "isDirectory": is_dir }));
    }
    let display_path = if rel_str.trim().is_empty() {
        ".".to_string()
    } else {
        rel_str
    };
    json!({
        "ok": true,
        "items": items,
        "path": display_path
    })
}

#[tauri::command]
fn pc_read_file(state: tauri::State<'_, AppState>, rel_path: String) -> Value {
    let root = state
        .settings
        .lock()
        .unwrap_or_else(|e| e.into_inner())
        .pc_folder
        .clone();
    let (root_canon, target) = match resolve_safe_path(&root, &rel_path, true) {
        Ok(pair) => pair,
        Err(err) => return json!({ "ok": false, "error": err }),
    };
    let Ok(meta) = fs::metadata(&target) else {
        return json!({ "ok": false, "error": "Не удалось прочитать файл." });
    };
    if !meta.is_file() || meta.len() > 256 * 1024 {
        return json!({
            "ok": false,
            "error": "Можно читать только текстовые файлы до 256 КБ."
        });
    }
    match fs::read_to_string(&target) {
        Ok(content) => {
            let clipped: String = content.chars().take(100_000).collect();
            let rel = target
                .strip_prefix(&root_canon)
                .map(|p| p.to_string_lossy().to_string())
                .unwrap_or(rel_path);
            json!({ "ok": true, "content": clipped, "relativePath": rel })
        }
        Err(_) => json!({ "ok": false, "error": "Не удалось прочитать файл." }),
    }
}

#[tauri::command]
fn pc_write_file(state: tauri::State<'_, AppState>, rel_path: String, content: String) -> Value {
    let root = state
        .settings
        .lock()
        .unwrap_or_else(|e| e.into_inner())
        .pc_folder
        .clone();
    let (root_canon, target) = match resolve_safe_path(&root, &rel_path, false) {
        Ok(pair) => pair,
        Err(err) => return json!({ "ok": false, "error": err }),
    };
    if target == root_canon {
        return json!({
            "ok": false,
            "error": "Укажите корректное имя файла внутри рабочей папки."
        });
    }
    let safe_content: String = content.chars().take(100_000).collect();
    match fs::write(&target, safe_content) {
        Ok(()) => {
            let rel = target
                .strip_prefix(&root_canon)
                .map(|p| p.to_string_lossy().to_string())
                .unwrap_or(rel_path);
            json!({ "ok": true, "relativePath": rel })
        }
        Err(_) => json!({ "ok": false, "error": "Не удалось записать файл." }),
    }
}

#[tauri::command]
fn pc_open_path(state: tauri::State<'_, AppState>, rel_path: String) -> Value {
    let root = state
        .settings
        .lock()
        .unwrap_or_else(|e| e.into_inner())
        .pc_folder
        .clone();
    let (_, target) = match resolve_safe_path(&root, &rel_path, true) {
        Ok(pair) => pair,
        Err(err) => return json!({ "ok": false, "error": err }),
    };
    #[cfg(target_os = "windows")]
    let res = {
        let mut cmd = Command::new("explorer");
        cmd.arg(&target);
        apply_no_window(&mut cmd);
        cmd.spawn()
    };
    #[cfg(not(target_os = "windows"))]
    let res = Command::new("xdg-open").arg(&target).spawn();
    match res {
        Ok(_) => json!({ "ok": true }),
        Err(err) => json!({ "ok": false, "error": err.to_string() }),
    }
}

#[tauri::command]
fn pc_copy_clipboard(text: String) -> Value {
    json!({ "ok": copy_text_to_clipboard(&text, 50_000) })
}

#[tauri::command]
fn local_ai_get_hardware_info() -> Value {
    let mut sys = System::new_all();
    sys.refresh_memory();
    sys.refresh_cpu_all();
    let cpu_model = sys
        .cpus()
        .first()
        .map(|c| c.brand().trim().to_string())
        .filter(|s| !s.is_empty())
        .unwrap_or_else(|| "CPU".to_string());
    let cpu_cores = sys.cpus().len();
    let total_ram_gb =
        ((sys.total_memory() as f64) / (1024.0 * 1024.0 * 1024.0) * 10.0).round() / 10.0;
    let free_ram_gb =
        ((sys.available_memory() as f64) / (1024.0 * 1024.0 * 1024.0) * 10.0).round() / 10.0;
    let gpus = detect_windows_gpus();
    json!({
        "cpuModel": cpu_model,
        "cpuCores": cpu_cores,
        "totalRamGb": total_ram_gb,
        "freeRamGb": free_ram_gb,
        "gpus": gpus,
        "platform": std::env::consts::OS
    })
}

#[tauri::command]
async fn local_ai_pick_folder() -> Result<Value, String> {
    let Some(folder) = rfd::FileDialog::new()
        .set_title("Выберите папку с локальной нейросетью или агентом")
        .pick_folder()
    else {
        return Ok(json!({ "ok": false, "canceled": true }));
    };
    let folder_name = folder
        .file_name()
        .map(|n| n.to_string_lossy().to_string())
        .unwrap_or_else(|| folder.to_string_lossy().to_string());
    let mut file_names: Vec<String> = Vec::new();
    let mut context_files: Vec<Value> = Vec::new();
    walk_local_ai_dir(&folder, "", 0, &mut file_names, &mut context_files);
    Ok(json!({
        "ok": true,
        "folderPath": folder.to_string_lossy().to_string(),
        "folderName": folder_name,
        "fileNames": file_names,
        "contextFiles": context_files
    }))
}

#[tauri::command]
async fn local_ai_probe(base_url: String, protocol: String) -> Result<Value, String> {
    let suffix = if protocol == "ollama" {
        "/api/tags"
    } else {
        "/v1/models"
    };
    let url = match validate_local_ai_url(&base_url, suffix) {
        Ok(u) => u,
        Err(err) => return Ok(json!({ "ok": false, "models": [], "error": err })),
    };
    let agent = ureq::AgentBuilder::new()
        .timeout(Duration::from_secs(5))
        .build();
    let resp = match agent.get(&url).call() {
        Ok(r) => r,
        Err(ureq::Error::Status(code, _)) => {
            return Ok(json!({
                "ok": false,
                "models": [],
                "error": format!("Сервис ответил кодом {}.", code)
            }));
        }
        Err(_) => {
            return Ok(json!({
                "ok": false,
                "models": [],
                "error": "Не удалось подключиться к локальному сервису."
            }));
        }
    };
    let data: Value = match resp.into_json() {
        Ok(v) => v,
        Err(err) => return Ok(json!({ "ok": false, "models": [], "error": err.to_string() })),
    };
    let models: Vec<String> = if protocol == "ollama" {
        data.get("models")
            .and_then(|m| m.as_array())
            .map(|arr| {
                arr.iter()
                    .filter_map(|item| item.get("name").and_then(|n| n.as_str()).map(String::from))
                    .collect()
            })
            .unwrap_or_default()
    } else {
        data.get("data")
            .and_then(|m| m.as_array())
            .map(|arr| {
                arr.iter()
                    .filter_map(|item| item.get("id").and_then(|n| n.as_str()).map(String::from))
                    .collect()
            })
            .unwrap_or_default()
    };
    Ok(json!({ "ok": true, "models": models }))
}

#[tauri::command]
async fn local_ai_chat(payload: Value) -> Result<Value, String> {
    let base_url = payload.get("baseUrl").and_then(|v| v.as_str()).unwrap_or("");
    let protocol = if payload.get("protocol").and_then(|v| v.as_str()) == Some("ollama") {
        "ollama"
    } else {
        "openai"
    };
    let model = payload
        .get("model")
        .and_then(|v| v.as_str())
        .unwrap_or("")
        .trim();

    let raw_messages = payload
        .get("messages")
        .and_then(|v| v.as_array())
        .cloned()
        .unwrap_or_default();
    let mut messages: Vec<Value> = raw_messages
        .into_iter()
        .filter_map(|m| {
            let role = m.get("role")?.as_str()?;
            if role != "system" && role != "user" && role != "assistant" {
                return None;
            }
            let content: String = m.get("content")?.as_str()?.chars().take(32_000).collect();
            Some(json!({ "role": role, "content": content }))
        })
        .collect();
    if messages.len() > 40 {
        let start = messages.len() - 40;
        messages = messages.split_off(start);
    }
    if messages.is_empty() {
        return Ok(json!({ "ok": false, "error": "Пустой запрос." }));
    }

    let temperature = payload
        .get("temperature")
        .and_then(|v| v.as_f64())
        .filter(|t| t.is_finite())
        .map(|t| t.clamp(0.0, 1.5))
        .unwrap_or(0.7);
    let max_tokens = payload
        .get("maxTokens")
        .and_then(|v| v.as_f64())
        .filter(|n| n.is_finite())
        .map(|n| n.round().clamp(256.0, 8192.0) as u64)
        .unwrap_or(2048);

    let suffix = if protocol == "ollama" {
        "/api/chat"
    } else {
        "/v1/chat/completions"
    };
    let url = match validate_local_ai_url(base_url, suffix) {
        Ok(u) => u,
        Err(err) => return Ok(json!({ "ok": false, "error": err })),
    };
    let body = if protocol == "ollama" {
        json!({
            "model": model,
            "messages": messages,
            "stream": false,
            "options": {
                "temperature": temperature,
                "num_predict": max_tokens
            }
        })
    } else {
        let mut obj = json!({
            "messages": messages,
            "temperature": temperature,
            "max_tokens": max_tokens,
            "stream": false
        });
        if !model.is_empty() {
            obj["model"] = json!(model);
        }
        obj
    };

    let agent = ureq::AgentBuilder::new()
        .timeout(Duration::from_secs(120))
        .build();
    let resp = match agent.post(&url).send_json(body) {
        Ok(r) => r,
        Err(ureq::Error::Status(code, resp)) => {
            let txt: String = resp
                .into_string()
                .unwrap_or_default()
                .chars()
                .take(200)
                .collect();
            let prefix = if protocol == "ollama" {
                "Ollama вернула"
            } else {
                "Локальный сервер вернул"
            };
            return Ok(json!({
                "ok": false,
                "error": format!("{} {}: {}", prefix, code, txt)
            }));
        }
        Err(_) => {
            return Ok(json!({
                "ok": false,
                "error": "Не удалось связаться с локальным сервером нейросети."
            }));
        }
    };
    let data: Value = match resp.into_json() {
        Ok(v) => v,
        Err(err) => return Ok(json!({ "ok": false, "error": err.to_string() })),
    };
    let content = if protocol == "ollama" {
        data.get("message")
            .and_then(|m| m.get("content"))
            .and_then(|c| c.as_str())
            .unwrap_or("")
    } else {
        data.get("choices")
            .and_then(|c| c.as_array())
            .and_then(|arr| arr.first())
            .and_then(|item| item.get("message"))
            .and_then(|m| m.get("content"))
            .and_then(|c| c.as_str())
            .unwrap_or("")
    };
    if content.is_empty() {
        Ok(json!({ "ok": false, "error": "Пустой ответ от модели." }))
    } else {
        Ok(json!({ "ok": true, "content": content }))
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .setup(|app| {
            let config_dir = app
                .path()
                .app_config_dir()
                .unwrap_or_else(|_| PathBuf::from("."));
            let data_dir = app
                .path()
                .app_local_data_dir()
                .or_else(|_| app.path().app_data_dir())
                .unwrap_or_else(|_| config_dir.clone());
            let settings_path = config_dir.join("desktop-settings.json");
            // Keep WebView2 AI profile in LocalAppData (avoids Roaming/OneDrive file locks) and isolated from main.
            let ai_data_dir = data_dir.join("ai-webview-shared");
            let desktop_log_path = data_dir.join("desktop.log");
            append_desktop_log(
                &desktop_log_path,
                &format!("startup v{} ai_dir={}", env!("CARGO_PKG_VERSION"), ai_data_dir.display()),
            );
            let loaded = load_settings(&settings_path);
            let main_top = loaded.main_always_on_top;
            let start_bg = loaded.start_in_background;
            let reopen_lesson = loaded.widgets_open.lesson;
            let reopen_tasks = loaded.widgets_open.tasks;
            let launch_at_login = loaded.launch_at_login;

            if launch_at_login {
                apply_launch_at_login(true, start_bg);
            }

            app.manage(AppState {
                started_at: Instant::now(),
                settings: Mutex::new(loaded),
                widget_data: Mutex::new(None),
                settings_path,
                ai_data_dir,
                desktop_log_path,
            });

            let launched_hidden = std::env::args().any(|a| a == "--hidden");
            if let Some(main) = app.get_webview_window("main") {
                let _ = main.set_always_on_top(main_top);
                if launched_hidden && start_bg {
                    let _ = main.hide();
                }
            }

            let show_item =
                MenuItem::with_id(app, "show", "Открыть Дневник ДЗ", true, None::<&str>)?;
            let hide_item = MenuItem::with_id(app, "hide", "Свернуть в трей", true, None::<&str>)?;
            let quit_item = MenuItem::with_id(app, "quit", "Выход", true, None::<&str>)?;
            let menu = Menu::with_items(app, &[&show_item, &hide_item, &quit_item])?;

            let mut tray_builder = TrayIconBuilder::new()
                .menu(&menu)
                .tooltip("Дневник ДЗ")
                .on_menu_event(|app, event| match event.id().as_ref() {
                    "show" => {
                        if let Some(main) = app.get_webview_window("main") {
                            let _ = main.unminimize();
                            let _ = main.show();
                            let _ = main.set_focus();
                        }
                    }
                    "hide" => {
                        if let Some(main) = app.get_webview_window("main") {
                            let _ = main.hide();
                        }
                    }
                    "quit" => shutdown_app_cleanly(app),
                    _ => {}
                })
                .on_tray_icon_event(|tray, event| {
                    if let TrayIconEvent::Click {
                        button: MouseButton::Left,
                        button_state: MouseButtonState::Up,
                        ..
                    } = event
                    {
                        let app = tray.app_handle();
                        if let Some(main) = app.get_webview_window("main") {
                            let _ = main.unminimize();
                            let _ = main.show();
                            let _ = main.set_focus();
                        }
                    }
                });

            if let Some(icon) = app.default_window_icon().cloned() {
                tray_builder = tray_builder.icon(icon);
            }
            let _ = tray_builder.build(app)?;

            // Restore widgets that were left open in the previous session
            if reopen_lesson || reopen_tasks {
                let handle = app.handle().clone();
                if let Some(state) = handle.try_state::<AppState>() {
                    if reopen_lesson {
                        open_or_show_widget_window(&handle, &state, "lesson", false);
                    }
                    if reopen_tasks {
                        open_or_show_widget_window(&handle, &state, "tasks", false);
                    }
                }
            }

            Ok(())
        })
        .on_window_event(|window, event| {
            let label = window.label();
            if label == "main" {
                if let WindowEvent::CloseRequested { api, .. } = event {
                    let close_to_tray = window
                        .app_handle()
                        .state::<AppState>()
                        .settings
                        .lock()
                        .map(|s| s.close_to_tray)
                        .unwrap_or(false);
                    if close_to_tray {
                        api.prevent_close();
                        let _ = window.hide();
                    } else {
                        api.prevent_close();
                        let app_handle = window.app_handle().clone();
                        tauri::async_runtime::spawn(async move {
                            shutdown_app_cleanly(&app_handle);
                        });
                    }
                }
            } else if label == "widget-lesson" || label == "widget-tasks" {
                match event {
                    WindowEvent::Moved(pos) => {
                        let app = window.app_handle();
                        if let Some(state) = app.try_state::<AppState>() {
                            let mut s = state.settings.lock().unwrap_or_else(|e| e.into_inner());
                            let saved = Some(SavedPosition { x: pos.x, y: pos.y });
                            if label == "widget-lesson" {
                                s.widget_bounds.lesson = saved;
                            } else {
                                s.widget_bounds.tasks = saved;
                            }
                            save_settings(&state.settings_path, &s);
                        }
                    }
                    WindowEvent::CloseRequested { .. } => {
                        let app = window.app_handle().clone();
                        let label_owned = label.to_string();
                        tauri::async_runtime::spawn(async move {
                            if let Some(state) = app.try_state::<AppState>() {
                                {
                                    let mut s =
                                        state.settings.lock().unwrap_or_else(|e| e.into_inner());
                                    if label_owned == "widget-lesson" {
                                        s.widgets_open.lesson = false;
                                    } else {
                                        s.widgets_open.tasks = false;
                                    }
                                    save_settings(&state.settings_path, &s);
                                }
                                emit_widget_state(&app, &state, Some(&label_owned));
                            }
                        });
                    }
                    _ => {}
                }
            } else if label.starts_with("ai-") {
                if let WindowEvent::CloseRequested { .. } = event {
                    let app = window.app_handle().clone();
                    let label_owned = label.to_string();
                    tauri::async_runtime::spawn(async move {
                        if let Some(state) = app.try_state::<AppState>() {
                            append_desktop_log(
                                &state.desktop_log_path,
                                &format!("ai-close: {}", label_owned),
                            );
                            emit_widget_state(&app, &state, Some(&label_owned));
                        }
                        if label_owned == "ai-deepseek" {
                            emit_deepseek_status(&app, true);
                        }
                    });
                }
            }
        })
        .invoke_handler(tauri::generate_handler![
            get_desktop_settings,
            update_desktop_settings,
            get_diagnostics,
            quit_app,
            get_desktop_log,
            save_text_file,
            set_main_always_on_top,
            get_main_always_on_top,
            open_external_url,
            open_ai_window,
            hide_ai_window,
            toggle_ai_window,
            close_ai_window,
            rename_ai_chat_in_provider,
            get_deepseek_status,
            deepseek_send,
            deepseek_logout,
            ai_send_context,
            get_ai_statuses,
            set_desktop_widget_open,
            get_desktop_widget_state,
            set_widgets_always_on_top,
            reset_desktop_widget_positions,
            sync_desktop_widget_data,
            get_desktop_widget_data,
            focus_main_tab,
            get_google_status,
            login_google,
            set_google_account_email,
            logout_google,
            pc_get_folder,
            pc_select_folder,
            pc_clear_folder,
            pc_list_files,
            pc_read_file,
            pc_write_file,
            pc_open_path,
            pc_copy_clipboard,
            local_ai_get_hardware_info,
            local_ai_pick_folder,
            local_ai_probe,
            local_ai_chat,
        ])
        .run(tauri::generate_context!())
        .expect("error while running Dnevnik DZ");
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn allowed_local_host_url_permits_loopback_and_lan_only() {
        assert_eq!(
            is_allowed_local_host_url("http://localhost:11434/"),
            Some("http://localhost:11434".to_string())
        );
        assert_eq!(
            is_allowed_local_host_url("http://127.0.0.1:8080/api"),
            Some("http://127.0.0.1:8080/api".to_string())
        );
        assert_eq!(
            is_allowed_local_host_url("http://192.168.1.42:1234"),
            Some("http://192.168.1.42:1234".to_string())
        );
        assert_eq!(is_allowed_local_host_url("https://example.com"), None);
        assert_eq!(is_allowed_local_host_url("http://user:pass@localhost:11434"), None);
        assert_eq!(is_allowed_local_host_url("file:///etc/passwd"), None);
        assert_eq!(is_allowed_local_host_url("http://8.8.8.8:80"), None);
        assert_eq!(is_allowed_local_host_url("http://172.32.0.1:80"), None);
        assert!(is_allowed_local_host_url("http://172.16.5.10:11434").is_some());
    }

    #[test]
    fn auth_allowed_host_matches_providers_and_oauth() {
        assert!(is_auth_allowed_host("chat.deepseek.com"));
        assert!(is_auth_allowed_host("accounts.google.com"));
        assert!(is_auth_allowed_host("login.microsoftonline.com"));
        assert!(is_auth_allowed_host("claude.ai"));
        assert!(is_auth_allowed_host("chatgpt.com"));
        assert!(!is_auth_allowed_host("evil-deepseek.com"));
        assert!(!is_auth_allowed_host("example.org"));
        assert!(is_auth_allowed_host("challenges.cloudflare.com"));
        assert!(is_auth_allowed_host("accounts.youtube.com"));
    }

    #[test]
    fn allowed_ai_navigation_permits_internal_schemes_and_auth_hosts() {
        assert!(is_allowed_ai_navigation(&Url::parse("about:blank").unwrap()));
        assert!(is_allowed_ai_navigation(&Url::parse("data:text/html,ok").unwrap()));
        assert!(is_allowed_ai_navigation(&Url::parse("https://chat.deepseek.com/").unwrap()));
        assert!(is_allowed_ai_navigation(&Url::parse("https://gemini.google.com/app").unwrap()));
        assert!(is_allowed_ai_navigation(&Url::parse("https://challenges.cloudflare.com/turnstile").unwrap()));
        assert!(!is_allowed_ai_navigation(&Url::parse("https://example.org/phish").unwrap()));
        assert!(!is_allowed_ai_navigation(&Url::parse("javascript:alert(1)").unwrap()));
        assert!(!is_allowed_ai_navigation(&Url::parse("file:///C:/Windows/win.ini").unwrap()));
    }

    #[test]
    fn sanitize_ai_target_url_enforces_https_and_provider_host() {
        assert!(sanitize_ai_target_url("deepseek", Some("https://chat.deepseek.com/a/chat/s/123")).is_some());
        assert!(sanitize_ai_target_url("deepseek", Some("http://chat.deepseek.com/a/chat/s/123")).is_none());
        assert!(sanitize_ai_target_url("deepseek", Some("https://evil.com/a/chat/s/123")).is_none());
        assert!(sanitize_ai_target_url("chatgpt", Some("https://chat.openai.com/c/abc")).is_some());
        assert!(sanitize_ai_target_url("gemini", Some("https://gemini.google.com/app/xyz")).is_some());
    }

    #[test]
    fn specific_ai_chat_url_filters_auth_pages() {
        let ok = Url::parse("https://chat.deepseek.com/a/chat/s/abc123").unwrap();
        let login = Url::parse("https://chat.deepseek.com/sign_in").unwrap();
        let claude = Url::parse("https://claude.ai/chat/uuid-1").unwrap();
        assert!(is_specific_ai_chat_url("deepseek", &ok));
        assert!(!is_specific_ai_chat_url("deepseek", &login));
        assert!(is_specific_ai_chat_url("claude", &claude));
    }

    #[test]
    fn resolve_safe_path_blocks_traversal() {
        let tmp = std::env::temp_dir().join("dnevnik_dz_path_test");
        let _ = fs::create_dir_all(&tmp);
        let root_str = tmp.to_string_lossy().to_string();
        assert!(resolve_safe_path(&root_str, "../secret.txt", false).is_err());
        assert!(resolve_safe_path(&root_str, "sub/../../secret.txt", false).is_err());
        assert!(resolve_safe_path(&root_str, "notes/hw1.txt", false).is_ok());
        let _ = fs::remove_dir_all(&tmp);
    }
}
