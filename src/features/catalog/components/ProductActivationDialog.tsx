import { DismissibleAlert as Alert } from "../../../components/shared/DismissibleAlert";
import { useContext, useEffect, useState } from "react";
import {  Badge, Group, List, Stack, Text, ThemeIcon  } from "@mantine/core";
import { IconAlertCircle, IconAlertTriangle, IconCheck, IconClock, IconX } from "@tabler/icons-react";
import { ConfirmDialog, FeedbackAlert } from "../../../components/shared";
import { ImageAvailabilityError } from "./ImageAvailabilityError";
import { DataModeContext } from "../../../app/config/DataModeContext";
import type { ProductDetailView } from "../services/catalogRepository";
import { useCatalogServices } from "../hooks/useCatalogServices";
import { useProductStateMutation } from "../hooks/useProductStateMutation";

interface ProductActivationDialogProps {
  product: ProductDetailView;
  opened: boolean;
  onCancel: () => void;
  onSuccess: (updated: ProductDetailView) => void;
  scenario?: string;
}

export function ProductActivationDialog({
  product,
  opened,
  onCancel,
  onSuccess,
  scenario,
}: ProductActivationDialogProps) {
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
      ? `${openCycle}:${product.id}:${scenario ?? ""}`
      : null;
  const [refreshState, setRefreshState] = useState<{
    key: string;
    product: ProductDetailView | null;
    failed: boolean;
  }>();

  useEffect(() => {
    if (!refreshKey) return;
    const controller = new AbortController();
    Promise.resolve(catalog.getById(product.id, scenario, controller.signal))
      .then((fresh) => {
        if (!controller.signal.aborted) {
          setRefreshState({
            key: refreshKey,
            product: fresh ?? null,
            failed: !fresh,
          });
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setRefreshState({
            key: refreshKey,
            product: null,
            failed: true,
          });
        }
      });
    return () => controller.abort();
  }, [refreshKey, product.id, scenario, catalog]);

  const refreshing = Boolean(refreshKey && refreshState?.key !== refreshKey);
  const refreshFailed = Boolean(
    refreshKey && refreshState?.key === refreshKey && refreshState.failed,
  );
  const activeProduct =
    refreshKey && refreshState?.key === refreshKey && refreshState.product
      ? refreshState.product
      : product;

  const isReactivation = activeProduct.status === "INACTIVO";
  const actionTitle = isReactivation ? "Reactivar producto" : "Activar producto";

  const {
    submitting,
    reconciling,
    error,
    isUnknownError,
    activate,
    reactivate,
    reconcile,
    clearError,
    isUnknown,
  } = useProductStateMutation();

  // Evaluate requirements locally for checklist preview (G6-04 / P1: require >= 1 image and EVERY image verified === true)
  const images = activeProduct.images ?? [];
  const hasAnyImage = images.length > 0;
  const allImagesVerified =
    !refreshing &&
    !refreshFailed &&
    hasAnyImage &&
    images.every((img) => Boolean(img.url?.trim()) && img.verified === true);
  const hasImage = allImagesVerified;
  const pricingCompleted = activeProduct.preparation.pricing.status === "COMPLETED";

  const simpleInventoryCompleted = !activeProduct.hasVariants
    ? activeProduct.preparation.inventario?.status === "COMPLETED"
    : true;

  const simplePhysicalComplete = !activeProduct.hasVariants
    ? Boolean(
        activeProduct.physicalProfile &&
          activeProduct.physicalProfile.pesoKg &&
          activeProduct.physicalProfile.largoCm &&
          activeProduct.physicalProfile.anchoCm &&
          activeProduct.physicalProfile.altoCm,
      )
    : true;

  const activeVariants = activeProduct.variants.filter((v) => v.status === "ACTIVA");
  const parentVariantsReady = activeProduct.hasVariants
    ? activeVariants.length > 0 &&
      activeVariants.every((v) => v.preparationStatus === "COMPLETED")
    : true;

  const handleConfirm = async () => {
    if (isUnknownError || isUnknown(activeProduct.id)) {
      const current = await reconcile(activeProduct.id, "ACTIVO");
      if (current) onSuccess(current);
      return;
    }

    const res = isReactivation
      ? await reactivate(activeProduct.id, scenario)
      : await activate(activeProduct.id, scenario);

    if (res) {
      onSuccess(res);
    }
  };

  const handleClose = () => {
    clearError();
    onCancel();
  };

  return (
    <ConfirmDialog
      opened={opened}
      title={actionTitle}
      confirmLabel={isUnknownError || isUnknown(activeProduct.id) ? "Consultar estado" : actionTitle}
      submitting={submitting || reconciling}
      confirmDisabled={refreshing || (refreshFailed && !isUnknownError && !isUnknown(activeProduct.id))}
      onCancel={handleClose}
      onConfirm={handleConfirm}
    >
      <Stack gap="md">
        <div>
          <Text size="sm" fw={600}>
            {activeProduct.name}
          </Text>
          <Group gap="xs" mt={2}>
            <Text size="xs" c="dimmed">
              SKU Base: <strong>{activeProduct.skuBase ?? "Sin SKU base"}</strong>
            </Text>
            <Badge size="xs" variant="outline" color="gray">
              {activeProduct.hasVariants ? "Con variantes" : "Simple"}
            </Badge>
            <Badge size="xs" color="gray">
              Estado: {activeProduct.status}
            </Badge>
          </Group>
        </div>

        <Text size="xs" c="dimmed">
          Antes de publicar, el servidor verificará el cumplimiento estricto de todos los requisitos de publicación comercial:
        </Text>

        <List size="xs" spacing="xs">
          <List.Item
            icon={
              <ThemeIcon color="green" size={18} radius="xl">
                <IconCheck size={12} />
              </ThemeIcon>
            }
          >
            Datos generales mínimos y maestros válidos
          </List.Item>

          <List.Item
            icon={
              <ThemeIcon
                color={refreshing ? "gray" : refreshFailed ? "orange" : hasImage ? "green" : "red"}
                size={18}
                radius="xl"
              >
                {refreshing ? (
                  <IconClock size={12} />
                ) : refreshFailed ? (
                  <IconAlertCircle size={12} />
                ) : hasImage ? (
                  <IconCheck size={12} />
                ) : (
                  <IconX size={12} />
                )}
              </ThemeIcon>
            }
          >
            Imagen de publicación (
            {refreshing
              ? "Verificando disponibilidad..."
              : refreshFailed
                ? "Consulta fallida"
                : hasImage
                ? "Registrada y verificada"
                : hasAnyImage
                  ? "Sin verificar — reemplaza con imagen subida"
                  : "Pendiente"}
            )
          </List.Item>

          <List.Item
            icon={
              <ThemeIcon
                color={pricingCompleted ? "green" : "red"}
                size={18}
                radius="xl"
              >
                {pricingCompleted ? <IconCheck size={12} /> : <IconX size={12} />}
              </ThemeIcon>
            }
          >
            Preparación en Pricing ({pricingCompleted ? "Completada" : "Pendiente"})
          </List.Item>

          {!activeProduct.hasVariants ? (
            <>
              <List.Item
                icon={
                  <ThemeIcon
                    color={simpleInventoryCompleted ? "green" : "red"}
                    size={18}
                    radius="xl"
                  >
                    {simpleInventoryCompleted ? (
                      <IconCheck size={12} />
                    ) : (
                      <IconX size={12} />
                    )}
                  </ThemeIcon>
                }
              >
                Inventario del SKU simple (
                {simpleInventoryCompleted ? "Completado" : "Pendiente"})
              </List.Item>
              <List.Item
                icon={
                  <ThemeIcon
                    color={simplePhysicalComplete ? "green" : "red"}
                    size={18}
                    radius="xl"
                  >
                    {simplePhysicalComplete ? (
                      <IconCheck size={12} />
                    ) : (
                      <IconX size={12} />
                    )}
                  </ThemeIcon>
                }
              >
                Perfil físico completo (peso, largo, ancho, alto) (
                {simplePhysicalComplete ? "Completo" : "Incompleto"})
              </List.Item>
            </>
          ) : (
            <List.Item
              icon={
                <ThemeIcon
                  color={parentVariantsReady ? "green" : "red"}
                  size={18}
                  radius="xl"
                >
                  {parentVariantsReady ? <IconCheck size={12} /> : <IconX size={12} />}
                </ThemeIcon>
              }
            >
              Variantes activas (
              {parentVariantsReady
                ? `${activeVariants.length} variante(s) activa(s) preparadas`
                : "Requiere al menos 1 variante activa preparada"}
              )
            </List.Item>
          )}
        </List>

        {activeProduct.hasVariants && (
          <Alert icon={<IconAlertTriangle size={16} />} color="orange" variant="light" p="xs">
            <Text size="xs">
              {isReactivation
                ? "Esta acción reactiva la oferta del producto padre, pero NO reactiva automáticamente las variantes inactivas. Cada variante conserva su propio estado."
                : "Las variantes inactivas o en borrador no se ofrecerán comercialmente ni bloquearán la activación del padre."}
            </Text>
          </Alert>
        )}

        {refreshFailed && <ImageAvailabilityError onRetry={() => setOpenCycle((cycle) => cycle + 1)} />}
        {error && (
          <FeedbackAlert semantic="error" title="No se pudo activar el producto">
            {error}
          </FeedbackAlert>
        )}
      </Stack>
    </ConfirmDialog>
  );
}
