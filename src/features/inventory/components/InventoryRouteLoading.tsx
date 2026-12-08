import { readPreferences } from "../services/dashboardPreferences";
import { useContext } from "react";
import { Box, Group, Paper, Skeleton, Stack, Text, Title, VisuallyHidden } from "@mantine/core";
import { DataModeContext } from "../../../app/config/DataModeContext";
import { FilterBar, TableSkeleton } from "../../../components/shared";
import { DashboardAlerts } from "./DashboardAlerts";
import { DashboardKpiGrid } from "./DashboardKpiGrid";
import { DashboardStockLoading } from "./DashboardStockPanel";
import { InventoryPageHeader, type InventoryView } from "./InventoryPageHeader";
import { LocationDistributionTable } from "./LocationDistributionTable";
import { StockPaginationSkeleton } from "./StockLoading";
import { ThresholdsLoading } from "./ThresholdsLayout";
import { stockLoadingTable } from "./stockLoadingLayout";

export function InventoryRouteLoading({ view }: { view: InventoryView }) {
  const isApi = useContext(DataModeContext) === "api";
  const isStock = view === "stock";

  return (
    <div data-inventory-route-loading={view}>
      <InventoryPageHeader view={view} />
      <VisuallyHidden role="status">Cargando página de Inventario…</VisuallyHidden>
      {view === "thresholds" ? (
        <ThresholdsLoading />
      ) : view === "dashboard" ? (
        <Stack gap="xl" aria-busy="true">
          <Group justify="space-between" gap="xs">
            <Text size="sm" c="var(--po-secondary)" lh="20px" fw={600} truncate>Panel de solo lectura</Text>
            <Skeleton height={40} width={142} radius="sm" aria-hidden="true" />
          </Group>
          <div>
            <Title order={2} size="h3" mb="sm">Alertas operativas de inventario</Title>
            <DashboardAlerts alerts={[]} filtered={false} loading />
          </div>
          <div>
            <Group justify="space-between" align="baseline" mb="sm">
              <Title order={2} size="h3">
                {isApi ? "Indicadores globales de inventario" : "Resumen de indicadores clave"}
              </Title>
            </Group>
            <Box mb="sm" h={42} aria-hidden="true">
              <Skeleton height={16} width="80%" />
            </Box>
            <DashboardKpiGrid preferences={readPreferences()} kpis={null} loading />
          </div>
          <LocationDistributionTable distribution={[]} loading />
          <DashboardStockLoading />
        </Stack>
      ) : (
        <Stack gap="lg" aria-busy="true">
          <FilterBar>
            {isStock && <Skeleton height={40} style={{ flex: "1 1 240px" }} />}
            <Skeleton height={40} width={isStock ? 200 : 240} />
            <Skeleton height={40} width={isStock ? 160 : 200} />
            {isStock && <Skeleton height={40} width={114} />}
          </FilterBar>
          <Paper style={{ overflow: "hidden" }}>
            <Stack gap="xs">
              <Text px="md" pt="xs" size="sm">Cargando…</Text>
              <TableSkeleton
                count={isStock ? 10 : 8}
                minWidth={isStock ? 1290 : 1320}
                {...(isStock ? stockLoadingTable : undefined)}
              />
            </Stack>
          </Paper>
          {isStock && isApi && <StockPaginationSkeleton />}
        </Stack>
      )}
    </div>
  );
}
