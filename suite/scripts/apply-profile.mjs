import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const launcherRoot = path.resolve(__dirname, "..");
const repoRoot = path.resolve(launcherRoot, "..");

const profileArg = process.argv[2];
if (!profileArg || !["medio", "superior", "pesquisa"].includes(profileArg)) {
  console.error("Uso: node scripts/apply-profile.mjs <medio|superior|pesquisa>");
  process.exit(1);
}

const profilePath = path.join(repoRoot, "profiles", `${profileArg}.json`);
const profile = JSON.parse(fs.readFileSync(profilePath, "utf8"));

const targetProfilePath = path.join(launcherRoot, "src", "suite-profile.json");
fs.writeFileSync(targetProfilePath, JSON.stringify(profile, null, 2) + "\n", "utf8");

const tauriConfPath = path.join(launcherRoot, "src-tauri", "tauri.conf.json");
const tauriConf = JSON.parse(fs.readFileSync(tauriConfPath, "utf8"));
tauriConf.productName = profile.productName;
tauriConf.identifier = profile.identifier;
tauriConf.app.windows[0].title = profile.windowTitle;
tauriConf.bundle.windows.wix.upgradeCode = profile.upgradeCode;

fs.writeFileSync(tauriConfPath, JSON.stringify(tauriConf, null, 2) + "\n", "utf8");
console.log(`Perfil '${profileArg}' aplicado com sucesso em suite-profile.json e tauri.conf.json.`);
