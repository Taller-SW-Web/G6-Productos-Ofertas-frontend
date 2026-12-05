import { useContext, useMemo } from "react";
import { DataModeContext } from "../../../app/config/DataModeContext";
import { Link, useSearchParams } from "react-router-dom";
import { Button, Group, Select, Stack, Text, Title } from "@mantine/core";
import { IconBox, IconX } from "@tabler/icons-react";
import { FeedbackAlert, FilterBar, PageHeader, SectionCard } from "../../../components/shared";
import { DashboardAlerts } from "../components/DashboardAlerts";
import { DashboardKpiGrid } from "../components/DashboardKpiGrid";
import { LocationDistributionTable } from "../components/LocationDistributionTable";
import { DevScenarioSelector } from "../dev/DevScenarioSelector";
import { useInventoryDashboard } from "../hooks/useInventoryDashboard";
import { useInventoryFilterOptions } from "../hooks/useInventoryFilterOptions";
import type { DashboardFiltersQuery } from "../services/inventoryTypes";

export function InventoryDashboardPage() {
  const mode = useContext(DataModeContext);
  const [params, setParams] = useSearchParams();

  const filters: DashboardFiltersQuery = useMemo(
    () => ({
      search: params.get("search") ?? "",
      category: params.get("category") ?? "all",
      brand: params.get("brand") ?? "all",
      locationId: params.get("locationId") ?? "all",
      status: params.get("status") ?? "all",
    }),
    [params],
  );

  const {
    kpis,
    generatedAt,
    alerts,
    distribution,
    loading,
    sections,
    refetch,
  } = useInventoryDashboard(filters);

  const {
    categories,
    brands,
    locations,
    loading: catalogLoading,
    errors: catalogErrors,
    reload: reloadCatalogOptions,
  } = useInventoryFilterOptions();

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

  const handleResetFilters = () => {
    setParams(new URLSearchParams());
  };

  const categoryOptions = [
    { value: "all", label: "Todas las categorías" },
    ...categories.map((c) => ({ value: c.id, label: c.name })),
  ];

  const brandOptions = [
    { value: "all", label: "Todas las marcas" },
    ...brands.map((b) => ({ value: b.id, label: b.name })),
  ];

  const locationOptions = [
    { value: "all", label: "Todas las ubicaciones" },
    ...locations.map((l) => ({ value: l.id, label: l.name })),
  ];

  const stockControlHref = useMemo(() => {
    const query = params.toString();
    return query ? `/inventario?${query}` : "/inventario";
  }, [params]);

  return (
    <>
      <PageHeader
        title="Dashboard analítico y alertas de stock"
        description="Monitorea indicadores globales, alertas operativas y distribución por ubicación."
        breadcrumbs={[
          { label: "Inventario" },
          { label: "Dashboard analítico" },
        ]}
        actions={
          <Button
            component={Link}
            to={stockControlHref}
            variant="outline"
            leftSection={<IconBox size={16} />}
          >
            Ir a Control de stock
          </Button>
        }
      />

      <Stack gap="xl">
        <Text
          size="sm"
          style={{
            color: "var(--po-secondary)",
            fontSize: 14,
            lineHeight: "20px",
          }}
          fw={600}
        >
          Panel de solo lectura
        </Text>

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

        {/* Filtros del dashboard analítico (sin duplicar tabla por SKU) */}
        <FilterBar>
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
          <Button
            variant="subtle"
            color="gray"
            leftSection={<IconX size={16} />}
            onClick={handleResetFilters}
          >
            Limpiar
          </Button>
        </FilterBar>

        {/* Zona 2: Alertas activas */}
        <div>
          <Title order={2} size="h3" mb="sm">
            Alertas operativas de inventario
          </Title>
          <DashboardAlerts
            alerts={alerts}
            loading={loading}
            error={sections.alerts.error}
            blockedReason={sections.alerts.blockedReason}
            onRetry={refetch}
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
            Resumen agregado de disponibilidad y riesgo de stock. Para consultar o ajustar saldos individuales por SKU, utiliza Control de stock.
          </Text>
          <DashboardKpiGrid
            kpis={kpis}
            loading={loading}
            error={sections.kpis.error}
            blockedReason={sections.kpis.blockedReason}
            onRetry={refetch}
          />
        </div>

        {/* Zona 4: Distribución por ubicación */}
        <LocationDistributionTable
          distribution={distribution}
          loading={loading}
          error={sections.distribution.error}
          blockedReason={sections.distribution.blockedReason}
          onRetry={refetch}
        />

        <SectionCard
          title="Consulta detallada de existencias por SKU"
          description="El listado completo por SKU, filtros por ubicación/estado y detalle operativo de reservas y bloqueos se gestionan en Control de stock para evitar vistas duplicadas."
        >
          <Group justify="space-between" align="center" wrap="wrap" gap="sm">
            <Text size="sm" c="dimmed">
              Abre Control de stock para filtrar por SKU, ubicación o estado y ver el detalle completo de cada saldo.
            </Text>
            <Button
              component={Link}
              to={stockControlHref}
              leftSection={<IconBox size={16} />}
            >
              Ir a Control de stock
            </Button>
          </Group>
        </SectionCard>
      </Stack>
    </>
  );
}
