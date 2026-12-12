import { Button, Group, NumberInput, Stack, Text, TextInput } from "@mantine/core";
import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import type { CatalogRepository } from "../../catalog/services/catalogRepository";
import { findDraftInventoryPreparation } from "../services/findDraftInventoryPreparation";
import { InventoryError } from "../services/inventoryErrors";
import { notifyInventoryChanged } from "../services/inventoryEvents";
import { getInventoryRepository } from "../services/inventoryProvider";
import type { RegisterInitialStock } from "../services/inventoryTypes";
import { SectionCard } from "../../../components/shared";

type DraftPreparation = NonNullable<Awaited<ReturnType<typeof findDraftInventoryPreparation>>>;

const preparationMessages: Record<DraftPreparation["inventoryStatus"], string> = {
  COMPLETED: "SKU preparado en Inventario.",
  PENDING: "La preparación en Inventario está en curso.",
  REJECTED: "Inventario rechazó la preparación del SKU.",
};

export function DraftSkuPreparation({ catalog, sku }: { catalog: CatalogRepository; sku: string }) {
  const request = useRef<AbortController | null>(null);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<DraftPreparation | null>();
  const [failed, setFailed] = useState(false);
  const [quantity, setQuantity] = useState<number | string>("");
  const [reference, setReference] = useState("");
  const submissionLock = useRef(false);
  const [writing, setWriting] = useState(false);
  const [uncertain, setUncertain] = useState<RegisterInitialStock | null>(null);
  const [writeMessage, setWriteMessage] = useState<string | null>(null);
  const [registered, setRegistered] = useState(false);
  useEffect(() => () => request.current?.abort(), []);

  const repository = getInventoryRepository();
  const validQuantity = typeof quantity === "number" && Number.isInteger(quantity) &&
    quantity > 0 && quantity <= 2_147_483_647;
  const canSubmit = validQuantity && Boolean(reference.trim());
  const register = async () => {
    if (submissionLock.current || registered || !repository.registerInitialStock || !result) return;
    if (!uncertain && !canSubmit) return;
    const input = uncertain ?? {
      operation_id: crypto.randomUUID(), product_id: result.productId,
      sku, quantity: Number(quantity), reference: reference.trim(),
    };
    submissionLock.current = true;
    setWriting(true);
    setWriteMessage(null);
    try {
      await repository.registerInitialStock(input);
      setRegistered(true);
      setUncertain(null);
      notifyInventoryChanged();
    } catch (error) {
      const resultUncertain = error instanceof InventoryError && error.code === "RESULTADO_INCIERTO";
      setUncertain(resultUncertain ? input : null);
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
      {result?.inventoryStatus === "COMPLETED" && repository.registerInitialStock && !registered && (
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
      {writeMessage && <Text role="alert" size="sm">{writeMessage}</Text>}
      {registered && <Text role="status" size="sm">Stock inicial registrado en ALM-LURIN.</Text>}
    </Stack>
  );
}
