import { Button, Group, NumberInput, Stack, Text, TextInput } from "@mantine/core";
import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { useAuthSession } from "../../../app/config/useAuthSession";
import type { CatalogRepository } from "../../catalog/services/catalogRepository";
import { findDraftInventoryPreparation } from "../services/findDraftInventoryPreparation";
import { InventoryError } from "../services/inventoryErrors";
import { notifyInventoryChanged } from "../services/inventoryEvents";
import { getInventoryRepository } from "../services/inventoryProvider";
import type { RegisterInitialStock } from "../services/inventoryTypes";
import { SectionCard } from "../../../components/shared";

type DraftPreparation = NonNullable<Awaited<ReturnType<typeof findDraftInventoryPreparation>>>;
type Props = { catalog: CatalogRepository; sku: string };
const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const recoveryMessage = "No se confirmó el stock inicial. Puedes consultar el saldo o repetir el mismo intento.";

const preparationMessages: Record<DraftPreparation["inventoryStatus"], string> = {
  COMPLETED: "SKU preparado en Inventario.",
  PENDING: "La preparación en Inventario está en curso.",
  REJECTED: "Inventario rechazó la preparación del SKU.",
};

function readPendingEntry(key: string, sku: string): RegisterInitialStock | null {
  try {
    const value: unknown = JSON.parse(sessionStorage.getItem(key) ?? "null");
    if (!value || typeof value !== "object") return null;
    const { operation_id, product_id, sku: storedSku, quantity, source_ref } = value as Record<string, unknown>;
    if (
      storedSku !== sku || typeof operation_id !== "string" || !uuid.test(operation_id) ||
      typeof product_id !== "string" || !uuid.test(product_id) ||
      typeof quantity !== "number" || !Number.isInteger(quantity) || quantity < 1 ||
      quantity > 2_147_483_647 || typeof source_ref !== "string" || !source_ref.trim() ||
      source_ref.length > 200 || source_ref.includes("\0")
    ) return null;
    return { operation_id, product_id, sku, quantity, source_ref };
  } catch {
    return null;
  }
}

function clearPendingEntry(key: string): void {
  try {
    sessionStorage.removeItem(key);
  } catch {
    // A retained attempt can safely recover the same durable result.
  }
}

export function DraftSkuPreparation(props: Props) {
  const { view } = useAuthSession();
  if (!view.user) return null;
  const storageKey = `inventory:stock-initial:${view.user.id}:${props.sku}`;
  return <StockInitialForm key={storageKey} {...props} storageKey={storageKey} />;
}

function StockInitialForm({ catalog, sku, storageKey }: Props & { storageKey: string }) {
  const request = useRef<AbortController | null>(null);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<DraftPreparation | null>();
  const [failed, setFailed] = useState(false);
  const [uncertain, setUncertain] = useState(() => readPendingEntry(storageKey, sku));
  const [quantity, setQuantity] = useState<number | string>(uncertain?.quantity ?? "");
  const [reference, setReference] = useState(uncertain?.source_ref ?? "");
  const submissionLock = useRef(false);
  const [writing, setWriting] = useState(false);
  const [writeMessage, setWriteMessage] = useState<string | null>(null);
  const [movementId, setMovementId] = useState<string | null>(null);
  useEffect(() => () => request.current?.abort(), []);

  const repository = getInventoryRepository();
  const validQuantity = typeof quantity === "number" && Number.isInteger(quantity) &&
    quantity > 0 && quantity <= 2_147_483_647;
  const canSubmit = validQuantity && Boolean(reference.trim());
  const register = async () => {
    if (submissionLock.current || movementId || !repository.registerInitialStock) return;
    let input = uncertain;
    if (!input) {
      if (!canSubmit || result?.inventoryStatus !== "COMPLETED") return;
      input = {
        operation_id: crypto.randomUUID(), product_id: result.productId,
        sku, quantity: Number(quantity), source_ref: reference.trim(),
      };
      try {
        sessionStorage.setItem(storageKey, JSON.stringify(input));
      } catch {
        setWriteMessage("El navegador no pudo guardar el intento para recuperarlo tras una recarga.");
        return;
      }
    }
    submissionLock.current = true;
    setWriting(true);
    setWriteMessage(null);
    try {
      setMovementId(await repository.registerInitialStock(input));
      setUncertain(null);
      clearPendingEntry(storageKey);
      notifyInventoryChanged();
    } catch (error) {
      const retryable = error instanceof InventoryError && (
        error.code === "RESULTADO_INCIERTO" ||
        (uncertain && ["NO_AUTENTICADO", "SIN_PERMISO", "SERVICIO_NO_DISPONIBLE"].includes(error.code))
      );
      setUncertain(retryable ? input : null);
      if (!retryable) clearPendingEntry(storageKey);
      setWriteMessage(error instanceof Error ? error.message : "No se pudo registrar el stock inicial.");
    } finally {
      setWriting(false);
      submissionLock.current = false;
    }
  };

  const consult = async () => {
    if (request.current) return;
    const controller = new AbortController();
    request.current = controller;
    setLoading(true);
    setFailed(false);
    setResult(undefined);
    try {
      setResult(await findDraftInventoryPreparation(catalog, sku, controller.signal));
    } catch {
      if (!controller.signal.aborted) setFailed(true);
    } finally {
      request.current = null;
      if (!controller.signal.aborted) setLoading(false);
    }
  };

  return (
    <Stack gap="xs" align="flex-start">
      <Button variant="subtle" size="xs" loading={loading} disabled={writing || uncertain !== null} onClick={consult}>
        Consultar SKU borrador en Catálogo
      </Button>
      {failed && <Text role="alert" size="sm">No se pudo consultar la preparación en Catálogo.</Text>}
      {result === null && (
        <Text role="status" size="sm">Catálogo no encontró un producto simple en borrador con ese SKU exacto.</Text>
      )}
      {result && (
        <Group gap="xs" justify="center">
          <Text role="status" size="sm">
            {result.productName}. {preparationMessages[result.inventoryStatus]}
          </Text>
          <Button
            component={Link}
            to={`/productos/${encodeURIComponent(result.productId)}/preparacion`}
            variant="subtle"
            size="xs"
          >
            Ver preparación
          </Button>
        </Group>
      )}
      {(uncertain || result?.inventoryStatus === "COMPLETED") && repository.registerInitialStock && !movementId && (
        <SectionCard title="Registrar stock inicial" description="Primera entrada física para ALM-LURIN.">
          <Stack gap="sm">
            <NumberInput
              label="Cantidad inicial" min={1} max={2_147_483_647}
              allowDecimal={false} allowNegative={false} clampBehavior="none"
              value={quantity} onChange={setQuantity}
              disabled={writing || uncertain !== null}
            />
            <TextInput
              label="Referencia de entrada" maxLength={200} value={reference}
              onChange={event => setReference(event.currentTarget.value)}
              disabled={writing || uncertain !== null}
            />
            <Button onClick={() => void register()} loading={writing} disabled={!uncertain && !canSubmit}>
              {uncertain ? "Repetir el mismo intento" : "Confirmar stock inicial"}
            </Button>
          </Stack>
        </SectionCard>
      )}
      {(writeMessage || uncertain) && !writing && <Text role="alert" size="sm">{writeMessage ?? recoveryMessage}</Text>}
      {movementId && (
        <Stack gap={0} role="status">
          <Text size="sm">Stock inicial registrado en ALM-LURIN.</Text>
          <Text size="sm">Movimiento {movementId}</Text>
        </Stack>
      )}
    </Stack>
  );
}
