import { describe, expect, it, vi } from "vitest";
import { createAuthenticatedGatewayClient } from "../../app/config/authenticatedGatewayClient";
import {
  APIM_GATEWAY_ORIGIN,
  CONFIGURED_REWRITE_G7_API_BASE,
  CONFIGURED_REWRITE_GATEWAY_ORIGIN,
  DIRECT_GATEWAY_ORIGIN,
  G7_PUBLIC_API_BASE,
  resolveGatewayOrigin,
  resolveG7ApiBase,
} from "../../app/config/gatewayOrigin";

function createSessionMock(initialToken = "eyJhbGciOiJSUzI1NiJ9.payload.sig1") {
  return {
    getAccessToken: vi.fn(async () => initialToken),
    refreshAccessToken: vi.fn(async () => "eyJhbGciOiJSUzI1NiJ9.payload.sig2"),
    invalidateAccessToken: vi.fn(),
    getSessionVersion: vi.fn(() => 1),
  };
}

describe("integración de proxy APIM G6 H6 y rollback coordinado", () => {
  it("alinea vercel.json con APIM G6 y G7 sin duplicar /api/v1", () => {
    expect(CONFIGURED_REWRITE_GATEWAY_ORIGIN).toBe(APIM_GATEWAY_ORIGIN);
    expect(CONFIGURED_REWRITE_G7_API_BASE).toBe(G7_PUBLIC_API_BASE);
  });

  it("resuelve el proxy del mismo origen en .vercel.app y en el dominio de producción configurado", () => {
    const vercelProd = { hostname: "g6-productos-ofertas.vercel.app", origin: "https://g6-productos-ofertas.vercel.app" };
    const vercelPreview = { hostname: "g6-productos-ofertas-abc123.vercel.app", origin: "https://g6-productos-ofertas-abc123.vercel.app" };
    const customDomain = { hostname: "productos.empresa.pe", origin: "https://productos.empresa.pe" };

    expect(resolveGatewayOrigin(APIM_GATEWAY_ORIGIN, vercelProd, true)).toBe(vercelProd.origin);
    expect(resolveGatewayOrigin(APIM_GATEWAY_ORIGIN, vercelPreview, true)).toBe(vercelPreview.origin);
    expect(resolveGatewayOrigin(APIM_GATEWAY_ORIGIN, customDomain, true, { productionOrigin: customDomain.origin })).toBe(customDomain.origin);
    expect(resolveG7ApiBase(G7_PUBLIC_API_BASE, customDomain, true, { productionOrigin: customDomain.origin })).toBe(`${customDomain.origin}/g7/api/v1`);

    // Un dominio no configurado no activa el proxy silenciosamente
    expect(resolveGatewayOrigin(APIM_GATEWAY_ORIGIN, customDomain, true)).toBe(APIM_GATEWAY_ORIGIN);
    expect(resolveG7ApiBase(G7_PUBLIC_API_BASE, customDomain, true)).toBe(G7_PUBLIC_API_BASE);
  });

  it("conserva desarrollo local, preview loopback y opción explícita de rollback al Gateway directo", () => {
    const devLoc = { hostname: "localhost", origin: "http://localhost:5173" };
    const previewLoc = { hostname: "127.0.0.1", origin: "http://127.0.0.1:5174" };
    const vercelProd = { hostname: "g6-productos-ofertas.vercel.app", origin: "https://g6-productos-ofertas.vercel.app" };

    expect(resolveGatewayOrigin(APIM_GATEWAY_ORIGIN, devLoc, false)).toBe(APIM_GATEWAY_ORIGIN);
    expect(resolveGatewayOrigin(APIM_GATEWAY_ORIGIN, previewLoc, true)).toBe(APIM_GATEWAY_ORIGIN);

    // Si solo cambia la variable al Gateway directo mientras vercel.json apunta a APIM, no usa el proxy
    expect(resolveGatewayOrigin(DIRECT_GATEWAY_ORIGIN, vercelProd, true)).toBe(DIRECT_GATEWAY_ORIGIN);
    // Si código/rewrite y variable se revierten juntos al Gateway directo, sí usa el proxy del mismo origen
    expect(
      resolveGatewayOrigin(DIRECT_GATEWAY_ORIGIN, vercelProd, true, { rewriteGatewayOrigin: DIRECT_GATEWAY_ORIGIN }),
    ).toBe(vercelProd.origin);
  });

  it("propaga Authorization, X-Correlation-Id, Idempotency-Key, query y JSON a través del origen resuelto", async () => {
    const vercelProd = { hostname: "g6-productos-ofertas.vercel.app", origin: "https://g6-productos-ofertas.vercel.app" };
    const resolved = resolveGatewayOrigin(APIM_GATEWAY_ORIGIN, vercelProd, true)!;
    const session = createSessionMock();
    const captured: Array<{ url: string; init: RequestInit | undefined }> = [];
    const fetcher = vi.fn<typeof fetch>(async (input, init) => {
      captured.push({ url: String(input), init });
      return Response.json({ items: [] }, { status: 200, headers: { "X-Correlation-Id": "11111111-2222-4333-8444-555555555555" } });
    });

    const client = createAuthenticatedGatewayClient(resolved, session, fetcher);
    const response = await client.request("/api/v1/productos?canal=MARKETPLACE&pagina=1", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Correlation-Id": "11111111-2222-4333-8444-555555555555",
        "Idempotency-Key": "idem-h6-001",
      },
      body: JSON.stringify({ nombre: "Demo" }),
    });

    expect(response.status).toBe(200);
    expect(captured).toHaveLength(1);
    expect(captured[0]!.url).toBe("https://g6-productos-ofertas.vercel.app/api/v1/productos?canal=MARKETPLACE&pagina=1");
    expect(captured[0]!.url).not.toContain("/api/v1/api/v1/");
    const headers = new Headers(captured[0]!.init?.headers);
    expect(headers.get("Authorization")).toBe("Bearer eyJhbGciOiJSUzI1NiJ9.payload.sig1");
    expect(headers.get("X-Correlation-Id")).toBe("11111111-2222-4333-8444-555555555555");
    expect(headers.get("Idempotency-Key")).toBe("idem-h6-001");
    expect(headers.get("Content-Type")).toBe("application/json");
    expect(captured[0]!.init?.credentials).toBe("omit");
    expect(captured[0]!.init?.redirect).toBe("error");
    expect(captured[0]!.init?.cache).toBe("no-store");
  });

  it("conserva cargas multipart/form-data y descargas adjuntas sin corromper cabeceras", async () => {
    const vercelProd = { hostname: "g6-productos-ofertas.vercel.app", origin: "https://g6-productos-ofertas.vercel.app" };
    const resolved = resolveGatewayOrigin(APIM_GATEWAY_ORIGIN, vercelProd, true)!;
    const session = createSessionMock();
    const calls: Array<{ url: string; init: RequestInit | undefined }> = [];
    const fetcher = vi.fn<typeof fetch>(async (input, init) => {
      calls.push({ url: String(input), init });
      if (String(input).endsWith("/productos/imagenes")) {
        return Response.json({ url: "https://cdn.example.test/img.png" }, { status: 201 });
      }
      return new Response("sku,precio\nSKU-1,19.90\n", {
        status: 200,
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": 'attachment; filename="exportacion.csv"',
          "X-Correlation-Id": "22222222-2222-4333-8444-555555555555",
        },
      });
    });

    const client = createAuthenticatedGatewayClient(resolved, session, fetcher);
    const formData = new FormData();
    formData.append("archivo", new Blob(["png-bytes"], { type: "image/png" }), "producto.png");
    const upload = await client.request("/api/v1/productos/imagenes", {
      method: "POST",
      body: formData,
    });
    expect(upload.status).toBe(201);
    expect(calls[0]!.init?.body).toBe(formData);
    expect(new Headers(calls[0]!.init?.headers).get("Content-Type")).toBeNull();

    const download = await client.request("/api/v1/carga-masiva/productos/exportaciones/exp-1/archivo", {
      method: "GET",
      headers: { Accept: "text/csv" },
    });
    expect(download.status).toBe(200);
    expect(download.headers.get("Content-Disposition")).toContain("exportacion.csv");
    expect(await download.text()).toContain("SKU-1,19.90");
  });

  it.each([
    { status: 401, code: "TOKEN_INVALIDO", expectedCalls: 2, method: "GET" as const },
    { status: 401, code: "TOKEN_INVALIDO", expectedCalls: 1, method: "POST" as const },
    { status: 403, code: "SCOPE_INSUFICIENTE", expectedCalls: 1, method: "GET" as const },
    { status: 404, code: "NO_ENCONTRADO", expectedCalls: 1, method: "GET" as const },
    { status: 429, code: "LIMITE_EXCEDIDO", expectedCalls: 1, method: "GET" as const },
    { status: 500, code: "ERROR_INTERNO", expectedCalls: 1, method: "GET" as const },
    { status: 502, code: "BAD_GATEWAY", expectedCalls: 1, method: "GET" as const },
    { status: 503, code: "NO_DISPONIBLE", expectedCalls: 1, method: "GET" as const },
  ])("propaga correctamente HTTP $status ($method) a través del proxy sin reintentos indebidos", async ({ status, code, expectedCalls, method }) => {
    const vercelProd = { hostname: "g6-productos-ofertas.vercel.app", origin: "https://g6-productos-ofertas.vercel.app" };
    const resolved = resolveGatewayOrigin(APIM_GATEWAY_ORIGIN, vercelProd, true)!;
    const session = createSessionMock();
    const fetcher = vi.fn<typeof fetch>(async () =>
      Response.json(
        { type: "about:blank", status, code },
        {
          status,
          headers: {
            "Content-Type": "application/problem+json",
            ...(status === 429 ? { "Retry-After": "57" } : {}),
          },
        },
      ),
    );
    const client = createAuthenticatedGatewayClient(resolved, session, fetcher);
    const res = await client.request("/api/v1/precios/administracion/productos/00000000-0000-4000-8000-000000000001", {
      method,
    });
    expect(res.status).toBe(status);
    expect(fetcher).toHaveBeenCalledTimes(expectedCalls);
    if (status === 429) {
      expect(res.headers.get("Retry-After")).toBe("57");
    }
  });
});
