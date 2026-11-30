import { useContext, useState } from "react";
import {
  Button,
  Group,
  Radio,
  Stack,
  Stepper,
  Text,
  TextInput,
} from "@mantine/core";
import { Link } from "react-router-dom";
import {
  FeedbackAlert,
  FileSelection,
  SectionCard,
} from "../../../components/shared";
import { usePricingContext } from "../hooks/usePricingContext";
import { usePriceImport } from "../hooks/usePriceImport";
import { PricingPageFrame } from "../components/PricingPageFrame";
import { ImportRowsTable } from "../components/ImportRowsTable";
import { UnsavedPriceGuard } from "../components/UnsavedPriceGuard";
import { useUnsavedPriceNavigation } from "../hooks/useUnsavedPriceNavigation";
import { DataModeContext } from "../../../app/config/DataModeContext";

export function ImportPricesPage() {
  const mode = useContext(DataModeContext);
  if (mode === "api") {
    return (
      <PricingPageFrame
        title="Cargas de precios"
        description="Consulta lotes existentes de Pricing y accede a la carga masiva de productos."
        requiresTarget={false}
      >
        <SectionCard title="Carga masiva de productos">
          <Text size="sm">
            Pricing no admite archivos de actualización de precios. En Carga masiva puedes
            informar el precio inicial de los productos nuevos. Para actualizar precios
            vigentes, abre el producto o SKU en la pantalla de precios.
          </Text>
          <Button component={Link} to="/carga-masiva" variant="outline">
            Abrir Carga masiva
          </Button>
        </SectionCard>
        <PriceBatchLookup />
      </PricingPageFrame>
    );
  }
  return <ImportPricesPreview />;
}

function ImportPricesPreview() {
  const context = usePricingContext(false, false);
  const form = usePriceImport();
  const blocker = useUnsavedPriceNavigation(!!form.file, form.preview.busy);
  return (
    <PricingPageFrame
      title="Importar precios"
      description="Selecciona un archivo y una política antes de solicitar su prevalidación."
      requiresTarget={false}
    >
      <UnsavedPriceGuard blocker={blocker} busy={form.preview.busy} />
      <Stepper active={form.step}>
        <Stepper.Step
          label="Archivo y validación"
          description="Selección y política"
        />
        <Stepper.Step
          label="Revisión y confirmación"
          description="Respuesta de prevalidación"
        />
      </Stepper>
      <SectionCard
        title="Archivo de precios"
        description="Selecciona el archivo y la política de importación."
      >
        <FileSelection
          label="Seleccionar archivo de precios"
          value={form.file}
          onChange={form.changeFile}
          disabled={form.preview.busy}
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
              disabled={form.preview.busy}
            />
            <Radio
              value="partial"
              label="Permitir resultados parciales"
              disabled={form.preview.busy}
            />
          </Stack>
        </Radio.Group>
        <Text size="sm">
          Cambiar de política exige una nueva revisión. Su elección no habilita
          admisión con errores.
        </Text>
        <Button
          style={{ alignSelf: "flex-start" }}
          variant="outline"
          disabled={!form.file || !form.policy || form.preview.busy}
          loading={form.preview.busy}
          onClick={() => void form.prevalidate()}
        >
          Prevalidar archivo
        </Button>
        {(!form.file || !form.policy) && (
          <Text size="sm">
            Selecciona un archivo y una política para solicitar la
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
            title="Prevalidación no disponible"
          >
            {form.preview.error.message}
          </FeedbackAlert>
        )}
      </SectionCard>
      {form.step === 1 && form.preview.result && (
        <SectionCard title="Revisión de prevalidación">
          <Text size="sm">
            Archivo: {form.file?.name}. Política:{" "}
            {form.policy === "partial"
              ? "Permitir resultados parciales"
              : "Rechazar el lote si hay errores"}
            . Total publicado: {form.preview.result.total} filas.
          </Text>
          <FeedbackAlert
            semantic={form.preview.result.valid ? "info" : "warning"}
            title={
              form.preview.result.valid
                ? "Sin errores reportados"
                : "Errores por fila"
            }
          >
            Revisa los resultados antes de continuar.
          </FeedbackAlert>
          <ImportRowsTable
            caption="Errores de prevalidación"
            rows={form.preview.result.errors}
          />
          <Group justify="space-between">
            <Button variant="outline" onClick={form.back}>
              Volver al archivo
            </Button>
            <Button disabled>Confirmar importación</Button>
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
