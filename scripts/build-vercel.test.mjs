import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import {
  APIM_GATEWAY_ORIGIN,
  DIRECT_GATEWAY_ORIGIN,
  G7_PUBLIC_API_BASE,
  buildVercel,
  validateVercelRewriteConfig,
  vercelBuildEnvironment,
} from "./build-vercel.mjs";

test("H74-01: buildCommand usa el script y respeta el limite de 256 caracteres", async () => {
  const config = JSON.parse(await readFile(new URL("../vercel.json", import.meta.url), "utf8"));
  assert.equal(config.buildCommand, "node scripts/build-vercel.mjs");
  assert.ok(config.buildCommand.length <= 256);
});

test("el build aplica los valores por defecto solo si no estan definidos", () => {
  const original = {
    PATH: "existing-path",
    VITE_DATA_MODE: undefined,
    VITE_GATEWAY_ORIGIN: APIM_GATEWAY_ORIGIN,
    VITE_G7_API_BASE: "https://g7.example.test/api/v1",
  };
  assert.deepEqual(vercelBuildEnvironment(original), {
    PATH: "existing-path",
    VITE_DATA_MODE: "api",
    VITE_GATEWAY_ORIGIN: APIM_GATEWAY_ORIGIN,
    VITE_G7_API_BASE: "https://g7.example.test/api/v1",
    VITE_G6_READ_DEMO: "false",
    VITE_G6_ADMIN_API_ENABLED: "false",
  });
  assert.equal(original.VITE_DATA_MODE, undefined);
});

test("el entorno configurado tiene prioridad y llega intacto al build existente", () => {
  const configured = {
    VITE_DATA_MODE: "mock",
    VITE_GATEWAY_ORIGIN: "https://gateway.example.test",
    VITE_G7_API_BASE: "https://g7.example.test/api/v1",
    VITE_G6_READ_DEMO: "true",
    VITE_G6_ADMIN_API_ENABLED: "true",
    PATH: "existing-path",
  };
  let calls = 0;
  const status = buildVercel(configured, (command, options) => {
    calls++;
    assert.equal(command, "npm run build");
    assert.deepEqual(options.env, configured);
    assert.notEqual(options.env, configured);
    assert.equal(options.stdio, "inherit");
    assert.equal(options.shell, true);
    return { status: 0 };
  });
  assert.equal(status, 0);
  assert.equal(calls, 1);
});

test("un valor vacio definido no se sustituye silenciosamente por un default", () => {
  const configured = { VITE_DATA_MODE: "", VITE_GATEWAY_ORIGIN: "", VITE_G7_API_BASE: "", VITE_G6_READ_DEMO: "", VITE_G6_ADMIN_API_ENABLED: "" };
  assert.deepEqual(vercelBuildEnvironment(configured), configured);
});

test("el wrapper propaga fallos del build y termina en error si no hay estado", () => {
  assert.equal(buildVercel({ VITE_DATA_MODE: "mock" }, () => ({ status: 7 })), 7);
  assert.equal(buildVercel({ VITE_DATA_MODE: "mock" }, () => ({ status: null, signal: "SIGTERM" })), 1);
});

