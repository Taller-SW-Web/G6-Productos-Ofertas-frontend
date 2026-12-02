import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mockBulkRepository } from "../src/features/bulk/adapters/mockBulkRepository";
import { createHttpBulkRepository, mapReconciliation, mapResumeAccepted, type BulkHttpTransport } from "../src/features/bulk/adapters/httpBulkRepository";
import { hasBulkCapabilityEvidence, verifyBulkHomologationManifest } from "../src/features/bulk/adapters/bulkHomologationManifest";
import { BulkRepositoryError, createBulkRepository } from "../src/features/bulk/services/bulkService";
import { canRequestImportReport } from "../src/features/bulk/services/bulkRepository";
import { canMockProvideImportReport } from "../src/features/bulk/services/reportAvailability";
import { isBulkProviderConfigured } from "../src/features/bulk/services/bulkProviderStatus";
import { getQueuedBatchDescription, getUnknownRowCountDescription } from "../src/features/bulk/components/batchStatusMessages";
import {
  canDownloadExport,
  canResumeBatch,
  confirmsBulkResumeProgress,
  getBulkPollDelay,
  hasReconcilableOperations,
  isExportSnapshotStale,
  resumeBatchWhenAllowed,
  selectBatchQueryView,
  shouldPollBatch,
  shouldPollExport,
} from "../src/features/bulk/hooks/bulkQueryState";
import { getDownloadFailureMessage, getUnavailableDownloadMessage } from "../src/features/bulk/services/downloadMessages";
import { AdmissionCoordinator, LatestTaskCoordinator, runSingleFlight } from "../src/features/bulk/utils/asyncGuards";
import { getBulkResumeIntent, getOrCreateBulkResumeRequest, hasAcceptedBulkResumeForBatch, markBulkResumeAccepted } from "../src/features/bulk/utils/bulkResumeIntent";
import { reconcileBulkAdmission } from "../src/features/bulk/services/bulkAdmissionRecovery";
import { BULK_TEMPLATE_V2_HEADERS, checkLocalFile, parseCsvSafely } from "../src/features/bulk/utils/localFileCheck";
import { getGenuineMinimalXlsxArrayBuffer } from "./fixtures/genuineXlsxFixture";
import { MOCK_CSV_SAMPLE_DATA, mockBatches, mockExports } from "../src/features/bulk/mocks/bulkFixtures";
import { parseCsvRecords } from "../src/features/bulk/adapters/mockBulkRepository";
import {
  generateAuditPdf,
  parsePdfStructure,
} from "../src/features/price-audit/adapters/mockAuditRepository";
import type { AuditEntry, AuditFilters } from "../src/features/price-audit/services/auditRepository";
import { createMemoryStorage, createRejectingStorage, fakeOwnerA, fakeOwnerB } from "./fixtures/h4Controlled";

