// Isolated HTTP model using Vercel's official route conversion. No deployment.
// Run with npm exec --package=@vercel/routing-utils@6.6.1 -- node scripts/check-vercel-assets.mjs
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { once } from "node:events";
import { readFile, readdir } from "node:fs/promises";
import { existsSync } from "node:fs";
import { delimiter, resolve } from "node:path";
import { createRequire } from "node:module";

const APIM_ORIGIN = "https://apim-g6-productos-chile.azure-api.net";
const G7_ORIGIN = "https://g7-auth-service.onrender.com";

const packageRoot = process.env.PATH.split(delimiter)
  .map(path => resolve(path, "../@vercel/routing-utils"))
  .find(path => existsSync(resolve(path, "package.json")));
assert.ok(packageRoot, "Run with the pinned @vercel/routing-utils package.");
const require = createRequire(import.meta.url);
const { getTransformedRoutes } = require(packageRoot);
const config = JSON.parse(await readFile("vercel.json", "utf8"));
const converted = getTransformedRoutes(config);
assert.equal(converted.error, null);
const fallback = converted.routes.find(route => route.dest === "/index.html");
assert.ok(fallback, "The official converter must retain the SPA fallback.");
const navigation = new RegExp(fallback.src);
const apimRoute = converted.routes.find(route => route.dest?.startsWith(`${APIM_ORIGIN}/api/v1/`));
assert.ok(apimRoute, "El rewrite API debe apuntar al APIM G6 en Azure Chile Central.");
assert.match(apimRoute.dest, /^https:\/\/apim-g6-productos-chile\.azure-api\.net\/api\/v1\/(?:\$1|\$path\*?)$/);
const g7Route = converted.routes.find(route => route.dest?.startsWith(`${G7_ORIGIN}/api/v1/`));
assert.ok(g7Route, "El rewrite G7 debe conservar el destino oficial de Seguridad.");
assert.equal(navigation.test("/api/v1/carga-masiva/productos/exportaciones"), false);
assert.equal(navigation.test("/g7/api/v1/auth/login"), false);

const js = (await readdir("dist/assets")).find(file => file.endsWith(".js"));
assert.ok(js, "Build the application before validating its assets.");

// Upstream mock simulating APIM/G7 behind Vercel's transformed rewrite rules
const upstreamLog = [];
const upstream = createServer(async (req, res) => {
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  const body = Buffer.concat(chunks);
  upstreamLog.push({
    method: req.method,
    url: req.url,
    headers: req.headers,
    bodyText: body.toString("utf8"),
  });
  const parsed = new URL(req.url, "http://upstream.local");
  const correlation = req.headers["x-correlation-id"] ?? "generated-corr-id";
  res.setHeader("X-Correlation-Id", String(correlation));
  if (parsed.pathname === "/api/v1/productos" && req.method === "GET") {
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ ok: true, query: parsed.search }));
    return;
  }
  if (parsed.pathname === "/api/v1/productos/imagenes" && req.method === "POST") {
    res.writeHead(201, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ receivedContentType: req.headers["content-type"], bytes: body.length }));
    return;
  }
  if (parsed.pathname === "/api/v1/carga-masiva/productos/plantilla" && req.method === "GET") {
    res.writeHead(200, {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": 'attachment; filename="plantilla.csv"',
    });
    res.end("sku,nombre\nSKU-1,Demo\n");
    return;
  }
  const statusMatch = parsed.pathname.match(/^\/api\/v1\/status\/(\d{3})$/);
  if (statusMatch) {
    const code = Number(statusMatch[1]);
    const extra = code === 429 ? { "Retry-After": "57" } : {};
    res.writeHead(code, { "Content-Type": "application/problem+json", ...extra });
    res.end(JSON.stringify({ status: code, correlationId: correlation }));
    return;
  }
  res.writeHead(404, { "Content-Type": "application/problem+json" });
  res.end(JSON.stringify({ status: 404 }));
});
upstream.listen(0, "127.0.0.1");
await once(upstream, "listening");
const upstreamBase = `http://127.0.0.1:${upstream.address().port}`;

