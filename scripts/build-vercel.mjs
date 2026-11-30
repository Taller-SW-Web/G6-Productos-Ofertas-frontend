import { spawnSync } from "node:child_process";
import { pathToFileURL } from "node:url";

const defaults = {
  VITE_DATA_MODE: "api",
  VITE_G6_READ_DEMO: "false",
  VITE_G6_ADMIN_API_ENABLED: "false",
};

export function vercelBuildEnvironment(environment) {
  const configured = { ...environment };
  for (const [name, value] of Object.entries(defaults)) configured[name] ??= value;
  if (configured.VITE_DATA_MODE === "api") {
    for (const name of ["VITE_GATEWAY_ORIGIN", "VITE_G7_API_BASE"]) {
      if (!configured[name]?.trim()) throw new Error(`Configura explícitamente ${name} antes de compilar en modo API.`);
    }
    const gateway = new URL(configured.VITE_GATEWAY_ORIGIN);
    const host = gateway.hostname.replace(/\.$/, "");
    if (gateway.protocol !== "https:" || gateway.username || gateway.password ||
        gateway.pathname !== "/" || gateway.search || gateway.hash ||
        host === "azure-api.net" || host.endsWith(".azure-api.net")) {
      throw new Error("VITE_GATEWAY_ORIGIN debe ser un origen HTTPS directo del Gateway G6.");
    }
  }
  return configured;
}

export function buildVercel(environment = process.env, run = spawnSync) {
  // A constant command works with npm on Linux and npm.cmd on Windows.
  // Environment values are passed separately, never interpolated into the shell.
  const result = run("npm run build", {
    env: vercelBuildEnvironment(environment),
    stdio: "inherit",
    shell: true,
  });
  if (result.error) console.error("No se pudo iniciar el build de Vercel.");
  return result.status ?? 1;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  process.exitCode = buildVercel();
}
