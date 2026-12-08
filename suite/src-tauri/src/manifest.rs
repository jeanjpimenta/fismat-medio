use semver::Version;
use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SuiteManifest {
    pub schema_version: u32,
    pub updated_at: String,
    pub suite: SuiteInfo,
    pub apps: Vec<AppManifestEntry>,
}

#[derive(Debug, Clone, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SuiteInfo {
    pub id: String,
    pub name: String,
    pub version: String,
    pub repository: String,
}

#[derive(Debug, Clone, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AppManifestEntry {
    pub id: String,
    pub name: String,
    pub category: String,
    pub description: String,
    pub version: String,
    pub executable_name: String,
    pub upgrade_code: Option<String>,
    pub icon_url: Option<String>,
    pub windows: Option<WindowsPackage>,
}

#[derive(Debug, Clone, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct WindowsPackage {
    pub msi_file: String,
    pub msi_url: String,
    pub sha256: Option<String>,
    pub size_bytes: Option<u64>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub enum InstallStatus {
    NotInstalled,
    UpToDate,
    UpdateAvailable,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AppCatalogItem {
    pub id: String,
    pub name: String,
    pub category: String,
    pub description: String,
    pub available_version: String,
    pub installed_version: Option<String>,
    pub install_location: Option<String>,
    pub executable_name: String,
    pub icon_url: Option<String>,
    pub windows: Option<WindowsPackage>,
    pub status: InstallStatus,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CatalogResponse {
    pub suite: SuiteInfo,
    pub updated_at: String,
    pub apps: Vec<AppCatalogItem>,
}

pub fn is_newer_version(available: &str, installed: &str) -> bool {
    let clean_avail = available.trim_start_matches('v');
    let clean_inst = installed.trim_start_matches('v');
    match (Version::parse(clean_avail), Version::parse(clean_inst)) {
        (Ok(a), Ok(i)) => a > i,
        _ => clean_avail != clean_inst,
    }
}

pub async fn fetch_manifest(manifest_url: &str) -> Result<SuiteManifest, String> {
    let client = reqwest::Client::builder()
        .user_agent("FisMat-Launcher/0.1.0")
        .build()
        .map_err(|e| format!("Falha ao inicializar cliente HTTP: {e}"))?;

    let resp = client
        .get(manifest_url)
        .send()
        .await
        .map_err(|e| format!("Falha ao buscar manifesto em {manifest_url}: {e}"))?;

    if !resp.status().is_success() {
        return Err(format!(
            "Servidor retornou status {} ao buscar manifesto.",
            resp.status()
        ));
    }

    resp.json::<SuiteManifest>()
        .await
        .map_err(|e| format!("Manifesto JSON inválido: {e}"))
}
