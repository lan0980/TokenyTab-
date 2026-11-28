import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";

const dist = resolve("dist");
const manifestPath = resolve(dist, "manifest.json");
if (!existsSync(manifestPath)) throw new Error("dist/manifest.json missing");

const manifest = JSON.parse(readFileSync(manifestPath, "utf8"));
if (manifest.manifest_version !== 3) throw new Error("Manifest V3 required");
if (!manifest.chrome_url_overrides?.newtab) throw new Error("New Tab override missing");
if (!manifest.side_panel?.default_path) throw new Error("Side panel missing");
if (!manifest.background?.service_worker) throw new Error("Service worker missing");

const required = [
  "background.js",
  "newtab.html",
  "sidepanel.html",
  "offscreen.html",
  manifest.chrome_url_overrides.newtab,
  manifest.side_panel.default_path,
  manifest.background.service_worker,
];

for (const file of required) {
  if (!existsSync(resolve(dist, file))) throw new Error(`dist/${file} missing`);
}

console.log(`Edge manifest valid: ${manifest.name} v${manifest.version}`);
