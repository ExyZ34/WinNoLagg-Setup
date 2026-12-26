#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use serde::Serialize;
use std::fs;
use std::os::windows::process::CommandExt;
use std::path::PathBuf;
use std::process::Command;
use tauri::AppHandle;
use winreg::enums::*;
use winreg::RegKey;

const CREATE_NO_WINDOW: u32 = 0x08000000;
const PAYLOAD_EXE: &[u8] =
    include_bytes!("../../../WinNoLag_Tauri/src-tauri/target/release/winnolagg.exe");

#[derive(Serialize)]
struct InstallResult {
    ok: bool,
    message: String,
    exe_path: String,
}

fn default_dir_path() -> PathBuf {
    let local = std::env::var("LOCALAPPDATA")
        .unwrap_or_else(|_| r"C:\Users\Default\AppData\Local".into());
    PathBuf::from(local).join("Programs").join("WinNoLagg")
}

fn run_ps(script: &str) -> (bool, String, String) {
    let full = format!(
        "[Console]::OutputEncoding = [System.Text.Encoding]::UTF8; $OutputEncoding = [System.Text.Encoding]::UTF8; {}",
        script
    );
    let out = Command::new("powershell.exe")
        .args(["-NoProfile", "-ExecutionPolicy", "Bypass", "-Command", &full])
        .creation_flags(CREATE_NO_WINDOW)
        .output();
    match out {
        Ok(o) => (
            o.status.success(),
            String::from_utf8_lossy(&o.stdout).trim().to_string(),
            String::from_utf8_lossy(&o.stderr).trim().to_string(),
        ),
        Err(e) => (false, String::new(), e.to_string()),
    }
}

#[link(name = "shell32")]
extern "system" {
    fn ShellExecuteW(
        hwnd: *mut core::ffi::c_void,
        lpoperation: *const u16,
        lpfile: *const u16,
        lpparameters: *const u16,
        lpdirectory: *const u16,
        nshowcmd: i32,
    ) -> isize;
}

fn shell_open(target: &str) -> bool {
    let mut verb_w: Vec<u16> = "open".encode_utf16().chain(Some(0)).collect();
    let mut target_w: Vec<u16> = target.encode_utf16().chain(Some(0)).collect();
    let ret = unsafe {
        ShellExecuteW(
            std::ptr::null_mut(),
            verb_w.as_mut_ptr(),
            target_w.as_mut_ptr(),
            std::ptr::null(),
            std::ptr::null(),
            1,
        )
    };
    ret > 32
}

#[derive(Serialize)]
struct ExistingInstallInfo {
    found: bool,
    install_dir: String,
    installed_version: String,
}

fn has_winnolagg_exe(dir: &std::path::Path) -> bool {
    dir.join("WinNoLagg.exe").is_file()
        || dir.join("winnolagg.exe").is_file()
        || dir.join("WinNoLag.exe").is_file()
}

fn read_registry_install() -> Option<(String, String)> {
    for root in [
        RegKey::predef(HKEY_CURRENT_USER),
        RegKey::predef(HKEY_LOCAL_MACHINE),
    ] {
        if let Ok(key) =
            root.open_subkey(r"Software\Microsoft\Windows\CurrentVersion\Uninstall\WinNoLagg")
        {
            let ver: String = key.get_value("DisplayVersion").unwrap_or_default();
            if let Ok(loc) = key.get_value::<String, _>("InstallLocation") {
                let p = PathBuf::from(loc.trim().trim_matches('"'));
                if has_winnolagg_exe(&p) {
                    return Some((p.to_string_lossy().into_owned(), ver));
                }
            }
            if let Ok(icon) = key.get_value::<String, _>("DisplayIcon") {
                let p = PathBuf::from(icon.trim().trim_matches('"'));
                if let Some(parent) = p.parent() {
                    if has_winnolagg_exe(parent) {
                        return Some((parent.to_string_lossy().into_owned(), ver));
                    }
                }
            }
        }
    }
    None
}

fn detect_shortcut_target_dir() -> Option<String> {
    let ps = "$ws = New-Object -ComObject WScript.Shell; \
              $links = @(\
                (Join-Path ([Environment]::GetFolderPath('Desktop')) 'WinNoLagg.lnk'), \
                (Join-Path ([Environment]::GetFolderPath('StartMenu')) 'Programs\\WinNoLagg\\WinNoLagg.lnk')\
              ); \
              foreach ($l in $links) { \
                if (Test-Path $l) { \
                  $t = $ws.CreateShortcut($l).TargetPath; \
                  if ($t -and (Test-Path $t)) { Write-Output (Split-Path -Parent $t); break } \
                } \
              }";
    let (ok, out, _) = run_ps(ps);
    if ok && !out.is_empty() {
        let p = PathBuf::from(&out);
        if has_winnolagg_exe(&p) {
            return Some(p.to_string_lossy().into_owned());
        }
    }
    None
}