test("API acepta APIM oficial, rechaza orígenes inválidos y exige alineación con el rewrite de vercel.json", async () => {
  const config = JSON.parse(await readFile(new URL("../vercel.json", import.meta.url), "utf8"));
  const rewrite = config.rewrites.find(rule => rule.source === "/api/v1/:path*");
  const gateway = new URL(rewrite.destination);
  assert.equal(gateway.origin, APIM_GATEWAY_ORIGIN);
  assert.equal(gateway.pathname, "/api/v1/:path*");
  assert.equal(config.rewrites[0].source, "/g7/api/v1/:path*");
  assert.equal(config.rewrites[0].destination, `${G7_PUBLIC_API_BASE}/:path*`);
  assert.deepEqual(validateVercelRewriteConfig(config), {
    apiRewriteOrigin: APIM_GATEWAY_ORIGIN,
    g7RewriteBase: G7_PUBLIC_API_BASE,
  });

  assert.throws(() => vercelBuildEnvironment({}), /VITE_GATEWAY_ORIGIN/);
  assert.throws(() => vercelBuildEnvironment({ VITE_GATEWAY_ORIGIN: APIM_GATEWAY_ORIGIN }), /VITE_G7_API_BASE/);
  const env = { VITE_G7_API_BASE: G7_PUBLIC_API_BASE };
  assert.doesNotThrow(() => vercelBuildEnvironment({ ...env, VITE_GATEWAY_ORIGIN: APIM_GATEWAY_ORIGIN }));
  assert.doesNotThrow(() => vercelBuildEnvironment({
    ...env,
    VITE_GATEWAY_ORIGIN: APIM_GATEWAY_ORIGIN,
    VITE_G6_ADMIN_API_ENABLED: "true",
    VITE_PRODUCTION_ORIGIN: "https://productos.ejemplo.pe",
  }));

  // Deriva VITE_PRODUCTION_ORIGIN desde VERCEL_PROJECT_PRODUCTION_URL cuando Vercel compila
  const derived = vercelBuildEnvironment({
    ...env,
    VITE_GATEWAY_ORIGIN: APIM_GATEWAY_ORIGIN,
    VERCEL_PROJECT_PRODUCTION_URL: "productos.ejemplo.pe",
  });
  assert.equal(derived.VITE_PRODUCTION_ORIGIN, "https://productos.ejemplo.pe");

  // Rechaza otros hosts *.azure-api.net, esquemas inseguros, rutas extra, credenciales y puntos finales
  for (const origin of [
    "https://old.azure-api.net",
    "https://old.azure-api.net.",
    `${APIM_GATEWAY_ORIGIN}.`,
    `${APIM_GATEWAY_ORIGIN}/api/v1`,
    `${APIM_GATEWAY_ORIGIN}?x=1`,
    `${APIM_GATEWAY_ORIGIN}#frag`,
    `https://user:pass@apim-g6-productos-chile.azure-api.net`,
    "http://apim-g6-productos-chile.azure-api.net",
    "http://host.test",
    "https://host.test/api/v1",
  ]) {
    assert.throws(() => vercelBuildEnvironment({ ...env, VITE_GATEWAY_ORIGIN: origin }), /VITE_GATEWAY_ORIGIN/, origin);
  }

  // Rechaza VITE_G7_API_BASE y banderas inválidas
  for (const g7 of ["http://g7.example.test/api/v1", "https://user:pass@g7.example.test/api/v1", "https://g7.example.test", "https://g7.example.test/api/v1?x=1"]) {
    assert.throws(() => vercelBuildEnvironment({ VITE_GATEWAY_ORIGIN: APIM_GATEWAY_ORIGIN, VITE_G7_API_BASE: g7 }), /VITE_G7_API_BASE/, g7);
  }
  assert.throws(
    () => vercelBuildEnvironment({ ...env, VITE_GATEWAY_ORIGIN: APIM_GATEWAY_ORIGIN, VITE_G6_ADMIN_API_ENABLED: "yes" }),
    /VITE_G6_ADMIN_API_ENABLED/,
  );
  assert.throws(
    () => vercelBuildEnvironment({ ...env, VITE_GATEWAY_ORIGIN: APIM_GATEWAY_ORIGIN, VITE_PRODUCTION_ORIGIN: "http://productos.ejemplo.pe" }),
    /VITE_PRODUCTION_ORIGIN/,
  );
});

test("rollback coordinado: valida juntos VITE_GATEWAY_ORIGIN y el rewrite /api/v1/:path*", async () => {
  const apimConfig = JSON.parse(await readFile(new URL("../vercel.json", import.meta.url), "utf8"));
  const rollbackConfig = {
    ...apimConfig,
    rewrites: apimConfig.rewrites.map(rule =>
      rule.source === "/api/v1/:path*"
        ? { ...rule, destination: `${DIRECT_GATEWAY_ORIGIN}/api/v1/:path*` }
        : rule,
    ),
  };
  const env = { VITE_G7_API_BASE: G7_PUBLIC_API_BASE };

  // Cambiar solo la variable sin revertir vercel.json debe fallar
  assert.throws(
    () => vercelBuildEnvironment({ ...env, VITE_GATEWAY_ORIGIN: DIRECT_GATEWAY_ORIGIN }, apimConfig),
    /no coincide con el rewrite/,
  );
  // Revertir solo vercel.json sin cambiar la variable debe fallar
  assert.throws(
    () => vercelBuildEnvironment({ ...env, VITE_GATEWAY_ORIGIN: APIM_GATEWAY_ORIGIN }, rollbackConfig),
    /no coincide con el rewrite/,
  );
  // Rollback coordinado (variable + vercel.json apuntando al Gateway directo) pasa
  assert.doesNotThrow(
    () => vercelBuildEnvironment({ ...env, VITE_GATEWAY_ORIGIN: DIRECT_GATEWAY_ORIGIN }, rollbackConfig),
  );
});

test("SPA conserva rutas profundas y excluye assets y rutas API ausentes", async () => {
  const config = JSON.parse(await readFile(new URL("../vercel.json", import.meta.url), "utf8"));
  const navigation = new RegExp(`^${config.rewrites.at(-1).source}$`);
  for (const path of ["/inventario/umbrales", "/precios", "/productos/abc/editar", "/carga-masiva"]) assert.ok(navigation.test(path), path);
  for (const path of ["/assets/Missing.js", "/assets", "/favicon.ico", "/api/v1/unknown", "/g7/api/v1/unknown"]) assert.ok(!navigation.test(path), path);
});
