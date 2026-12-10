import { useState } from "react";
import {
  Button,
  Group,
  Radio,
  Stack,
  Stepper,
  Text,
  TextInput,
} from "@mantine/core";
import { IconDownload } from "@tabler/icons-react";
import { Link } from "react-router-dom";
import {
  FeedbackAlert,
  FileSelection,
  SectionCard,
  useDismissibleValue,
} from "../../../components/shared";
import {
  buildEmptyPriceImportCsv,
  buildExamplePriceImportCsv,
  PRICE_IMPORT_CSV_HEADERS,
} from "../services/pricingModels";
import { usePricingContext } from "../hooks/usePricingContext";
import { usePriceImport } from "../hooks/usePriceImport";
import { PricingPageFrame } from "../components/PricingPageFrame";
import { ImportRowsTable } from "../components/ImportRowsTable";
import { UnsavedPriceGuard } from "../components/UnsavedPriceGuard";
import { useUnsavedPriceNavigation } from "../hooks/useUnsavedPriceNavigation";

function triggerCsvDownload(content: string, filename: string) {
  const blob = new Blob([content], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

export function ImportPricesPage() {
  return <ImportPricesPreview />;
}

function ImportPricesPreview() {
  const context = usePricingContext(false, false);
  const form = usePriceImport();
  const blocker = useUnsavedPriceNavigation(
    !!form.file && !form.admit.result,
    form.busy,
  );
  const previewResult = form.preview.result;
  const admittedNotice = useDismissibleValue(form.admit.result);
  const isCsvSelected =
    !!form.file &&
    (form.file.name.toLowerCase().endsWith(".csv") ||
      form.file.type === "text/csv");
  const canConfirm =
    form.canImport &&
    isCsvSelected &&
    !!previewResult &&
    (previewResult.valid ||
      (form.policy === "partial" &&
        previewResult.total > previewResult.errors.length));

  return (
    <PricingPageFrame
      title="Importar precios"
      description="Descarga la plantilla oficial CSV, prevalida el archivo (máximo 1 MiB y 1000 filas) y confirma el lote."
      requiresTarget={false}
    >
      <UnsavedPriceGuard blocker={blocker} busy={form.busy} />
      {form.pendingIntent && (
        <FeedbackAlert
          semantic="warning"
          title="Importación previa pendiente de verificación"
          actions={
            <Button
              variant="outline"
              disabled={
                !form.file || !form.policy || form.busy || !!form.storageError
              }
              loading={form.admit.busy}
              onClick={() => void form.confirmImport()}
            >
              Recuperar lote con el mismo archivo
            </Button>
          }
        >
          {`La admisión para «${form.pendingIntent.fileName}» conserva su clave de idempotencia protegida. Vuelve a seleccionar el mismo archivo y política para reintentar sin duplicar el lote. Al confirmar la recuperación podrás consultar el estado mediante la referencia devuelta.`}
        </FeedbackAlert>
      )}
      {form.storageError && (
        <FeedbackAlert
          semantic="error"
          title="Recuperación de importación bloqueada"
        >
          {form.storageError}
        </FeedbackAlert>
      )}
      {form.admit.error && (
        <FeedbackAlert semantic="error" title="No se pudo confirmar el lote">
          {form.admit.error.message}
        </FeedbackAlert>
      )}
      {form.admit.result && admittedNotice.visible && (
        <FeedbackAlert
          semantic="success"
          title="Lote de importación admitido"
          onDismiss={admittedNotice.dismiss}
        >
          Referencia del lote: {form.admit.result.id} · Estado inicial:{" "}
          {form.admit.result.status}.
        </FeedbackAlert>
      )}
      {form.admit.result && (
        <Group gap="sm" wrap="wrap">
          <Text size="sm">
            Lote admitido: {form.admit.result.id} ·{" "}
            {form.admit.result.status}.
          </Text>
          <Button
            component={Link}
            size="xs"
            variant="outline"
            to={`/precios/importaciones/${encodeURIComponent(form.admit.result.id)}${context.suffix}`}
          >
            Consultar estado del lote
          </Button>
        </Group>
      )}
      <Stepper active={form.admit.result ? 2 : form.step}>
        <Stepper.Step
          label="Archivo y validación"
          description="Plantilla, CSV y política"
        />
        <Stepper.Step
          label="Revisión y confirmación"
          description="Respuesta de prevalidación"
        />
        <Stepper.Step
          label="Lote admitido"
          description="Seguimiento asíncrono"
        />
      </Stepper>

      <SectionCard
        title="Plantilla oficial CSV"
        description={`Columnas requeridas en orden exacto: ${PRICE_IMPORT_CSV_HEADERS.join(", ")}. Tamaño máximo: 1 MiB. El archivo de ejemplo contiene valores ilustrativos: sustituye sku, channelId y priceVersion por la versión vigente en el entorno conectado.`}
      >
        <Group gap="sm">
          <Button
            variant="outline"
            leftSection={<IconDownload size={16} />}
            onClick={() =>
              triggerCsvDownload(
                buildEmptyPriceImportCsv(),
                "plantilla-importacion-precios-vacia.csv",
              )
            }
          >
            Descargar plantilla CSV vacía
          </Button>
          <Button
            variant="subtle"
            leftSection={<IconDownload size={16} />}
            onClick={() =>
              triggerCsvDownload(
                buildExamplePriceImportCsv(),
                "plantilla-importacion-precios-ejemplo.csv",
              )
            }
          >
            Descargar plantilla CSV de ejemplo
          </Button>
        </Group>
      </SectionCard>

      <SectionCard
        title="Archivo de precios"
        description="Selecciona un archivo CSV UTF-8 y la política de importación."
      >
        <FileSelection
          label="Seleccionar archivo de precios"
          accept=".csv,text/csv"
          value={form.file}
          onChange={form.changeFile}
          disabled={form.busy}
          description="Seleccionar otro archivo invalida la revisión anterior."
        />
        <Radio.Group
          label="Política ante errores"
          value={form.policy}
          onChange={form.changePolicy}
        >
          <Stack gap="md" mt="sm">
            <Radio
              value="all"
              label="Rechazar el lote si hay errores"
              disabled={form.busy}
            />
            <Radio
              value="partial"
              label="Permitir resultados parciales"
              disabled={form.busy}
            />
          </Stack>
        </Radio.Group>
        <Text size="sm">
          Cambiar de política exige una nueva revisión antes de confirmar la
          importación.
        </Text>
        <Button
          style={{ alignSelf: "flex-start" }}
          variant="outline"
          disabled={!form.file || !form.policy || form.busy}
          loading={form.preview.busy}
          onClick={() => void form.prevalidate()}
        >
          Prevalidar archivo
        </Button>
        {(!form.file || !form.policy) && (
          <Text size="sm">
            Selecciona un archivo CSV y una política para solicitar la
            prevalidación.
          </Text>
        )}
        {form.preview.error && (
          <FeedbackAlert
            semantic={
              form.preview.error.kind === "blocked_contract"
                ? "warning"
                : "error"
            }
            title="Prevalidación rechazada"
          >
            {form.preview.error.message}
          </FeedbackAlert>
        )}
      </SectionCard>

      {form.step === 1 && previewResult && (
        <SectionCard title="Revisión de prevalidación">
          <Text size="sm">
            Archivo: {form.file?.name}. Política:{" "}
            {form.policy === "partial"
              ? "Permitir resultados parciales"
              : "Rechazar el lote si hay errores"}
            . Total publicado: {previewResult.total} filas. Errores detectados:{" "}
            {previewResult.errors.length}.
          </Text>
          <FeedbackAlert
            semantic={previewResult.valid ? "info" : "warning"}
            title={
              previewResult.valid
                ? "Sin errores reportados — listo para confirmar"
                : "Errores detectados por fila"
            }
          >
            {previewResult.valid
              ? "Todas las filas superaron la prevalidación."
              : form.policy === "partial"
                ? "Puedes confirmar la importación para procesar las filas válidas o corregir el CSV y volver a prevalidar."
                : "La política todo-o-nada impide confirmar mientras existan errores. Corrige el CSV o cambia la política."}
          </FeedbackAlert>
          {previewResult.errors.length > 0 && (
            <ImportRowsTable
              caption="Errores de prevalidación"
              rows={previewResult.errors}
            />
          )}
          <Group justify="space-between">
            <Button variant="outline" disabled={form.busy} onClick={form.back}>
              Volver al archivo
            </Button>
            <Button
              disabled={
                !canConfirm ||
                form.busy ||
                !!form.admit.result ||
                !!form.storageError
              }
              loading={form.admit.busy}
              onClick={() => void form.confirmImport()}
            >
              Confirmar importación
            </Button>
          </Group>
        </SectionCard>
      )}
      <PriceBatchLookup suffix={context.suffix} />
    </PricingPageFrame>
  );
}

function PriceBatchLookup({ suffix = "" }: { suffix?: string }) {
  const [batchId, setBatchId] = useState("");
  return (
    <SectionCard
      title="Consultar un lote existente"
      description="Utiliza la referencia recibida de una importación previamente admitida."
    >
      <TextInput
        label="Referencia de lote"
        value={batchId}
        onChange={(event) => setBatchId(event.currentTarget.value)}
      />
      <Button
        component={Link}
        to={`/precios/importaciones/${encodeURIComponent(batchId.trim())}${suffix}`}
        disabled={!batchId.trim()}
        variant="outline"
        style={{ alignSelf: "flex-start" }}
      >
        Consultar lote
      </Button>
    </SectionCard>
  );
}
