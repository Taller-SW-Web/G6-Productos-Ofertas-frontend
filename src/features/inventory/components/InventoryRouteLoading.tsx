import { destinations, getSupportedFavoriteRoutes, readPreferences } from "../services/dashboardPreferences";
import { useContext } from "react";
import { Box, Button, Group, Paper, Skeleton, Stack, Text, Title, VisuallyHidden } from "@mantine/core";
import { AdminApiContext } from "../../../app/config/AdminApiContext";
import { DataModeContext } from "../../../app/config/DataModeContext";
import { useAuthSession } from "../../../app/config/useAuthSession";
import { canAdminister } from "../../auth/authorization";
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
  const mode = useContext(DataModeContext);
  const isApi = mode === "api";
  const adminApiEnabled = useContext(AdminApiContext);
  const { session, view: sessionView } = useAuthSession();
  const isStock = view === "stock";
  const preferences = readPreferences();
  const sessionAuthorized = mode === "mock" || !session || canAdminister(sessionView.user);
  const favoriteRoutes = getSupportedFavoriteRoutes(mode, adminApiEnabled, sessionAuthorized).filter(
    (path) => preferences.favorites.includes(path),
  );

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
            <Group gap="xs" aria-hidden="true">
              {favoriteRoutes.map((path) => (
                <Skeleton key={path} visible width="auto" radius="sm">
                  <Button component="span" size="compact-sm" variant="subtle" tabIndex={-1}>
                    {destinations[path]}
                  </Button>
                </Skeleton>
              ))}
              <Skeleton visible width="auto" radius="sm">
                <Button component="span" size="compact-sm" variant="outline" tabIndex={-1}>
                  Personalizar panel
                </Button>
              </Skeleton>
            </Group>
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
            <DashboardKpiGrid preferences={preferences} kpis={null} loading />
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
