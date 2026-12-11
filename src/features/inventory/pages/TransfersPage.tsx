import { InventoryPageHeader } from "../components/InventoryPageHeader";
import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  Button,
  Group,
  Select,
  Stack,
  Text,
} from "@mantine/core";
import {
  IconChecklist,
} from "@tabler/icons-react";
import {
  EntityTable,
  FeedbackAlert,
  FilterBar,
  StatusBadge,
  type TableColumn,
} from "../../../components/shared";
import { ReceiveTransferModal } from "../components/ReceiveTransferModal";
import { DevScenarioSelector } from "../dev/DevScenarioSelector";
import { useTransfers } from "../hooks/useTransfers";
import { useInventoryFilterOptions } from "../hooks/useInventoryFilterOptions";
import {
  evaluateUrlFilter,
  pruneEvaluatedFilterParams,
  withPendingSelectOption,
} from "../services/filterUrlValidation";
import {
  getConfirmedTransferReceptionAwaitingRefresh,
  getUncertainTransferReception,
} from "../services/transferReceptionAttempt";
import {
  isTerminalTransferStatus,
  type ReceiveTransferPayload,
  type TransferFiltersQuery,
  type TransferItem,
} from "../services/inventoryTypes";

export function TransfersPage() {
  const [params, setParams] = useSearchParams();
  const {
    locations,
    loading: catalogLoading,
    errors: catalogErrors,
    reload: reloadCatalogOptions,
  } = useInventoryFilterOptions();

  const targetLocationState = useMemo(
    () =>
      evaluateUrlFilter(
        params.get("targetLocationId"),
        locations.map((l) => l.id),
        catalogLoading,
        catalogErrors.locations,
      ),
    [params, locations, catalogLoading, catalogErrors.locations],
  );

  const statusState = useMemo(
    () =>
      evaluateUrlFilter(
        params.get("status"),
        ["EN_TRANSITO", "RECIBIDO_PARCIAL", "COMPLETADO", "COMPLETADO_CON_DISCREPANCIA"],
        false,
      ),
    [params],
  );

  const filters: TransferFiltersQuery = useMemo(
    () => ({
      targetLocationId: targetLocationState.displayValue,
      status: statusState.displayValue,
    }),
    [targetLocationState.displayValue, statusState.displayValue],
  );

  const effectiveFilters: TransferFiltersQuery = useMemo(
    () => ({
      targetLocationId: targetLocationState.effectiveValue,
      status: statusState.effectiveValue,
    }),
    [targetLocationState.effectiveValue, statusState.effectiveValue],
  );

  useEffect(() => {
    if (catalogLoading) return;
    const cleaned = pruneEvaluatedFilterParams(params, {
      targetLocationId: targetLocationState,
      status: statusState,
    });
    if (cleaned) setParams(cleaned, { replace: true });
  }, [catalogLoading, params, targetLocationState, statusState, setParams]);

  const blockedByCatalogError =
    !targetLocationState.pendingValidation && targetLocationState.blockedByError;

  const {
    transfers,
    loading,
    submitting,
    forbidden,
    error,
    submitError,
    presentationError,
    successMessage,
    receive,
    refetch,
    clearSubmitError,
    clearPresentationError,
    clearFeedback,
  } = useTransfers(
    effectiveFilters,
    !targetLocationState.pendingValidation && !targetLocationState.blockedByError,
  );
  const [activeTransfer, setActiveTransfer] = useState<TransferItem | null>(null);

  const isRevisionMode =
    import.meta.env.DEV && params.get("modoRevision") === "1";

  const handleFilterChange = (key: keyof TransferFiltersQuery, val: string | null) => {
    setParams((prev) => {
      const nextParams = new URLSearchParams(prev);
      if (val && val !== "all") nextParams.set(key, val);
      else nextParams.delete(key);
      return nextParams;
    });
  };

  const handleClearBlockedLocation = () => {
    setParams((prev) => {
      const nextParams = new URLSearchParams(prev);
      nextParams.delete("targetLocationId");
      return nextParams;
    });
  };

  const handleConfirmReception = async (payload: ReceiveTransferPayload) => {
    await receive(payload);
  };

  // Al abrir o cerrar el modal se descarta cualquier error de una operación
  // previa para no mostrar el fallo de un traslado distinto.
  const handleOpenReceptionModal = (row: TransferItem) => {
    clearSubmitError();
    clearPresentationError();
    setActiveTransfer(row);
  };

  const handleCloseReceptionModal = () => {
    clearSubmitError();
    setActiveTransfer(null);
  };

  const locationOptions = withPendingSelectOption(
    [
      { value: "all", label: "Todos los almacenes destino" },
      ...locations.map((l) => ({ value: l.id, label: l.name })),
    ],
    filters.targetLocationId,
  );

  const columns: TableColumn<TransferItem>[] = [
    {
      key: "transferCode",
      header: "Código de traslado",
      width: 140,
      render: (row) => (
        <Text size="sm" fw={700}>
          {row.transferCode}
        </Text>
      ),
    },
    {
      key: "product",
      header: "Artículo / SKU",
      width: 240,
      render: (row) => (
        <div>
          <Text size="sm" fw={600}>
            {row.productName}
          </Text>
          <Text size="xs" c="dimmed">
            SKU: {row.sku}
          </Text>
        </div>
      ),
    },
    {
      key: "route",
      header: "Ruta de traslado",
      width: 240,
      render: (row) => (
        <div>
          <Text size="xs" c="dimmed">
            Origen: <Text span fw={500} c="dark">{row.sourceLocationName}</Text>
          </Text>
          <Text size="xs" c="dimmed">
            Destino: <Text span fw={500} c="dark">{row.targetLocationName}</Text>
          </Text>
        </div>
      ),
    },
    {
      key: "shipped",
      header: "Despachado",
      width: 100,
      align: "right",
      render: (row) => (
        <Text size="sm" fw={600}>
          {row.quantityShipped}
        </Text>
      ),
    },
    {
      key: "received",
      header: "Recibido",
      width: 100,
      align: "right",
      render: (row) => (
        <Text size="sm" fw={600}>
          {row.quantityReceived}
        </Text>
      ),
    },
    {
      key: "pending",
      header: "Pendiente",
      width: 130,
      align: "right",
      render: (row) => {
        if (row.status === "COMPLETADO_CON_DISCREPANCIA") {
          const missing =
            row.missingQuantity !== undefined
              ? row.missingQuantity
              : Math.max(row.quantityShipped - row.quantityReceived, 0);
          return (
            <div>
              <Text size="sm" c="dimmed" fw={600}>
                0 pend.
              </Text>
              <Text size="xs" c="var(--po-errorText)" fw={700}>
                {missing} faltante{missing === 1 ? "" : "s"}
              </Text>
            </div>
          );
        }
        return (
          <Text size="sm" c={row.quantityPending > 0 ? undefined : "dimmed"} fw={700}>
            {row.quantityPending}
          </Text>
        );
      },
    },
    {
      key: "status",
      header: "Estado",
      width: 190,
      render: (row) => {
        const semantic =
          row.status === "COMPLETADO"
            ? "success"
            : row.status === "RECIBIDO_PARCIAL"
              ? "warning"
              : row.status === "EN_TRANSITO"
                ? "info"
                : "error";

        const label =
          row.status === "EN_TRANSITO"
            ? "En tránsito"
            : row.status === "RECIBIDO_PARCIAL"
              ? "Recibido parcial"
              : row.status === "COMPLETADO"
                ? "Completado"
                : "Con discrepancia";

        return (
          <StatusBadge semantic={semantic} size="sm">
            {label}
          </StatusBadge>
        );
      },
    },
    {
      key: "actions",
      header: "Acción",
      width: 180,
      align: "right",
      render: (row) => {
        const uncertain = getUncertainTransferReception(row.id);
        const confirmedAwaiting =
          getConfirmedTransferReceptionAwaitingRefresh(row.id);
        const canReconcile = uncertain !== null;
        const receivable =
          !isTerminalTransferStatus(row.status) || canReconcile;
        const isConfirmedAwaitingLocked = confirmedAwaiting !== null;
        const label = isTerminalTransferStatus(row.status) && canReconcile
          ? "Reconciliar recepción"
          : receivable
            ? "Recepcionar"
            : "Cerrado";
        return (
          <Button
            size="sm"
            variant={receivable && !isConfirmedAwaitingLocked ? "filled" : "outline"}
            disabled={!receivable}
            leftSection={<IconChecklist size={16} />}
            aria-label={
              isTerminalTransferStatus(row.status) && canReconcile
                ? `Reconciliar recepción del traslado ${row.transferCode}`
                : receivable
                  ? `Recepcionar traslado ${row.transferCode}`
                  : `Traslado ${row.transferCode} cerrado`
            }
            onClick={() => handleOpenReceptionModal(row)}
          >
            {label}
          </Button>
        );
      },
    },
  ];

  const tableState = blockedByCatalogError
    ? {
        status: "error" as const,
        message: "No se consultaron traslados porque el destino solicitado no pudo validarse.",
        action: (
          <Group gap="xs">
            <Button size="xs" variant="outline" onClick={reloadCatalogOptions}>
              Recargar destinos
            </Button>
            <Button size="xs" variant="subtle" onClick={handleClearBlockedLocation}>
              Retirar filtro de destino
            </Button>
          </Group>
        ),
      }
    : loading
      ? { status: "loading" as const }
      : error
        ? {
            status: "error" as const,
            message: error,
            action: (
              <Button
                size="xs"
                variant="outline"
                onClick={refetch}
              >
                Reintentar
              </Button>
            ),
          }
        : { status: "success" as const };

  return (
    <>
      <InventoryPageHeader view="transfers" />

      <Stack gap="lg">

        {successMessage && (
          <FeedbackAlert
            semantic="success"
            title="Operación completada"
            actions={
              <Button size="xs" variant="subtle" onClick={clearFeedback}>
                Cerrar
              </Button>
            }
          >
            {successMessage}
          </FeedbackAlert>
        )}


        {presentationError && (
          <FeedbackAlert
            semantic="warning"
            title="Recepción registrada — vista pendiente de actualizar"
            actions={
              <Button
                size="xs"
                variant="subtle"
                onClick={clearPresentationError}
              >
                Cerrar
              </Button>
            }
          >
            {presentationError}
          </FeedbackAlert>
        )}

        {isRevisionMode && <DevScenarioSelector />}

        {forbidden ? (
          <FeedbackAlert
            semantic="error"
            title="Traslados sin permiso de lectura"
            actions={
              <Button component={Link} to="/inventario/dashboard" variant="outline" size="xs">
                Volver al Dashboard de Inventario
              </Button>
            }
          >
            {(() => {
              const normalizedError = error?.trim();
              const hasSpecificReason = Boolean(
                normalizedError && normalizedError.toLowerCase() !== "acceso denegado",
              );
              return `${
                hasSpecificReason
                  ? `${normalizedError} `
                  : "Tu sesión no tiene acceso a la lista de traslados. "
              }Solicita que se compruebe tu permiso de lectura de traslados.`;
            })()}
          </FeedbackAlert>
        ) : (
          <>
        {catalogErrors.locations && (
          <FeedbackAlert
            semantic="warning"
            title="No se pudo cargar el filtro de destino"
            actions={
              <Group gap="xs">
                <Button size="xs" variant="outline" onClick={reloadCatalogOptions}>
                  Recargar destinos
                </Button>
                {blockedByCatalogError && (
                  <Button size="xs" variant="subtle" onClick={handleClearBlockedLocation}>
                    Retirar filtro de destino
                  </Button>
                )}
              </Group>
            }
          >
            {catalogErrors.locations}{" "}
            {blockedByCatalogError
              ? "La consulta de traslados quedó en pausa hasta validar o retirar el destino pendiente."
              : "Puedes filtrar por estado o reintentar la carga de almacenes."}
          </FeedbackAlert>
        )}
        <FilterBar>
          <Select
            placeholder="Destino"
            value={filters.targetLocationId ?? "all"}
            data={locationOptions}
            disabled={catalogLoading}
            onChange={(val) => handleFilterChange("targetLocationId", val)}
            style={{ minWidth: 240 }}
            aria-label="Filtrar por destino"
          />
          <Select
            placeholder="Estado de traslado"
            value={filters.status ?? "all"}
            data={[
              { value: "all", label: "Todos los estados" },
              { value: "EN_TRANSITO", label: "En tránsito" },
              { value: "RECIBIDO_PARCIAL", label: "Recibido parcial" },
              { value: "COMPLETADO", label: "Completado" },
              {
                value: "COMPLETADO_CON_DISCREPANCIA",
                label: "Con discrepancia",
              },
            ]}
            onChange={(val) => handleFilterChange("status", val)}
            style={{ minWidth: 200 }}
            aria-label="Filtrar por estado de traslado"
          />
        </FilterBar>

        <EntityTable
          caption="Bandeja de traslados interprovinciales e inter-tienda"
          columns={columns}
          rows={blockedByCatalogError ? [] : transfers}
          rowKey={(row) => row.id}
          state={tableState}
          empty={{
            title: "No hay traslados pendientes",
            description:
              "No se encontraron transferencias con los criterios seleccionados.",
            action: (
              <Button
                variant="outline"
                size="xs"
                onClick={() => setParams(new URLSearchParams())}
              >
                Limpiar filtros
              </Button>
            ),
          }}
        />
          </>
        )}
      </Stack>

      <ReceiveTransferModal
        transfer={activeTransfer}
        opened={Boolean(activeTransfer)}
        submitting={submitting}
        submitError={submitError}
        onClose={handleCloseReceptionModal}
        onConfirm={handleConfirmReception}
      />
    </>
  );
}
