import vercelConfig from "../../../vercel.json";
import { secureBase } from "../../features/promotions/adapters/g7Session";

export const APIM_GATEWAY_ORIGIN = "https://apim-g6-productos-chile.azure-api.net";
export const DIRECT_GATEWAY_ORIGIN = "https://api-gateway.calmgrass-aec0b33c.chilecentral.azurecontainerapps.io";
export const G7_PUBLIC_API_BASE = "https://g7-auth-service.onrender.com/api/v1";

const LOOPBACK_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]"]);
const MANAGED_GATEWAY_ORIGINS = new Set([APIM_GATEWAY_ORIGIN, DIRECT_GATEWAY_ORIGIN]);

export interface ProxyResolutionOptions {
  /** Dominio de producción configurado en Vercel (ej. https://productos.ejemplo.com). */
  productionOrigin?: string;
  /** Destino del rewrite /api/v1/:path* (por defecto proviene de vercel.json). */
  rewriteGatewayOrigin?: string;
  /** Base del rewrite /g7/api/v1/:path* (por defecto proviene de vercel.json). */
  rewriteG7ApiBase?: string;
}

function validateGatewayOrigin(value: string): string | undefined {
  let origin: string;
  let parsed: URL;
  try {
    origin = secureBase(value, true);
    parsed = new URL(origin);
  } catch {
    return undefined;
  }
  if (parsed.hostname.endsWith(".")) return undefined;
  const host = parsed.hostname.toLowerCase();
  if (host === "azure-api.net" || host.endsWith(".azure-api.net")) {
    return origin === APIM_GATEWAY_ORIGIN ? origin : undefined;
  }
  return origin;
}

function normalizeProductionOrigin(value: string | undefined): string | undefined {
  if (!value?.trim()) return undefined;
  let origin: string;
  let parsed: URL;
  try {
    origin = secureBase(value.trim(), true);
    parsed = new URL(origin);
  } catch {
    return undefined;
  }
  if (parsed.protocol !== "https:" || parsed.hostname.endsWith(".") || LOOPBACK_HOSTS.has(parsed.hostname)) {
    return undefined;
  }
  return origin;
}

function extractRewriteOrigin(
  rewrites: ReadonlyArray<{ source: string; destination: string }>,
  source: string,
  expectedPath: string,
): string | undefined {
  const rule = rewrites.find(item => item.source === source);
  if (!rule) return undefined;
  let parsed: URL;
  try {
    parsed = new URL(rule.destination);
  } catch {
    return undefined;
  }
  if (
    parsed.protocol !== "https:" ||
    parsed.username ||
    parsed.password ||
    parsed.search ||
    parsed.hash ||
    parsed.hostname.endsWith(".") ||
    parsed.pathname !== expectedPath
  ) {
    return undefined;
  }
  return parsed.origin;
}

export const CONFIGURED_REWRITE_GATEWAY_ORIGIN = extractRewriteOrigin(
  vercelConfig.rewrites,
  "/api/v1/:path*",
  "/api/v1/:path*",
);

export const CONFIGURED_REWRITE_G7_API_BASE = (() => {
  const origin = extractRewriteOrigin(
    vercelConfig.rewrites,
    "/g7/api/v1/:path*",
    "/api/v1/:path*",
  );
  return origin ? `${origin}/api/v1` : undefined;
})();

function isVercelProxyHost(
  location: Pick<Location, "hostname" | "origin">,
  productionOrigin?: string,
): boolean {
  let current: URL;
  try {
    current = new URL(location.origin);
  } catch {
    return false;
  }
  if (current.protocol !== "https:" || LOOPBACK_HOSTS.has(current.hostname)) {
    return false;
  }
  const hostname = location.hostname.toLowerCase();
  if (hostname.endsWith(".vercel.app")) {
    return true;
  }
  const configuredProd = normalizeProductionOrigin(productionOrigin);
  return configuredProd !== undefined && current.origin === configuredProd;
}

// Deployment opt-in after verifying Backend #222 contracts at this origin.
// The flag defaults to false; it is not capability discovery or authorization.
// Azure APIM and its fixed Vercel proxy can be enabled after the compatible release.
export function supportsAdministrativeContracts(
  enabled: boolean,
  gateway: string | undefined,
): boolean {
  if (!enabled || !gateway) return false;
  return validateGatewayOrigin(gateway) !== undefined;
}

// Vercel proxies the backend fixed in vercel.json through /api/v1; local
// development and test environments keep their explicitly configured origin.
// Same-origin proxying only activates when VITE_GATEWAY_ORIGIN matches the
// active /api/v1/:path* rewrite destination so a variable-only rollback never
// silently routes traffic to the wrong backend.
export function resolveGatewayOrigin(
  configured: string | undefined,
  location: Pick<Location, "hostname" | "origin">,
  production: boolean,
  options?: ProxyResolutionOptions,
): string | undefined {
  if (!configured) return undefined;
  const origin = validateGatewayOrigin(configured);
  if (!origin) return undefined;
  const rewriteOrigin = options?.rewriteGatewayOrigin ?? CONFIGURED_REWRITE_GATEWAY_ORIGIN;
  return production &&
    isVercelProxyHost(location, options?.productionOrigin) &&
    rewriteOrigin !== undefined &&
    MANAGED_GATEWAY_ORIGINS.has(origin) &&
    origin === rewriteOrigin
    ? location.origin
    : origin;
}

export function resolveG7ApiBase(
  configured: string | undefined,
  location: Pick<Location, "hostname" | "origin">,
  production: boolean,
  options?: ProxyResolutionOptions,
): string | undefined {
  if (!configured) return undefined;
  let base: string;
  try {
    base = secureBase(configured);
  } catch {
    return undefined;
  }
  const rewriteG7Base = options?.rewriteG7ApiBase ?? CONFIGURED_REWRITE_G7_API_BASE ?? G7_PUBLIC_API_BASE;
  return production &&
    isVercelProxyHost(location, options?.productionOrigin) &&
    base === rewriteG7Base
    ? location.origin + "/g7/api/v1"
    : base;
}
