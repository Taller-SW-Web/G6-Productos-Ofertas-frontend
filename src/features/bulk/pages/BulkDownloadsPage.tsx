import { useEffect, useState } from "react";
import { Button, Group, Radio, Stack } from "@mantine/core";
import {
  IconArrowLeft,
  IconDownload,
} from "@tabler/icons-react";
import { Link, useSearchParams } from "react-router-dom";
import {
  FeedbackAlert,
  PageHeader,
  SectionCard,
} from "../../../components/shared";
import { ExportJobPanel } from "../components/ExportJobPanel";
import { useBulkDownloads } from "../hooks/useBulkFlow";
import type {
  BulkExportFilters,
  BulkExportFormat,
  BulkExportScope,
  BulkTemplateKind,
} from "../types/bulk";

export function BulkDownloadsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialExportId = searchParams.get("export_id") ?? undefined;
  const [templateFormat, setTemplateFormat] = useState<BulkExportFormat>("CSV");
  const [templateKind, setTemplateKind] = useState<BulkTemplateKind>("ejemplo");

  const initialScope: BulkExportScope =
    searchParams.get("alcance") === "RESULTADOS_FILTRADOS"
      ? "RESULTADOS_FILTRADOS"
      : "CATALOGO_COMPLETO_AUTORIZADO";
  const qParam = searchParams.get("q")?.trim();
  const estadoParam = searchParams.get("estado");
  const tieneVariantesParam = searchParams.get("tieneVariantes");
  const tieneVariantes =
    tieneVariantesParam === "true"
      ? true
      : tieneVariantesParam === "false"
        ? false
        : undefined;
  const categoriaParam = searchParams.get("categoriaId")?.trim();
  const tipoParam = searchParams.get("tipoId")?.trim();
  const initialFilters: BulkExportFilters | undefined =
    qParam ||
    estadoParam ||
    tieneVariantes !== undefined ||
    categoriaParam ||
    tipoParam
      ? {
          ...(qParam ? { q: qParam } : {}),
          ...(estadoParam === "BORRADOR" ||
          estadoParam === "ACTIVO" ||
          estadoParam === "INACTIVO"
            ? { estado: estadoParam }
            : {}),
          ...(tieneVariantes !== undefined ? { tieneVariantes } : {}),
          ...(categoriaParam ? { categoriaId: categoriaParam } : {}),
          ...(tipoParam ? { tipoProductoIdsIncluidos: [tipoParam] } : {}),
        }
      : undefined;

  const {
    exportJob,
    dataMode,
    submittingExport,
    refreshingJob,
    downloadingExport,
    downloadingTemplate,
    error,
    initialQueryStatus,
    initialQueryError,
    isStale,
    requestExport,
    reconcileExport,
    refreshJob,
    retryInitialQuery,
    downloadExportFile,
    downloadTemplate,
  } = useBulkDownloads(initialExportId);

  useEffect(() => {
    if (!exportJob?.export_id || searchParams.get("export_id") === exportJob.export_id) return;
    const next = new URLSearchParams(searchParams);
    next.set("export_id", exportJob.export_id);
    setSearchParams(next, { replace: true });
  }, [exportJob?.export_id, searchParams, setSearchParams]);

  return (
    <>
      <PageHeader
        title="Descargas y exportación masiva"
        description="Descarga de archivos de ejemplo de carga y generación asíncrona del catálogo consolidado."
        breadcrumbs={[
          { label: "Carga masiva", to: "/carga-masiva" },
          { label: "Descargas y exportación" },
        ]}
        actions={
          <Button
            component={Link}
            to="/carga-masiva"
            variant="outline"
            leftSection={<IconArrowLeft size={18} stroke={2} aria-hidden="true" />}
          >
            Volver a carga de archivo
          </Button>
        }
      />

      <Stack gap="lg">
        {initialQueryStatus === "loading" && (
          <FeedbackAlert dismissBehavior="collapse" semantic="info" title="Consultando exportación">
            Consultando el trabajo {initialExportId}…
          </FeedbackAlert>
        )}
        {initialQueryStatus === "not_found" && (
          <FeedbackAlert semantic="warning" title="Exportación no encontrada">
            No existe un trabajo de exportación con identificador {initialExportId}.
          </FeedbackAlert>
        )}
        {initialQueryError && (
          <FeedbackAlert
            semantic="error"
            title="No se pudo consultar la exportación"
            actions={
              <Button size="xs" variant="outline" onClick={retryInitialQuery}>
                Reintentar consulta
              </Button>
            }
          >
            {initialQueryError}
          </FeedbackAlert>
        )}
        {error && (
          <FeedbackAlert semantic="error" title="No se completó la descarga o consulta">
            {error}
          </FeedbackAlert>
        )}
        {exportJob && isStale && (
          <FeedbackAlert semantic="warning" title="Información de exportación desactualizada">
            Se conserva la última respuesta conocida para {exportJob.export_id}; la consulta más reciente no confirmó su estado actual.
          </FeedbackAlert>
        )}

        {/* Template Downloads Section */}
        <SectionCard
          title="Plantillas de importación"
          description="Estructura oficial con las 16 columnas obligatorias: descargable vacía o como plantilla ilustrativa (requiere completar los UUIDs de Taxonomía)"
        >
          <Stack gap="md">
            <Group justify="space-between" align="flex-end" wrap="wrap" gap="md">
              <Group gap="xl" wrap="wrap">
                <Radio.Group
                  label="Formato de plantilla"
                  description="Selecciona el formato del archivo."
                  value={templateFormat}
                  onChange={(value) => setTemplateFormat(value as BulkExportFormat)}
                >
                  <Group mt="xs" gap="lg">
                    <Radio
                      value="CSV"
                      label={templateKind === "vacia" ? "CSV" : "CSV de ejemplo"}
                    />
                    <Radio value="XLSX" label="XLSX" />
                  </Group>
                </Radio.Group>
                <Radio.Group
                  label="Contenido"
                  description="Elige entre solo encabezados o una fila ilustrativa cuyos maestros deben completarse."
                  value={templateKind}
                  onChange={(value) => setTemplateKind(value as BulkTemplateKind)}
                >
                  <Group mt="xs" gap="lg">
                    <Radio value="ejemplo" label="Plantilla ilustrativa (completar maestros)" />
                    <Radio value="vacia" label="Vacía (solo encabezados)" />
                  </Group>
                </Radio.Group>
              </Group>
              <Button
                variant="outline"
                size="sm"
                leftSection={<IconDownload size={16} stroke={2} aria-hidden="true" />}
                onClick={() => downloadTemplate(templateFormat, templateKind)}
                loading={downloadingTemplate}
                disabled={downloadingTemplate}
              >
                Descargar {templateFormat}
                {templateKind === "vacia"
                  ? " vacío"
                  : templateFormat === "CSV"
                    ? " de ejemplo"
                    : ""}
              </Button>
            </Group>
            {templateKind === "ejemplo" && (
              <FeedbackAlert
                semantic="warning"
                title="Sustituir UUIDs referenciales antes de importar"
              >
                La fila de ejemplo incluye UUIDs referenciales en{" "}
                <strong>categoria_id</strong>, <strong>marca_id</strong> y{" "}
                <strong>tipo_producto_id</strong>. Reemplázalos por UUIDs activos
                de tu entorno en Taxonomía antes de ejecutar una carga real.
              </FeedbackAlert>
            )}
          </Stack>
        </SectionCard>

        {/* Catalog Export Section */}
        <ExportJobPanel
          job={exportJob}
          onRequestExport={requestExport}
          onReconcileExport={reconcileExport}
          onRefreshJob={refreshJob}
          onDownloadExport={downloadExportFile}
          submitting={submittingExport}
          refreshing={refreshingJob}
          downloading={downloadingExport}
          stale={isStale}
          dataMode={dataMode}
          initialScope={initialScope}
          initialFilters={initialFilters}
        />
      </Stack>
    </>
  );
}
