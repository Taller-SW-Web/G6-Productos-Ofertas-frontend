import { InventoryPageHeader } from "../components/InventoryPageHeader";
import { useContext, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { ActionIcon, Button, Group, Pagination, Stack, Text } from "@mantine/core";
import {
  IconEye,
} from "@tabler/icons-react";
import {
  EntityTable,
  FeedbackAlert,
  StatusBadge,
  type TableColumn,
} from "../../../components/shared";
import { StockFilters } from "../components/StockFilters";
import { StockPaginationSkeleton } from "../components/StockLoading";
import { stockLoadingTable } from "../components/stockLoadingLayout";
import { StockDetailDrawer } from "../components/StockDetailDrawer";
import { DevScenarioSelector } from "../dev/DevScenarioSelector";
import { useInventoryStock } from "../hooks/useInventoryStock";
import { useInventoryFilterOptions } from "../hooks/useInventoryFilterOptions";
import type { StockFiltersQuery, StockItem } from "../services/inventoryTypes";
import { DataModeContext } from "../../../app/config/DataModeContext";

export function StockControlPage() {
  const [params, setParams] = useSearchParams();
  const isApi = useContext(DataModeContext) === "api";

  const filters: StockFiltersQuery = useMemo(
    () => ({
      search: params.get("search") ?? params.get("sku") ?? "",
      locationId: params.get("locationId") ?? "all",
      status: params.get("status") ?? "all",
    }),
    [params],
  );

  const requestedPage = Number(params.get("pagina"));
  const page = Number.isSafeInteger(requestedPage) && requestedPage > 0 ? requestedPage : 1;
  const { items, total, pages, loading, error, expectedPageRows, refetch } = useInventoryStock(filters, isApi ? page : undefined);
  const {
    locations,
    loading: catalogLoading,
    errors: catalogErrors,
    reload: reloadCatalogOptions,
  } = useInventoryFilterOptions();
  const [selection, setSelection] = useState<{ sku: string; locationId: string } | null>(null);
  const selectedItem = selection ? items.find(item => item.sku === selection.sku && item.locationId === selection.locationId) ?? null : null;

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
      width: 130,
      render: (row) => {
        const semantic =
          row.status === "DISPONIBLE"
            ? "success"
            : row.status === "STOCK_BAJO"
              ? "warning"
              : "error";
        return (
          <StatusBadge semantic={semantic} size="sm">
            {row.status}
          </StatusBadge>
        );
      },
    },
    {
      key: "actions",
      header: "Acción",
      width: 80,
      align: "right",
      render: (row) => (
        <ActionIcon
          variant="subtle"
          size={32}
          aria-label="Ver detalle"
          title={`Ver detalle de ${row.sku} en ${row.locationName}`}
          onClick={() => setSelection({ sku: row.sku, locationId: row.locationId })}
        >
          <IconEye size={16} />
        </ActionIcon>
      ),
    },
  ];

  const tableState = loading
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

        {(catalogErrors.categories ||
          catalogErrors.brands ||
          catalogErrors.locations) && (
          <FeedbackAlert
            semantic="warning"
            title="No se pudieron cargar algunas opciones de filtro"
            actions={
              <Button
                size="xs"
                variant="outline"
                onClick={reloadCatalogOptions}
              >
                Reintentar filtros
              </Button>
            }
          >
            {catalogErrors.categories && (
              <Text size="sm">Categorías: {catalogErrors.categories}</Text>
            )}
            {catalogErrors.brands && (
              <Text size="sm">Marcas: {catalogErrors.brands}</Text>
            )}
            {catalogErrors.locations && (
              <Text size="sm">Ubicaciones: {catalogErrors.locations}</Text>
            )}
            <Text size="sm" mt={4}>
              Los filtros que sí cargaron siguen operativos.
            </Text>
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

        <EntityTable
          caption="Tabla de inventario por SKU y ubicación física"
          columns={columns}
          rows={items}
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
    </>
  );
}
