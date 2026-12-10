import { DismissibleAlert as Alert } from "../../../components/shared/DismissibleAlert";
import { useContext, useEffect, useState } from "react";
import {  Badge, Group, List, Stack, Text, ThemeIcon  } from "@mantine/core";
import { IconAlertCircle, IconCheck, IconClock, IconInfoCircle, IconX } from "@tabler/icons-react";
import { ConfirmDialog, FeedbackAlert } from "../../../components/shared";
import { ImageAvailabilityError } from "./ImageAvailabilityError";
import { DataModeContext } from "../../../app/config/DataModeContext";
import type {
  ProductDetailView,
  VariantDetailView,
} from "../services/catalogRepository";
import { preparationStatusLabel as estadoPreparacionLegible, formatIdentifyingAttributes } from "../services/catalogPresentation";
import { useCatalogServices } from "../hooks/useCatalogServices";
import { useVariantStateMutation } from "../hooks/useVariantStateMutation";

interface VariantReactivationDialogProps {
  product: ProductDetailView;
  variant: VariantDetailView;
  opened: boolean;
  onCancel: () => void;
  onSuccess: () => void;
  scenario?: string;
}

export function VariantReactivationDialog({
  product,
  variant,
  opened,
  onCancel,
  onSuccess,
  scenario,
}: VariantReactivationDialogProps) {
  const dataMode = useContext(DataModeContext);
  const { catalog } = useCatalogServices();
  const [openCycle, setOpenCycle] = useState(0);
  const [prevOpened, setPrevOpened] = useState(opened);
  if (opened !== prevOpened) {
    setPrevOpened(opened);
    if (opened) setOpenCycle((c) => c + 1);
  }

  const refreshKey =
    opened && dataMode === "api"
      ? `${openCycle}:${product.id}:${variant.variantId}:${scenario ?? ""}`
      : null;
  const [refreshState, setRefreshState] = useState<{
    key: string;
    variant: VariantDetailView | null;
    failed: boolean;
  }>();

  useEffect(() => {
    if (!refreshKey) return;
    const controller = new AbortController();
    Promise.resolve(
      catalog.getVariantById(
        product.id,
        variant.variantId,
        scenario,
        controller.signal,
      ),
    )
      .then((fresh) => {
        if (!controller.signal.aborted) {
          setRefreshState({
            key: refreshKey,
            variant: fresh ?? null,
            failed: !fresh,
          });
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setRefreshState({
            key: refreshKey,
            variant: null,
            failed: true,
          });
        }
      });
    return () => controller.abort();
  }, [refreshKey, product.id, variant.variantId, scenario, catalog]);

  const refreshing = Boolean(refreshKey && refreshState?.key !== refreshKey);
  const refreshFailed = Boolean(
    refreshKey && refreshState?.key === refreshKey && refreshState.failed,
  );
  const activeVariant =
    refreshKey && refreshState?.key === refreshKey && refreshState.variant
      ? refreshState.variant
      : variant;

  const { loading, error, reactivate, clearError, reconcile, isUnknown } = useVariantStateMutation();

  const handleConfirm = async () => {
    if (isUnknown(product.id, activeVariant.variantId)) {
      if (await reconcile(product.id, activeVariant.variantId, "ACTIVA")) onSuccess();
      return;
    }
    try {
      const result = await reactivate(product.id, activeVariant.variantId, scenario);
      if (result) onSuccess();
    } catch {
      // Error handled in hook state
    }
  };

  const handleClose = () => {
    clearError();
    onCancel();
  };

  const hasCompletePhysical = Boolean(
    activeVariant.physicalProfile?.pesoKg &&
      activeVariant.physicalProfile?.largoCm &&
      activeVariant.physicalProfile?.anchoCm &&
      activeVariant.physicalProfile?.altoCm,
  );
  const inventoryCompleted = activeVariant.inventoryStatus === "COMPLETED";
  const hasRawImage = Boolean(activeVariant.imageUrl && activeVariant.imageUrl.trim());
  const hasImage =
    !refreshing &&
    !refreshFailed &&
    hasRawImage &&
    activeVariant.imageVerified === true;

  return (
    <ConfirmDialog
      opened={opened}
      title="Reactivar Variante (SKU)"
      confirmLabel={isUnknown(product.id, activeVariant.variantId) ? "Consultar estado" : "Reactivar Variante"}
      submitting={loading}
      confirmDisabled={refreshing || (refreshFailed && !isUnknown(product.id, activeVariant.variantId))}
      onCancel={handleClose}
      onConfirm={handleConfirm}
    >
      <Stack gap="md">
        <div>
          <Group justify="space-between" align="baseline">
            <Text size="sm" fw={600}>
              SKU: {activeVariant.sku}
            </Text>
            <Badge size="xs" variant="filled" color="dark">
              {formatIdentifyingAttributes(activeVariant.identifyingAttributes)}
            </Badge>
          </Group>
          <Text size="xs" c="dimmed" mt={2}>
            Producto Padre: <strong>{product.name}</strong> ({product.skuBase ?? "Sin SKU base"})
          </Text>
        </div>

        <Text size="xs" c="dimmed">
          La variante pasará a estado <strong>ACTIVA</strong> conservando su SKU, variantId e historial.
        </Text>

        <div>
          <Text size="xs" fw={600} mb="xs">
            Validación de Requisitos de Reactivación:
          </Text>
          <List size="xs" spacing="xs">
            <List.Item
              icon={
                <ThemeIcon color="teal" size={18} radius="xl">
                  <IconCheck size={12} />
                </ThemeIcon>
              }
            >
              Se conservan el SKU y los atributos de esta variante.
            </List.Item>
            <List.Item
              icon={
                refreshing ? (
                  <ThemeIcon color="gray" size={18} radius="xl">
                    <IconClock size={12} />
                  </ThemeIcon>
                ) : refreshFailed ? (
                  <ThemeIcon color="orange" size={18} radius="xl">
                    <IconAlertCircle size={12} />
                  </ThemeIcon>
                ) : hasImage ? (
                  <ThemeIcon color="teal" size={18} radius="xl">
                    <IconCheck size={12} />
                  </ThemeIcon>
                ) : (
                  <ThemeIcon color="red" size={18} radius="xl">
                    <IconX size={12} />
                  </ThemeIcon>
                )
              }
            >
              Imagen asignada:{" "}
              {refreshing ? (
                <Text span c="dimmed" fw={600}>
                  Verificando disponibilidad...
                </Text>
              ) : refreshFailed ? (
                <Text span c="orange" fw={600}>
                  Consulta fallida
                </Text>
              ) : hasImage ? (
                <Text span c="teal" fw={600}>
                  Verificada
                </Text>
              ) : hasRawImage ? (
                <Text span c="red" fw={600}>
                  Sube una imagen válida para completar este requisito
                </Text>
              ) : (
                <Text span c="red" fw={600}>
                  Pendiente
                </Text>
              )}
            </List.Item>
            <List.Item
              icon={
                hasCompletePhysical ? (
                  <ThemeIcon color="teal" size={18} radius="xl">
                    <IconCheck size={12} />
                  </ThemeIcon>
                ) : (
                  <ThemeIcon color="red" size={18} radius="xl">
                    <IconX size={12} />
                  </ThemeIcon>
                )
              }
            >
              Medidas (peso, largo, ancho y alto):{" "}
              {hasCompletePhysical ? (
                <Text span c="teal" fw={600}>
                  Completo
                </Text>
              ) : (
                <Text span c="red" fw={600}>
                  Completa las medidas antes de continuar
                </Text>
              )}
            </List.Item>
            <List.Item
              icon={
                inventoryCompleted ? (
                  <ThemeIcon color="teal" size={18} radius="xl">
                    <IconCheck size={12} />
                  </ThemeIcon>
                ) : (
                  <ThemeIcon color="red" size={18} radius="xl">
                    <IconX size={12} />
                  </ThemeIcon>
                )
              }
            >
              Preparación de Inventario:{" "}
              {inventoryCompleted ? (
                <Text span c="teal" fw={600}>
                  Completo
                </Text>
              ) : (
                <Text span c="orange" fw={600}>
                  {estadoPreparacionLegible(activeVariant.inventoryStatus)}
                </Text>
              )}
            </List.Item>
          </List>
        </div>

        <Alert dismissBehavior="dismiss" icon={<IconInfoCircle size={16} />} color="blue" variant="light" p="xs">
          <Text size="xs">
            <strong>Independencia del Padre:</strong> Reactivar esta variante <strong>no reactiva</strong>{" "}
            automáticamente al producto padre si este se encuentra INACTIVO o BORRADOR. El padre debe activarse
            por separado cuando cumpla sus condiciones.
          </Text>
        </Alert>

        {refreshFailed && <ImageAvailabilityError onRetry={() => setOpenCycle((cycle) => cycle + 1)} />}
        {error && (
          <FeedbackAlert semantic="error" title="No se pudo reactivar la variante">
            {error}
          </FeedbackAlert>
        )}
      </Stack>
    </ConfirmDialog>
  );
}
