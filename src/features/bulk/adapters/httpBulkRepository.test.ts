import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { createHttpBulkRepository, type BulkHttpTransport } from "./httpBulkRepository";
import { BulkRepositoryError } from "../services/bulkErrors";

const sessionStub = {
  getAccessToken: vi.fn().mockResolvedValue("valid.access.token"),
  refreshAccessToken: vi.fn().mockResolvedValue(null),
  invalidateAccessToken: vi.fn(),
  snapshot: () => ({
    user: { id: "user-123", roles: [], displayName: "Tester", nombreCompleto: "Tester", correo: "tester@example.com" },
    expiresAt: null,
    mfa: false,
    busy: false,
    notice: "",
  }),
};

describe("createHttpBulkRepository (F1 y F2)", () => {
  it.each([
    { format: "CSV" as const, tipo: "ejemplo" as const, mime: "text/csv" },
    { format: "XLSX" as const, tipo: "ejemplo" as const, mime: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" },
    { format: "CSV" as const, tipo: "vacia" as const, mime: "text/csv" },
    { format: "XLSX" as const, tipo: "vacia" as const, mime: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" },
  ])("envía formato=$format y tipo=$tipo en getTemplate", async ({ format, tipo, mime }) => {
    const request = vi.fn().mockResolvedValue(
      new Response(new Blob(["sku,nombre\n"], { type: mime }), {
        status: 200,
        headers: { "content-type": mime },
      }),
    );
    const repo = createHttpBulkRepository({ request } as BulkHttpTransport, sessionStub);
    await repo.getTemplate(format, undefined, tipo);

    expect(request).toHaveBeenCalledWith(
      `/api/v1/carga-masiva/productos/plantilla?formato=${format}&tipo=${tipo}`,
      expect.objectContaining({ method: "GET" }),
    );
  });

  it.each([400, 409, 422])("prioriza problem.detail seguro y conserva code y correlation_id en HTTP %i", async (status) => {
    const corr = "11111111-2222-4333-8444-555555555555";
    const request = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          title: "Solicitud inválida",
          detail: "Fila 2: la columna categoria_id es obligatoria.",
          code: "PLANTILLA_INCOMPATIBLE",
          correlation_id: corr,
        }),
        { status, headers: { "content-type": "application/problem+json" } },
      ),
    );
    const repo = createHttpBulkRepository({ request } as BulkHttpTransport, sessionStub);

    await expect(repo.getImport("batch-1")).rejects.toMatchObject({
      name: "BulkRepositoryError",
      status,
      code: "PLANTILLA_INCOMPATIBLE",
      correlationId: corr,
      category: "rejected",
      message: "Fila 2: la columna categoria_id es obligatoria. (Código: PLANTILLA_INCOMPATIBLE)",
    });
  });

  it("usa problem.title cuando falta problem.detail en 422", async () => {
    const request = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({ title: "Archivo incompatible con plantilla v2", code: "PLANTILLA_V2_REQUERIDA" }),
        { status: 422, headers: { "content-type": "application/problem+json" } },
      ),
    );
    const repo = createHttpBulkRepository({ request } as BulkHttpTransport, sessionStub);

    await expect(repo.getImport("batch-1")).rejects.toMatchObject({
      status: 422,
      code: "PLANTILLA_V2_REQUERIDA",
      message: "Archivo incompatible con plantilla v2 (Código: PLANTILLA_V2_REQUERIDA)",
    });
  });

  it("sanitiza detail sensible (SQL/stack trace/URL privada) y cae a title seguro", async () => {
    const request = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          title: "Error de validación",
          detail: "SELECT * FROM bulk.batch_jobs WHERE id = 1; at Postgres.query (db.ts:42:10)",
          code: "VALIDATION_ERROR",
        }),
        { status: 400, headers: { "content-type": "application/problem+json" } },
      ),
    );
    const repo = createHttpBulkRepository({ request } as BulkHttpTransport, sessionStub);

    await expect(repo.getImport("batch-1")).rejects.toMatchObject({
      status: 400,
      code: "VALIDATION_ERROR",
      message: "Error de validación (Código: VALIDATION_ERROR)",
    });
  });

  it.each([
    { status: 401, category: "configuration", expectedSnippet: "rechazó el acceso" },
    { status: 403, category: "configuration", expectedSnippet: "no tiene permiso" },
    { status: 429, category: "rejected", expectedSnippet: "límite de solicitudes" },
    { status: 500, category: "communication", expectedSnippet: "No se pudo completar" },
    { status: 503, category: "communication", expectedSnippet: "no está disponible temporalmente" },
  ])("mantiene mensaje seguro fijo para HTTP $status aun si hay detail", async ({ status, category, expectedSnippet }) => {
    const request = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({ detail: "Detalle interno que no debe exponerse", code: "INTERNAL_ERR" }),
        { status, headers: { "content-type": "application/problem+json" } },
      ),
    );
    const repo = createHttpBulkRepository({ request } as BulkHttpTransport, sessionStub);

    let caught: unknown;
    try {
      await repo.getImport("batch-1");
    } catch (err) {
      caught = err;
    }
    expect(caught).toBeInstanceOf(BulkRepositoryError);
    const err = caught as BulkRepositoryError;
    expect(err.status).toBe(status);
    expect(err.category).toBe(category);
    expect(err.message).toContain(expectedSnippet);
    expect(err.message).not.toContain("Detalle interno");
  });

  it("maneja respuestas 422 sin Problem Details o con JSON malformado", async () => {
    const request = vi.fn().mockResolvedValue(
      new Response("<html>Bad Gateway</html>", { status: 422, headers: { "content-type": "text/html" } }),
    );
    const repo = createHttpBulkRepository({ request } as BulkHttpTransport, sessionStub);

    await expect(repo.getImport("batch-1")).rejects.toMatchObject({
      status: 422,
      code: "ERROR_HTTP",
      category: "rejected",
      message: "No se pudo completar la solicitud.",
    });
  });

  it("reemplaza problem.code con formato inseguro por ERROR_HTTP", async () => {
    const request = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          title: "Error de validación",
          detail: "Revisa los campos de la fila.",
          code: "ERR SELECT * FROM users",
        }),
        { status: 400, headers: { "content-type": "application/problem+json" } },
      ),
    );
    const repo = createHttpBulkRepository({ request } as BulkHttpTransport, sessionStub);

    await expect(repo.getImport("batch-1")).rejects.toMatchObject({
      status: 400,
      code: "ERROR_HTTP",
      message: "Revisa los campos de la fila.",
    });
  });

  it("sanitiza credenciales tipo AccountKey en problem.detail y mantiene limpio el código frente a scanBundleText", async () => {
    const request = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          title: "Error de solicitud",
          detail: "Fallo con AccountKey=superSecretValue123==",
          code: "INVALID_REQUEST",
        }),
        { status: 400, headers: { "content-type": "application/problem+json" } },
      ),
    );
    const repo = createHttpBulkRepository({ request } as BulkHttpTransport, sessionStub);

    await expect(repo.getImport("batch-1")).rejects.toMatchObject({
      status: 400,
      code: "INVALID_REQUEST",
      message: "Error de solicitud (Código: INVALID_REQUEST)",
    });

    const source = readFileSync(resolve(process.cwd(), "src/features/bulk/adapters/httpBulkRepository.ts"), "utf8");
    const runScan = (input: string) =>
      JSON.parse(
        execFileSync(
          process.execPath,
          [
            "--input-type=module",
            "-e",
            "import { readFileSync } from 'node:fs'; import { scanBundleText } from './scripts/h5/security/security-controls.mjs'; console.log(JSON.stringify(scanBundleText(readFileSync(0, 'utf8'))));",
          ],
          { input, encoding: "utf8" },
        ),
      ) as { status: string };

    expect(runScan(source).status).toBe("PASS");
    expect(runScan("DefaultEndpointsProtocol=https;AccountKey=secret==").status).toBe("FAIL");
  });
});
