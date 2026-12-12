import { useState } from "react";
import { Badge, Button, Group, Radio, Stack, Text } from "@mantine/core";
import { IconDownload, IconFileSpreadsheet, IconRefresh } from "@tabler/icons-react";
import { FeedbackAlert, SectionCard, StatusBadge, useDismissibleValue } from "../../../components/shared";
import type {
  BulkExportFilters,
  BulkExportFormat,
  BulkExportJob,
  BulkExportOptions,
  BulkExportScope,
} from "../types/bulk";
import type { DataMode } from "../../../app/config/dataMode";

export interface ExportJobPanelProps {
  job: BulkExportJob | null;
  onRequestExport: (
    format: BulkExportFormat,
    retryUnconfirmed?: boolean,
    options?: BulkExportOptions,
  ) => Promise<void>;
  onReconcileExport?: (
    format: BulkExportFormat,
    options?: BulkExportOptions,
  ) => Promise<boolean>;
  onRefreshJob: () => Promise<void>;
  onDownloadExport: () => Promise<void>;
  submitting?: boolean;
  refreshing?: boolean;
  downloading?: boolean;
  // True when the visible job snapshot is no longer confirmed by the latest
  // query. A stale snapshot never authorizes a download.
  stale?: boolean;
  dataMode: DataMode;
  initialScope?: BulkExportScope;
  initialFilters?: BulkExportFilters;
}

