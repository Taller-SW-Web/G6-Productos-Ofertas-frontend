import type {
  BulkExportFormat,
  BulkExportJob,
  BulkExportOptions,
  BulkTemplateKind,
  BulkAdmissionReconciliation,
  BulkImportIntent,
  BulkImportBatch,
  BulkResumeAccepted,
  BulkResumeRequest,
} from "../types/bulk";

export interface DownloadResource {
  blob: Blob;
  fileName: string;
}

export interface BulkRepository {
  /** API backend currently rejects resume; mock may support it. */
  resumeSupported?: boolean;
  /** Disabled unless its configuration gate and independent endpoint evidence are both present. */
  reconciliationEnabled?: boolean;
  /** Disabled unless the backend's concurrent replay guarantee is independently evidenced. */
  replaySupported?: boolean;
  getTemplate(
    format: BulkExportFormat,
    signal?: AbortSignal,
    tipo?: BulkTemplateKind,
  ): Promise<DownloadResource | null>;

  createImport(
    file: File,
    localSummary?: { detectedRows?: number; correlationId?: string; owner?: string; contentHash?: string },
    signal?: AbortSignal,
  ): Promise<BulkImportBatch>;

  reconcileImport?(
    correlationId: string,
    expectedOwner: string,
    signal?: AbortSignal,
  ): Promise<BulkAdmissionReconciliation | null>;

  replayImport?(
    file: File,
    intent: BulkImportIntent,
    confirmedByUser: boolean,
    signal?: AbortSignal,
  ): Promise<BulkImportBatch>;

  getImport(
    batchId: string,
    signal?: AbortSignal,
    expectedOwner?: string,
  ): Promise<BulkImportBatch | null>;

  getImportReport(
    batchId: string,
    signal?: AbortSignal,
  ): Promise<DownloadResource | null>;

  /** Mock adapters can report known artifact availability; API availability stays unknown. */
  canDownloadImportReport?(batch: BulkImportBatch): boolean;

  resumeImport(
    batchId: string,
    signal?: AbortSignal,
    request?: BulkResumeRequest,
  ): Promise<BulkResumeAccepted>;

  createExport(
    format: BulkExportFormat,
    signal?: AbortSignal,
    retryUnconfirmed?: boolean,
    options?: BulkExportOptions,
  ): Promise<BulkExportJob>;

  reconcileExport?(
    format: BulkExportFormat,
    signal?: AbortSignal,
    options?: BulkExportOptions,
  ): Promise<BulkExportJob | null>;

  getExport(
    exportId: string,
    signal?: AbortSignal,
  ): Promise<BulkExportJob | null>;

  getExportFile(
    exportId: string,
    signal?: AbortSignal,
  ): Promise<DownloadResource | null>;
}

export function canRequestImportReport(
  repository: BulkRepository,
  batch: BulkImportBatch,
): boolean {
  return (
    batch.failed_rows > 0 &&
    (repository.canDownloadImportReport?.(batch) ?? true)
  );
}
