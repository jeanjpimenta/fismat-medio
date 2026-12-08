use crate::manifest::WindowsPackage;
use futures_util::StreamExt;
use serde::Serialize;
use sha2::{Digest, Sha256};
use std::path::{Path, PathBuf};
use tauri::{AppHandle, Emitter};
use tokio::io::AsyncWriteExt;

#[derive(Debug, Clone)]
pub struct DetectedApp {
    pub version: String,
    pub install_location: Option<PathBuf>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DownloadProgressPayload {
    pub app_id: String,
    pub stage: String,
    pub downloaded_bytes: u64,
    pub total_bytes: Option<u64>,
}

#[cfg(target_os = "windows")]
pub fn detect_installed_app(app_name: &str, executable_name: &str) -> Option<DetectedApp> {
    use std::os::windows::process::CommandExt;
    use winreg::enums::*;
    use winreg::RegKey;

    let roots = [
        (
            HKEY_LOCAL_MACHINE,
            r"SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall",
        ),
        (
            HKEY_LOCAL_MACHINE,
            r"SOFTWARE\WOW6432Node\Microsoft\Windows\CurrentVersion\Uninstall",
        ),
        (
            HKEY_CURRENT_USER,
            r"SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall",
        ),
    ];

    let target_lower = app_name.to_lowercase();

    for (hive, subkey_path) in roots {
        if let Ok(uninstall_key) = RegKey::predef(hive).open_subkey(subkey_path) {
            for subkey_name in uninstall_key.enum_keys().flatten() {
                if let Ok(entry) = uninstall_key.open_subkey(&subkey_name) {
                    let display_name: String = entry.get_value("DisplayName").unwrap_or_default();
                    if display_name.to_lowercase() == target_lower {
                        let version: String = entry
                            .get_value("DisplayVersion")
                            .unwrap_or_else(|_| "0.0.0".to_string());
                        let install_loc: Option<String> = entry.get_value("InstallLocation").ok();
                        let location_path = install_loc
                            .filter(|s| !s.trim().is_empty())
                            .map(PathBuf::from)
                            .or_else(|| fallback_install_dir(app_name, executable_name));
                        return Some(DetectedApp {
                            version,
                            install_location: location_path,
                        });
                    }
                }
            }
        }
    }

    // Fallback: verificar pastas padrão caso tenha sido instalado sem chave padrão
    if let Some(dir) = fallback_install_dir(app_name, executable_name) {
        let exe_path = dir.join(executable_name);
        if exe_path.exists() {
            // Tenta ler versão silenciosamente via PowerShell FileVersionInfo apenas se necessário
            let output = std::process::Command::new("powershell")
                .args([
                    "-NoProfile",
                    "-Command",
                    &format!(
                        "(Get-Item '{}').VersionInfo.ProductVersion",
                        exe_path.display()
                    ),
                ])
                .creation_flags(0x08000000)
                .output()
                .ok();
            let version = output
                .and_then(|o| String::from_utf8(o.stdout).ok())
                .map(|s| s.trim().to_string())
                .filter(|s| !s.is_empty())
                .unwrap_or_else(|| "0.0.0".to_string());

            return Some(DetectedApp {
                version,
                install_location: Some(dir),
            });
        }
    }

    None
}

#[cfg(not(target_os = "windows"))]
pub fn detect_installed_app(_app_name: &str, _executable_name: &str) -> Option<DetectedApp> {
    None
}

fn fallback_install_dir(app_name: &str, executable_name: &str) -> Option<PathBuf> {
    let mut candidates = Vec::new();
    if let Ok(local_app_data) = std::env::var("LOCALAPPDATA") {
        candidates.push(PathBuf::from(&local_app_data).join("Programs").join(app_name));
        candidates.push(PathBuf::from(&local_app_data).join(app_name));
    }
    if let Ok(program_files) = std::env::var("ProgramFiles") {
        candidates.push(PathBuf::from(program_files).join(app_name));
    }
    for dir in candidates {
        if dir.join(executable_name).exists() {
            return Some(dir);
        }
    }
    None
}

#[cfg(target_os = "windows")]
pub fn is_process_running(executable_name: &str) -> bool {
    use std::os::windows::process::CommandExt;

    let filter = format!("IMAGENAME eq {executable_name}");
    let output = std::process::Command::new("tasklist")
        .args(["/FI", &filter, "/NH"])
        .creation_flags(0x08000000)
        .output();

    match output {
        Ok(out) => {
            let stdout = String::from_utf8_lossy(&out.stdout).to_lowercase();
            stdout.contains(&executable_name.to_lowercase())
        }
        Err(_) => false,
    }
}

#[cfg(not(target_os = "windows"))]
pub fn is_process_running(_executable_name: &str) -> bool {
    false
}

pub async fn download_and_install_msi(
    app: &AppHandle,
    app_id: &str,
    executable_name: &str,
    pkg: &WindowsPackage,
) -> Result<(), String> {
    if is_process_running(executable_name) {
        return Err(format!(
            "O aplicativo '{executable_name}' está aberto no momento. Feche-o antes de instalar ou atualizar."
        ));
    }

    let temp_dir = std::env::temp_dir().join("fismat-hub");
    tokio::fs::create_dir_all(&temp_dir)
        .await
        .map_err(|e| format!("Erro ao criar pasta temporária: {e}"))?;

    let part_path = temp_dir.join(format!("{}.part", pkg.msi_file));
    let final_path = temp_dir.join(&pkg.msi_file);

    emit_progress(app, app_id, "downloading", 0, pkg.size_bytes);

    let client = reqwest::Client::builder()
        .user_agent("FisMat-Launcher/0.1.0")
        .build()
        .map_err(|e| format!("Falha ao inicializar download: {e}"))?;

    let response = client
        .get(&pkg.msi_url)
        .send()
        .await
        .map_err(|e| format!("Falha ao baixar instalador: {e}"))?;

    if !response.status().is_success() {
        return Err(format!(
            "Download falhou com status HTTP {}.",
            response.status()
        ));
    }

    let total_bytes = response.content_length().or(pkg.size_bytes);
    let mut file = tokio::fs::File::create(&part_path)
        .await
        .map_err(|e| format!("Erro ao criar arquivo temporário: {e}"))?;

    let mut hasher = Sha256::new();
    let mut downloaded: u64 = 0;
    let mut stream = response.bytes_stream();

    while let Some(chunk_res) = stream.next().await {
        let chunk = chunk_res.map_err(|e| format!("Erro durante download: {e}"))?;
        file.write_all(&chunk)
            .await
            .map_err(|e| format!("Erro ao gravar instalador: {e}"))?;
        hasher.update(&chunk);
        downloaded += chunk.len() as u64;
        emit_progress(app, app_id, "downloading", downloaded, total_bytes);
    }

    file.flush()
        .await
        .map_err(|e| format!("Erro ao finalizar arquivo: {e}"))?;
    drop(file);

    if let Some(expected_sha) = pkg.sha256.as_ref().map(|s| s.trim().to_lowercase()) {
        if !expected_sha.is_empty() {
            emit_progress(app, app_id, "verifying", downloaded, total_bytes);
            let actual_sha = hex::encode(hasher.finalize());
            if actual_sha != expected_sha {
                let _ = tokio::fs::remove_file(&part_path).await;
                return Err(format!(
                    "Falha na verificação SHA-256! Esperado: {expected_sha}, obtido: {actual_sha}"
                ));
            }
        }
    }

    if final_path.exists() {
        let _ = tokio::fs::remove_file(&final_path).await;
    }
    tokio::fs::rename(&part_path, &final_path)
        .await
        .map_err(|e| format!("Erro ao preparar arquivo .msi: {e}"))?;

    emit_progress(app, app_id, "installing", downloaded, total_bytes);
    run_msi_installer(&final_path).await?;
    emit_progress(app, app_id, "done", downloaded, total_bytes);

    Ok(())
}

#[cfg(target_os = "windows")]
async fn run_msi_installer(msi_path: &Path) -> Result<(), String> {
    use std::os::windows::process::CommandExt;

    let path_str = msi_path.to_string_lossy().to_string();
    let status = tokio::task::spawn_blocking(move || {
        std::process::Command::new("msiexec")
            .args(["/i", &path_str, "/passive", "/norestart"])
            .creation_flags(0x08000000)
            .status()
    })
    .await
    .map_err(|e| format!("Erro interno ao aguardar instalador: {e}"))?
    .map_err(|e| format!("Falha ao iniciar msiexec: {e}"))?;

    if status.success() {
        Ok(())
    } else {
        Err(format!(
            "O instalador .msi encerrou com código {:?}.",
            status.code()
        ))
    }
}

#[cfg(not(target_os = "windows"))]
async fn run_msi_installer(_msi_path: &Path) -> Result<(), String> {
    Err("Instalação .msi disponível apenas no Windows.".to_string())
}

#[cfg(target_os = "windows")]
pub fn launch_installed_app(install_location: Option<&str>, executable_name: &str) -> Result<(), String> {
    use std::os::windows::process::CommandExt;

    let exe_path = install_location
        .map(PathBuf::from)
        .map(|dir| dir.join(executable_name))
        .filter(|p| p.exists())
        .ok_or_else(|| format!("Executável '{executable_name}' não encontrado no diretório de instalação."))?;

    std::process::Command::new(&exe_path)
        .creation_flags(0x08000000)
        .spawn()
        .map_err(|e| format!("Falha ao abrir aplicativo: {e}"))?;

    Ok(())
}

#[cfg(not(target_os = "windows"))]
pub fn launch_installed_app(_install_location: Option<&str>, _executable_name: &str) -> Result<(), String> {
    Err("Execução Windows disponível apenas no Windows.".to_string())
}

fn emit_progress(
    app: &AppHandle,
    app_id: &str,
    stage: &str,
    downloaded_bytes: u64,
    total_bytes: Option<u64>,
) {
    let _ = app.emit(
        "install-progress",
        DownloadProgressPayload {
            app_id: app_id.to_string(),
            stage: stage.to_string(),
            downloaded_bytes,
            total_bytes,
        },
    );
}
