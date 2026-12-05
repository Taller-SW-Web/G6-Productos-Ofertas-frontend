import { useEffect, useRef, useState } from "react";
import {
  Button,
  Grid,
  Group,
  NumberInput,
  Select,
  Stack,
  Table,
  Text,
} from "@mantine/core";
import { IconCheck, IconDeviceFloppy } from "@tabler/icons-react";
import { FormErrorSummary, SectionCard } from "../../../components/shared";
import {
  focusFieldByKey,
  focusFirstFormError,
} from "../../shared/focusFirstFormError";
import { useSingleFlightAction } from "../../shared/useSingleFlightAction";
import type { StockItem, ThresholdConfig } from "../services/inventoryTypes";

interface ThresholdConfigFormProps {
  thresholds: ThresholdConfig;
  stockItems: StockItem[];
  saving: boolean;
  onUpdateGlobal: (val: number) => Promise<boolean>;
  onUpdateSku: (sku: string, val: number) => Promise<boolean>;
  onRemoveSkuOverride?: (sku: string) => Promise<boolean>;
  canRemoveSkuOverride?: boolean;
  onDirtyChange?: (dirty: boolean) => void;
  // Limpia el feedback de la operación anterior al iniciar una nueva. El
  // mensaje de resultado lo aporta exclusivamente el hook (CONFIRMED/VERIFIED/
  // error); este formulario no genera confirmaciones propias.
  onUpdateStart?: () => void;
}

const THRESHOLD_FIELD_LABELS: Record<string, string> = {
  globalThreshold: "Umbral global de stock bajo",
  skuThreshold: "Umbral específico por SKU",
};

type ThresholdValue = number | string;

function parseThreshold(value: ThresholdValue): number | null {
  if (typeof value === "string" && !/^\d+$/.test(value.trim())) return null;
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) && parsed >= 0 ? parsed : null;
}

const globalErrorMessage = "Ingresa un entero mayor o igual a 0 para el umbral global.";
const skuErrorMessage = "Ingresa un entero mayor o igual a 0 para el umbral del SKU.";
const invalidThresholdMessage = "Ingresa un número entero mayor o igual a 0.";

