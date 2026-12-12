import {
  Button,
  Divider,
  Group,
  Modal,
  NumberInput,
  Paper,
  SimpleGrid,
  Stack,
  Text,
  TextInput,
} from "@mantine/core";
import { useRef, useState } from "react";
import { useAuthSession } from "../../../app/config/useAuthSession";
import { FeedbackAlert } from "../../../components/shared";
import { InventoryError } from "../services/inventoryErrors";
import { notifyInventoryChanged } from "../services/inventoryEvents";
import { getInventoryRepository } from "../services/inventoryProvider";
import type {
  AdjustManualStockRequest,
  AdjustManualStockResult,
  StockItem,
} from "../services/inventoryTypes";

const UUID_PATTERN = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const RECOVERY_MESSAGE =
  "No se confirmó la actualización de stock. Reintenta exactamente la misma operación para recuperar el resultado sin duplicar movimientos.";

interface Props {
  item: StockItem | null;
  opened: boolean;
  onClose: () => void;
  onReloadStock: () => void;
  onSuccess: (result: AdjustManualStockResult) => void;
}

function readPendingAdjustment(
  storageKey: string,
  sku: string,
): AdjustManualStockRequest | null {
  try {
    const raw: unknown = JSON.parse(sessionStorage.getItem(storageKey) ?? "null");
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
    const {
      operation_id,
      product_id,
      sku: storedSku,
      expected_stock_version,
      target_on_hand,
      source_ref,
    } = raw as Record<string, unknown>;
    if (
      storedSku !== sku ||
      typeof operation_id !== "string" ||
      !UUID_PATTERN.test(operation_id) ||
      typeof product_id !== "string" ||
      !UUID_PATTERN.test(product_id) ||
      typeof expected_stock_version !== "number" ||
      !Number.isSafeInteger(expected_stock_version) ||
      expected_stock_version < 0 ||
      typeof target_on_hand !== "number" ||
      !Number.isInteger(target_on_hand) ||
      target_on_hand < 0 ||
      target_on_hand > 2_147_483_647 ||
      typeof source_ref !== "string" ||
      !source_ref.trim() ||
      source_ref.length > 200 ||
      source_ref.includes("\0")
    ) {
      return null;
    }
    return {
      operation_id,
      product_id,
      sku,
      expected_stock_version,
      target_on_hand,
      source_ref,
    };
  } catch {
    return null;
  }
}

function clearPendingAdjustment(storageKey: string): void {
  try {
    sessionStorage.removeItem(storageKey);
  } catch {
    // Retener el intento en almacenamiento permite recuperar de forma segura.
  }
}

export function StockAdjustmentModal({
  item,
  opened,
  onClose,
  onReloadStock,
  onSuccess,
}: Props) {
  const { view } = useAuthSession();
  const userId = view.user?.id ?? null;

  if (!opened || !item || !userId) {
    return null;
  }

  const storageKey = `inventory:stock-adjustment:${userId}:${item.sku}`;
  return (
    <StockAdjustmentModalBody
      key={`${storageKey}:${item.stockVersion ?? "none"}`}
      item={item}
      storageKey={storageKey}
      onClose={onClose}
      onReloadStock={onReloadStock}
      onSuccess={onSuccess}
    />
  );
}