const apimRegex = new RegExp(apimRoute.src);
const server = createServer(async (request, response) => {
  const parsedUrl = new URL(request.url, "http://localhost");
  const path = parsedUrl.pathname;
  for (const route of converted.routes) {
    if (route.headers && new RegExp(route.src).test(path)) {
      for (const [key, value] of Object.entries(route.headers)) response.setHeader(key, value);
    }
  }
  const apimMatch = apimRegex.exec(path);
  if (apimMatch) {
    const capturedPath = apimMatch.groups?.path ?? apimMatch[1] ?? "";
    const rewrittenDest = apimRoute.dest.replace(/\$1|\$path\*?/, capturedPath);
    const rewrittenUrl = new URL(rewrittenDest);
    assert.equal(rewrittenUrl.origin, APIM_ORIGIN);
    assert.ok(rewrittenUrl.pathname.startsWith("/api/v1/"), rewrittenUrl.pathname);
    assert.ok(!rewrittenUrl.pathname.startsWith("/api/v1/api/v1/"), `Prefijo duplicado: ${rewrittenUrl.pathname}`);

    const reqChunks = [];
    for await (const chunk of request) reqChunks.push(chunk);
    const reqBody = Buffer.concat(reqChunks);
    const forwardHeaders = { ...request.headers };
    delete forwardHeaders.host;
    const upstreamRes = await fetch(`${upstreamBase}${rewrittenUrl.pathname}${parsedUrl.search}`, {
      method: request.method,
      headers: forwardHeaders,
      body: ["GET", "HEAD"].includes(request.method) ? undefined : reqBody,
    });
    for (const [key, value] of upstreamRes.headers.entries()) {
      if (key.toLowerCase() !== "cache-control") response.setHeader(key, value);
    }
    response.statusCode = upstreamRes.status;
    response.end(Buffer.from(await upstreamRes.arrayBuffer()));
    return;
  }
  let file = resolve("dist", `.${path}`);
  if (!existsSync(file) && navigation.test(path)) file = resolve("dist/index.html");
  try {
    const content = await readFile(file);
    response.setHeader("Content-Type", file.endsWith(".js") ? "text/javascript; charset=utf-8" : "text/html; charset=utf-8");
    response.end(content);
  } catch { response.writeHead(404, { "Content-Type": "text/plain" }).end("Not found"); }
});
server.listen(0, "127.0.0.1");
await once(server, "listening");
try {
  const base = `http://127.0.0.1:${server.address().port}`;
  for (const path of ["/inventario/umbrales", "/precios", "/productos/abc/editar"]) {
    const response = await fetch(base + path);
    assert.equal(response.status, 200);
    assert.match(response.headers.get("content-type"), /text\/html/);
    assert.match(response.headers.get("cache-control"), /no-store/);
    assert.match(response.headers.get("content-security-policy"), /script-src 'self'/);
    assert.match(response.headers.get("content-security-policy"), /frame-ancestors 'none'/);
    assert.match(await response.text(), /<script[^>]+src="\/assets\/.+\.js"/);
  }
  const asset = await fetch(`${base}/assets/${js}`);
  assert.equal(asset.status, 200);
  assert.match(asset.headers.get("content-type"), /javascript/);
  assert.match(asset.headers.get("cache-control"), /immutable/);
  assert.doesNotMatch((await asset.text()).slice(0, 100), /<!doctype html/i);
  const missing = await fetch(`${base}/assets/Missing-previous-version.js`);
  assert.equal(missing.status, 404);
  assert.doesNotMatch(missing.headers.get("content-type"), /html/);
  assert.doesNotMatch(await missing.text(), /<html|<!doctype/i);

  // Verify JSON + query + Authorization + X-Correlation-Id + Idempotency-Key + private, no-store
  const corr = "11111111-2222-4333-8444-555555555555";
  const jsonRes = await fetch(`${base}/api/v1/productos?canal=MARKETPLACE&pagina=2`, {
    headers: {
      Authorization: "Bearer header.payload.sig",
      "X-Correlation-Id": corr,
      "Idempotency-Key": "idem-001",
    },
  });
  assert.equal(jsonRes.status, 200);
  assert.equal(jsonRes.headers.get("cache-control"), "private, no-store");
  assert.equal(jsonRes.headers.get("x-correlation-id"), corr);
  assert.deepEqual(await jsonRes.json(), { ok: true, query: "?canal=MARKETPLACE&pagina=2" });
  const lastJson = upstreamLog.at(-1);
  assert.equal(lastJson.url, "/api/v1/productos?canal=MARKETPLACE&pagina=2");
  assert.equal(lastJson.headers.authorization, "Bearer header.payload.sig");
  assert.equal(lastJson.headers["x-correlation-id"], corr);
  assert.equal(lastJson.headers["idempotency-key"], "idem-001");

  // Verify multipart/form-data upload through /api/v1/:path*
  const form = new FormData();
  form.append("archivo", new Blob(["imagen-demo"], { type: "image/png" }), "foto.png");
  const mpRes = await fetch(`${base}/api/v1/productos/imagenes`, {
    method: "POST",
    headers: { Authorization: "Bearer header.payload.sig", "X-Correlation-Id": corr },
    body: form,
  });
  assert.equal(mpRes.status, 201);
  assert.equal(mpRes.headers.get("cache-control"), "private, no-store");
  const mpJson = await mpRes.json();
  assert.match(mpJson.receivedContentType, /^multipart\/form-data; boundary=/);
  assert.ok(mpJson.bytes > 0);

  // Verify CSV attachment download
  const dlRes = await fetch(`${base}/api/v1/carga-masiva/productos/plantilla`, {
    headers: { Authorization: "Bearer header.payload.sig", "X-Correlation-Id": corr },
  });
  assert.equal(dlRes.status, 200);
  assert.equal(dlRes.headers.get("cache-control"), "private, no-store");
  assert.match(dlRes.headers.get("content-disposition"), /plantilla\.csv/);
  assert.match(await dlRes.text(), /^sku,nombre/);

  // Verify 401/403/404/429/502/503 pass-through
  for (const code of [401, 403, 404, 429, 502, 503]) {
    const errRes = await fetch(`${base}/api/v1/status/${code}`, {
      headers: { "X-Correlation-Id": corr },
    });
    assert.equal(errRes.status, code);
    assert.equal(errRes.headers.get("cache-control"), "private, no-store");
    assert.equal(errRes.headers.get("x-correlation-id"), corr);
    if (code === 429) assert.equal(errRes.headers.get("retry-after"), "57");
  }

  console.log("PASS: rewrite APIM (/api/v1 sin duplicar prefijo), G7, JSON, multipart, descargas, 401/403/404/429/5xx, rutas SPA con CSP y no-store, assets inmutables y 404 de chunks ausentes. Ejecución local.");
} finally {
  server.closeAllConnections();
  upstream.closeAllConnections();
  await Promise.all([
    new Promise(resolve => server.close(resolve)),
    new Promise(resolve => upstream.close(resolve)),
  ]);
}
