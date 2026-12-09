import { DashboardPersonalization } from "../components/DashboardPersonalization";
import { clearDashboardPreferences, defaultPreferences, readPreferences, writePreferences } from "../services/dashboardPreferences";
import { InventoryPageHeader } from "../components/InventoryPageHeader";
import { useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { DataModeContext } from "../../../app/config/DataModeContext";
import { useAuthSession } from "../../../app/config/useAuthSession";
import { canAdminister } from "../../auth/authorization";
import { useSearchParams } from "react-router-dom";
import {
  ActionIcon,
  Button,
  Group,
  Select,
  Stack,
  Text,
  TextInput,
  Title,
} from "@mantine/core";
import {
  IconEye,
  IconSearch,
  IconX,
} from "@tabler/icons-react";
import {
  EntityTable,
  FeedbackAlert,
  StatusBadge,
  type TableColumn,
} from "../../../components/shared";
import { DashboardAlerts } from "../components/DashboardAlerts";
import { DashboardKpiGrid } from "../components/DashboardKpiGrid";
import { DashboardStockPanel } from "../components/DashboardStockPanel";
import { LocationDistributionTable } from "../components/LocationDistributionTable";
import { StockDetailDrawer } from "../components/StockDetailDrawer";
import { DevScenarioSelector } from "../dev/DevScenarioSelector";
import { useInventoryDashboard } from "../hooks/useInventoryDashboard";
import { useInventoryFilterOptions } from "../hooks/useInventoryFilterOptions";
import { normalizeBrandId, normalizeCategoryId } from "../mappings/catalogMappings";
import {
  evaluateUrlFilter,
  pruneEvaluatedFilterParams,
  withPendingSelectOption,
} from "../services/filterUrlValidation";
import type {
  DashboardFiltersQuery,
  StockItem,
} from "../services/inventoryTypes";

export function InventoryDashboardPage() {
  const [preferences, setPreferences] = useState(readPreferences);
  const { session, view } = useAuthSession();
  const mode = useContext(DataModeContext);
  const [params, setParams] = useSearchParams();
  const prevIdentityRef = useRef<string | null>(view.user?.id ?? null);

  useEffect(() => {
    if (!session) return;
    const currentId = view.user && canAdminister(view.user) ? view.user.id : null;
    if (prevIdentityRef.current !== currentId) {
      prevIdentityRef.current = currentId;
      clearDashboardPreferences();
      setPreferences(defaultPreferences);
    }
  }, [session, view.user]);

  const urlSearch = params.get("search") ?? "";
  const [searchText, setSearchText] = useState(urlSearch);
  const debounceTimerRef = useRef<number | null>(null);
  const prevUrlSearchRef = useRef(urlSearch);

  useEffect(() => {
    if (urlSearch === prevUrlSearchRef.current) return;
    if (debounceTimerRef.current !== null) {
      window.clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
    }
    prevUrlSearchRef.current = urlSearch;
    setSearchText(urlSearch);
  }, [urlSearch]);

  useEffect(() => () => {
    if (debounceTimerRef.current !== null) {
      window.clearTimeout(debounceTimerRef.current);
    }
  }, []);

  const handleSearchChange = useCallback(
    (nextValue: string) => {
      setSearchText(nextValue);
      if (debounceTimerRef.current !== null) {
        window.clearTimeout(debounceTimerRef.current);
      }
      const normalized = nextValue.trim();
      debounceTimerRef.current = window.setTimeout(() => {
        debounceTimerRef.current = null;
        if (normalized === prevUrlSearchRef.current) return;
        prevUrlSearchRef.current = normalized;
        setParams((prev) => {
          const nextParams = new URLSearchParams(prev);
          if (normalized) nextParams.set("search", normalized);
          else nextParams.delete("search");
          return nextParams;
        });
      }, 250);
    },
    [setParams],
  );

  const {
    categories,
    brands,
    locations,
    loading: catalogLoading,
    errors: catalogErrors,
    reload: reloadCatalogOptions,
  } = useInventoryFilterOptions();

  const categoryState = useMemo(
    () =>
      evaluateUrlFilter(
        params.get("category"),
        categories.map((c) => c.id),
        catalogLoading,
        catalogErrors.categories,
        normalizeCategoryId,
      ),
    [params, categories, catalogLoading, catalogErrors.categories],
  );

  const brandState = useMemo(
    () =>
      evaluateUrlFilter(
        params.get("brand"),
        brands.map((b) => b.id),
        catalogLoading,
        catalogErrors.brands,
        normalizeBrandId,
      ),
    [params, brands, catalogLoading, catalogErrors.brands],
  );

  const locationState = useMemo(
    () =>
      evaluateUrlFilter(
        params.get("locationId"),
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
        ["AGOTADO", "STOCK_BAJO", "DISPONIBLE"],
        false,
      ),
    [params],
  );

  const pendingFilterValidation =
    categoryState.pendingValidation ||
    brandState.pendingValidation ||
    locationState.pendingValidation;

  const blockedFilterKeys = useMemo(() => {
    const blocked: string[] = [];
    if (categoryState.blockedByError) blocked.push("category");
    if (brandState.blockedByError) blocked.push("brand");
    if (locationState.blockedByError) blocked.push("locationId");
    return blocked;
  }, [
    categoryState.blockedByError,
    brandState.blockedByError,
    locationState.blockedByError,
  ]);

  const hasBlockedCatalogFilter =
    !pendingFilterValidation && blockedFilterKeys.length > 0;

  const filters: DashboardFiltersQuery = useMemo(
    () => ({
      search: urlSearch,
      category: categoryState.displayValue,
      brand: brandState.displayValue,
      locationId: locationState.displayValue,
      status: statusState.displayValue,
    }),
    [
      urlSearch,
      categoryState.displayValue,
      brandState.displayValue,
      locationState.displayValue,
      statusState.displayValue,
    ],
  );

  const effectiveFilters: DashboardFiltersQuery = useMemo(
    () => ({
      search: urlSearch,
      category: categoryState.effectiveValue,
      brand: brandState.effectiveValue,
      locationId: locationState.effectiveValue,
      status: statusState.effectiveValue,
    }),
    [
      urlSearch,
      categoryState.effectiveValue,
      brandState.effectiveValue,
      locationState.effectiveValue,
      statusState.effectiveValue,
    ],
  );

  useEffect(() => {
    if (catalogLoading) return;
    const cleaned = pruneEvaluatedFilterParams(params, {
      category: categoryState,
      brand: brandState,
      locationId: locationState,
      status: statusState,
    });
    if (cleaned) setParams(cleaned, { replace: true });
  }, [
    catalogLoading,
    params,
    categoryState,
    brandState,
    locationState,
    statusState,
    setParams,
  ]);

  const hasAlertFilters = Boolean(
    effectiveFilters.search?.trim() ||
    [effectiveFilters.category, effectiveFilters.brand, effectiveFilters.locationId, effectiveFilters.status].some(
      (value) => value && value !== "all",
    ),
  );

  const {
    kpis,
    generatedAt,
    alerts,
    distribution,
    stockItems,
    aggregateLoading,
    detailLoading,
    loading,
    refreshing,
    sections,
    refetch,
  } = useInventoryDashboard(
    effectiveFilters,
    !pendingFilterValidation && !hasBlockedCatalogFilter,
  );

  const [selectedItem, setSelectedItem] = useState<StockItem | null>(null);

  const isRevisionMode =
    import.meta.env.DEV && params.get("modoRevision") === "1";

  const handleFilterChange = (key: keyof DashboardFiltersQuery, val: string | null) => {
    setParams((prev) => {
      const nextParams = new URLSearchParams(prev);
      if (val && val !== "all") nextParams.set(key, val);
      else nextParams.delete(key);
      return nextParams;
    });
  };

  const handleClearBlockedFilters = () => {
    setParams((prev) => {
      const nextParams = new URLSearchParams(prev);
      for (const key of blockedFilterKeys) {
        nextParams.delete(key);
      }
      return nextParams;
    });
  };

  const handleResetFilters = () => {
    if (debounceTimerRef.current !== null) {
      window.clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
    }
    prevUrlSearchRef.current = "";
    setSearchText("");
    setParams(new URLSearchParams());
  };

  const categoryOptions = withPendingSelectOption(
    [
      { value: "all", label: "Todas las categorías" },
      ...categories.map((c) => ({ value: c.id, label: c.name })),
    ],
    filters.category,
  );

  const brandOptions = withPendingSelectOption(
    [
      { value: "all", label: "Todas las marcas" },
      ...brands.map((b) => ({ value: b.id, label: b.name })),
    ],
    filters.brand,
  );

  const locationOptions = withPendingSelectOption(
    [
      { value: "all", label: "Todas las ubicaciones" },
      ...locations.map((l) => ({ value: l.id, label: l.name })),
    ],
    filters.locationId,
  );

  const columns: TableColumn<StockItem>[] = [
    {
      key: "sku",
      header: "SKU",
      width: 150,
      render: (row) => (
        <Text size="sm" fw={600}>
          {row.sku}
        </Text>
      ),
    },
    {
      key: "productName",
      header: "Producto",
      width: 220,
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
      width: 190,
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
      width: 90,
      align: "right",
      render: (row) => <Text size="sm">{row.reserved}</Text>,
    },
    {
      key: "blocked",
      header: "Bloqueado",
      width: 90,
      align: "right",
      render: (row) => <Text size="sm">{row.blocked}</Text>,
    },
    {
      key: "available",
      header: "Disponible",
      width: 100,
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
      width: 80,
      align: "right",
      render: (row) => (
        <ActionIcon
          variant="subtle"
          size={32}
          aria-label="Ver detalle"
          title={`Ver detalle de ${row.sku} en ${row.locationName}`}
          onClick={() => setSelectedItem(row)}
        >
          <IconEye size={16} />
        </ActionIcon>
      ),
    },
  ];

  const tableState = hasBlockedCatalogFilter
    ? {
      status: "error" as const,
      message: "No se consultó inventario mientras un filtro activo dependa de un catálogo con error.",
      action: (
        <Group gap="xs">
          <Button size="xs" variant="outline" onClick={reloadCatalogOptions}>
            Reintentar filtros
          </Button>
          <Button size="xs" variant="subtle" onClick={handleClearBlockedFilters}>
            Retirar filtros pendientes
          </Button>
        </Group>
      ),
    }
    : detailLoading
      ? { status: "loading" as const }
      : sections.stockItems.error
        ? {
          status: "error" as const,
          message: sections.stockItems.error,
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
      <InventoryPageHeader view="dashboard" />

      <Stack gap="xl" aria-busy={(!hasBlockedCatalogFilter && loading) || refreshing} data-skeleton-variant={!hasBlockedCatalogFilter && aggregateLoading ? "inventory-dashboard" : undefined}>
        <Group justify="space-between" gap="xs">
          <Text size="sm" c="var(--po-secondary)" lh="20px" fw={600} truncate>
            Panel de solo lectura
          </Text>
          {refreshing && (
            <Text size="sm" lh="20px" role="status" truncate>
              Actualizando datos de inventario…
            </Text>
          )}
          <DashboardPersonalization value={preferences} onChange={next => {
            setPreferences(next);
            writePreferences(next);
          }} />
        </Group>

        {isRevisionMode && <DevScenarioSelector />}


        {(catalogErrors.categories ||
          catalogErrors.brands ||
          catalogErrors.locations) && (
            <FeedbackAlert
              semantic="warning"
              title="No se pudieron cargar algunas opciones de filtro"
              actions={
                <Group gap="xs">
                  <Button
                    size="xs"
                    variant="outline"
                    onClick={reloadCatalogOptions}
                  >
                    Reintentar filtros
                  </Button>
                  {hasBlockedCatalogFilter && (
                    <Button
                      size="xs"
                      variant="subtle"
                      onClick={handleClearBlockedFilters}
                    >
                      Retirar filtros pendientes
                    </Button>
                  )}
                </Group>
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
                {hasBlockedCatalogFilter
                  ? "Las consultas con filtros pendientes quedaron en pausa hasta validar o retirar esos criterios."
                  : "Los filtros que sí cargaron siguen operativos."}
              </Text>
            </FeedbackAlert>
          )}

        {/* Zona 2: Alertas activas */}
        <div>
          <Title order={2} size="h3" mb="sm">
            Alertas operativas de inventario
          </Title>
          <DashboardAlerts
            alerts={hasBlockedCatalogFilter ? [] : alerts}
            filtered={hasAlertFilters}
            loading={!hasBlockedCatalogFilter && detailLoading}
            error={
              hasBlockedCatalogFilter
                ? "Las alertas quedan en pausa mientras un filtro activo dependa de un catálogo sin validar."
                : sections.alerts.error
            }
            blockedReason={hasBlockedCatalogFilter ? null : sections.alerts.blockedReason}
            onRetry={hasBlockedCatalogFilter ? reloadCatalogOptions : refetch}
          />
        </div>

        {/* Zona 3: 12 KPIs normativos */}
        <div>
          <Group justify="space-between" align="baseline" mb="sm">
            <Title order={2} size="h3">
              {mode === "api" ? "Indicadores globales de inventario" : "Resumen de indicadores clave"}
            </Title>
            {generatedAt && (
              <Text size="xs" c="dimmed">
                Fecha/hora de generación: {generatedAt}
              </Text>
            )}
          </Group>
          <Text size="sm" mb="sm">
            La búsqueda por SKU y los filtros de categoría, marca y ubicación
            se aplican a las alertas y a la tabla. El estado filtra los saldos y
            las alertas de stock.{" "}
            {mode === "api"
              ? "Los indicadores y la distribución solo admiten el filtro de ubicación."
              : "Los indicadores y la distribución admiten categoría, marca y ubicación."}
          </Text>
          <DashboardKpiGrid
            preferences={preferences}
            kpis={hasBlockedCatalogFilter ? null : kpis}
            loading={!hasBlockedCatalogFilter && aggregateLoading}
            error={
              hasBlockedCatalogFilter
                ? "Los indicadores quedan en pausa mientras un filtro activo dependa de un catálogo sin validar."
                : sections.kpis.error
            }
            blockedReason={hasBlockedCatalogFilter ? null : sections.kpis.blockedReason}
            onRetry={hasBlockedCatalogFilter ? reloadCatalogOptions : refetch}
          />
        </div>

        {/* Zona 4: Distribución por ubicación */}
        <LocationDistributionTable
          filtered={filters.locationId !== "all" || (mode !== "api" && (filters.category !== "all" || filters.brand !== "all"))}
          distribution={hasBlockedCatalogFilter ? [] : distribution}
          loading={!hasBlockedCatalogFilter && aggregateLoading}
          error={
            hasBlockedCatalogFilter
              ? "La distribución por ubicación queda en pausa hasta validar o retirar los filtros pendientes."
              : sections.distribution.error
          }
          blockedReason={hasBlockedCatalogFilter ? null : sections.distribution.blockedReason}
          onRetry={hasBlockedCatalogFilter ? reloadCatalogOptions : refetch}
        />

        {/* Zona 5: Tabla analítica de inventario */}
        <DashboardStockPanel
          filters={(
            <>
              <TextInput
                placeholder="Buscar SKU o producto..."
                leftSection={<IconSearch size={16} />}
                value={searchText}
                onChange={(e) => handleSearchChange(e.currentTarget.value)}
                style={{ flex: 1, minWidth: 220 }}
                aria-label="Buscar en inventario"
              />
              <Select
                placeholder="Categoría"
                value={filters.category ?? "all"}
                data={categoryOptions}
                disabled={catalogLoading}
                onChange={(val) => handleFilterChange("category", val)}
                style={{ minWidth: 160 }}
                aria-label="Filtrar por categoría"
              />
              <Select
                placeholder="Marca"
                value={filters.brand ?? "all"}
                data={brandOptions}
                disabled={catalogLoading}
                onChange={(val) => handleFilterChange("brand", val)}
                style={{ minWidth: 160 }}
                aria-label="Filtrar por marca"
              />
              <Select
                placeholder="Ubicación"
                value={filters.locationId ?? "all"}
                data={locationOptions}
                disabled={catalogLoading}
                onChange={(val) => handleFilterChange("locationId", val)}
                style={{ minWidth: 180 }}
                aria-label="Filtrar por ubicación"
              />
              <Select
                placeholder="Estado"
                value={filters.status ?? "all"}
                data={[
                  { value: "all", label: "Todos los estados" },
                  { value: "DISPONIBLE", label: "Disponible" },
                  { value: "STOCK_BAJO", label: "Stock bajo" },
                  { value: "AGOTADO", label: "Agotado" },
                ]}
                onChange={(val) => handleFilterChange("status", val)}
                style={{ minWidth: 150 }}
                aria-label="Filtrar por estado"
              />
              <Button
                variant="subtle"
                color="gray"
                leftSection={<IconX size={16} />}
                onClick={handleResetFilters}
              >
                Limpiar
              </Button>
            </>
          )}
        >
          {sections.stockItems.blockedReason ? (
            <FeedbackAlert
              semantic="warning"
              title="Existencias por SKU no verificables con el contrato vigente"
            >
              {sections.stockItems.blockedReason}
            </FeedbackAlert>
          ) : (
            <EntityTable
              caption="Existencias detalladas filtrables en almacenes y tiendas"
              columns={columns}
              rows={hasBlockedCatalogFilter ? [] : stockItems}
              rowKey={(row) => `${row.sku}:${row.locationId}`}
              state={tableState}
              empty={{
                title: "No se encontraron saldos de stock",
                description: hasAlertFilters ? "No se encontraron SKUs para los criterios seleccionados." : "Todavía no hay saldos registrados en inventario.",
                action: hasAlertFilters && (
                  <Button variant="outline" size="xs" onClick={handleResetFilters}>
                    Limpiar filtros
                  </Button>
                ),
              }}
            />
          )}
        </DashboardStockPanel>
      </Stack>

      <StockDetailDrawer
        item={selectedItem}
        opened={Boolean(selectedItem)}
        onClose={() => setSelectedItem(null)}
      />
    </>
  );
}