function StockAdjustmentModalBody({
  item,
  storageKey,
  onClose,
  onReloadStock,
  onSuccess,
}: {
  item: StockItem;
  storageKey: string;
  onClose: () => void;
  onReloadStock: () => void;
  onSuccess: (result: AdjustManualStockResult) => void;
}) {
  const [uncertain, setUncertain] = useState<AdjustManualStockRequest | null>(() =>
    readPendingAdjustment(storageKey, item.sku),
  );
  const [targetValue, setTargetValue] = useState<number | string>(
    () => uncertain?.target_on_hand ?? item.onHand,
  );
  const [reason, setReason] = useState<string>(() => uncertain?.source_ref ?? "");
  const [writing, setWriting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [staleReloaded, setStaleReloaded] = useState(false);
  const submissionLock = useRef(false);

  const repository = getInventoryRepository();
  const committed = item.reserved + item.blocked;
  const numericTarget =
    typeof targetValue === "number" && Number.isInteger(targetValue)
      ? targetValue
      : null;
  const validRange =
    numericTarget !== null && numericTarget >= 0 && numericTarget <= 2_147_483_647;
  const belowCommitted = validRange && numericTarget < committed;
  const hasChange = validRange && numericTarget !== item.onHand;
  const trimmedReason = reason.trim();
  const validReason =
    trimmedReason.length >= 1 &&
    trimmedReason.length <= 200 &&
    !trimmedReason.includes("\0");
  const hasIdentity =
    typeof item.productId === "string" &&
    UUID_PATTERN.test(item.productId) &&
    item.stockVersion !== null &&
    Number.isSafeInteger(item.stockVersion) &&
    item.stockVersion >= 0;

  const canConfirm = Boolean(
    repository.adjustManualStock &&
      (uncertain !== null ||
        (hasIdentity && validRange && !belowCommitted && hasChange && validReason)),
  );

  const delta = validRange ? numericTarget - item.onHand : null;
  const projectedAvailable = validRange ? numericTarget - committed : null;

  const handleSubmit = async () => {
    if (submissionLock.current || !repository.adjustManualStock) return;
    let payload = uncertain;
    if (!payload) {
      if (!canConfirm || numericTarget === null || !item.productId || item.stockVersion === null) {
        return;
      }
      payload = {
        operation_id: crypto.randomUUID(),
        product_id: item.productId,
        sku: item.sku,
        expected_stock_version: item.stockVersion,
        target_on_hand: numericTarget,
        source_ref: trimmedReason,
      };
      try {
        sessionStorage.setItem(storageKey, JSON.stringify(payload));
      } catch {
        setErrorMessage(
          "El navegador no pudo guardar la clave de recuperación del ajuste.",
        );
        return;
      }
    }

    submissionLock.current = true;
    setWriting(true);
    setErrorMessage(null);
    setStaleReloaded(false);

    try {
      const result = await repository.adjustManualStock(payload);
      setUncertain(null);
      clearPendingAdjustment(storageKey);
      notifyInventoryChanged();
      onSuccess(result);
    } catch (error) {
      const code = error instanceof InventoryError ? error.code : null;
      const retryable =
        code === "RESULTADO_INCIERTO" ||
        (uncertain !== null &&
          code !== null &&
          ["NO_AUTENTICADO", "SIN_PERMISO", "SERVICIO_NO_DISPONIBLE"].includes(code));

      if (retryable) {
        setUncertain(payload);
      } else {
        setUncertain(null);
        clearPendingAdjustment(storageKey);
      }

      if (code === "VERSION_STALE") {
        setStaleReloaded(true);
        onReloadStock();
      }

      setErrorMessage(
        error instanceof Error
          ? error.message
          : "No se pudo actualizar el stock del SKU.",
      );
    } finally {
      setWriting(false);
      submissionLock.current = false;
    }
  };

  return (
    <Modal
      opened
      onClose={() => {
        if (!writing) onClose();
      }}
      title="Actualizar stock"
      centered
      closeOnClickOutside={!writing}
      closeOnEscape={!writing}
    >
      <Stack gap="md">
        <div>
          <Text size="sm" fw={600}>
            {item.productName}
          </Text>
          <Text size="xs" c="dimmed">
            {item.sku} · {item.locationCode ?? "ALM-LURIN"}
          </Text>
        </div>

        <Paper withBorder p="sm" radius="sm">
          <SimpleGrid cols={2} spacing="xs">
            <Group justify="space-between">
              <Text size="xs" c="dimmed">
                Físico actual
              </Text>
              <Text size="sm" fw={600}>
                {item.onHand}
              </Text>
            </Group>
            <Group justify="space-between">
              <Text size="xs" c="dimmed">
                Reservado
              </Text>
              <Text size="sm">{item.reserved}</Text>
            </Group>
            <Group justify="space-between">
              <Text size="xs" c="dimmed">
                Bloqueado
              </Text>
              <Text size="sm">{item.blocked}</Text>
            </Group>
            <Group justify="space-between">
              <Text size="xs" c="dimmed">
                Disponible
              </Text>
              <Text size="sm" fw={700}>
                {item.available}
              </Text>
            </Group>
          </SimpleGrid>
        </Paper>

        {!hasIdentity && !uncertain && (
          <FeedbackAlert
            semantic="warning"
            title="No se puede actualizar este saldo"
          >
            Falta resolver el producto en Catálogo o la versión actual del saldo.
          </FeedbackAlert>
        )}

        <NumberInput
          label="Nuevo stock físico"
          min={0}
          max={2_147_483_647}
          allowDecimal={false}
          allowNegative={false}
          clampBehavior="none"
          value={targetValue}
          onChange={setTargetValue}
          disabled={writing || uncertain !== null}
          error={
            belowCommitted
              ? `Debe ser al menos ${committed} (reservado + bloqueado).`
              : undefined
          }
          data-autofocus
        />

        <TextInput
          label="Motivo del ajuste"
          placeholder="Ej. Reposición de mercadería"
          maxLength={200}
          value={reason}
          onChange={(event) => setReason(event.currentTarget.value)}
          disabled={writing || uncertain !== null}
          required
        />

        {validRange && delta !== null && projectedAvailable !== null && (
          <Stack gap={2}>
            <Divider />
            <Group justify="space-between" pt="xs">
              <Text size="sm" c="dimmed">
                Variación
              </Text>
              <Text size="sm" fw={600}>
                {delta > 0 ? `+${delta}` : delta} unidades
              </Text>
            </Group>
            <Group justify="space-between">
              <Text size="sm" c="dimmed">
                Nuevo disponible
              </Text>
              <Text size="sm" fw={700} c={belowCommitted ? "red" : undefined}>
                {belowCommitted ? "Inválido" : `${projectedAvailable} unidades`}
              </Text>
            </Group>
          </Stack>
        )}

        {(errorMessage || uncertain) && !writing && (
          <FeedbackAlert
            semantic={uncertain ? "warning" : "error"}
            title={
              staleReloaded
                ? "El saldo cambió antes de confirmar"
                : uncertain
                  ? "Resultado pendiente de confirmación"
                  : "No se pudo actualizar el stock"
            }
          >
            {errorMessage ?? RECOVERY_MESSAGE}
          </FeedbackAlert>
        )}

        <Group justify="flex-end" mt="xs">
          <Button variant="default" onClick={onClose} disabled={writing}>
            Cancelar
          </Button>
          <Button
            onClick={() => void handleSubmit()}
            loading={writing}
            disabled={!canConfirm}
          >
            {uncertain ? "Reintentar misma operación" : "Confirmar actualización"}
          </Button>
        </Group>
      </Stack>
    </Modal>
  );
}
