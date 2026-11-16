import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { powerApps } from "@microsoft/power-apps-vite/plugin"
import { readFileSync } from "fs";
import { resolve } from "path";

function readPkg(pkgPath: string): { version?: string; license?: string } {
  const raw = readFileSync(resolve(process.cwd(), "node_modules", pkgPath, "package.json"), "utf8");
  const p = JSON.parse(raw) as { version?: string; license?: string };
  return { version: p.version, license: p.license };
}

const superdocReactPkg = readPkg("@superdoc-dev/react");
const superdocPkg = readPkg("superdoc");

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), powerApps()],
  define: {
    __BUILD_SUPERDOC_CHUNK__: JSON.stringify("(lihat dist/assets/*SuperDocTrialPage* setelah build)"),
    __SUPERDOC_REACT_PKG__: JSON.stringify(superdocReactPkg),
    __SUPERDOC_PKG__: JSON.stringify(superdocPkg),
  },
  build: {
    sourcemap: false,
  },
});