export function ExportJobPanel({
  job,
  onRequestExport,
  onReconcileExport,
  onRefreshJob,
  onDownloadExport,
  submitting = false,
  refreshing = false,
  downloading = false,
  stale = false,
  dataMode,
  initialScope = "CATALOGO_COMPLETO_AUTORIZADO",
  initialFilters,
}: ExportJobPanelProps) {
  const [selectedFormat, setSelectedFormat] = useState<BulkExportFormat>("CSV");
  const [selectedScope, setSelectedScope] = useState<BulkExportScope>(initialScope);
  const [unconfirmedFormat, setUnconfirmedFormat] = useState<BulkExportFormat>();

  const scopeOptions: BulkExportOptions =
    selectedScope === "RESULTADOS_FILTRADOS"
      ? {
          alcance: "RESULTADOS_FILTRADOS",
          ...(initialFilters && Object.keys(initialFilters).length > 0
            ? { filtros: initialFilters }
            : {}),
        }
      : { alcance: "CATALOGO_COMPLETO_AUTORIZADO" };

  const isCompleted = job?.status === "COMPLETED";
  const isProcessing = job?.status === "PROCESSING";
  const isQueued = job?.status === "QUEUED";
  const isFailed = job?.status === "FAILED_GENERAL";

  // Only a completed, current job with a genuine downloadable resource may be
  // downloaded. Mock mode exposes a real CSV artifact and never fakes XLSX.
  const supportsFormat = dataMode === "api" || job?.format === "CSV";
  const canDownload = isCompleted && !stale && supportsFormat;
  // La tarjeta del trabajo y la descarga permanecen: solo se descarta la
  // confirmación redundante de la exportación terminada.
  const completedNotice = useDismissibleValue(
    isCompleted && supportsFormat && job ? job.export_id : null,
  );

  return (
    <SectionCard
      title="Exportación masiva del catálogo"
      description="Genera un archivo consolidado asíncrono con productos, precios base/oferta y existencias de inventario"
    >
      <Stack gap="lg">
        <Text size="sm">
          El archivo consolida SKU del catálogo administrativo autorizado (borradores, activos e inactivos según alcance y filtros), precios al momento de la solicitud y saldos observados durante el procesamiento. Cada fuente se consulta por separado.
        </Text>

        {/* Scope & Format selector & Request action */}
        <Radio.Group
          label="Alcance de exportación"
          description="Elige entre exportar los resultados filtrados o el catálogo administrativo completo autorizado (incluyendo borradores, activos e inactivos)."
          value={selectedScope}
          onChange={(val) => setSelectedScope(val as BulkExportScope)}
        >
          <Group mt="xs" gap="lg">
            <Radio
              value="CATALOGO_COMPLETO_AUTORIZADO"
              label="Catálogo completo autorizado"
            />
            <Radio
              value="RESULTADOS_FILTRADOS"
              label="Resultados filtrados de Catálogo"
            />
          </Group>
        </Radio.Group>

        {selectedScope === "RESULTADOS_FILTRADOS" && (
          <Group gap="xs" wrap="wrap">
            <Text size="xs" c="dimmed">
              Filtros aplicados:
            </Text>
            {!initialFilters || Object.keys(initialFilters).length === 0 ? (
              <Badge size="xs" variant="light" color="gray">
                Todos los registros administrativos de Catálogo
              </Badge>
            ) : (
              <>
                {initialFilters.q && (
                  <Badge size="xs" variant="light">
                    Búsqueda: {initialFilters.q}
                  </Badge>
                )}
                {initialFilters.estado && (
                  <Badge size="xs" variant="light">
                    Estado: {initialFilters.estado}
                  </Badge>
                )}
                {initialFilters.tieneVariantes !== undefined && (
                  <Badge size="xs" variant="light">
                    Modelo:{" "}
                    {initialFilters.tieneVariantes
                      ? "Con variantes"
                      : "Simple"}
                  </Badge>
                )}
                {initialFilters.categoriaId && (
                  <Badge size="xs" variant="light">
                    Categoría: {initialFilters.categoriaId}
                  </Badge>
                )}
                {initialFilters.tipoProductoIdsIncluidos?.length && (
                  <Badge size="xs" variant="light">
                    Tipo: {initialFilters.tipoProductoIdsIncluidos.join(", ")}
                  </Badge>
                )}
              </>
            )}
          </Group>
        )}

        <Group justify="space-between" align="flex-end" wrap="wrap" gap="md">
          <Radio.Group
            label="Formato de exportación"
            description="Seleccione el formato consolidado requerido"
            value={selectedFormat}
            onChange={(val) => setSelectedFormat(val as BulkExportFormat)}
          >
            <Group mt="xs" gap="lg">
              <Radio value="CSV" label="CSV (Valores separados por comas)" />
              <Radio value="XLSX" label="XLSX (Libro de Excel)" />
            </Group>
          </Radio.Group>

          <Button
            leftSection={<IconFileSpreadsheet size={18} stroke={2} aria-hidden="true" />}
            onClick={() => onRequestExport(selectedFormat, false, scopeOptions)}
            loading={submitting}
            disabled={submitting}
          >
            Solicitar exportación
          </Button>
          {onReconcileExport && (
            <Button variant="outline" disabled={submitting} onClick={async () => {
              const missing = await onReconcileExport(selectedFormat, scopeOptions);
              setUnconfirmedFormat(missing ? selectedFormat : undefined);
            }}>
              Recuperar solicitud pendiente
            </Button>
          )}
        </Group>
        {unconfirmedFormat === selectedFormat && (
          <FeedbackAlert semantic="warning" title="Admisión sin confirmar"
            actions={<Button size="xs" variant="outline" disabled={submitting} onClick={async () => {
              setUnconfirmedFormat(undefined);
              await onRequestExport(selectedFormat, true, scopeOptions);
            }}>Reintentar la misma solicitud</Button>}>
            La consulta todavía no encuentra la exportación. Puedes consultar de nuevo o reintentar con la misma referencia.
          </FeedbackAlert>
        )}

        {/* Active Job Tracking */}
        {job && (
          <SectionCard
            title={`Trabajo de exportación: ${job.export_id}`}
            description={`Formato solicitado: ${job.format} · Alcance: ${job.alcance === "RESULTADOS_FILTRADOS" ? "Resultados filtrados" : "Catálogo completo autorizado"} · Actualizado: ${new Date(job.updated_at).toLocaleTimeString("es-PE")}`}
            actions={
              <Group gap="xs">
                {isCompleted && <StatusBadge semantic="success">Exportación terminada</StatusBadge>}
                {isProcessing && <StatusBadge semantic="warning">Generando archivo…</StatusBadge>}
                {isQueued && <StatusBadge semantic="neutral">En cola</StatusBadge>}
                {isFailed && <StatusBadge semantic="error">Fallo de exportación</StatusBadge>}

                {(!isCompleted || stale) && !isFailed && (
                  <Button
                    variant="outline"
                    size="xs"
                    leftSection={<IconRefresh size={14} stroke={2} aria-hidden="true" />}
                    onClick={onRefreshJob}
                    loading={refreshing}
                  >
                    Actualizar estado
                  </Button>
                )}
              </Group>
            }
          >
            <Stack gap="md">
              {isQueued && (
                <FeedbackAlert dismissBehavior="collapse" semantic="info" title="Solicitud recibida en cola">
                  "La solicitud fue recibida y está pendiente de consolidación."
                </FeedbackAlert>
              )}

              {isProcessing && (
                <FeedbackAlert dismissBehavior="collapse" semantic="info" title="Consolidando catálogo">
                  'La exportación está en proceso. Seleccione "Actualizar estado" para consultar el avance.'
                </FeedbackAlert>
              )}

              {isCompleted && (!supportsFormat || completedNotice.visible) && (
                <FeedbackAlert
                    semantic={job.format === "CSV" || dataMode === "api" ? "success" : "warning"}
                    title={
                      job.format === "CSV" || dataMode === "api"
                        ? "Exportación terminada"
                        : "XLSX completado sin archivo descargable"
                    }
                    onDismiss={
                      job.format === "CSV" || dataMode === "api"
                        ? completedNotice.dismiss
                        : undefined
                    }
                  >
                    {supportsFormat
                      ? job.file_name ?? (job.format === "CSV" ? "catalogo_exportado.csv" : "catalogo_exportado.xlsx")
                      : "La exportación terminó, pero el archivo solicitado no está disponible."}
                </FeedbackAlert>
              )}

              {isFailed && (
                <FeedbackAlert semantic="error" title="No se pudo completar la exportación">
                  {job.error_message ?? "No se pudo generar el archivo consolidado."}
                </FeedbackAlert>
              )}

              {isCompleted && stale && (
                <FeedbackAlert semantic="warning" title="Información de exportación desactualizada">
                  La consulta más reciente no confirmó el estado actual de {job.export_id}. La descarga permanece deshabilitada hasta actualizar o reintentar la consulta.
                </FeedbackAlert>
              )}

              <Group justify="flex-end">
                <Button
                  leftSection={<IconDownload size={18} stroke={2} aria-hidden="true" />}
                  onClick={onDownloadExport}
                  loading={downloading}
                  disabled={!canDownload}
                >
                  {job.format === "CSV"
                    ? "Descargar archivo CSV consolidado"
                    : "Descargar archivo XLSX consolidado"}
                </Button>
              </Group>
            </Stack>
          </SectionCard>
        )}
      </Stack>
    </SectionCard>
  );
}
