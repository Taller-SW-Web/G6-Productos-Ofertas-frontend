import { InventoryPageHeader } from "../components/InventoryPageHeader";
import { useContext, useMemo } from "react";
import { DataModeContext } from "../../../app/config/DataModeContext";
import { useSearchParams } from "react-router-dom";
import {
  Group,
  Stack,
  Text,
  Title,
} from "@mantine/core";
import { DashboardAlerts } from "../components/DashboardAlerts";
import { DashboardKpiGrid } from "../components/DashboardKpiGrid";
import { LocationDistributionTable } from "../components/LocationDistributionTable";
import { DevScenarioSelector } from "../dev/DevScenarioSelector";
import { useInventoryDashboard } from "../hooks/useInventoryDashboard";
import type { DashboardFiltersQuery } from "../services/inventoryTypes";

export function InventoryDashboardPage() {
  const mode = useContext(DataModeContext);
  const [params] = useSearchParams();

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
  const hasAlertFilters = Boolean(
    filters.search?.trim() ||
    [filters.category, filters.brand, filters.locationId, filters.status].some(
      (value) => value && value !== "all",
    ),
  );

  const {
    kpis,
    generatedAt,
    alerts,
    distribution,
    aggregateLoading,
    detailLoading,
    loading,
    refreshing,
    sections,
    refetch,
  } = useInventoryDashboard(filters);

  const isRevisionMode =
    import.meta.env.DEV && params.get("modoRevision") === "1";

  return (
    <>
      <InventoryPageHeader view="dashboard" />

      <Stack gap="xl" aria-busy={loading || refreshing} data-skeleton-variant={aggregateLoading ? "inventory-dashboard" : undefined}>
        <Group justify="space-between" wrap="nowrap" gap="xs">
          <Text size="sm" c="var(--po-secondary)" lh="20px" fw={600} truncate>
            Panel de solo lectura
          </Text>
          {refreshing && (
            <Text size="sm" lh="20px" role="status" truncate>
              Actualizando datos de inventario…
            </Text>
          )}
        </Group>

        {isRevisionMode && <DevScenarioSelector />}

        {/* Zona 2: Alertas activas */}
        <div>
          <Title order={2} size="h3" mb="sm">
            Alertas operativas de inventario
          </Title>
          <DashboardAlerts
            alerts={alerts}
            filtered={hasAlertFilters}
            loading={detailLoading}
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
            {mode === "api"
              ? "Los indicadores globales y la distribución muestran el consolidado de inventario; consulta Control de stock para el detalle filtrable por SKU."
              : "Los indicadores y la distribución resumen el inventario por ubicación; consulta Control de stock para el detalle filtrable por SKU."}
          </Text>
          <DashboardKpiGrid
            kpis={kpis}
            loading={aggregateLoading}
            error={sections.kpis.error}
            blockedReason={sections.kpis.blockedReason}
            onRetry={refetch}
          />
        </div>

        {/* Zona 4: Distribución por ubicación */}
        <LocationDistributionTable
          distribution={distribution}
          loading={aggregateLoading}
          error={sections.distribution.error}
          blockedReason={sections.distribution.blockedReason}
          onRetry={refetch}
        />
      </Stack>
    </>
  );
}
