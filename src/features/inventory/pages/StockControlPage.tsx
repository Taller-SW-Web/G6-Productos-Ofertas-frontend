import { InventoryPageHeader } from "../components/InventoryPageHeader";
import { useContext, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { ActionIcon, Button, Group, Pagination, Stack, Text, Tooltip } from "@mantine/core";
import {
  IconEye,
  IconPencil,
} from "@tabler/icons-react";
import {
  EntityTable,
  FeedbackAlert,
  StatusBadge,
  type TableColumn,
} from "../../../components/shared";
import { StockFilters } from "../components/StockFilters";
import { DraftSkuPreparation } from "../components/DraftSkuPreparation";
import { StockPaginationSkeleton } from "../components/StockLoading";
import { stockLoadingTable } from "../components/stockLoadingLayout";
import { StockDetailDrawer } from "../components/StockDetailDrawer";
import { StockAdjustmentModal } from "../components/StockAdjustmentModal";
import { DevScenarioSelector } from "../dev/DevScenarioSelector";
import { useInventoryStock } from "../hooks/useInventoryStock";
import { useInventoryFilterOptions } from "../hooks/useInventoryFilterOptions";
import { evaluateUrlFilter, pruneEvaluatedFilterParams } from "../services/filterUrlValidation";
import type { StockFiltersQuery, StockItem } from "../services/inventoryTypes";
import { DataModeContext } from "../../../app/config/DataModeContext";
import { useAuthSession } from "../../../app/config/useAuthSession";
import { CatalogServicesContext } from "../../catalog/services/CatalogServicesContext";
import { getInventoryRepository } from "../services/inventoryProvider";

export function StockControlPage() {
  const [params, setParams] = useSearchParams();
  const isApi = useContext(DataModeContext) === "api";
  const { view: authView } = useAuthSession();
  const catalog = useContext(CatalogServicesContext)?.catalog;
  const inventoryRepository = getInventoryRepository();
  const canAdjustRole =
    Boolean(authView.user) &&
    Boolean(inventoryRepository.adjustManualStock);

  const {
    locations,
    loading: catalogLoading,
    errors: { locations: locationsError },
    reload: reloadLocations,
  } = useInventoryFilterOptions();

  const locationState = useMemo(
    () =>
      evaluateUrlFilter(
        params.get("locationId"),
        locations.map((l) => l.id),
        catalogLoading,
        locationsError,
      ),
    [params, locations, catalogLoading, locationsError],
  );

  const statusState = useMemo(
    () =>
      evaluateUrlFilter(
        params.get("status"),
        ["DISPONIBLE", "STOCK_BAJO", "AGOTADO"],
        false,
      ),
    [params],
  );

  const filters: StockFiltersQuery = useMemo(
    () => ({
      search: params.get("search") ?? params.get("sku") ?? "",
      locationId: locationState.displayValue,
      status: statusState.displayValue,
    }),
    [params, locationState.displayValue, statusState.displayValue],
  );

  const effectiveFilters: StockFiltersQuery = useMemo(
    () => ({
      search: params.get("search") ?? params.get("sku") ?? "",
      locationId: locationState.effectiveValue,
      status: statusState.effectiveValue,
    }),
    [params, locationState.effectiveValue, statusState.effectiveValue],
  );

  useEffect(() => {
    if (catalogLoading) return;
    const cleaned = pruneEvaluatedFilterParams(
      params,
      {
        locationId: locationState,
        status: statusState,
      },
      { resetPageOnChange: true },
    );
    if (cleaned) setParams(cleaned, { replace: true });
  }, [catalogLoading, params, locationState, statusState, setParams]);

  const blockedByCatalogError =
    !locationState.pendingValidation && locationState.blockedByError;

  const requestedPage = Number(params.get("pagina"));
  const page = Number.isSafeInteger(requestedPage) && requestedPage > 0 ? requestedPage : 1;
  const { items, total, pages, loading, error, expectedPageRows, refetch } = useInventoryStock(
    effectiveFilters,
    isApi ? page : undefined,
    !locationState.pendingValidation && !locationState.blockedByError,
  );
  const [selection, setSelection] = useState<{ sku: string; locationId: string } | null>(null);
  const selectedItem = selection ? items.find(item => item.sku === selection.sku && item.locationId === selection.locationId) ?? null : null;
  const [adjustmentSelection, setAdjustmentSelection] = useState<{ sku: string; locationId: string } | null>(null);
  const adjustmentItem = adjustmentSelection
    ? items.find(item => item.sku === adjustmentSelection.sku && item.locationId === adjustmentSelection.locationId) ?? null
    : null;
  const [adjustmentNotice, setAdjustmentNotice] = useState<string | null>(null);

  const isRevisionMode =
    import.meta.env.DEV && params.get("modoRevision") === "1";

  const handleFiltersChange = (next: StockFiltersQuery) => {
    setParams((prev) => {
      const nextParams = new URLSearchParams(prev);
      nextParams.delete("pagina");
      if (next.search) nextParams.set("search", next.search);
      else {
        nextParams.delete("search");
        nextParams.delete("sku");
      }
      if (next.locationId && next.locationId !== "all") {
        nextParams.set("locationId", next.locationId);
      } else {
        nextParams.delete("locationId");
      }
      if (next.status && next.status !== "all") {
        nextParams.set("status", next.status);
      } else {
        nextParams.delete("status");
      }
      return nextParams;
    });
  };

  const handleResetFilters = () => {
    setParams(new URLSearchParams());
  };

  const handleClearBlockedLocation = () => {
    setParams((prev) => {
      const nextParams = new URLSearchParams(prev);
      nextParams.delete("locationId");
      nextParams.delete("pagina");
      return nextParams;
    });
  };

  const columns: TableColumn<StockItem>[] = [
    {
      key: "sku",
      header: "SKU",
      width: 160,
      render: (row) => (
        <Text size="sm" fw={600}>
          {row.sku}
        </Text>
      ),
    },
    {
      key: "productName",
      header: "Producto",
      width: 240,
      render: (row) => (
        <div>
          <Text size="sm" fw={500}>
            {row.productName}
          </Text>
          <Text size="xs" c="dimmed">
            {row.categoryName} • {row.brandName}
          </Text>
        </div>
      ),
    },
    {
      key: "locationName",
      header: "Ubicación",
      width: 200,
      render: (row) => (
        <div>
          <Text size="sm">{row.locationName}</Text>
          <Text size="xs" c="dimmed">
            {row.locationId}
          </Text>
        </div>
      ),
    },
    {
      key: "onHand",
      header: "Físico",
      width: 90,
      align: "right",
      render: (row) => (
        <Text size="sm" fw={600}>
          {row.onHand}
        </Text>
      ),
    },
    {
      key: "reserved",
      header: "Reservado",
      width: 100,
      align: "right",
      render: (row) => <Text size="sm">{row.reserved}</Text>,
    },
    {
      key: "blocked",
      header: "Bloqueado",
      width: 100,
      align: "right",
      render: (row) => <Text size="sm">{row.blocked}</Text>,
    },
    {
      key: "available",
      header: "Disponible",
      width: 110,
      align: "right",
      render: (row) => (
        <Text size="sm" fw={700}>
          {row.available}
        </Text>
      ),
    },
    {
      key: "threshold",
      header: "Umbral",
      width: 80,
      align: "right",
      render: (row) => (
        <Text size="sm" c="dimmed">
          {row.threshold}
        </Text>
      ),
    },
    {
      key: "status",
      header: "Estado",
      width: 140,
      render: (row) => {
        const semantic =
          row.status === "DISPONIBLE"
            ? "success"
            : row.status === "STOCK_BAJO"
              ? "warning"
              : "error";
        return (
          <StatusBadge semantic={semantic} size="sm">
            <span style={{ whiteSpace: "nowrap" }}>
              {row.status === "STOCK_BAJO" ? "Stock bajo" : row.status}
            </span>
          </StatusBadge>
        );
      },
    },
    {
      key: "actions",
      header: "Acción",
      width: 100,
      align: "right",
      render: (row) => {
        const canEditRow =
          isApi &&
          canAdjustRole &&
          row.locationCode === "ALM-LURIN" &&
          row.stockVersion !== null &&
          Boolean(row.productId);
        return (
          <Group gap={4} justify="flex-end" wrap="nowrap">
            {canEditRow && (
              <Tooltip label="Actualizar stock">
                <ActionIcon
                  variant="subtle"
                  size={32}
                  aria-label="Actualizar stock"
                  onClick={() => {
                    setAdjustmentNotice(null);
                    setAdjustmentSelection({ sku: row.sku, locationId: row.locationId });
                  }}
                >
                  <IconPencil size={16} />
                </ActionIcon>
              </Tooltip>
            )}
            <ActionIcon
              variant="subtle"
              size={32}
              aria-label="Ver detalle"
              title={`Ver detalle de ${row.sku} en ${row.locationName}`}
              onClick={() => setSelection({ sku: row.sku, locationId: row.locationId })}
            >
              <IconEye size={16} />
            </ActionIcon>
          </Group>
        );
      },
    },
  ];

  const tableState = blockedByCatalogError
    ? {
        status: "error" as const,
        message: "No se consultaron saldos porque la ubicación solicitada no pudo validarse.",
        action: (
          <Group gap="xs">
            <Button size="xs" variant="outline" onClick={reloadLocations}>
              Reintentar filtros
            </Button>
            <Button size="xs" variant="subtle" onClick={handleClearBlockedLocation}>
              Retirar filtro de ubicación
            </Button>
          </Group>
        ),
      }
    : loading
      ? { status: "loading" as const, ...stockLoadingTable, rows: expectedPageRows }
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
                Reintentar consulta
              </Button>
            ),
          }
        : { status: "success" as const };

  return (
    <>
      <InventoryPageHeader view="stock" />

      <Stack gap="lg">
        {isRevisionMode && <DevScenarioSelector />}

        {locationsError && (
          <FeedbackAlert
            semantic="warning"
            title="No se pudo cargar el filtro de ubicación"
            actions={
              <Group gap="xs">
                <Button size="xs" variant="outline" onClick={reloadLocations}>
                  Reintentar filtros
                </Button>
                {blockedByCatalogError && (
                  <Button size="xs" variant="subtle" onClick={handleClearBlockedLocation}>
                    Retirar filtro de ubicación
                  </Button>
                )}
              </Group>
            }
          >
            {locationsError}{" "}
            {blockedByCatalogError
              ? "La consulta de saldos quedó en pausa hasta validar o retirar la ubicación pendiente."
              : "Puedes seguir buscando por SKU y filtrando por estado."}
          </FeedbackAlert>
        )}
        {adjustmentNotice && (
          <FeedbackAlert
            semantic="success"
            title="Stock actualizado correctamente"
            onDismiss={() => setAdjustmentNotice(null)}
          >
            {adjustmentNotice}
          </FeedbackAlert>
        )}
        <StockFilters
          filters={filters}
          locations={locations}
          loading={catalogLoading}
          exactSku={isApi}
          onChange={handleFiltersChange}
          onReset={handleResetFilters}
        />
        {isApi && catalog && !locationState.pendingValidation &&
          effectiveFilters.locationId === "all" && effectiveFilters.status === "all" &&
          effectiveFilters.search?.trim() && (
            <DraftSkuPreparation
              key={effectiveFilters.search.trim()}
              catalog={catalog}
              sku={effectiveFilters.search.trim()}
            />
          )}

        <EntityTable
          caption="Tabla de inventario por SKU y ubicación física"
          columns={columns}
          rows={blockedByCatalogError ? [] : items}
          rowKey={(row) => JSON.stringify([row.sku, row.locationId])}
          state={tableState}
          empty={{
            title: "No se encontraron saldos de stock",
            description:
              "No hay artículos que coincidan con los filtros de búsqueda o ubicación aplicados.",
            action: (
              <Button variant="outline" size="xs" onClick={handleResetFilters}>
                Limpiar filtros
              </Button>
            ),
          }}
        />
        {isApi && loading && <StockPaginationSkeleton />}
        {isApi && !loading && !error && total > 0 && <Group justify="space-between" mih={36}>
          <Text size="sm">{total} saldos físicos</Text>
          {pages > 1 && <Pagination value={Math.min(page, pages)} total={pages} onChange={value =>
            setParams(previous => { const next = new URLSearchParams(previous); next.set("pagina", String(value)); return next; })} />}
        </Group>}
      </Stack>

      <StockDetailDrawer
        item={selectedItem}
        opened={Boolean(selectedItem)}
        onClose={() => setSelection(null)}
      />

      <StockAdjustmentModal
        item={adjustmentItem}
        opened={Boolean(adjustmentItem)}
        onClose={() => setAdjustmentSelection(null)}
        onReloadStock={() => {
          void refetch();
        }}
        onSuccess={(result) => {
          setAdjustmentSelection(null);
          setAdjustmentNotice(
            `${result.sku}: físico ${result.on_hand}, disponible ${result.available} (movimiento ${result.movement_id}).`,
          );
          void refetch();
        }}
      />
    </>
  );
}