#[tauri::command]
async fn cmd_detect_existing_install(custom_dir: Option<String>) -> ExistingInstallInfo {
    tauri::async_runtime::spawn_blocking(move || {
        let reg_info = read_registry_install();
        if let Some(raw) = custom_dir {
            let trimmed = raw.trim().trim_matches('"');
            if trimmed.is_empty() {
                return ExistingInstallInfo {
                    found: false,
                    install_dir: String::new(),
                    installed_version: String::new(),
                };
            }
            let p = PathBuf::from(trimmed);
            let found = has_winnolagg_exe(&p);
            let ver = if found {
                reg_info
                    .as_ref()
                    .filter(|(rp, _)| rp.eq_ignore_ascii_case(trimmed))
                    .map(|(_, v)| v.clone())
                    .unwrap_or_default()
            } else {
                String::new()
            };
            return ExistingInstallInfo {
                found,
                install_dir: p.to_string_lossy().into_owned(),
                installed_version: ver,
            };
        }

        if let Some((dir, ver)) = reg_info {
            return ExistingInstallInfo {
                found: true,
                install_dir: dir,
                installed_version: ver,
            };
        }

        let mut candidates: Vec<PathBuf> = vec![default_dir_path()];
        if let Ok(local) = std::env::var("LOCALAPPDATA") {
            candidates.push(PathBuf::from(&local).join("Programs").join("WinNoLag"));
        }
        if let Ok(pf) = std::env::var("ProgramFiles") {
            candidates.push(PathBuf::from(&pf).join("WinNoLagg"));
        }
        if let Ok(pf86) = std::env::var("ProgramFiles(x86)") {
            candidates.push(PathBuf::from(&pf86).join("WinNoLagg"));
        }
        if let Ok(profile) = std::env::var("USERPROFILE") {
            candidates.push(PathBuf::from(&profile).join("Desktop").join("WinNoLagg"));
        }

        for cand in candidates {
            if has_winnolagg_exe(&cand) {
                return ExistingInstallInfo {
                    found: true,
                    install_dir: cand.to_string_lossy().into_owned(),
                    installed_version: String::new(),
                };
            }
        }

        if let Some(dir) = detect_shortcut_target_dir() {
            return ExistingInstallInfo {
                found: true,
                install_dir: dir,
                installed_version: String::new(),
            };
        }

        ExistingInstallInfo {
            found: false,
            install_dir: default_dir_path().to_string_lossy().into_owned(),
            installed_version: String::new(),
        }
    })
    .await
    .unwrap_or_else(|_| ExistingInstallInfo {
        found: false,
        install_dir: default_dir_path().to_string_lossy().into_owned(),
        installed_version: String::new(),
    })
}

#[tauri::command]
fn cmd_default_install_dir() -> String {
    default_dir_path().to_string_lossy().into_owned()
}

#[tauri::command]
async fn cmd_browse_folder(initial: String) -> Option<String> {
    tauri::async_runtime::spawn_blocking(move || {
        let safe_init = initial.replace('\'', "''");
        let ps = format!(
            "Add-Type -AssemblyName System.Windows.Forms; \
             $dlg = New-Object System.Windows.Forms.FolderBrowserDialog; \
             $dlg.Description = 'Выберите папку для установки или обновления WinNoLagg 1.2'; \
             if (Test-Path '{}') {{ $dlg.SelectedPath = '{}' }}; \
             if ($dlg.ShowDialog() -eq 'OK') {{ Write-Output $dlg.SelectedPath }}",
            safe_init, safe_init
        );
        let out = Command::new("powershell.exe")
            .args(["-NoProfile", "-STA", "-ExecutionPolicy", "Bypass", "-Command", &ps])
            .creation_flags(CREATE_NO_WINDOW)
            .output()
            .ok()?;
        let s = String::from_utf8_lossy(&out.stdout).trim().to_string();
        if s.is_empty() { None } else { Some(s) }
    })
    .await
    .ok()
    .flatten()
}

fn write_shortcut(lnk_ps_dir: &str, exe_path: &str, work_dir: &str) {
    let safe_exe = exe_path.replace('\'', "''");
    let safe_dir = work_dir.replace('\'', "''");
    let ps = format!(
        "$dir = {}; \
         if (-not (Test-Path $dir)) {{ New-Item -Path $dir -ItemType Directory -Force | Out-Null }}; \
         $ws = New-Object -ComObject WScript.Shell; \
         $sc = $ws.CreateShortcut((Join-Path $dir 'WinNoLagg.lnk')); \
         $sc.TargetPath = '{}'; \
         $sc.WorkingDirectory = '{}'; \
         $sc.IconLocation = '{},0'; \
         $sc.Description = 'WinNoLagg 1.2 Optimizer'; \
         $sc.Save()",
        lnk_ps_dir, safe_exe, safe_dir, safe_exe
    );
    let _ = run_ps(&ps);
}

