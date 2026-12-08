mod manifest;
mod windows_installer;

use manifest::{
    fetch_manifest, is_newer_version, AppCatalogItem, CatalogResponse, InstallStatus, WindowsPackage,
};
use tauri::AppHandle;
use windows_installer::{
    detect_installed_app, download_and_install_msi, launch_installed_app,
};

#[tauri::command]
async fn fetch_suite_catalog(manifest_url: String) -> Result<CatalogResponse, String> {
    let manifest = fetch_manifest(&manifest_url).await?;

    let apps = manifest
        .apps
        .into_iter()
        .map(|entry| {
            let detected = detect_installed_app(&entry.name, &entry.executable_name);
            let (installed_version, install_location, status) = match detected {
                Some(info) => {
                    let st = if is_newer_version(&entry.version, &info.version) {
                        InstallStatus::UpdateAvailable
                    } else {
                        InstallStatus::UpToDate
                    };
                    (
                        Some(info.version),
                        info.install_location
                            .map(|p| p.to_string_lossy().to_string()),
                        st,
                    )
                }
                None => (None, None, InstallStatus::NotInstalled),
            };

            AppCatalogItem {
                id: entry.id,
                name: entry.name,
                category: entry.category,
                description: entry.description,
                available_version: entry.version,
                installed_version,
                install_location,
                executable_name: entry.executable_name,
                icon_url: entry.icon_url,
                windows: entry.windows,
                status,
            }
        })
        .collect();

    Ok(CatalogResponse {
        suite: manifest.suite,
        updated_at: manifest.updated_at,
        apps,
    })
}

#[tauri::command]
async fn install_or_update_app(
    app: AppHandle,
    app_id: String,
    executable_name: String,
    package: WindowsPackage,
) -> Result<(), String> {
    download_and_install_msi(&app, &app_id, &executable_name, &package).await
}

#[tauri::command]
fn launch_app(install_location: Option<String>, executable_name: String) -> Result<(), String> {
    launch_installed_app(install_location.as_deref(), &executable_name)
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![
            fetch_suite_catalog,
            install_or_update_app,
            launch_app
        ])
        .run(tauri::generate_context!())
        .expect("Erro ao iniciar o FisMat Launcher");
}
