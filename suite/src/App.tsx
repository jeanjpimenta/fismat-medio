import { useEffect, useMemo, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import {
  Atom,
  Download,
  ExternalLink,
  LayoutGrid,
  List,
  Play,
  RefreshCw,
  Search,
  Sigma,
} from "lucide-react";
import profile from "./suite-profile.json";

interface WindowsPackage {
  msiFile: string;
  msiUrl: string;
  sha256?: string;
  sizeBytes?: number;
}

type InstallStatus = "notInstalled" | "upToDate" | "updateAvailable";

interface AppCatalogItem {
  id: string;
  name: string;
  category: string;
  description: string;
  availableVersion: string;
  installedVersion?: string;
  installLocation?: string;
  executableName: string;
  iconUrl?: string;
  windows?: WindowsPackage;
  status: InstallStatus;
}

interface CatalogResponse {
  suite: {
    id: string;
    name: string;
    version: string;
    repository: string;
  };
  updatedAt: string;
  apps: AppCatalogItem[];
}

interface ProgressPayload {
  appId: string;
  stage: string;
  downloadedBytes: number;
  totalBytes?: number;
}

function formatMb(bytes: number): string {
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export default function App() {
  const [apps, setApps] = useState<AppCatalogItem[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<"Todos" | "Física" | "Matemática" | "Instalados">("Todos");
  const [viewMode, setViewMode] = useState<"grid" | "list">("grid");
  const [progressMap, setProgressMap] = useState<Record<string, ProgressPayload>>({});

  const loadCatalog = async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await invoke<CatalogResponse>("fetch_suite_catalog", {
        manifestUrl: profile.manifestUrl,
      });
      setApps(data.apps);
    } catch (err) {
      setError(String(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    document.documentElement.style.setProperty("--accent", profile.accentColor);
    document.documentElement.style.setProperty("--accent-secondary", profile.accentSecondary);
    loadCatalog();

    const unlistenPromise = listen<ProgressPayload>("install-progress", (event) => {
      const payload = event.payload;
      setProgressMap((prev) => ({
        ...prev,
        [payload.appId]: payload,
      }));
      if (payload.stage === "done") {
        void loadCatalog();
      }
    });

    return () => {
      void unlistenPromise.then((unlisten) => unlisten());
    };
  }, []);

  const filteredApps = useMemo(() => {
    const q = search.trim().toLowerCase();
    return apps.filter((app) => {
      if (filter === "Instalados" && app.status === "notInstalled") return false;
      if ((filter === "Física" || filter === "Matemática") && app.category !== filter) return false;
      if (!q) return true;
      return (
        app.name.toLowerCase().includes(q) ||
        app.description.toLowerCase().includes(q) ||
        app.category.toLowerCase().includes(q)
      );
    });
  }, [apps, search, filter]);

  const handleInstallOrUpdate = async (app: AppCatalogItem) => {
    if (!app.windows) {
      setError(`Pacote .msi não disponível para ${app.name}.`);
      return;
    }
    setError(null);
    try {
      await invoke("install_or_update_app", {
        appId: app.id,
        executableName: app.executableName,
        package: app.windows,
      });
      await loadCatalog();
    } catch (err) {
      setError(String(err));
      setProgressMap((prev) => {
        const copy = { ...prev };
        delete copy[app.id];
        return copy;
      });
    }
  };

  const handleLaunch = async (app: AppCatalogItem) => {
    setError(null);
    try {
      await invoke("launch_app", {
        installLocation: app.installLocation ?? null,
        executableName: app.executableName,
      });
    } catch (err) {
      setError(String(err));
    }
  };

  const renderCategoryIcon = (category: string) => {
    if (category === "Física") return <Atom size={16} />;
    return <Sigma size={16} />;
  };

  const renderAction = (app: AppCatalogItem) => {
    const prog = progressMap[app.id];
    if (prog && prog.stage !== "done") {
      const pct = prog.totalBytes ? Math.round((prog.downloadedBytes / prog.totalBytes) * 100) : null;
      return (
        <div className="progress-box">
          <span className="progress-label">
            {prog.stage === "verifying"
              ? "Validando SHA-256..."
              : prog.stage === "installing"
                ? "Instalando .msi..."
                : `Baixando ${formatMb(prog.downloadedBytes)}${pct !== null ? ` (${pct}%)` : ""}`}
          </span>
          <div className="progress-track">
            <div className="progress-fill" style={{ width: `${pct ?? 45}%` }} />
          </div>
        </div>
      );
    }

    if (app.status === "notInstalled") {
      return (
        <button className="btn btn-primary" onClick={() => handleInstallOrUpdate(app)}>
          <Download size={15} /> Instalar
        </button>
      );
    }

    if (app.status === "updateAvailable") {
      return (
        <div className="btn-group">
          <button className="btn btn-accent" onClick={() => handleInstallOrUpdate(app)}>
            <RefreshCw size={15} /> Atualizar
          </button>
          <button className="btn btn-ghost" onClick={() => handleLaunch(app)} title="Abrir versão atual">
            <Play size={15} />
          </button>
        </div>
      );
    }

    return (
      <button className="btn btn-secondary" onClick={() => handleLaunch(app)}>
        <Play size={15} /> Abrir
      </button>
    );
  };

  return (
    <div className="shell">
      <header className="topbar">
        <div className="brand">
          <div className="brand-badge">FM</div>
          <div>
            <h1>{profile.productName}</h1>
            <p>{profile.subtitle}</p>
          </div>
        </div>
        <div className="topbar-actions">
          <a className="btn btn-ghost" href={profile.repositoryUrl} target="_blank" rel="noreferrer">
            <ExternalLink size={15} /> GitHub
          </a>
          <button className="btn btn-ghost" onClick={loadCatalog} disabled={loading}>
            <RefreshCw size={15} className={loading ? "spin" : ""} /> Atualizar catálogo
          </button>
        </div>
      </header>

      <section className="toolbar">
        <div className="search-box">
          <Search size={16} />
          <input
            type="text"
            placeholder="Buscar aplicativos de Física ou Matemática..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <div className="filter-pills">
          {(["Todos", "Física", "Matemática", "Instalados"] as const).map((tab) => (
            <button
              key={tab}
              className={`pill ${filter === tab ? "active" : ""}`}
              onClick={() => setFilter(tab)}
            >
              {tab}
            </button>
          ))}
        </div>
        <div className="view-toggle">
          <button
            className={`icon-btn ${viewMode === "grid" ? "active" : ""}`}
            onClick={() => setViewMode("grid")}
            aria-label="Visualização em grade"
          >
            <LayoutGrid size={16} />
          </button>
          <button
            className={`icon-btn ${viewMode === "list" ? "active" : ""}`}
            onClick={() => setViewMode("list")}
            aria-label="Visualização em lista"
          >
            <List size={16} />
          </button>
        </div>
      </section>

      {error && <div className="error-banner">{error}</div>}

      <main className={viewMode === "grid" ? "apps-grid" : "apps-list"}>
        {!loading && filteredApps.length === 0 && (
          <div className="empty-state">
            Nenhum aplicativo encontrado no manifesto desta suíte ainda.
          </div>
        )}
        {filteredApps.map((app) => (
          <article key={app.id} className="app-card">
            <div className="app-card-head">
              <div className="app-icon">
                {app.iconUrl ? (
                  <img src={app.iconUrl} alt={app.name} />
                ) : (
                  renderCategoryIcon(app.category)
                )}
              </div>
              <div className="app-meta">
                <h3>{app.name}</h3>
                <span className="category-tag">
                  {renderCategoryIcon(app.category)} {app.category}
                </span>
              </div>
              <span className="version-badge">
                {app.installedVersion ? `v${app.installedVersion}` : `v${app.availableVersion}`}
                {app.status === "updateAvailable" && ` → v${app.availableVersion}`}
              </span>
            </div>
            <p className="app-desc">{app.description}</p>
            <div className="app-card-foot">{renderAction(app)}</div>
          </article>
        ))}
      </main>
    </div>
  );
}
