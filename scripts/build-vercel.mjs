import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

export const APIM_GATEWAY_ORIGIN = "https://apim-g6-productos-chile.azure-api.net";
export const DIRECT_GATEWAY_ORIGIN = "https://api-gateway.calmgrass-aec0b33c.chilecentral.azurecontainerapps.io";
export const G7_PUBLIC_API_BASE = "https://g7-auth-service.onrender.com/api/v1";

const MANAGED_GATEWAY_ORIGINS = new Set([APIM_GATEWAY_ORIGIN, DIRECT_GATEWAY_ORIGIN]);

const defaults = {
  VITE_DATA_MODE: "api",
  VITE_G6_READ_DEMO: "false",
  VITE_G6_ADMIN_API_ENABLED: "false",
};

function readVercelConfig() {
  return JSON.parse(readFileSync(new URL("../vercel.json", import.meta.url), "utf8"));
}

function validateHttpsUrl(raw, envName, { allowPath = false } = {}) {
  let parsed;
  try {
    parsed = new URL(raw);
  } catch {
    throw new Error(`${envName} debe ser una URL HTTPS válida.`);
  }
  if (
    parsed.protocol !== "https:" ||
    parsed.username ||
    parsed.password ||
    parsed.search ||
    parsed.hash ||
    parsed.hostname.endsWith(".") ||
    (!allowPath && parsed.pathname !== "/")
  ) {
    throw new Error(
      allowPath
        ? `${envName} debe ser una base HTTPS válida sin credenciales, consulta ni fragmento.`
        : `${envName} debe ser un origen HTTPS válido sin ruta adicional ni credenciales incrustadas.`,
    );
  }
  return parsed;
}

export function validateVercelRewriteConfig(config = readVercelConfig()) {
  const rewrites = Array.isArray(config?.rewrites) ? config.rewrites : [];
  const apiRule = rewrites.find(rule => rule.source === "/api/v1/:path*");
  const g7Rule = rewrites.find(rule => rule.source === "/g7/api/v1/:path*");
  if (!apiRule) {
    throw new Error("vercel.json debe definir el rewrite /api/v1/:path*.");
  }
  if (!g7Rule) {
    throw new Error("vercel.json debe definir el rewrite /g7/api/v1/:path*.");
  }
  const apiUrl = validateHttpsUrl(apiRule.destination, "vercel.json (/api/v1/:path*)", { allowPath: true });
  if (apiUrl.pathname !== "/api/v1/:path*" || !MANAGED_GATEWAY_ORIGINS.has(apiUrl.origin)) {
    throw new Error(
      "El rewrite /api/v1/:path* de vercel.json debe apuntar al APIM G6 oficial o al Gateway directo con un solo prefijo /api/v1.",
    );
  }
  const g7Url = validateHttpsUrl(g7Rule.destination, "vercel.json (/g7/api/v1/:path*)", { allowPath: true });
  if (`${g7Url.origin}${g7Url.pathname}` !== `${G7_PUBLIC_API_BASE}/:path*`) {
    throw new Error("El rewrite /g7/api/v1/:path* de vercel.json debe conservar la base oficial de G7.");
  }
  return {
    apiRewriteOrigin: apiUrl.origin,
    g7RewriteBase: G7_PUBLIC_API_BASE,
  };
}

export function vercelBuildEnvironment(environment, config = readVercelConfig()) {
  const configured = { ...environment };
  for (const [name, value] of Object.entries(defaults)) configured[name] ??= value;
  if (configured.VITE_DATA_MODE === "api") {
    for (const name of ["VITE_GATEWAY_ORIGIN", "VITE_G7_API_BASE"]) {
      if (!configured[name]?.trim()) {
        throw new Error(`Configura explícitamente ${name} antes de compilar en modo API.`);
      }
    }
    if (!["true", "false"].includes(configured.VITE_G6_ADMIN_API_ENABLED)) {
      throw new Error("VITE_G6_ADMIN_API_ENABLED debe ser 'true' o 'false'.");
    }
    if (!["true", "false"].includes(configured.VITE_G6_READ_DEMO)) {
      throw new Error("VITE_G6_READ_DEMO debe ser 'true' o 'false'.");
    }

    const gateway = validateHttpsUrl(configured.VITE_GATEWAY_ORIGIN, "VITE_GATEWAY_ORIGIN");
    const host = gateway.hostname.toLowerCase();
    if (
      (host === "azure-api.net" || host.endsWith(".azure-api.net")) &&
      gateway.origin !== APIM_GATEWAY_ORIGIN
    ) {
      throw new Error("VITE_GATEWAY_ORIGIN solo acepta el APIM oficial de G6 o un origen HTTPS autorizado del Gateway.");
    }

    const g7 = validateHttpsUrl(configured.VITE_G7_API_BASE, "VITE_G7_API_BASE", { allowPath: true });
    if (g7.pathname === "/" || g7.pathname.includes("%")) {
      throw new Error("VITE_G7_API_BASE debe incluir la ruta publicada de Seguridad sin codificaciones inválidas.");
    }

    const { apiRewriteOrigin } = validateVercelRewriteConfig(config);
    if (MANAGED_GATEWAY_ORIGINS.has(gateway.origin) && gateway.origin !== apiRewriteOrigin) {
      throw new Error(
        `VITE_GATEWAY_ORIGIN (${gateway.origin}) no coincide con el rewrite /api/v1/:path* de vercel.json (${apiRewriteOrigin}). Actualiza el proxy y la variable juntos para evitar enrutamiento inconsistente.`,
      );
    }

    if (configured.VITE_PRODUCTION_ORIGIN === undefined && configured.VERCEL_PROJECT_PRODUCTION_URL?.trim()) {
      const candidate = configured.VERCEL_PROJECT_PRODUCTION_URL.trim();
      configured.VITE_PRODUCTION_ORIGIN = candidate.startsWith("https://") ? candidate : `https://${candidate}`;
    }
    if (configured.VITE_PRODUCTION_ORIGIN !== undefined && configured.VITE_PRODUCTION_ORIGIN !== "") {
      validateHttpsUrl(configured.VITE_PRODUCTION_ORIGIN, "VITE_PRODUCTION_ORIGIN");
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