const testSession = {
  snapshot: () => ({ user: { id: "g7-bulk-unit-owner", nombreCompleto: "Usuario de pruebas", correo: "bulk-unit@example.invalid", roles: [] }, mfa: false, busy: false, notice: "", expiresAt: null }),
  getAccessToken: async () => "header.payload.signature",
  refreshAccessToken: async () => null,
  invalidateAccessToken: () => undefined,
};
describe("adaptador HTTP de Bulk", () => {
  beforeEach(() => { vi.stubGlobal("sessionStorage", createMemoryStorage()); });

  it("mantiene conciliación, replay y reanudación deshabilitados sin evidencia independiente", async () => {
    const request = vi.fn(async () => Response.json({}));
    const repository = createHttpBulkRepository({ request }, testSession, {
      reconciliationEnabled: true, replayEnabled: true, resumeEnabled: true,
    });
    expect(repository.reconciliationEnabled).toBe(false);
    expect(repository.replaySupported).toBe(false);
    expect(repository.resumeSupported).toBe(false);
    await expect(repository.reconcileImport?.("11111111-1111-4111-8111-111111111111", "g7-bulk-unit-owner")).rejects.toMatchObject({ category: "configuration" });
    await expect(repository.replayImport?.(new File(["abc"], "a.csv"), {
      owner: "g7-bulk-unit-owner", contentHash: "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad", correlationId: "11111111-1111-4111-8111-111111111111",
    }, true)).rejects.toMatchObject({ category: "configuration" });
    await expect(repository.resumeImport("11111111-1111-4111-8111-111111111111", undefined, { correlationId: "33333333-3333-4333-8333-333333333333", motivo: null })).rejects.toMatchObject({ code: "RETRY_PROTOCOL_NOT_APPROVED" });
    expect(request).not.toHaveBeenCalled();
  });

  it("valida por separado la correlación original de conciliación", () => {
    const correlationId = "11111111-1111-4111-8111-111111111111";
    const batchId = "22222222-2222-4222-8222-222222222222";
    expect(mapReconciliation({ batch_id: batchId, correlation_id: correlationId, status: "QUEUED", template_version: 2 }, correlationId))
      .toEqual({ batch_id: batchId, correlation_id: correlationId, status: "QUEUED", template_version: 2 });
    expect(() => mapReconciliation({ batch_id: batchId, correlation_id: "33333333-3333-4333-8333-333333333333", status: "QUEUED", template_version: 2 }, correlationId)).toThrow();
  });

  it("valida el recibo 202 de retry separado de la correlación de la solicitud idempotente", () => {
    const batchId = "22222222-2222-4222-8222-222222222222";
    const originalCorrelation = "11111111-1111-4111-8111-111111111111";
    const retryCorrelation = "33333333-3333-4333-8333-333333333333";
    const accepted = { batch_id: batchId, correlation_id: originalCorrelation, status: "QUEUED", template_version: 2 };
    expect(retryCorrelation).not.toBe(accepted.correlation_id);
    expect(mapResumeAccepted(accepted, batchId, originalCorrelation)).toEqual(accepted);
    expect(() => mapResumeAccepted(accepted, batchId, retryCorrelation)).toThrow();
    expect(() => mapResumeAccepted({ ...accepted, batch_id: retryCorrelation }, batchId)).toThrow();
    expect(() => mapResumeAccepted({ ...accepted, correlation_id: "not-a-uuid" }, batchId)).toThrow();
    expect(() => mapResumeAccepted({ batch_id: batchId, correlation_id: originalCorrelation }, batchId)).toThrow();
  });

  it("no acepta un manifiesto ausente, malformado o distinto de la release autorizada", async () => {
    await expect(verifyBulkHomologationManifest({})).resolves.toBeUndefined();
    await expect(verifyBulkHomologationManifest({
      manifestJson: JSON.stringify({ schemaVersion: 1, approvalStatus: "APPROVED", releaseId: "release-a", authenticatedIntegrationEvidenceSha256: "a".repeat(64) }),
      authorizedReleaseId: "release-a",
      authorizedManifestSha256: "b".repeat(64),
    })).resolves.toBeUndefined();
    await expect(verifyBulkHomologationManifest({
      manifestJson: "{not-json",
      authorizedReleaseId: "release-a",
      authorizedManifestSha256: "a".repeat(64),
    })).resolves.toBeUndefined();
    const incompatibleContractManifest = {
      schemaVersion: 1, approvalStatus: "APPROVED", releaseId: "release-a",
      openApiVersion: "0.7.0-rc.2", asyncApiVersion: "0.7.0-rc.2",
      docsSha: "a".repeat(40), backendSha: "b".repeat(40), catalogConsumerSha: "c".repeat(40),
      reconciliationOperation: "GET /api/v1/carga-masiva/productos/importaciones/por-correlacion/{correlationId}",
      retryProtocol: "BULK_RETRY_V1", retryDomains: ["CATALOGO"], concurrentReplayIdempotency: true,
      authenticatedIntegrationEvidenceSha256: "d".repeat(64), concurrentReplayEvidenceSha256: "e".repeat(64), resumeProtocolEvidenceSha256: "f".repeat(64),
    };
    await expect(verifyBulkHomologationManifest({
      manifestJson: JSON.stringify(incompatibleContractManifest),
      authorizedReleaseId: "release-a",
      authorizedManifestSha256: "a".repeat(64),
    })).resolves.toBeUndefined();
  });

  it("homologa capacidades por evidencia independiente y exige digest de release autorizado", async () => {
    const manifest = {
      schemaVersion: 2, approvalStatus: "APPROVED", releaseId: "release-rc3",
      openApiVersion: "0.7.0-rc.3", asyncApiVersion: "0.7.0-rc.3",
      docsSha: "a".repeat(40), backendSha: "b".repeat(40),
      reconciliation: {
        operation: "GET /api/v1/carga-masiva/productos/importaciones/por-correlacion/{correlationId}",
        authenticatedIntegrationEvidenceSha256: "d".repeat(64),
      },
    };
    const canonical = JSON.stringify(manifest);
    const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(canonical)));
    const sha256 = [...digest].map((byte) => byte.toString(16).padStart(2, "0")).join("");
    const verified = await verifyBulkHomologationManifest({ manifestJson: JSON.stringify(manifest), authorizedReleaseId: "release-rc3", authorizedManifestSha256: sha256 });
    expect(hasBulkCapabilityEvidence(verified, "reconciliation")).toBe(true);
    expect(hasBulkCapabilityEvidence(verified, "replay")).toBe(false);
    expect(hasBulkCapabilityEvidence(verified, "catalogRetry")).toBe(false);
    const request = vi.fn(async () => Response.json({}));
    const repository = createHttpBulkRepository({ request }, testSession, { reconciliationEnabled: true, replayEnabled: true, resumeEnabled: true, homologationManifest: verified });
    expect(repository.reconciliationEnabled).toBe(true);
    expect(repository.replaySupported).toBe(false);
    expect(repository.resumeSupported).toBe(false);
    const untrusted = createHttpBulkRepository({ request }, testSession, { reconciliationEnabled: true, replayEnabled: true, resumeEnabled: true });
    expect(untrusted.reconciliationEnabled).toBe(false);
    expect(untrusted.replaySupported).toBe(false);
    expect(untrusted.resumeSupported).toBe(false);
    expect(request).not.toHaveBeenCalled();

    const withReplay = {
      ...manifest,
      replay: { concurrentIdempotency: true, evidenceSha256: "e".repeat(64) },
    };
    const replayDigestBytes = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(JSON.stringify(withReplay))));
    const replayDigest = [...replayDigestBytes].map((byte) => byte.toString(16).padStart(2, "0")).join("");
    const replayVerified = await verifyBulkHomologationManifest({ manifestJson: JSON.stringify(withReplay), authorizedReleaseId: "release-rc3", authorizedManifestSha256: replayDigest });
    expect(hasBulkCapabilityEvidence(replayVerified, "reconciliation")).toBe(true);
    expect(hasBulkCapabilityEvidence(replayVerified, "replay")).toBe(true);
    expect(hasBulkCapabilityEvidence(replayVerified, "catalogRetry")).toBe(false);

    const withCatalog = {
      schemaVersion: 2, approvalStatus: "APPROVED", releaseId: "release-catalog",
      openApiVersion: "0.7.0-rc.3", asyncApiVersion: "0.7.0-rc.3",
      docsSha: "a".repeat(40), backendSha: "b".repeat(40),
      catalogRetry: { catalogConsumerSha: "c".repeat(40), protocol: "BULK_RETRY_V1", domains: ["CATALOGO"], v4v2EvidenceSha256: "f".repeat(64) },
    };
    const catalogDigestBytes = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(JSON.stringify(withCatalog))));
    const catalogDigest = [...catalogDigestBytes].map((byte) => byte.toString(16).padStart(2, "0")).join("");
    const catalogVerified = await verifyBulkHomologationManifest({ manifestJson: JSON.stringify(withCatalog), authorizedReleaseId: "release-catalog", authorizedManifestSha256: catalogDigest });
    expect(hasBulkCapabilityEvidence(catalogVerified, "reconciliation")).toBe(false);
    expect(hasBulkCapabilityEvidence(catalogVerified, "replay")).toBe(false);
    expect(hasBulkCapabilityEvidence(catalogVerified, "catalogRetry")).toBe(true);
  });

  it("valida un vector SHA-256 independiente y persiste la intención completa antes del POST", async () => {
    const values = new Map<string, string>();
    const storage = {
      getItem: (key: string) => values.get(key) ?? null,
      setItem: (key: string, value: string) => { values.set(key, value); },
      removeItem: (key: string) => { values.delete(key); },
      clear: () => values.clear(),
      key: (index: number) => [...values.keys()][index] ?? null,
      get length() { return values.size; },
    };
    vi.stubGlobal("sessionStorage", storage);
    const owner = "g7-user-fixture-a";
    const correlationId = "11111111-1111-4111-8111-111111111111";
    const contentHash = "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad";
    const batchId = "99999999-9999-4999-8999-999999999999";
    const session = { ...testSession, snapshot: () => ({ user: { id: owner, nombreCompleto: "Usuario de prueba", correo: "bulk-a@example.invalid", roles: [] }, mfa: false, busy: false, notice: "", expiresAt: null }) };
    const request = vi.fn(async () => {
      const marker = JSON.parse(storage.getItem(`g6:bulk:import-pending:${encodeURIComponent(owner)}:${encodeURIComponent(correlationId)}`) ?? "null") as Record<string, unknown> | null;
      expect(marker).toMatchObject({ userId: owner, correlationId, contentHash, state: "IN_FLIGHT" });
      expect(marker).not.toHaveProperty("expectedBatchId");
      return new Response(JSON.stringify({ batch_id: batchId, status: "QUEUED", template_version: 2, correlation_id: correlationId }), { status: 202, headers: { "content-type": "application/json" } });
    });
    try {
      const repository = createHttpBulkRepository({ request }, session);
      const result = await repository.createImport(new File(["abc"], "fixture.csv"), {
        owner, correlationId, contentHash,
      });
      expect(result.batch_id).toBe(batchId);
      expect(request).toHaveBeenCalledOnce();
      expect(storage.length).toBe(0);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("bloquea la readmisión incierta sin inventar un batchId ni consultar por correlación", async () => {
    const values = new Map<string, string>();
    const storage = {
      getItem: (key: string) => values.get(key) ?? null,
      setItem: (key: string, value: string) => { values.set(key, value); },
      removeItem: (key: string) => { values.delete(key); },
      clear: () => values.clear(),
      key: (index: number) => [...values.keys()][index] ?? null,
      get length() { return values.size; },
    };
    vi.stubGlobal("sessionStorage", storage);
    const owner = "g7-user-fixture-a";
    const correlationId = "11111111-1111-4111-8111-111111111111";
    const request = vi.fn(async () => { throw new Error("timeout luego del despacho"); });
    try {
      const repository = createHttpBulkRepository({ request }, { ...testSession, snapshot: () => ({ user: { id: owner, nombreCompleto: "Usuario de prueba", correo: "bulk-a@example.invalid", roles: [] }, mfa: false, busy: false, notice: "", expiresAt: null }) });
      const file = new File(["abc"], "fixture.csv");
      const intent = {
        owner, correlationId, contentHash: "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad",
      };
      await expect(repository.createImport(file, intent)).rejects.toMatchObject({ category: "unknown" });
      expect(storage.length).toBe(1);
      await expect(repository.createImport(file, intent)).rejects.toMatchObject({ category: "unknown" });
      expect(request).toHaveBeenCalledOnce();
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it.each([
    ["ausente", undefined],
    ["inválida", "no-es-uuid"],
    ["contradictoria", "22222222-2222-4222-8222-222222222222"],
  ] as const)("BUL-F03 conserva admisión incierta con correlation_id %s", async (_case, responseCorrelationId) => {
    const storage = createMemoryStorage();
    vi.stubGlobal("sessionStorage", storage);
    const correlationId = "11111111-1111-4111-8111-111111111111";
    const responseBody = {
      batch_id: "99999999-9999-4999-8999-999999999999",
      status: "QUEUED",
      template_version: 2,
      ...(responseCorrelationId ? { correlation_id: responseCorrelationId } : {}),
    };
    const request = vi.fn(async () => new Response(JSON.stringify(responseBody), { status: 202, headers: { "content-type": "application/json" } }));
    const repository = createHttpBulkRepository({ request }, { ...testSession, snapshot: () => ({ user: { id: fakeOwnerA, nombreCompleto: "H4 A", correo: "a@example.invalid", roles: [] }, mfa: false, busy: false, notice: "", expiresAt: null }) });
    const intent = { owner: fakeOwnerA, correlationId, contentHash: "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad" };
    try {
      await expect(repository.createImport(new File(["abc"], "a.csv"), intent)).rejects.toMatchObject({ category: "unknown" });
      const marker = JSON.parse(storage.getItem(`g6:bulk:import-pending:${encodeURIComponent(fakeOwnerA)}:${encodeURIComponent(correlationId)}`) ?? "null") as Record<string, unknown>;
      expect(marker.state).toBe("PENDING_RECONCILIATION");
      await expect(repository.createImport(new File(["abc"], "a.csv"), intent)).rejects.toMatchObject({ category: "unknown" });
      expect(request).toHaveBeenCalledOnce();
      expect(storage.length).toBe(1);
    } finally { vi.unstubAllGlobals(); }
  });

  it.each([
    ["ausente", undefined],
    ["inválida", "batch-invalido"],
  ] as const)("BUL-F03 deja incierta la admisión con batch_id %s", async (_case, responseBatchId) => {
    const storage = createMemoryStorage();
    vi.stubGlobal("sessionStorage", storage);
    const correlationId = "11111111-1111-4111-8111-111111111111";
    const responseBody = {
      ...(responseBatchId ? { batch_id: responseBatchId } : {}),
      status: "QUEUED",
      template_version: 2,
      correlation_id: correlationId,
    };
    const request = vi.fn(async () => new Response(JSON.stringify(responseBody), { status: 202, headers: { "content-type": "application/json" } }));
    const repository = createHttpBulkRepository({ request }, { ...testSession, snapshot: () => ({ user: { id: fakeOwnerA, nombreCompleto: "H4 A", correo: "a@example.invalid", roles: [] }, mfa: false, busy: false, notice: "", expiresAt: null }) });
    const intent = { owner: fakeOwnerA, correlationId, contentHash: "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad" };
    try {
      await expect(repository.createImport(new File(["abc"], "a.csv"), intent)).rejects.toMatchObject({ category: "unknown" });
      const marker = JSON.parse(storage.getItem(`g6:bulk:import-pending:${encodeURIComponent(fakeOwnerA)}:${encodeURIComponent(correlationId)}`) ?? "null") as Record<string, unknown>;
      expect(marker.state).toBe("PENDING_RECONCILIATION");
      expect(request).toHaveBeenCalledOnce();
    } finally { vi.unstubAllGlobals(); }
  });

  it.each([401, 403])("R4-03 preserva sesión ante POST HTTP %i desconocido sin reintento", async status => {
    const invalidateAccessToken = vi.fn(), refreshAccessToken = vi.fn();
    const request = vi.fn().mockImplementation(async () => new Response("ilegible", { status }));
    await expect(createHttpBulkRepository({ request }, { ...testSession, invalidateAccessToken, refreshAccessToken }).createExport("CSV")).rejects.toMatchObject({ status });
    expect(request).toHaveBeenCalledTimes(1); expect(refreshAccessToken).not.toHaveBeenCalled(); expect(invalidateAccessToken).not.toHaveBeenCalled();
  });
  it.each(["TOKEN_INVALIDO", "DESCONOCIDO", "ilegible"])("segundo GET 401 %s conserva identidad renovada por G7", async code => {
    const invalidateAccessToken = vi.fn(), refreshAccessToken = vi.fn().mockResolvedValue("new-token");
    const request = vi.fn()
      .mockResolvedValueOnce(Response.json({ code: "TOKEN_INVALIDO" }, { status: 401 }))
      .mockResolvedValueOnce(new Response(code === "ilegible" ? code : JSON.stringify({ code }), { status: 401 }));
    await expect(createHttpBulkRepository({ request }, { ...testSession, invalidateAccessToken, refreshAccessToken }).getImport("batch")).rejects.toMatchObject({ status: 401 });
    expect(request).toHaveBeenCalledTimes(2); expect(refreshAccessToken).toHaveBeenCalledTimes(1);
    expect(invalidateAccessToken).not.toHaveBeenCalled();
  });
  it("POST TOKEN_INVALIDO recupera identidad para la siguiente acción sin repetir escritura", async () => {
    const invalidateAccessToken = vi.fn(), refreshAccessToken = vi.fn().mockResolvedValue("new-token");
    const request = vi.fn().mockImplementation(async () => Response.json({ code: "TOKEN_INVALIDO" }, { status: 401 }));
    const repo = createHttpBulkRepository({ request }, { ...testSession, invalidateAccessToken, refreshAccessToken });
    await expect(repo.createExport("CSV")).rejects.toMatchObject({ status: 401 });
    expect(request).toHaveBeenCalledTimes(1); expect(refreshAccessToken).toHaveBeenCalledTimes(1);
    expect(invalidateAccessToken).not.toHaveBeenCalled();
  });
  it("usa rutas del contrato, bearer y multipart sin fabricar Content-Type", async () => {
    const calls: Array<{ path: string; init: Parameters<BulkHttpTransport["request"]>[1] }> = [];
    const correlationId = "11111111-1111-4111-8111-111111111111";
    const contentHash = "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad";
    const storage = createMemoryStorage();
    vi.stubGlobal("sessionStorage", storage);
    const transport: BulkHttpTransport = { request: async (path, init) => {
      calls.push({ path, init });
      const marker = JSON.parse(storage.getItem(`g6:bulk:import-pending:${encodeURIComponent(fakeOwnerA)}:${encodeURIComponent(correlationId)}`) ?? "null") as Record<string, unknown> | null;
      expect(marker).toMatchObject({ userId: fakeOwnerA, correlationId, contentHash, state: "IN_FLIGHT" });
      return new Response(JSON.stringify({ batch_id: "22222222-2222-4222-8222-222222222222", status: "QUEUED", template_version: 2, correlation_id: correlationId }), { status: 202, headers: { "content-type": "application/json" } });
    } };
    const session = { ...testSession, snapshot: () => ({ user: { id: fakeOwnerA, nombreCompleto: "H4 A", correo: "owner-a@example.invalid", roles: ["GESTOR_COMERCIAL"] }, mfa: false, busy: false, notice: "", expiresAt: null }) };
    try {
      const repository = createHttpBulkRepository(transport, session);
      const result = await repository.createImport(new File(["abc"], "lote.csv", { type: "text/csv" }), { owner: fakeOwnerA, contentHash, correlationId });
      expect(result).toMatchObject({ batch_id: "22222222-2222-4222-8222-222222222222", status: "QUEUED" });
      expect(calls).toHaveLength(1);
      expect(calls[0]?.path).toBe("/api/v1/carga-masiva/productos/importaciones");
      expect(calls[0]?.init.headers.Authorization).toBe("Bearer header.payload.signature");
      expect(calls[0]?.init.headers["X-Correlation-Id"]).toBe(correlationId);
      expect(calls[0]?.init.headers["Content-Type"]).toBeUndefined();
      expect(calls[0]?.init.body).toBeInstanceOf(FormData);
      const form = calls[0]?.init.body as FormData;
      expect((form.get("archivo") as File).name).toBe("lote.csv");
      expect(await (form.get("archivo") as File).text()).toBe("abc");
      expect(form.get("template_version")).toBe("2");
    } finally { vi.unstubAllGlobals(); }
  });

  it("BUL-08: no envía POST si no puede persistir antes el marcador", async () => {
    vi.stubGlobal("sessionStorage", createRejectingStorage());
    const request = vi.fn(async () => new Response(null, { status: 202 }));
    try {
      const repository = createHttpBulkRepository({ request }, { ...testSession, snapshot: () => ({ user: { id: fakeOwnerA, nombreCompleto: "H4 A", correo: "a@example.invalid", roles: [] }, mfa: false, busy: false, notice: "", expiresAt: null }) });
      await expect(repository.createImport(new File(["abc"], "a.csv"), { owner: fakeOwnerA, contentHash: "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad", correlationId: "11111111-1111-4111-8111-111111111111" })).rejects.toMatchObject({ category: "unknown" });
      expect(request).not.toHaveBeenCalled();
    } finally { vi.unstubAllGlobals(); }
  });

  it("BUL-09: HTTP 202 conserva el batch_id real del backend aunque no sea calculable localmente", async () => {
    const storage = createMemoryStorage(); vi.stubGlobal("sessionStorage", storage);
    const correlationId = "11111111-1111-4111-8111-111111111111";
    const request = vi.fn(async () => new Response(JSON.stringify({ batch_id: "22222222-2222-4222-8222-222222222222", status: "QUEUED", template_version: 2, correlation_id: correlationId }), { status: 202, headers: { "content-type": "application/json" } }));
    try {
      const repository = createHttpBulkRepository({ request }, { ...testSession, snapshot: () => ({ user: { id: fakeOwnerA, nombreCompleto: "H4 A", correo: "a@example.invalid", roles: [] }, mfa: false, busy: false, notice: "", expiresAt: null }) });
      const intent = { owner: fakeOwnerA, contentHash: "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad", correlationId };
      await expect(repository.createImport(new File(["abc"], "a.csv"), intent)).resolves.toMatchObject({ batch_id: "22222222-2222-4222-8222-222222222222", status: "QUEUED" });
      expect(request).toHaveBeenCalledOnce();
      expect(storage.length).toBe(0);
    } finally { vi.unstubAllGlobals(); }
  });

  it("BUL-10: un segundo intento tras timeout se bloquea antes del transporte", async () => {
    const storage = createMemoryStorage(); vi.stubGlobal("sessionStorage", storage);
    const request = vi.fn(async () => { throw new Error("timeout posterior al despacho"); });
    try {
      const repository = createHttpBulkRepository({ request }, { ...testSession, snapshot: () => ({ user: { id: fakeOwnerA, nombreCompleto: "H4 A", correo: "a@example.invalid", roles: [] }, mfa: false, busy: false, notice: "", expiresAt: null }) });
      const file = new File(["abc"], "a.csv");
      const intent = { owner: fakeOwnerA, contentHash: "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad", correlationId: "11111111-1111-4111-8111-111111111111" };
      await expect(repository.createImport(file, intent)).rejects.toMatchObject({ category: "unknown" });
      await expect(repository.createImport(file, intent)).rejects.toMatchObject({ category: "unknown" });
      expect(request).toHaveBeenCalledOnce();
      expect(storage.length).toBe(1);
    } finally { vi.unstubAllGlobals(); }
  });

  it("BUL-11: B no recupera ni elimina la intención de A", async () => {
    const storage = createMemoryStorage(); vi.stubGlobal("sessionStorage", storage);
    const request = vi.fn(async () => { throw new Error("timeout"); });
    let owner = fakeOwnerA;
    const session = { ...testSession, snapshot: () => ({ user: { id: owner, nombreCompleto: "H4", correo: "h4@example.invalid", roles: [] }, mfa: false, busy: false, notice: "", expiresAt: null }) };
    try {
      const repository = createHttpBulkRepository({ request }, session);
      const file = new File(["abc"], "a.csv");
      const intent = { owner: fakeOwnerA, contentHash: "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad", correlationId: "11111111-1111-4111-8111-111111111111" };
      await expect(repository.createImport(file, intent)).rejects.toBeDefined();
      const before = storage.getItem(`g6:bulk:import-pending:${encodeURIComponent(fakeOwnerA)}:${encodeURIComponent(intent.correlationId)}`);
      owner = fakeOwnerB;
      await expect(repository.getImport("22222222-2222-4222-8222-222222222222", undefined, fakeOwnerA)).rejects.toMatchObject({ category: "configuration" });
      await expect(repository.createImport(file, intent)).rejects.toMatchObject({ category: "configuration" });
      expect(storage.getItem(`g6:bulk:import-pending:${encodeURIComponent(fakeOwnerA)}:${encodeURIComponent(intent.correlationId)}`)).toBe(before);
      expect(request).toHaveBeenCalledOnce();
    } finally { vi.unstubAllGlobals(); }
  });

  it("BUL-12: exportación incierta persiste el bloqueo y no emite un segundo POST", async () => {
    const storage = createMemoryStorage(); vi.stubGlobal("sessionStorage", storage);
    const request = vi.fn(async () => { throw new Error("timeout posterior al despacho"); });
    try {
      const repository = createHttpBulkRepository({ request }, { ...testSession, snapshot: () => ({ user: { id: fakeOwnerA, nombreCompleto: "H4 A", correo: "a@example.invalid", roles: [] }, mfa: false, busy: false, notice: "", expiresAt: null }) });
      await expect(repository.createExport("CSV")).rejects.toBeDefined();
      await expect(repository.createExport("CSV")).rejects.toMatchObject({ category: "unknown" });
      expect(request).toHaveBeenCalledOnce();
      expect(storage.length).toBe(1);
    } finally { vi.unstubAllGlobals(); }
  });

  it.each([true, false])("V-01: permite otro intento solo si 503 certifica preadmisión (%s)", async (preadmission) => {
    const storage = createMemoryStorage(); vi.stubGlobal("sessionStorage", storage);
    const type = preadmission ? "/errores/bulk-exportacion-no-admitida/v1" : "about:blank";
    const request = vi.fn(async () => new Response(JSON.stringify({ type, status: 503, code: "SERVICIO_NO_DISPONIBLE" }), {
      status: 503, headers: { "content-type": "application/problem+json" },
    }));
    const session = { ...testSession, snapshot: () => ({ user: { id: fakeOwnerA, nombreCompleto: "H4", correo: "a@example.invalid", roles: [] }, mfa: false, busy: false, notice: "", expiresAt: null }) };
    try {
      const repository = createHttpBulkRepository({ request }, session);
      const category = preadmission ? "rejected" : "unknown";
      await expect(repository.createExport("CSV")).rejects.toMatchObject({ category });
      await expect(repository.createExport("CSV")).rejects.toMatchObject({ category });
      expect(request).toHaveBeenCalledTimes(preadmission ? 2 : 1);
      expect(storage.length).toBe(preadmission ? 0 : 1);
    } finally { vi.unstubAllGlobals(); }
  });

  it("BUL-13: exportación confirmada conserva export_id y permite seguimiento GET sin repetir POST", async () => {
    const storage = createMemoryStorage(); vi.stubGlobal("sessionStorage", storage);
    const exportId = "33333333-3333-4333-8333-333333333333";
    const request = vi.fn(async (path: string) => path.endsWith("/exportaciones")
      ? new Response(JSON.stringify({ export_id: exportId, status: "QUEUED", formato: "CSV", created_at: "2026-11-07T12:00:00Z" }), { status: 202, headers: { "content-type": "application/json" } })
      : new Response(JSON.stringify({ export_id: exportId, status: "COMPLETED", formato: "CSV", created_at: "2026-11-07T12:00:00Z" }), { status: 200, headers: { "content-type": "application/json" } }));
    try {
      const repository = createHttpBulkRepository({ request }, { ...testSession, snapshot: () => ({ user: { id: fakeOwnerA, nombreCompleto: "H4 A", correo: "a@example.invalid", roles: [] }, mfa: false, busy: false, notice: "", expiresAt: null }) });
      const created = await repository.createExport("CSV");
      await expect(repository.getExport(created.export_id)).resolves.toMatchObject({ export_id: exportId, status: "COMPLETED" });
      expect(request.mock.calls.map(([path]) => path)).toEqual(["/api/v1/carga-masiva/productos/exportaciones", `/api/v1/carga-masiva/productos/exportaciones/${exportId}`]);
      expect(storage.length).toBe(0);
    } finally { vi.unstubAllGlobals(); }
  });

  it("conserva correlación al reintentar la misma intención y usa otra para una operación nueva", async () => {
    const coordinator = new AdmissionCoordinator<File>();
    const firstFile = new File(["a"], "primera.csv");
    coordinator.select(firstFile);
    const first = coordinator.begin(firstFile)!;
    coordinator.finish(first, "uncertain");
    const retry = coordinator.begin(firstFile, true)!;
    expect(retry.correlationId).toBe(first.correlationId);
    coordinator.finish(retry, "accepted");
    const secondFile = new File(["b"], "segunda.csv");
    coordinator.select(secondFile);
    const nextOperation = coordinator.begin(secondFile);
    expect(nextOperation?.correlationId).not.toBe(first.correlationId);
    expect(nextOperation?.correlationId).toMatch(/^[0-9a-f-]{36}$/i);
  });

  it("valida que MIME y nombre alternativo correspondan al formato XLSX del trabajo", async () => {
    const repository = createHttpBulkRepository({ request: async (path) => {
      if (path.endsWith("/archivo")) return new Response("xlsx", { status: 200, headers: { "content-type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" } });
      return new Response(JSON.stringify({ export_id: "33333333-3333-4333-8333-333333333333", status: "COMPLETED", formato: "XLSX", created_at: "2026-11-02T12:00:00.000Z" }), { status: 200, headers: { "content-type": "application/json" } });
    } }, testSession);
    const download = await repository.getExportFile("33333333-3333-4333-8333-333333333333");
    expect(download?.fileName).toBe("exportacion-33333333-3333-4333-8333-333333333333.xlsx");
    const invalidMime = createHttpBulkRepository({ request: async (path) => path.endsWith("/archivo")
      ? new Response("csv", { status: 200, headers: { "content-type": "text/csv" } })
      : new Response(JSON.stringify({ export_id: "33333333-3333-4333-8333-333333333333", status: "COMPLETED", formato: "XLSX", created_at: "2026-11-02T12:00:00.000Z" }), { status: 200, headers: { "content-type": "application/json" } }) }, testSession);
    await expect(invalidMime.getExportFile("33333333-3333-4333-8333-333333333333")).rejects.toThrow("MIME");
  });

  it("rechaza respuestas de lote o exportación con identidad distinta a la solicitada", async () => {
    const mismatchedBatch = createHttpBulkRepository({ request: async () => Response.json({
      batch_id: "99999999-9999-4999-8999-999999999999", status: "COMPLETED", total_rows: 0,
      completed_rows: 0, failed_rows: 0, needs_reconciliation: false,
    }) }, testSession);
    await expect(mismatchedBatch.getImport("11111111-1111-4111-8111-111111111111")).rejects.toMatchObject({ category: "unknown" });

    const mismatchedExport = createHttpBulkRepository({ request: async () => Response.json({
      export_id: "99999999-9999-4999-8999-999999999999", status: "COMPLETED", formato: "CSV", created_at: "2026-11-21T00:00:00Z",
    }) }, testSession);
    await expect(mismatchedExport.getExport("11111111-1111-4111-8111-111111111111")).rejects.toMatchObject({ category: "unknown" });
  });

  it("descarta un snapshot HTTP si cambia la sesión G7 durante el seguimiento", async () => {
    let owner = "g7-bulk-unit-owner";
    const session = { ...testSession, snapshot: () => ({ ...testSession.snapshot(), user: { ...testSession.snapshot().user!, id: owner } }) };
    const repository = createHttpBulkRepository({ request: async () => {
      owner = "another-g7-user";
      return Response.json({ batch_id: "11111111-1111-4111-8111-111111111111", status: "COMPLETED", total_rows: 0, completed_rows: 0, failed_rows: 0, needs_reconciliation: false });
    } }, session);
    await expect(repository.getImport("11111111-1111-4111-8111-111111111111", undefined, "g7-bulk-unit-owner"))
      .rejects.toMatchObject({ category: "unknown" });
  });

  it("valida ausencia, bloqueo, elegibilidad y contradicciones de BULK_RETRY_V1", async () => {
    const batchId = "22222222-2222-4222-8222-222222222222";
    const rowId = "33333333-3333-4333-8333-333333333333";
    const response = (reanudacion?: unknown, appliedDomains: string[] = []) => Response.json({
      batch_id: batchId,
      status: "COMPLETED",
      total_rows: 1,
      completed_rows: 0,
      failed_rows: 1,
      needs_reconciliation: true,
      rows: [{ row_id: rowId, status: "FAILED", applied_domains: appliedDomains, needs_reconciliation: true, steps: [{ dominio: "CATALOGO", status: "FAILED" }] }],
      ...(reanudacion === undefined ? {} : { reanudacion }),
    });
    const getBatch = (value?: unknown, appliedDomains?: string[]) => createHttpBulkRepository({ request: async () => response(value, appliedDomains) }, testSession).getImport(batchId);

    const absentEligibility = await getBatch();
    expect(absentEligibility).not.toHaveProperty("reanudacion");
    await expect(getBatch({ protocolo: "BULK_RETRY_V1", elegible: false, pasos: [], motivo_bloqueo: "PROTOCOLO_DOMINIO_NO_HABILITADO" })).resolves.toMatchObject({ reanudacion: { eligible: false, steps: [], blockedReason: "PROTOCOLO_DOMINIO_NO_HABILITADO" } });
    await expect(getBatch({ protocolo: "BULK_RETRY_V1", elegible: true, pasos: [{ row_id: rowId, dominio: "CATALOGO" }], motivo_bloqueo: null })).resolves.toMatchObject({ reanudacion: { eligible: true, steps: [{ row_id: rowId, domain: "CATALOGO" }], blockedReason: null } });
    for (const invalidEligibility of [
      { protocolo: "OTRO", elegible: true, pasos: [{ row_id: rowId, dominio: "CATALOGO" }], motivo_bloqueo: null },
      { protocolo: "BULK_RETRY_V1", elegible: true, pasos: [], motivo_bloqueo: null },
      { protocolo: "BULK_RETRY_V1", elegible: false, pasos: [{ row_id: rowId, dominio: "CATALOGO" }], motivo_bloqueo: "RESULTADO_INCIERTO" },
      { protocolo: "BULK_RETRY_V1", elegible: true, pasos: [{ row_id: "no-es-uuid", dominio: "CATALOGO" }], motivo_bloqueo: null },
      { protocolo: "BULK_RETRY_V1", elegible: true, pasos: [{ row_id: "77777777-7777-4777-8777-777777777777", dominio: "CATALOGO" }], motivo_bloqueo: null },
      { protocolo: "BULK_RETRY_V1", elegible: true, pasos: [{ row_id: rowId, dominio: "INVENTARIO" }], motivo_bloqueo: null },
    ]) {
      const result = await getBatch(invalidEligibility);
      expect(result).not.toHaveProperty("reanudacion");
    }
    const completedCandidate = await getBatch({ protocolo: "BULK_RETRY_V1", elegible: true, pasos: [{ row_id: rowId, dominio: "CATALOGO" }], motivo_bloqueo: null }, ["CATALOGO"]);
    expect(completedCandidate).not.toHaveProperty("reanudacion");
    const partial = createHttpBulkRepository({ request: async () => Response.json({
      batch_id: batchId, status: "COMPLETED", total_rows: 2, completed_rows: 0, failed_rows: 1,
      needs_reconciliation: true,
      rows: [{ row_id: rowId, status: "FAILED", applied_domains: [], needs_reconciliation: true, steps: [{ dominio: "CATALOGO", status: "FAILED" }] }],
      reanudacion: { protocolo: "BULK_RETRY_V1", elegible: true, pasos: [{ row_id: rowId, dominio: "CATALOGO" }], motivo_bloqueo: null },
    }) }, testSession);
    await expect(partial.getImport(batchId)).resolves.not.toHaveProperty("reanudacion");
  });

  it("el reporte solo acepta CSV real y no intenta descargar exports aún pendientes", async () => {
    const reportId = "11111111-1111-4111-8111-111111111111";
    const csvRepository = createHttpBulkRepository({ request: async () => new Response("row_id,code\n1,SKU_DUPLICADO\n", {
      status: 200, headers: { "content-type": "text/csv", "content-disposition": 'attachment; filename="../errores.csv"' },
    }) }, testSession);
    const report = await csvRepository.getImportReport(reportId);
    expect(report?.blob).toBeInstanceOf(Blob);
    expect(await report?.blob.text()).toContain("SKU_DUPLICADO");
    expect(report?.fileName).toBe("errores.csv");

    const xlsxRepository = createHttpBulkRepository({ request: async () => new Response("xlsx", {
      status: 200, headers: { "content-type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" },
    }) }, testSession);
    await expect(xlsxRepository.getImportReport(reportId)).rejects.toThrow("MIME");

    const exportId = "22222222-2222-4222-8222-222222222222";
    const pendingRequests: string[] = [];
    const pendingExportRepository = createHttpBulkRepository({ request: async (path) => {
      pendingRequests.push(path);
      return Response.json({ export_id: exportId, status: "PROCESSING", formato: "CSV", created_at: "2026-11-21T00:00:00Z" });
    } }, testSession);
    await expect(pendingExportRepository.getExportFile(exportId)).resolves.toBeNull();
    expect(pendingRequests).toEqual([`/api/v1/carga-masiva/productos/exportaciones/${exportId}`]);
  });

  it("mantiene el replay bloqueado sin manifiesto homologado y conserva la intención", async () => {
    const file = new File(["abc"], "a.csv");
    const intent = {
      owner: "g7-bulk-unit-owner",
      contentHash: "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad",
      correlationId: "11111111-1111-4111-8111-111111111111",
    };
    const markerKey = `g6:bulk:import-pending:${encodeURIComponent(intent.owner)}:${encodeURIComponent(intent.correlationId)}`;
    sessionStorage.setItem(markerKey, JSON.stringify({ userId: intent.owner, correlationId: intent.correlationId, contentHash: intent.contentHash, state: "PENDING_RECONCILIATION" }));
    const calls: Array<{ path: string; init: Parameters<BulkHttpTransport["request"]>[1] }> = [];
    const repository = createHttpBulkRepository({ request: async (path, init) => {
      calls.push({ path, init });
      return Response.json({ batch_id: "22222222-2222-4222-8222-222222222222", status: "QUEUED", template_version: 2, correlation_id: intent.correlationId }, { status: 202 });
    } }, testSession, { reconciliationEnabled: true, replayEnabled: true });
    await expect(repository.replayImport?.(file, intent, false)).rejects.toMatchObject({ category: "configuration" });
    expect(calls).toHaveLength(0);
    await expect(repository.replayImport?.(file, intent, true)).rejects.toMatchObject({ category: "configuration" });
    expect(calls).toHaveLength(0);
    expect(JSON.parse(sessionStorage.getItem(markerKey) ?? "null")).toMatchObject({ correlationId: intent.correlationId, contentHash: intent.contentHash, state: "PENDING_RECONCILIATION" });
  });

  it("prepara BULK_RETRY_V1 con correlación estable y conserva errores 409 contractuales", async () => {
    const batchId = "22222222-2222-4222-8222-222222222222";
    const requestId = "33333333-3333-4333-8333-333333333333";
    const calls: Array<{ path: string; init: Parameters<BulkHttpTransport["request"]>[1] }> = [];
    const repository = createHttpBulkRepository({ request: async (path, init) => {
      calls.push({ path, init });
      return Response.json({ status: 409, code: "RETRY_NOT_ELIGIBLE" }, { status: 409 });
    } }, testSession, { resumeEnabled: true });
    const stableRequest = { correlationId: requestId, motivo: null };
    await expect(repository.resumeImport(batchId, undefined, stableRequest)).rejects.toMatchObject({ status: 409, code: "RETRY_PROTOCOL_NOT_APPROVED" });
    expect(calls).toHaveLength(0);
    for (const code of ["RETRY_PROTOCOL_NOT_APPROVED", "RETRY_NOT_ELIGIBLE", "IDEMPOTENCY_CONFLICT"]) {
      vi.stubGlobal("sessionStorage", createMemoryStorage());
      const conflict = createHttpBulkRepository({ request: async () => Response.json({ status: 409, code }, { status: 409 }) }, testSession);
      await expect(conflict.resumeImport(batchId, undefined, stableRequest)).rejects.toMatchObject({ status: 409, code: "RETRY_PROTOCOL_NOT_APPROVED" });
    }
  });

  it("valida MIME, nombre saneado y contenido no vacío de plantillas solicitadas", async () => {
    const session = { ...testSession, snapshot: () => ({ user: { id: fakeOwnerA, nombreCompleto: "H4 A", correo: "a@example.invalid", roles: [] }, mfa: false, busy: false, notice: "", expiresAt: null }) };
    const xlsx = createHttpBulkRepository({ request: async () => new Response("xlsx", { status: 200, headers: { "content-type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "content-disposition": "attachment; filename*=UTF-8''..%2Fplantilla%3A.xlsx" } }) }, session);
    const resource = await xlsx.getTemplate("XLSX");
    expect(resource?.fileName).toBe("plantilla_.xlsx");
    const wrongType = createHttpBulkRepository({ request: async () => new Response("csv", { status: 200, headers: { "content-type": "text/csv" } }) }, session);
    await expect(wrongType.getTemplate("XLSX")).rejects.toThrow("MIME");
    const empty = createHttpBulkRepository({ request: async () => new Response(null, { status: 200, headers: { "content-type": "text/csv" } }) }, session);
    await expect(empty.getTemplate("CSV")).rejects.toThrow("vacío");
  });

  it("descarga una plantilla con nombre seguro y mapea filas y dominios contractuales", async () => {
    const transport: BulkHttpTransport = { request: async (path) => path.includes("plantilla")
      ? new Response("sku,nombre", { status: 200, headers: { "content-type": "text/csv", "content-disposition": 'attachment; filename="catalogo.csv"' } })
      : new Response(JSON.stringify({ batch_id: "b-2", status: "COMPLETED", total_rows: 1, completed_rows: 0, failed_rows: 1, needs_reconciliation: true, rows: [{ row_id: "4", status: "FAILED", applied_domains: ["CATALOGO"], failed_domain: "PRICING", needs_reconciliation: true, steps: [{ dominio: "PRICING", status: "FAILED", code: "PRECIO_INVALIDO", detail: "Revisar" }] }] }), { status: 200, headers: { "content-type": "application/json" } }) };
    const repository = createHttpBulkRepository(transport, testSession);
    const template = await repository.getTemplate("CSV");
    expect(template?.fileName).toBe("catalogo.csv");
    expect(await template?.blob.text()).toBe("sku,nombre");
    const batch = await repository.getImport("b-2");
    expect(batch?.rows?.[0]?.steps[0]).toMatchObject({ domain: "PRICING", status: "FAILED", code: "PRECIO_INVALIDO" });
  });

  it.each([401, 403, 404, 409, 503])("expone el error HTTP %i sin fallback", async (status) => {
    const originalStorage = Object.getOwnPropertyDescriptor(globalThis, "sessionStorage");
    vi.stubGlobal("sessionStorage", createMemoryStorage());
    const transport: BulkHttpTransport = { request: async () => new Response(JSON.stringify({ status, code: "ERROR_HTTP" }), { status, headers: { "content-type": "application/problem+json" } }) };
    const repository = createHttpBulkRepository(transport, testSession);
    try {
      await expect(repository.createExport("CSV")).rejects.toMatchObject({ status });
    } finally {
      if (originalStorage) Object.defineProperty(globalThis, "sessionStorage", originalStorage);
      else Reflect.deleteProperty(globalThis, "sessionStorage");
    }
  });

  it("selecciona mock solo para mock y exige provider API en modo api", () => {
    expect(createBulkRepository("mock")).toBe(mockBulkRepository);
    const api = createHttpBulkRepository({ request: async () => new Response("", { status: 503 }) }, testSession);
    expect(createBulkRepository("api", { api })).toBe(api);
    expect(isBulkProviderConfigured("api", api)).toBe(true);
    expect(isBulkProviderConfigured("api", null)).toBe(false);
  });
});

describe("seguimiento de lotes", () => {
  it("sondea solo estados no terminales y aplica backoff acotado con jitter", () => {
    expect(shouldPollBatch(mockBatches["batch-queued"]!)).toBe(true);
    expect(shouldPollBatch(mockBatches["batch-processing"]!)).toBe(true);
    expect(shouldPollBatch(mockBatches["batch-partial"]!)).toBe(false);
    expect(shouldPollBatch(mockBatches["batch-completed"]!)).toBe(false);
    expect(shouldPollExport(mockExports["export-queued"]!)).toBe(true);
    expect(shouldPollExport(mockExports["export-processing"]!)).toBe(true);
    expect(shouldPollExport(mockExports["export-completed"]!)).toBe(false);
    expect(getBulkPollDelay(0, () => 0)).toBe(1600);
    expect(getBulkPollDelay(0, () => 1)).toBe(2400);
    expect(getBulkPollDelay(20, () => 0.5)).toBe(30000);
    expect(getBulkPollDelay(20, () => 1)).toBe(30000);
    expect(getBulkPollDelay(Number.MAX_SAFE_INTEGER, () => 1)).toBe(30000);
    expect(getBulkPollDelay(1_000, () => 1)).toBeLessThanOrEqual(30_000);
  });
});

function fileWithBytes(name: string, bytes: Uint8Array) {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return new File([copy.buffer], name);
}

function fileWithChunks(name: string, bytes: Uint8Array, chunkSize = 64 * 1024) {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const file = new File([copy.buffer], name);
  Object.defineProperty(file, "stream", {
    value: () => {
      let offset = 0;
      return new ReadableStream<Uint8Array>({
        pull(controller) {
          if (offset >= bytes.length) {
            controller.close();
            return;
          }
          const end = Math.min(offset + chunkSize, bytes.length);
          controller.enqueue(bytes.slice(offset, end));
          offset = end;
        },
      });
    },
  });
  return file;
}

function buildZip(entries: string[], options?: { declaredEntries?: number }) {
  const local: Buffer[] = [];
  const central: Buffer[] = [];
  let offset = 0;
  for (const entry of entries) {
    const name = Buffer.from(entry);
    const data = Buffer.from("test");
    const localHeader = Buffer.alloc(30);
    localHeader.writeUInt32LE(0x04034b50, 0);
    localHeader.writeUInt16LE(name.length, 26);
    localHeader.writeUInt32LE(data.length, 18);
    localHeader.writeUInt32LE(data.length, 22);
    local.push(localHeader, name, data);

    const centralHeader = Buffer.alloc(46);
    centralHeader.writeUInt32LE(0x02014b50, 0);
    centralHeader.writeUInt16LE(name.length, 28);
    centralHeader.writeUInt32LE(data.length, 20);
    centralHeader.writeUInt32LE(data.length, 24);
    centralHeader.writeUInt32LE(offset, 42);
    central.push(centralHeader, name);
    offset += 30 + name.length + data.length;
  }

  const localData = Buffer.concat(local);
  const centralData = Buffer.concat(central);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(options?.declaredEntries ?? entries.length, 8);
  eocd.writeUInt16LE(options?.declaredEntries ?? entries.length, 10);
  eocd.writeUInt32LE(centralData.length, 12);
  eocd.writeUInt32LE(localData.length, 16);
  return Buffer.concat([localData, centralData, eocd]);
}

describe("Bulk mock repository and global data mode", () => {
  beforeEach(() => mockBulkRepository.resetMockState?.());
  afterEach(() => mockBulkRepository.resetMockState?.());

  it("selects deterministic mocks only in mock mode and fails explicitly in api mode", async () => {
    expect(createBulkRepository("mock")).toBe(mockBulkRepository);
    const apiRepository = createBulkRepository("api");
    await expect(apiRepository.getImport("batch-queued")).rejects.toMatchObject({
      name: "BulkRepositoryError",
      category: "configuration",
    });
    expect(createBulkRepository("api", { api: mockBulkRepository })).toBe(
      mockBulkRepository,
    );
  });

  it("creates an import in QUEUED and does not read CSV again after local review", async () => {
    const file = new File(["sku,nombre\nA,Producto A\nB,Producto B\n"], "catalogo.csv");
    const batch = await mockBulkRepository.createImport(file, { detectedRows: 2 });
    expect(batch.status).toBe("QUEUED");
    expect(batch.total_rows).toBe(2);
    expect(batch.file_name).toBe("catalogo.csv");
  });

  it("rejects XLSX imports as unconfigured without creating a batch or scheduling timers", async () => {
    const setTimeoutSpy = vi.spyOn(globalThis, "setTimeout");
    try {
      await expect(
        mockBulkRepository.createImport(new File(["fake workbook"], "catalogo.xlsx")),
      ).rejects.toMatchObject({
        name: "BulkRepositoryError",
        message: "La importación Excel no está disponible en este entorno.",
        category: "configuration",
      });
      expect(setTimeoutSpy).not.toHaveBeenCalled();
    } finally {
      setTimeoutSpy.mockRestore();
    }

    const next = await mockBulkRepository.createImport(
      new File([MOCK_CSV_SAMPLE_DATA], "valid.csv", { type: "text/csv" }),
    );
    expect(next.batch_id).toMatch(/^lote-imp-1001-/);
  });

  it("keeps batch refresh reads free of import writes", async () => {
    const getCreateCalls = () => mockBulkRepository.getCreateImportCallCount?.() ?? 0;
    const createCallsBefore = getCreateCalls();
    await mockBulkRepository.getImport("batch-completed");
    expect(getCreateCalls()).toBe(createCallsBefore);
  });

  it("preserves confirmed rows and batch identity when resuming an eligible batch", async () => {
    const batch = await mockBulkRepository.getImport("batch-partial");
    const accepted = await mockBulkRepository.resumeImport("batch-partial", undefined, {
      correlationId: "33333333-3333-4333-8333-333333333333", motivo: null,
    });
    expect(accepted).toEqual({ batch_id: "batch-partial", correlation_id: "11111111-1111-4111-8111-111111111111", status: "QUEUED", template_version: 2 });
    const refreshed = await mockBulkRepository.getImport("batch-partial");
    expect(refreshed?.batch_id).toBe(batch?.batch_id);
    expect(refreshed?.completed_rows).toBe(batch?.completed_rows);
    expect(refreshed?.rows?.filter((row) => row.status === "COMPLETED")).toHaveLength(
      batch?.rows?.filter((row) => row.status === "COMPLETED").length ?? 0,
    );
    await expect(mockBulkRepository.resumeImport("batch-completed", undefined, {
      correlationId: "44444444-4444-4444-8444-444444444444", motivo: null,
    })).rejects.toThrow(
      "no contiene operaciones pendientes",
    );
  });

  it("rejects a duplicate resume while preserving the same batch identity", async () => {
    const results = await Promise.allSettled([
      mockBulkRepository.resumeImport("batch-partial", undefined, { correlationId: "55555555-5555-4555-8555-555555555555", motivo: null }),
      mockBulkRepository.resumeImport("batch-partial", undefined, { correlationId: "55555555-5555-4555-8555-555555555555", motivo: null }),
    ]);
    const accepted = results.filter((result) => result.status === "fulfilled");
    const rejected = results.filter((result) => result.status === "rejected");
    expect(accepted).toHaveLength(1);
    expect(rejected).toHaveLength(1);
    expect(accepted[0]).toMatchObject({
      status: "fulfilled",
      value: { batch_id: "batch-partial" },
    });
  });

  it("exports a CSV file and never returns a CSV renamed as XLSX", async () => {
    const csvJob = await mockBulkRepository.createExport("CSV");
    await mockBulkRepository.advanceMockExport?.(csvJob.export_id);
    await mockBulkRepository.advanceMockExport?.(csvJob.export_id);
    const csv = await mockBulkRepository.getExportFile(csvJob.export_id);
    expect(csv?.fileName).toContain(".csv");

    const xlsxJob = await mockBulkRepository.createExport("XLSX");
    await mockBulkRepository.advanceMockExport?.(xlsxJob.export_id);
    await mockBulkRepository.advanceMockExport?.(xlsxJob.export_id);
    expect(await mockBulkRepository.getExportFile(xlsxJob.export_id)).toBeNull();
  });

  it("returns error reports from row details and no invented report without them", async () => {
    const partial = await mockBulkRepository.getImportReport("batch-partial");
    expect(partial?.fileName).toContain("batch-partial");
    expect(await partial?.blob.text()).toContain("SKU_DUPLICADO");
    expect(await mockBulkRepository.getImportReport("batch-failed-general")).toBeNull();
    expect(canMockProvideImportReport(mockBatches["batch-failed-general"]!)).toBe(false);
    expect(canRequestImportReport(mockBulkRepository, mockBatches["batch-failed-general"]!)).toBe(false);

    const apiRepository = { ...mockBulkRepository, canDownloadImportReport: undefined };
    expect(canRequestImportReport(apiRepository, mockBatches["batch-failed-general"]!)).toBe(true);
  });

  it("uses neutral commercial wording for batch status messages", () => {
    for (const mode of ["mock", "api"] as const) {
      expect(getQueuedBatchDescription(mode)).toContain("solicitud está en cola");
      expect(getUnknownRowCountDescription(mode)).toContain("total de filas");
      expect(getQueuedBatchDescription(mode)).not.toMatch(/mock|demostración|provider/i);
      expect(getUnknownRowCountDescription(mode)).not.toMatch(/mock|demostración|provider/i);
    }
    expect(isBulkProviderConfigured("api", null)).toBe(false);
    expect(isBulkProviderConfigured("api", mockBulkRepository)).toBe(true);
    expect(isBulkProviderConfigured("mock", null)).toBe(true);
  });

  it("uses concise download messages without implementation details", () => {
    for (const mode of ["mock", "api"] as const) {
      expect(getUnavailableDownloadMessage(mode, "exportación", "XLSX")).toContain("archivo solicitado");
      expect(getUnavailableDownloadMessage(mode, "plantilla", "CSV")).toContain("no está disponible");
      expect(getUnavailableDownloadMessage(mode, "plantilla", "CSV")).not.toMatch(/mock|provider|demostración/i);
    }
    expect(getDownloadFailureMessage(new BulkRepositoryError("Sin conexión", "communication"), "exportación"))
      .toContain("Error de comunicación");
  });

  it("uses the latest completed batch query and discards stale responses", () => {
    const batch = mockBatches["batch-partial"]!;
    const staleResponse = { key: '["batch-partial",0]', state: { status: "success" as const, batch } };
    const notFound = selectBatchQueryView({
      batchId: "batch-partial",
      requestKey: '["batch-partial",1]',
      response: { key: '["batch-partial",1]', state: { status: "not_found" } },
      lastSuccess: { batchId: batch.batch_id, batch },
    });
    expect(notFound).toMatchObject({ batch: null, isNotFound: true, loading: false });

    const communicationError = selectBatchQueryView({
      batchId: "batch-partial",
      requestKey: '["batch-partial",2]',
      response: { key: '["batch-partial",2]', state: { status: "error", message: "offline" } },
      lastSuccess: { batchId: batch.batch_id, batch },
    });
    expect(communicationError).toMatchObject({ batch, error: "offline", isStale: true });

    expect(selectBatchQueryView({
      batchId: "another-batch",
      requestKey: '["another-batch",0]',
      response: staleResponse,
      lastSuccess: { batchId: batch.batch_id, batch },
    })).toMatchObject({ batch: null, loading: true, isNotFound: false });
  });

  it("marks the last export stale only for the same export ID", () => {
    expect(isExportSnapshotStale({
      visibleExportId: "exp-a",
      initialExportId: "exp-a",
      routeExportId: "exp-a",
      createdJobMatches: false,
      currentQueryStatus: "error",
    })).toBe(true);
    expect(isExportSnapshotStale({
      visibleExportId: "exp-b",
      initialExportId: "exp-b",
      routeExportId: "exp-a",
      createdJobMatches: false,
      currentQueryStatus: "error",
      refreshErrorExportId: "exp-a",
    })).toBe(false);
    expect(isExportSnapshotStale({
      visibleExportId: "exp-c",
      createdJobMatches: true,
      refreshErrorExportId: "exp-c",
    })).toBe(true);
  });

  it("guards duplicate confirmations and cancels stale file-selection checks", async () => {
    const guard = { current: false };
    let complete!: (value: string) => void;
    let submissions = 0;
    const first = runSingleFlight(guard, () => {
      submissions++;
      return new Promise<string>((resolve) => { complete = resolve; });
    });
    const duplicate = await runSingleFlight(guard, async () => {
      submissions++;
      return "duplicate";
    });
    expect(duplicate).toBeUndefined();
    expect(submissions).toBe(1);
    complete("accepted");
    await expect(first).resolves.toBe("accepted");

    const coordinator = new LatestTaskCoordinator();
    const fileA = coordinator.start();
    const fileB = coordinator.start();
    expect(fileA.signal.aborted).toBe(true);
    expect(fileA.isCurrent()).toBe(false);
    expect(fileB.isCurrent()).toBe(true);
    coordinator.cancel();
    expect(fileB.signal.aborted).toBe(true);
    expect(fileB.isCurrent()).toBe(false);
  });

  it("allows a new admission after acceptance and ignores a response from an older selection", () => {
    const coordinator = new AdmissionCoordinator<{ name: string }>();
    const firstFile = { name: "primero.csv" };
    coordinator.select(firstFile);
    const firstAdmission = coordinator.begin(firstFile);
    expect(firstAdmission).not.toBeNull();
    expect(coordinator.begin(firstFile)).toBeNull();
    expect(coordinator.finish(firstAdmission!, "accepted")).toBe(true);
    expect(coordinator.status).toBe("accepted");
    expect(coordinator.begin(firstFile)).toBeNull();

    const lateAdmission = coordinator.begin(firstFile);
    expect(lateAdmission).toBeNull();
    const secondFile = { name: "segundo.csv" };
    coordinator.select(secondFile);
    expect(coordinator.finish(firstAdmission!, "uncertain")).toBe(false);
    expect(coordinator.status).toBe("ready");
    const secondAdmission = coordinator.begin(secondFile);
    expect(secondAdmission).not.toBeNull();
    expect(coordinator.begin(secondFile)).toBeNull();
  });
});

describe("Bulk local file checks", () => {
  it("exige cabeceras v2 exactas antes de admitir CSV en API y conserva el scanner legacy de fixtures", async () => {
    const row = BULK_TEMPLATE_V2_HEADERS.map(() => "x").join(",");
    const headers = BULK_TEMPLATE_V2_HEADERS.join(",");
    expect((await checkLocalFile(new File([`${headers}\r\n${row}\r\n`], "TEST_G6_AUDIT.csv"), undefined, 2)).valid).toBe(true);
    for (const separator of ["\n", "\r"]) {
      expect((await checkLocalFile(new File([headers + separator + row], "saltos.csv"), undefined, 2)).errors[0]).toContain("CRLF");
      const quoted = row.replace("x", '"con coma, texto' + separator + 'otra línea"');
      expect((await checkLocalFile(new File([headers + "\r\n" + quoted], "celda.csv"), undefined, 2)).errors[0]).toContain("CRLF");
    }
    const quoted = row.replace("x", '"España, ""Perú""\r\nsegunda línea"');
    expect((await checkLocalFile(new File(["\uFEFF" + headers + "\r\n" + quoted], "unicode.csv"), undefined, 2)).valid).toBe(true);
    for (const invalid of ["COLUMNA_INVALIDA\r\nx\r\n", `${headers.toUpperCase()}\r\n${row}\r\n`, `${[...BULK_TEMPLATE_V2_HEADERS].reverse().join(",")}\r\n${row}\r\n`]) {
      const result = await checkLocalFile(new File([invalid], "TEST_G6_AUDIT.csv"), undefined, 2);
      expect(result.valid).toBe(false);
      expect(result.errors.join(" ")).toContain("plantilla v2");
    }
  });
  it("streams CSV structure and detects headers, rows, BOM, quoted commas, and line breaks", async () => {
    const file = new File(
      ["\uFEFFsku,nombre,detalle\r\nSKU-1,Producto 1,\"texto,\ncon salto\"\r\nSKU-2,Producto 2,ok\r\n"],
      "catalogo.csv",
    );
    const result = await checkLocalFile(file);
    expect(result.valid).toBe(true);
    expect(result.detectedColumns).toEqual(["sku", "nombre", "detalle"]);
    expect(result.detectedRows).toBe(2);
    expect(result.unverifiedAspects).toContain(
      "Unicidad de SKU y existencia previa en catálogo no verificable localmente.",
    );
  });

  it("rejects empty, unsupported, header-only, and malformed CSV input", async () => {
    expect((await checkLocalFile(new File([], "vacio.csv"))).errors[0]).toContain("vacío");
    expect((await checkLocalFile(new File(["x"], "catalogo.txt"))).valid).toBe(false);
    expect((await checkLocalFile(new File(["sku,nombre\n"], "solo-header.csv"))).errors[0]).toContain(
      "únicamente el encabezado",
    );
    expect((await checkLocalFile(new File(["sku,nombre\nA\n"], "columnas.csv"))).errors[0]).toContain(
      "campos, mientras que el encabezado define",
    );
    expect((await checkLocalFile(new File(["sku,nombre\n\"A,Producto\n"], "quotes.csv"))).errors[0]).toContain(
      "comillas sin cerrar",
    );
    expect((await checkLocalFile(new File(["sku,sku\nA,B\n"], "duplicadas.csv"))).errors[0]).toContain(
      "nombres de columna duplicados",
    );
  });

  it("recognizes a genuine OOXML container and streams the central directory", async () => {
    const file = fileWithBytes(
      "catalogo.xlsx",
      new Uint8Array(getGenuineMinimalXlsxArrayBuffer()),
    );
    const result = await checkLocalFile(file);
    expect(result.valid).toBe(true);
    expect(result.format).toBe("XLSX");
    expect(result.detectedRows).toBeUndefined();
    expect(result.unverifiedAspects).toContain(
      "Estructura interna de celdas y filas XLSX no verificada en cliente.",
    );
  });

  it("rejects forged ZIP signatures, truncated directories, and ZIP files without OOXML entries", async () => {
    const forged = new Uint8Array(64);
    forged.set([0x50, 0x4b, 0x03, 0x04], 0);
    forged.set([0x50, 0x4b, 0x05, 0x06], 42);
    expect((await checkLocalFile(fileWithBytes("fake.xlsx", forged))).valid).toBe(false);

    const wrongEntries = new Uint8Array(buildZip(["notes.txt"]));
    expect((await checkLocalFile(fileWithBytes("zip-not-xlsx.xlsx", wrongEntries))).valid).toBe(false);

    const truncated = new Uint8Array(buildZip(["[Content_Types].xml"], { declaredEntries: 2 }));
    expect((await checkLocalFile(fileWithBytes("truncated.xlsx", truncated))).valid).toBe(false);
  });

  it("keeps the small in-memory CSV parser deterministic for fixtures", () => {
    expect(parseCsvSafely('sku,nombre\nA,"Producto, uno"\n').rows).toEqual([
      ["sku", "nombre"],
      ["A", "Producto, uno"],
    ]);
    expect(parseCsvSafely('sku,nombre\nA,"sin cerrar').error).toContain("comillas sin cerrar");
  });

  it("handles escaped quotes in ordinary CSV fields and headers", async () => {
    const result = await checkLocalFile(
      new File(['"sku""code",nombre\n"AB""C",Producto\n'], "comillas.csv"),
    );
    expect(result.valid).toBe(true);
    expect(result.detectedColumns).toEqual(['sku"code', "nombre"]);
    expect(result.detectedRows).toBe(1);
  });

  it("keeps escaped quotes intact when the pair straddles two 64 KiB reads", async () => {
    const encoder = new TextEncoder();
    const prefix = encoder.encode('sku,detalle\nA,"');
    const padding = new Uint8Array(64 * 1024 - prefix.length - 1).fill("x".charCodeAt(0));
    const bytes = new Uint8Array([
      ...prefix,
      ...padding,
      ...encoder.encode('""y"\nB,ok\n'),
    ]);
    const result = await checkLocalFile(fileWithChunks("comillas-frontera.csv", bytes));
    expect(result.valid).toBe(true);
    expect(result.detectedRows).toBe(2);
  });

  it("handles escaped quotes split in a header and a CRLF split at the read boundary", async () => {
    const encoder = new TextEncoder();
    const headerPrefix = encoder.encode('"sku');
    const headerPadding = new Uint8Array(64 * 1024 - headerPrefix.length - 1).fill("x".charCodeAt(0));
    const headerBytes = new Uint8Array([
      ...headerPrefix,
      ...headerPadding,
      ...encoder.encode('""code",nombre\nA,B\n'),
    ]);
    const headerResult = await checkLocalFile(fileWithChunks("header-frontera.csv", headerBytes));
    expect(headerResult.valid).toBe(true);
    expect(headerResult.detectedColumns?.[0]).toMatch(/"code$/);

    const rowPrefix = encoder.encode("sku,nombre\nA,");
    const rowPadding = new Uint8Array(64 * 1024 - rowPrefix.length - 1).fill("x".charCodeAt(0));
    const rowBytes = new Uint8Array([
      ...rowPrefix,
      ...rowPadding,
      ...encoder.encode("\r\nB,Producto\n"),
    ]);
    const crlfResult = await checkLocalFile(fileWithChunks("crlf-frontera.csv", rowBytes));
    expect(crlfResult.valid).toBe(true);
    expect(crlfResult.detectedRows).toBe(2);
  });

  it("decodes UTF-8 multibyte characters split across reads", async () => {
    const encoder = new TextEncoder();
    const prefix = encoder.encode("sku,nombre\nA,");
    const padding = new Uint8Array(64 * 1024 - prefix.length - 1).fill("x".charCodeAt(0));
    const bytes = new Uint8Array([
      ...prefix,
      ...padding,
      ...encoder.encode("ñ\nB,Producto\n"),
    ]);
    const result = await checkLocalFile(fileWithChunks("utf8-frontera.csv", bytes));
    expect(result.valid).toBe(true);
    expect(result.detectedRows).toBe(2);
  });

  it("bounds oversized local headers without imposing a commercial file-size limit", async () => {
    const header = new Uint8Array(256 * 1024 + 1).fill("x".charCodeAt(0));
    const bytes = new Uint8Array([...header, 10, 65, 10]);
    const result = await checkLocalFile(fileWithChunks("header-grande.csv", bytes));
    expect(result.valid).toBe(false);
    expect(result.errors[0]).toContain("límite de inspección local");
  });

  it("cancels an active streaming read when the selection is cleared", async () => {
    const file = new File(["sku,nombre\nA,B\n"], "cancelar.csv");
    let cancelled = false;
    Object.defineProperty(file, "stream", {
      value: () => new ReadableStream<Uint8Array>({
        pull() {},
        cancel() { cancelled = true; },
      }),
    });
    const controller = new AbortController();
    const pending = checkLocalFile(file, controller.signal);
    await Promise.resolve();
    controller.abort();
    await expect(pending).rejects.toMatchObject({ name: "AbortError" });
    expect(cancelled).toBe(true);
  });
});

describe("Bulk reconciliation gating and export download eligibility", () => {
  beforeEach(() => mockBulkRepository.resetMockState?.());
  afterEach(() => mockBulkRepository.resetMockState?.());

  const partial = mockBatches["batch-partial"]!;
  const baseEligibility = {
    loading: false,
    error: null,
    isStale: false,
    isNotFound: false,
    resuming: false,
  };

  it("requires explicit BULK_RETRY_V1 eligibility instead of inferring it from rows or counters", () => {
    expect(hasReconcilableOperations(partial)).toBe(true);
    expect(hasReconcilableOperations(mockBatches["batch-completed"]!)).toBe(false);
    expect(hasReconcilableOperations(mockBatches["batch-failed-general"]!)).toBe(false);
    expect(hasReconcilableOperations({ ...partial, reanudacion: undefined, rows: [], needs_reconciliation: true, failed_rows: 3 })).toBe(false);
    expect(hasReconcilableOperations({ ...partial, reanudacion: { protocol: "BULK_RETRY_V1", eligible: false, steps: [], blockedReason: "RESULTADO_INCIERTO" } })).toBe(false);
    expect(hasReconcilableOperations({ ...partial, reanudacion: { protocol: "BULK_RETRY_V1", eligible: true, steps: [], blockedReason: null } })).toBe(false);
    // A known completed domain cannot be selected for retry.
    expect(hasReconcilableOperations({
      ...partial,
      reanudacion: { protocol: "BULK_RETRY_V1", eligible: true, steps: [{ row_id: "00000000-0000-4000-8000-000000000004", domain: "CATALOGO" }], blockedReason: null },
      rows: [{
        row_id: "00000000-0000-4000-8000-000000000004",
        sku: "A",
        nombre: "A",
        status: "FAILED",
        applied_domains: ["CATALOGO"],
        failed_domain: "CATALOGO",
        needs_reconciliation: true,
        steps: [{ domain: "CATALOGO", status: "COMPLETED" }],
      }],
    })).toBe(false);
  });

  it("conserva una correlación BULK_RETRY_V1 estable por propietario y lote", () => {
    const storage = createMemoryStorage();
    const owner = "g7-bulk-unit-owner";
    const batchId = "11111111-1111-4111-8111-111111111111";
    const original = "88888888-8888-4888-8888-888888888888";
    const first = getOrCreateBulkResumeRequest(owner, batchId, storage, original);
    const second = getOrCreateBulkResumeRequest(owner, batchId, storage, original);
    expect(second).toEqual(first);
    expect(first).toMatchObject({ motivo: null });
    expect(first.correlationId).toMatch(/^[0-9a-f-]{36}$/i);
    expect(() => getOrCreateBulkResumeRequest(owner, batchId, storage, "99999999-9999-4999-8999-999999999999")).toThrow();
  });

  it("persiste la aceptación del retry entre montajes y bloquea el lote para cualquier identidad", () => {
    const storage = createMemoryStorage();
    const owner = "g7-bulk-unit-owner";
    const otherOwner = "g7-other-user";
    const batchId = "11111111-1111-4111-8111-111111111111";
    const original = "88888888-8888-4888-8888-888888888888";
    const request = getOrCreateBulkResumeRequest(owner, batchId, storage, original);
    markBulkResumeAccepted(owner, batchId, request.correlationId, original, storage);
    expect(getBulkResumeIntent(owner, batchId, storage)).toMatchObject({ owner, batchId, correlationId: request.correlationId, originalCorrelationId: original, status: "ACCEPTED_PENDING_REFRESH" });
    expect(getBulkResumeIntent(otherOwner, batchId, storage)).toBeUndefined();
    expect(hasAcceptedBulkResumeForBatch(batchId, storage)).toBe(true);
    expect(getOrCreateBulkResumeRequest(owner, batchId, storage, original).correlationId).toBe(request.correlationId);
    expect(hasAcceptedBulkResumeForBatch(batchId, storage)).toBe(true);
  });

  it("solo cierra un retry aceptado ante progreso verificable del mismo lote", () => {
    const batch = mockBatches["batch-partial"]!;
    const pendingInput = { batch, batchId: batch.batch_id, originalCorrelationId: batch.correlation_id };
    expect(confirmsBulkResumeProgress(pendingInput)).toBe(false); // snapshot anterior COMPLETED/elegible
    expect(confirmsBulkResumeProgress({ ...pendingInput, batch: { ...batch, status: "PROCESSING" } })).toBe(true);
    expect(confirmsBulkResumeProgress({ ...pendingInput, batch: { ...batch, reanudacion: undefined } })).toBe(true);
    expect(confirmsBulkResumeProgress({ ...pendingInput, batch: { ...batch, batch_id: "22222222-2222-4222-8222-222222222222", status: "PROCESSING" } })).toBe(false);
    expect(confirmsBulkResumeProgress({ ...pendingInput, batch: { ...batch, correlation_id: "22222222-2222-4222-8222-222222222222", status: "PROCESSING" } })).toBe(false);
  });

  it("concilia con GET, mantiene incierto un 404 y nunca envía POST", async () => {
    vi.useFakeTimers();
    try {
      const request = vi.fn(async (correlation: string, owner: string, signal?: AbortSignal) => {
        void correlation; void owner; void signal;
        return null;
      });
      const promise = reconcileBulkAdmission({
        repository: { reconciliationEnabled: true, reconcileImport: request },
        intent: { owner: "g7-bulk-unit-owner", contentHash: "a".repeat(64), correlationId: "11111111-1111-4111-8111-111111111111" },
        signal: new AbortController().signal,
        isOwnerCurrent: () => true,
        timeoutMs: 60_000,
        random: () => 1,
        now: () => Date.now(),
      });
      await vi.advanceTimersByTimeAsync(60_000);
      await expect(promise).resolves.toEqual({ status: "timed_out" });
      expect(request).toHaveBeenCalledTimes(5);
      expect(request.mock.calls.every((call) => call.length === 3)).toBe(true);
    } finally { vi.useRealTimers(); }
  });

  it("detiene la conciliación ante cancelación o cambio de usuario", async () => {
    const controller = new AbortController();
    const cancelledRequest = vi.fn(async (_correlation: string, _owner: string, signal?: AbortSignal) => {
      controller.abort();
      signal?.throwIfAborted();
      return null;
    });
    await expect(reconcileBulkAdmission({
      repository: { reconciliationEnabled: true, reconcileImport: cancelledRequest },
      intent: { owner: "original", contentHash: "a".repeat(64), correlationId: "11111111-1111-4111-8111-111111111111" },
      signal: controller.signal,
      isOwnerCurrent: () => true,
    })).resolves.toEqual({ status: "cancelled" });
    const changed = vi.fn(async () => null);
    await expect(reconcileBulkAdmission({
      repository: { reconciliationEnabled: true, reconcileImport: changed },
      intent: { owner: "original", contentHash: "a".repeat(64), correlationId: "11111111-1111-4111-8111-111111111111" },
      signal: new AbortController().signal,
      isOwnerCurrent: () => false,
    })).resolves.toEqual({ status: "owner_changed" });
    expect(changed).not.toHaveBeenCalled();
  });

  it("only permits resume for a current, error-free, terminal batch with reconcilable work", () => {
    expect(canResumeBatch({ batch: partial, ...baseEligibility })).toBe(true);
    expect(canResumeBatch({ batch: partial, ...baseEligibility, loading: true })).toBe(false);
    expect(canResumeBatch({ batch: partial, ...baseEligibility, error: "offline" })).toBe(false);
    expect(canResumeBatch({ batch: partial, ...baseEligibility, isStale: true })).toBe(false);
    expect(canResumeBatch({ batch: partial, ...baseEligibility, isNotFound: true })).toBe(false);
    expect(canResumeBatch({ batch: partial, ...baseEligibility, resuming: true })).toBe(false);
    expect(canResumeBatch({ batch: undefined, ...baseEligibility })).toBe(false);
    expect(canResumeBatch({ batch: mockBatches["batch-completed"]!, ...baseEligibility })).toBe(false);
    expect(canResumeBatch({ batch: mockBatches["batch-failed-general"]!, ...baseEligibility })).toBe(false);
    expect(canResumeBatch({ batch: mockBatches["batch-processing"]!, ...baseEligibility })).toBe(false);
    expect(canResumeBatch({ batch: mockBatches["batch-queued"]!, ...baseEligibility })).toBe(false);
    expect(canResumeBatch({
      batch: {
        ...partial,
        reanudacion: undefined,
        rows: [{
          row_id: 1,
          sku: "A",
          nombre: "A",
          status: "FAILED",
          applied_domains: [],
          failed_domain: "CATALOGO",
          needs_reconciliation: false,
          steps: [],
        }],
      },
      ...baseEligibility,
    })).toBe(false);
  });

  it("does not issue a resume write when the batch is not eligible", async () => {
    let writes = 0;
    const resume = async () => { writes++; return "ok"; };

    const skipped = resumeBatchWhenAllowed(false, resume);
    expect(skipped).toBeUndefined();
    expect(writes).toBe(0);

    const executed = resumeBatchWhenAllowed(true, resume);
    await expect(executed).resolves.toBe("ok");
    expect(writes).toBe(1);
  });

  it("refuses a repository-level resume for batches without pending work", async () => {
    const request = { correlationId: "77777777-7777-4777-8777-777777777777", motivo: null };
    await expect(mockBulkRepository.resumeImport("batch-failed-general", undefined, request)).rejects.toThrow(
      "no contiene operaciones pendientes",
    );
    await expect(mockBulkRepository.resumeImport("batch-queued", undefined, request)).rejects.toThrow(
      "ya se encuentra en proceso",
    );
  });

  it("exposes downloads only for a current completed job with a real artifact", () => {
    const completedCsv = mockExports["export-completed"]!;
    expect(canDownloadExport({ job: completedCsv, isStale: false, dataMode: "mock" })).toBe(true);
    expect(canDownloadExport({ job: completedCsv, isStale: true, dataMode: "mock" })).toBe(false);
    // Mock XLSX never has a genuine artifact.
    expect(canDownloadExport({ job: mockExports["export-completed-xlsx"]!, isStale: false, dataMode: "mock" })).toBe(false);
    // Non-terminal jobs never download.
    expect(canDownloadExport({ job: mockExports["export-queued"]!, isStale: false, dataMode: "mock" })).toBe(false);
    expect(canDownloadExport({ job: mockExports["export-processing"]!, isStale: false, dataMode: "mock" })).toBe(false);
    expect(canDownloadExport({ job: mockExports["export-failed"]!, isStale: false, dataMode: "mock" })).toBe(false);
    // In API mode the provider owns the resource.
    expect(canDownloadExport({ job: mockExports["export-completed-xlsx"]!, isStale: false, dataMode: "api" })).toBe(true);
    expect(canDownloadExport({ job: mockExports["export-failed"]!, isStale: false, dataMode: "api" })).toBe(false);
    expect(canDownloadExport({ job: undefined, isStale: false, dataMode: "mock" })).toBe(false);
  });
});

function createDummyAuditEntry(index: number, overrides: Partial<AuditEntry> = {}): AuditEntry {
  return {
    id: `aud-${String(index).padStart(4, "0")}`,
    sku: `SKU-DUMMY-${index}`,
    productId: `prod-${index}`,
    priceType: "REGULAR",
    before: "100.00",
    after: "120.00",
    variation: "+20.00%",
    operation: "MODIFICACION",
    origin: "global",
    reason: `Motivo estándar ${index}`,
    batchId: null,
    actorId: "user-admin",
    email: "admin@tienda.com",
    ip: "192.168.1.1",
    at: new Date(1700000000000 + index * 60000).toISOString(),
    ...overrides,
  };
}

const dummyFilters: AuditFilters = {
  sku: "",
  desde: "",
  hasta: "",
  usuarioId: "",
  canal: "",
  batchId: "",
};

describe("P1 CSV parsing and formatting validations", () => {
  beforeEach(() => mockBulkRepository.resetMockState?.());
  afterEach(() => mockBulkRepository.resetMockState?.());

  it("admit exactly the three rows from the downloadable CSV template without structural rejection", async () => {
    const resource = await mockBulkRepository.getTemplate("CSV");
    expect(resource).not.toBeNull();
    const content = await resource!.blob.text();
    const batch = await mockBulkRepository.createImport(
      new File([content], resource!.fileName, { type: "text/csv" }),
    );
    expect(batch.total_rows).toBe(3);
    expect(batch.rows).toHaveLength(3);
    expect(batch.rows?.every((row) => row.status === "PENDING")).toBe(true);
    expect(batch.rows?.every((row) => row.code !== "VALIDACION" && row.code !== "DATOS_INCOMPLETOS")).toBe(true);
  });

  it.each([
    ["empty CSV", "", "empty.csv"],
    ["header-only CSV", "sku,nombre,descripcion,categoria,marca,tipo_producto,precio_regular,moneda,stock_inicial", "header.csv"],
    ["malformed header without complete rows", '"sku,nombre,descripcion', "malformed-header.csv"],
  ])("rejects %s without creating a batch", async (_label, content, filename) => {
    await expect(mockBulkRepository.createImport(new File([content], filename, { type: "text/csv" }), { detectedRows: 99 }))
      .rejects.toMatchObject({ name: "BulkRepositoryError", category: "rejected" });
    const next = await mockBulkRepository.createImport(new File([MOCK_CSV_SAMPLE_DATA], "valid.csv", { type: "text/csv" }));
    expect(next.batch_id).toMatch(/^lote-imp-1001-/);
  });

  it("reports a CSV read failure as a communication error", async () => {
    const file = new File(["x"], "read-failure.csv", { type: "text/csv" });
    Object.defineProperty(file, "text", { value: () => Promise.reject(new Error("read failed")) });
    await expect(mockBulkRepository.createImport(file)).rejects.toMatchObject({
      name: "BulkRepositoryError",
      category: "communication",
    });
    const next = await mockBulkRepository.createImport(new File([MOCK_CSV_SAMPLE_DATA], "valid.csv", { type: "text/csv" }));
    expect(next.batch_id).toMatch(/^lote-imp-1001-/);
  });

  it('parses descriptions with commas, such as "Casaca, impermeable"', () => {
    const csv = 'sku,nombre,descripcion,categoria,marca,tipo_producto,precio_regular,moneda,stock_inicial\nCAS-01,Casaca,"Casaca, impermeable",Calzado,Nike,Simple,150.00,PEN,10\n';
    const records = parseCsvRecords(csv);
    expect(records).toHaveLength(2);
    expect(records[1]?.columns[2]).toBe("Casaca, impermeable");
  });

  it("preserves newlines within quoted fields", () => {
    const csv = 'sku,nombre,descripcion,categoria,marca,tipo_producto,precio_regular,moneda,stock_inicial\nCAS-02,Casaca,"Casaca\ncon forro térmico",Calzado,Nike,Simple,150.00,PEN,10\n';
    const records = parseCsvRecords(csv);
    expect(records).toHaveLength(2);
    expect(records[1]?.columns[2]).toBe("Casaca\ncon forro térmico");
  });

  it('correctly decodes escaped quotes "" inside quoted fields', () => {
    const csv = 'sku,nombre,descripcion,categoria,marca,tipo_producto,precio_regular,moneda,stock_inicial\nCAS-03,Casaca,"Casaca ""Edición Especial""",Calzado,Nike,Simple,150.00,PEN,10\n';
    const records = parseCsvRecords(csv);
    expect(records).toHaveLength(2);
    expect(records[1]?.columns[2]).toBe('Casaca "Edición Especial"');
  });

  it("supports CRLF line endings without leaving carriage return characters", () => {
    const csv = "sku,nombre,descripcion,categoria,marca,tipo_producto,precio_regular,moneda,stock_inicial\r\nCAS-04,Casaca,Impermeable,Calzado,Nike,Simple,150.00,PEN,10\r\n";
    const records = parseCsvRecords(csv);
    expect(records).toHaveLength(2);
    expect(records[1]?.columns[0]).toBe("CAS-04");
    expect(records[1]?.columns[8]).toBe("10");
  });

  it("marks unclosed quotes as syntax error and rejects row upon import", async () => {
    const csv = 'sku,nombre,descripcion,categoria,marca,tipo_producto,precio_regular,moneda,stock_inicial\nCAS-05,Casaca,"Casaca sin comilla de cierre,Calzado,Nike,Simple,150.00,PEN,10\n';
    const records = parseCsvRecords(csv);
    expect(records[1]?.hasUnclosedQuote).toBe(true);

    const file = new File([csv], "unclosed.csv", { type: "text/csv" });
    const batch = await mockBulkRepository.createImport(file);
    expect(batch.rows).toBeDefined();
    expect(batch.rows![0]?.status).toBe("FAILED");
    expect(batch.rows![0]?.code).toBe("VALIDACION");
  });

  it("rejects rows with missing price without creating products or stock", async () => {
    const csv = "sku,nombre,descripcion,categoria,marca,tipo_producto,precio_regular,moneda,stock_inicial\nCAS-06,Casaca,Desc,Calzado,Nike,Simple,,PEN,10\n";
    const file = new File([csv], "no_price.csv", { type: "text/csv" });
    const batch = await mockBulkRepository.createImport(file);
    expect(batch.rows![0]?.status).toBe("FAILED");
    expect(batch.rows![0]?.code).toBe("PRECIO_INVALIDO");
  });

  it("rejects rows with missing or non-PEN currency", async () => {
    const csv = "sku,nombre,descripcion,categoria,marca,tipo_producto,precio_regular,moneda,stock_inicial\nCAS-07,Casaca,Desc,Calzado,Nike,Simple,150.00,USD,10\n";
    const file = new File([csv], "bad_currency.csv", { type: "text/csv" });
    const batch = await mockBulkRepository.createImport(file);
    expect(batch.rows![0]?.status).toBe("FAILED");
    expect(batch.rows![0]?.code).toBe("PRECIO_INVALIDO");
  });

  it("rejects rows with incomplete columns count compared to header", async () => {
    const csv = "sku,nombre,descripcion,categoria,marca,tipo_producto,precio_regular,moneda,stock_inicial\nCAS-08,Casaca,Desc,Calzado\n";
    const file = new File([csv], "incomplete.csv", { type: "text/csv" });
    const batch = await mockBulkRepository.createImport(file);
    expect(batch.rows![0]?.status).toBe("FAILED");
    expect(batch.rows![0]?.code).toBe("VALIDACION");
  });

  it("rejects file whose header omits mandatory columns such as precio_regular or moneda", async () => {
    const csv = "sku,nombre,descripcion,categoria,marca,tipo_producto,stock_inicial\nCAS-09,Casaca,Desc,Calzado,Nike,Simple,10\n";
    const file = new File([csv], "missing_cols_header.csv", { type: "text/csv" });
    const batch = await mockBulkRepository.createImport(file);
    expect(batch.rows![0]?.status).toBe("FAILED");
    expect(batch.rows![0]?.code).toBe("DATOS_INCOMPLETOS");
  });
});

describe("P1 Price Audit PDF generation and structural verification", () => {
  it("generates a valid 1-seat PDF with compliant xref and object graph", async () => {
    const entry = createDummyAuditEntry(1, { sku: "ZAP-001" });
    const blob = generateAuditPdf([entry], dummyFilters);
    const bytes = new Uint8Array(await blob.arrayBuffer());
    const parsed = parsePdfStructure(bytes);

    expect(parsed.headerValid).toBe(true);
    expect(parsed.xrefValid).toBe(true);
    expect(parsed.totalPages).toBe(1);
    expect(parsed.pageObjectsCount).toBe(1);
    expect(parsed.rawText).toContain("ZAP-001");
    expect(Math.max(...parsed.pageLineCounts)).toBeLessThanOrEqual(64);
    expect(Math.max(...parsed.pageSeatCounts)).toBeLessThanOrEqual(30);
  });

  it("generates a valid 2-page PDF for 31 seats", async () => {
    const entries = Array.from({ length: 31 }, (_, i) => createDummyAuditEntry(i + 1));
    const blob = generateAuditPdf(entries, dummyFilters);
    const bytes = new Uint8Array(await blob.arrayBuffer());
    const parsed = parsePdfStructure(bytes);

    expect(parsed.headerValid).toBe(true);
    expect(parsed.xrefValid).toBe(true);
    expect(parsed.totalPages).toBe(2);
    expect(parsed.pageObjectsCount).toBe(2);
    expect(Math.max(...parsed.pageLineCounts)).toBeLessThanOrEqual(64);
    expect(Math.max(...parsed.pageSeatCounts)).toBeLessThanOrEqual(30);
    for (let i = 1; i <= 31; i++) expect(parsed.rawText).toContain(`aud-${String(i).padStart(4, "0")}`);
  });

  it("generates a valid PDF for 500 seats with intact object graph and no page over 64 lines", async () => {
    const entries = Array.from({ length: 500 }, (_, i) => createDummyAuditEntry(i + 1));
    const blob = generateAuditPdf(entries, dummyFilters);
    const bytes = new Uint8Array(await blob.arrayBuffer());
    const parsed = parsePdfStructure(bytes);

    expect(parsed.headerValid).toBe(true);
    expect(parsed.xrefValid).toBe(true);
    expect(parsed.totalPages).toBeGreaterThanOrEqual(17);
    expect(parsed.pageObjectsCount).toBe(parsed.totalPages);
    expect(parsed.objectCount).toBe(4 + 2 * parsed.totalPages);
    expect(Math.max(...parsed.pageLineCounts)).toBeLessThanOrEqual(64);
    expect(Math.max(...parsed.pageSeatCounts)).toBeLessThanOrEqual(30);
    for (let i = 1; i <= 500; i++) {
      expect(parsed.rawText).toContain(`aud-${String(i).padStart(4, "0")}`);
    }
  });

  it("encodes Spanish accents, «ñ», and commercial characters in WinAnsi without visible escape sequences", async () => {
    const reasonText = "Actualización de campaña «Verano» con descuento especial — S/. 199.90 y € 50";
    const entry = createDummyAuditEntry(1, { reason: reasonText });
    const blob = generateAuditPdf([entry], dummyFilters);
    const bytes = new Uint8Array(await blob.arrayBuffer());
    const parsed = parsePdfStructure(bytes);

    expect(parsed.xrefValid).toBe(true);
    expect(parsed.rawText.replace(/\s+/g, " ")).toContain(reasonText.replace(/\s+/g, " "));
    expect(parsed.rawText).toContain("Actualización de campaña «Verano»");
    expect(parsed.rawText).toContain("€ 50");
    expect(parsed.rawText).not.toContain("\\341");
    expect(parsed.rawText).not.toContain("\\361");
    expect(parsed.rawText).not.toContain("\\227");
    expect(parsed.rawText).not.toContain("\\253");
    expect(parsed.rawText).not.toContain("\\273");
    expect(parsed.rawText).not.toContain("\\200");
  });

  it("wraps very long audit entry text cleanly without character truncation", async () => {
    const longReason = "Ajuste comercial extraordinario por variación de costos logísticos y promociones regionales del proveedor nacional durante el trimestre";
    const entry = createDummyAuditEntry(1, { reason: longReason });
    const blob = generateAuditPdf([entry], dummyFilters);
    const bytes = new Uint8Array(await blob.arrayBuffer());
    const parsed = parsePdfStructure(bytes);

    expect(parsed.xrefValid).toBe(true);
    expect(parsed.rawText).toContain("Ajuste comercial extraordinario");
    expect(parsed.rawText).toContain("proveedor nacional durante el trimestre");
  });

  it("distributes 30 seats with extended reasons without exceeding 64 rendered lines per page", async () => {
    const entries = Array.from({ length: 30 }, (_, i) => createDummyAuditEntry(i + 1, {
      reason: `Motivo extenso ${i + 1} ${"detalle comercial adicional ".repeat(32)}`,
    }));
    const parsed = parsePdfStructure(new Uint8Array(await generateAuditPdf(entries, dummyFilters).arrayBuffer()));
    expect(parsed.xrefValid).toBe(true);
    expect(Math.max(...parsed.pageLineCounts)).toBeLessThanOrEqual(64);
    expect(Math.max(...parsed.pageSeatCounts)).toBeLessThanOrEqual(30);
    for (let i = 1; i <= 30; i++) expect(parsed.rawText).toContain(`aud-${String(i).padStart(4, "0")}`);
    expect(parsed.rawText).toContain("Motivo extenso 30");
  });

  it("continues one exceptionally long seat across pages without truncating its reason", async () => {
    const reason = `Motivo excepcional ${"detalle completo ".repeat(1800)} fin del motivo excepcional`;
    const parsed = parsePdfStructure(new Uint8Array(await generateAuditPdf([
      createDummyAuditEntry(1, { reason }),
    ], dummyFilters).arrayBuffer()));
    expect(parsed.xrefValid).toBe(true);
    expect(parsed.totalPages).toBeGreaterThan(1);
    expect(Math.max(...parsed.pageLineCounts)).toBeLessThanOrEqual(64);
    expect(Math.max(...parsed.pageSeatCounts)).toBeLessThanOrEqual(30);
    expect(parsed.rawText).toContain("aud-0001");
    expect(parsed.rawText.replace(/\s+/g, " ")).toContain("fin del motivo excepcional");
  });
});
