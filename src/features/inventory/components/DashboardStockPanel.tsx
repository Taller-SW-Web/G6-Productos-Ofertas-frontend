import type { ReactNode } from "react";
import { Box, Paper, Skeleton, Stack, Text } from "@mantine/core";
import { FilterBar, SectionCard, TableSkeleton } from "../../../components/shared";

interface DashboardStockPanelProps {
  filters: ReactNode;
  children: ReactNode;
}

export function DashboardStockPanel({ filters, children }: DashboardStockPanelProps) {
  return (
    <SectionCard
      title="Inventario analítico por SKU"
      description="Consulta saldos físicos por SKU y ubicación. Los filtros de categoría y marca usan los metadatos de Catálogo."
    >
      <Stack gap="md">
        <Box data-dashboard-stock="filters">
          <FilterBar>{filters}</FilterBar>
        </Box>
        <Box data-dashboard-stock="table">{children}</Box>
      </Stack>
    </SectionCard>
  );
}

export function DashboardStockLoading() {
  return (
    <DashboardStockPanel
      filters={(
        <>
          <Skeleton height={36} style={{ flex: 1, minWidth: 220 }} />
          {["category", "brand", "location", "status"].map((filter) => (
            <Skeleton key={filter} height={36} width={269} maw="100%" />
          ))}
          <Skeleton height={36} width={108} />
        </>
      )}
    >
      <Paper style={{ overflow: "hidden" }}>
        <Stack gap="xs">
          <Text px="md" pt="xs" size="sm">Cargando…</Text>
          <TableSkeleton count={10} minWidth={1310} />
        </Stack>
      </Paper>
    </DashboardStockPanel>
  );
}