export function ThresholdConfigForm({
  thresholds,
  stockItems,
  saving,
  onUpdateGlobal,
  onUpdateSku,
  onRemoveSkuOverride,
  canRemoveSkuOverride = false,
  onDirtyChange,
  onUpdateStart,
}: ThresholdConfigFormProps) {
  const [globalDraft, setGlobalDraft] = useState<ThresholdValue | null>(null);
  const [selectedSku, setSelectedSku] = useState<string | null>(
    stockItems[0]?.sku ?? null,
  );
  const [skuDraft, setSkuDraft] = useState<ThresholdValue | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [validationAttempt, setValidationAttempt] = useState(0);
  const containerRef = useRef<HTMLDivElement>(null);
  const singleFlight = useSingleFlightAction();
  const isBusy = saving || singleFlight.busy;
  const savedSkuThreshold = selectedSku
    ? (thresholds.skuOverrides[selectedSku] ?? thresholds.globalThreshold)
    : null;
  const globalValue = globalDraft ?? thresholds.globalThreshold;
  const skuValue = skuDraft ?? savedSkuThreshold ?? "";
  const globalThreshold = parseThreshold(globalValue);
  const skuThreshold = parseThreshold(skuValue);
  const globalInvalid = globalValue !== "" && globalThreshold === null;
  const skuInvalid = skuValue !== "" && skuThreshold === null;
  const dirty = globalThreshold !== thresholds.globalThreshold ||
    (selectedSku !== null && skuThreshold !== savedSkuThreshold);

  useEffect(() => {
    onDirtyChange?.(dirty);
  }, [dirty, onDirtyChange]);

  useEffect(() => {
    if (validationAttempt === 0) return;
    focusFirstFormError(containerRef.current, errors, [
      "globalThreshold",
      "skuThreshold",
    ]);
  }, [validationAttempt, errors]);

  const handleGlobalSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (globalThreshold === null) {
      setErrors((prev) => ({
        ...prev,
        globalThreshold: globalErrorMessage,
      }));
      setValidationAttempt((c) => c + 1);
      return;
    }
    setErrors((prev) => {
      const next = { ...prev };
      delete next.globalThreshold;
      return next;
    });
    await singleFlight.run(async () => {
      onUpdateStart?.();
      const updated = await onUpdateGlobal(globalThreshold);
      if (updated) setGlobalDraft(null);
    });
  };

  const handleSkuSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedSku) return;
    if (skuThreshold === null) {
      setErrors((prev) => ({
        ...prev,
        skuThreshold: skuErrorMessage,
      }));
      setValidationAttempt((c) => c + 1);
      return;
    }
    setErrors((prev) => {
      const next = { ...prev };
      delete next.skuThreshold;
      return next;
    });
    await singleFlight.run(async () => {
      onUpdateStart?.();
      const updated = await onUpdateSku(selectedSku, skuThreshold);
      if (updated) setSkuDraft(null);
    });
  };

  const catalog = Array.from(
    new Map(stockItems.map((item) => [item.sku, item])).values(),
  );

  const skuOptions = catalog.map((item) => ({
    value: item.sku,
    label: `${item.sku} — ${item.productName}`,
  }));

  const overrideEntries = Object.entries(thresholds.skuOverrides);

  return (
    <Stack gap="lg" ref={containerRef}>
      <FormErrorSummary
        errors={errors}
        fieldLabels={THRESHOLD_FIELD_LABELS}
        onSelectField={(key) => focusFieldByKey(containerRef.current, key)}
      />

      <Grid gap="lg">
        <Grid.Col span={{ base: 12, md: 6 }}>
          <SectionCard
            title="Umbral global por defecto"
            description="Aplica como valor base a todos los SKUs que no tengan un override específico."
          >
            <form onSubmit={handleGlobalSubmit} noValidate>
              <Stack gap="md">
                <NumberInput
                  data-field="globalThreshold"
                  name="globalThreshold"
                  label="Unidades mínimas de stock bajo"
                  description="Valor entero mayor o igual a 0 (default normativo: 10)."
                  min={0}
                  step={1}
                  decimalScale={0}
                  clampBehavior="none"
                  value={globalValue}
                  onChange={(value) => {
                    setGlobalDraft(parseThreshold(value) === thresholds.globalThreshold ? null : value);
                    setErrors((prev) => {
                      const next = { ...prev };
                      delete next.globalThreshold;
                      return next;
                    });
                  }}
                  error={errors.globalThreshold ?? (globalInvalid ? invalidThresholdMessage : undefined)}
                  disabled={isBusy}
                  aria-label="Umbral global de stock bajo"
                />
                <Group justify="flex-end">
                  <Button
                    type="submit"
                    loading={isBusy}
                    disabled={isBusy || globalInvalid}
                    leftSection={<IconDeviceFloppy size={16} />}
                  >
                    Guardar umbral global
                  </Button>
                </Group>
              </Stack>
            </form>
          </SectionCard>
        </Grid.Col>

        <Grid.Col span={{ base: 12, md: 6 }}>
          <SectionCard
            title="Configurar excepción por SKU"
            description="Sobrescribe el umbral global para un SKU específico (prioridad alta)."
          >
            <form onSubmit={handleSkuSubmit} noValidate>
              <Stack gap="md">
                <Select
                  label="Seleccionar SKU"
                  data={skuOptions}
                  value={selectedSku}
                  onChange={(val) => {
                    setSelectedSku(val);
                    setSkuDraft(null);
                    setErrors((prev) => {
                      const next = { ...prev };
                      delete next.skuThreshold;
                      return next;
                    });
                  }}
                  disabled={isBusy}
                  aria-label="Seleccionar SKU para umbral"
                />
                <NumberInput
                  data-field="skuThreshold"
                  name="skuThreshold"
                  label="Unidades de umbral para este SKU"
                  description="Si el disponible es menor o igual a este valor, se marcará STOCK_BAJO."
                  min={0}
                  step={1}
                  decimalScale={0}
                  clampBehavior="none"
                  value={skuValue}
                  onChange={(value) => {
                    setSkuDraft(value !== "" && parseThreshold(value) === savedSkuThreshold ? null : value);
                    setErrors((prev) => {
                      const next = { ...prev };
                      delete next.skuThreshold;
                      return next;
                    });
                  }}
                  error={errors.skuThreshold ?? (skuInvalid ? invalidThresholdMessage : undefined)}
                  disabled={isBusy || !selectedSku}
                  aria-label="Umbral específico por SKU"
                />
                <Group justify="flex-end">
                  <Button
                    type="submit"
                    variant="filled"
                    loading={isBusy}
                    disabled={!selectedSku || isBusy || skuInvalid}
                    leftSection={<IconCheck size={16} />}
                  >
                    Aplicar a SKU
                  </Button>
                </Group>
              </Stack>
            </form>
          </SectionCard>
        </Grid.Col>
      </Grid>

      <SectionCard
        title="Excepciones activas por SKU"
        description="Listado de SKUs con umbral diferenciado sobre el global vigente."
      >
        {overrideEntries.length === 0 ? (
          <Text size="sm" c="dimmed">
            No hay excepciones configuradas. Todos los SKUs utilizan el umbral global ({thresholds.globalThreshold} unidades).
          </Text>
        ) : (
          <Table highlightOnHover>
            <Table.Thead>
              <Table.Tr>
                <Table.Th>SKU</Table.Th>
                <Table.Th>Producto</Table.Th>
                <Table.Th style={{ textAlign: "right" }}>Umbral específico</Table.Th>
                <Table.Th style={{ textAlign: "right" }}>Diferencia vs Global</Table.Th>
                <Table.Th>Acciones</Table.Th>
              </Table.Tr>
            </Table.Thead>
            <Table.Tbody>
              {overrideEntries.map(([sku, val]) => {
                const item = catalog.find((s) => s.sku === sku);
                const diff = val - thresholds.globalThreshold;
                return (
                  <Table.Tr key={sku}>
                    <Table.Td fw={600}>{sku}</Table.Td>
                    <Table.Td>{item?.productName ?? "—"}</Table.Td>
                    <Table.Td style={{ textAlign: "right" }} fw={700}>
                      {val} unidades
                    </Table.Td>
                    <Table.Td style={{ textAlign: "right" }} c={diff < 0 ? "orange" : "blue"}>
                      {diff === 0 ? "Igual" : diff > 0 ? `+${diff}` : `${diff}`} unidades
                    </Table.Td>
                    <Table.Td>
                      <Button
                        size="xs"
                        variant="subtle"
                        disabled={isBusy || !canRemoveSkuOverride || !onRemoveSkuOverride}
                        onClick={() => {
                          void singleFlight.run(async () => {
                            onUpdateStart?.();
                            await onRemoveSkuOverride?.(sku);
                          });
                        }}
                      >
                        Usar global
                      </Button>
                    </Table.Td>
                  </Table.Tr>
                );
              })}
            </Table.Tbody>
          </Table>
        )}
      </SectionCard>
    </Stack>
  );
}