#[tauri::command]
async fn cmd_run_install(
    install_dir: String,
    desktop_shortcut: bool,
    start_menu_shortcut: bool,
    is_update: Option<bool>,
) -> InstallResult {
    tauri::async_runtime::spawn_blocking(move || {
        let dir_clean = install_dir.trim().trim_matches('"');
        let target_dir = if dir_clean.is_empty() {
            default_dir_path()
        } else {
            PathBuf::from(dir_clean)
        };
        let updating = is_update.unwrap_or_else(|| has_winnolagg_exe(&target_dir));

        // Close any already-running WinNoLagg instance before writing binary
        for proc_name in ["WinNoLagg.exe", "winnolagg.exe", "WinNoLag.exe"] {
            let _ = Command::new("taskkill")
                .args(["/F", "/T", "/IM", proc_name])
                .creation_flags(CREATE_NO_WINDOW)
                .output();
        }
        std::thread::sleep(std::time::Duration::from_millis(350));

        if let Err(e) = fs::create_dir_all(&target_dir) {
            return InstallResult {
                ok: false,
                message: format!(
                    "Не удалось создать папку установки ({}). Попробуйте выбрать папку в профиле пользователя или запустить от админа.",
                    e
                ),
                exe_path: String::new(),
            };
        }

        let exe_path = target_dir.join("WinNoLagg.exe");
        if let Err(e) = fs::write(&exe_path, PAYLOAD_EXE) {
            return InstallResult {
                ok: false,
                message: format!("Ошибка записи WinNoLagg.exe: {}", e),
                exe_path: String::new(),
            };
        }

        let exe_str = exe_path.to_string_lossy().into_owned();
        let dir_str = target_dir.to_string_lossy().into_owned();

        // Create uninstall script & register HKCU Uninstall entry
        let uninst_bat = target_dir.join("Uninstall.bat");
        let bat_body = format!(
            "@echo off\r\n\
             taskkill /F /IM WinNoLagg.exe >nul 2>&1\r\n\
             reg delete \"HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\WinNoLagg\" /f >nul 2>&1\r\n\
             del /q \"%USERPROFILE%\\Desktop\\WinNoLagg.lnk\" >nul 2>&1\r\n\
             rmdir /s /q \"%APPDATA%\\Microsoft\\Windows\\Start Menu\\Programs\\WinNoLagg\" >nul 2>&1\r\n\
             start \"\" cmd /c \"timeout /t 1 /nobreak >nul & rmdir /s /q \\\"{}\\\"\"\r\n",
            dir_str
        );
        let _ = fs::write(&uninst_bat, bat_body);

        let hkcu = RegKey::predef(HKEY_CURRENT_USER);
        if let Ok((key, _)) =
            hkcu.create_subkey(r"Software\Microsoft\Windows\CurrentVersion\Uninstall\WinNoLagg")
        {
            let _ = key.set_value("DisplayName", &"WinNoLagg");
            let _ = key.set_value("DisplayVersion", &"1.2");
            let _ = key.set_value("Publisher", &"WinNoLagg");
            let _ = key.set_value("InstallLocation", &dir_str);
            let _ = key.set_value("DisplayIcon", &exe_str);
            let _ = key.set_value(
                "UninstallString",
                &format!("\"{}\"", uninst_bat.to_string_lossy()),
            );
            let size_kb = (PAYLOAD_EXE.len() / 1024) as u32;
            let _ = key.set_value("EstimatedSize", &size_kb);
            let _ = key.set_value("NoModify", &1u32);
            let _ = key.set_value("NoRepair", &1u32);
        }

        if desktop_shortcut {
            write_shortcut("[Environment]::GetFolderPath('Desktop')", &exe_str, &dir_str);
        }
        if start_menu_shortcut {
            write_shortcut(
                "Join-Path ([Environment]::GetFolderPath('StartMenu')) 'Programs\\WinNoLagg'",
                &exe_str,
                &dir_str,
            );
        }

        InstallResult {
            ok: true,
            message: if updating {
                format!("WinNoLagg 1.2 успешно обновлён в {}", dir_str)
            } else {
                format!("WinNoLagg 1.2 установлен в {}", dir_str)
            },
            exe_path: exe_str,
        }
    })
    .await
    .unwrap_or_else(|e| InstallResult {
        ok: false,
        message: format!("Сбой установки: {}", e),
        exe_path: String::new(),
    })
}

#[tauri::command]
fn cmd_launch_and_exit(exe_path: String, launch: bool, app: AppHandle) {
    if launch && !exe_path.trim().is_empty() {
        let _ = shell_open(&exe_path);
    }
    app.exit(0);
}

#[tauri::command]
fn cmd_close_installer(app: AppHandle) {
    app.exit(0);
}

#[tauri::command]
fn cmd_open_discord() {
    let _ = shell_open("https://discord.gg/3NcEuAFUNT");
}

fn main() {
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![
            cmd_detect_existing_install,
            cmd_default_install_dir,
            cmd_browse_folder,
            cmd_run_install,
            cmd_launch_and_exit,
            cmd_close_installer,
            cmd_open_discord,
        ])
        .run(tauri::generate_context!())
        .expect("error while running WinNoLagg Setup");
}
