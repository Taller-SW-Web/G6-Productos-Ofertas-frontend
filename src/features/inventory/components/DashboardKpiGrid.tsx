import { kpiGroups, defaultPreferences, type DashboardPreferences, type KpiGroup } from "../services/dashboardPreferences";
import { Button, SimpleGrid, Stack, Text } from "@mantine/core";
import { FeedbackAlert, MetricCard, MetricsSkeleton } from "../../../components/shared";
import type { InventoryKpiSummary } from "../services/inventoryTypes";

const cards: Record<KpiGroup, { metric: Exclude<keyof InventoryKpiSummary, "generatedAt">; label: string; description: string }[]> = {
  saldos: [
    { metric: "availableUnits", label: "Unidades disponibles", description: "Aptas para venta comercial en todos los canales" },
    { metric: "blockedUnits", label: "Unidades bloqueadas", description: "En cuarentena física por incidencia o reclamo" },
    { metric: "totalPhysicalUnits", label: "Unidades físicas totales", description: "Suma física contabilizada en todas las ubicaciones" },
  ],
  sku: [
    { metric: "totalVendibleSkus", label: "Total SKUs vendibles", description: "Artículos activos con catálogo y SKU asignado" },
    { metric: "skusAvailable", label: "SKUs Disponibles", description: "Con saldo mayor a su umbral de stock bajo" },
    { metric: "skusLowStock", label: "SKUs con Stock bajo", description: "Saldo disponible menor o igual a umbral resuelto" },
  ],
  reservas: [
    { metric: "skusOutOfStock", label: "SKUs Agotados", description: "Sin unidades disponibles para venta" },
    { metric: "reservedUnits", label: "Unidades reservadas", description: "Comprometidas activamente por pedidos pendientes" },
    { metric: "totalPendingTransfers", label: "Traslados pendientes totales", description: "Movimientos entre almacenes sin recepción final" },
  ],
  traslados: [
    { metric: "transfersInTransit", label: "Traslados en tránsito", description: "En despacho interprovincial o ruta logística" },
    { metric: "transfersPartiallyReceived", label: "Traslados recibidos parcialmente", description: "Con entregas pendientes de completar en destino" },
    { metric: "transfersWithDiscrepancy", label: "Traslados con discrepancia", description: "Cerrados con unidades faltantes o mermas" },
  ],
};

interface DashboardKpiGridProps {
  preferences?: DashboardPreferences;
  kpis: InventoryKpiSummary | null;
  loading: boolean;
  error?: string | null;
  blockedReason?: string | null;
  onRetry?: () => void;
}

// Un KPI ausente (null) se muestra como "Sin datos"; un cero real se muestra
// como "0" (hallazgo TAC-08). No se sustituye un dato ausente por cero.
function KpiValue({ value }: { value: number | null }) {
  if (value === null) {
    return (
      <Text component="span" size="sm" c="dimmed" fw={600}>
        Sin datos
      </Text>
    );
  }
  return <>{value}</>;
}

export function DashboardKpiGrid({
  preferences = defaultPreferences,
  kpis,
  loading,
  error,
  blockedReason,
  onRetry,
}: DashboardKpiGridProps) {
  if (blockedReason) {
    return (
      <FeedbackAlert
        semantic="warning"
        title="Indicadores no verificables para el filtro actual"
        actions={
          onRetry && (
            <Button size="xs" variant="outline" onClick={onRetry}>
              Reintentar
            </Button>
          )
        }
      >
        {blockedReason}
      </FeedbackAlert>
    );
  }

  if (error) {
    return (
      <FeedbackAlert
        semantic="error"
        title="No se pudieron cargar los indicadores"
        actions={
          onRetry && (
            <Button size="xs" variant="outline" onClick={onRetry}>
              Reintentar
            </Button>
          )
        }
      >
        {error}
      </FeedbackAlert>
    );
  }

  const groups = [preferences.first, ...kpiGroups.filter(group => group !== preferences.first)]
    .filter(group => !preferences.hidden.includes(group));
  if (!groups.length) return <Text size="sm">Todos los indicadores están ocultos. Puedes mostrarlos en Personalizar panel.</Text>;
  const visibleCards = groups.flatMap(group => cards[group]);
  if (loading) {
    return (
      <MetricsSkeleton count={visibleCards.length} region="inventory-kpis" />
    );
  }
  if (!kpis) return null;

  return (
    <Stack gap="sm">
      <SimpleGrid cols={{ base: 1, sm: 2, md: 3 }} spacing="lg" aria-label="Indicadores de inventario">
        {visibleCards.map(({ metric, label, description }) => (
          <MetricCard key={metric} label={label} value={<KpiValue value={kpis[metric]} />} description={description} />
        ))}
      </SimpleGrid>

      {/* Los estados por SKU no son mutuamente excluyentes: un mismo SKU puede
          figurar a la vez como disponible, con stock bajo o agotado si tiene
          ubicaciones en estados distintos. Por eso la suma de estos conteos
          puede superar el total de SKU únicos. */}
      <Text size="xs" c="dimmed">
        Los estados por SKU no son excluyentes: un mismo SKU puede contarse como
        disponible, con stock bajo o agotado en ubicaciones distintas a la vez,
        por lo que la suma de estas tarjetas puede superar el total de SKU únicos.
        &quot;Sin datos&quot; indica que la operación del contrato no publica esa
        métrica o que no existe dato verificable para la selección; nunca se
        sustituye por cero.
      </Text>
    </Stack>
  );
}
