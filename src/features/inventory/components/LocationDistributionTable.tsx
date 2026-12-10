import { Button, Group, Table, Text } from "@mantine/core";
import {
  EmptyState,
  FeedbackAlert,
  SectionCard,
  StatusBadge,
  TableSkeleton,
} from "../../../components/shared";
import type { LocationDistribution } from "../services/inventoryTypes";

interface LocationDistributionTableProps {
  distribution: LocationDistribution[];
  loading?: boolean;
  filtered?: boolean;
  error?: string | null;
  blockedReason?: string | null;
  onRetry?: () => void;
}

export function LocationDistributionTable({
  distribution,
  filtered = false,
  loading,
  error,
  blockedReason,
  onRetry,
}: LocationDistributionTableProps) {
  if (blockedReason) {
    return (
      <SectionCard title="Distribución de stock por ubicación física">
        <FeedbackAlert
          semantic="warning"
          title="Distribución no verificable para el filtro actual"
        >
          {blockedReason}
        </FeedbackAlert>
      </SectionCard>
    );
  }

  if (error) {
    return (
      <SectionCard title="Distribución de stock por ubicación física">
        <FeedbackAlert
          semantic="error"
          title="No se pudo cargar la distribución por ubicación"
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
      </SectionCard>
    );
  }

  if (loading) {
    return (
      <SectionCard title="Distribución de stock por ubicación física">
        <div data-skeleton-region="inventory-distribution">
          <TableSkeleton count={6} rows={3} minWidth={580} />
        </div>
      </SectionCard>
    );
  }

  if (distribution.length === 0) {
    return (
      <SectionCard title="Distribución de stock por ubicación física">
        <EmptyState
          title={filtered ? "Sin ubicaciones para los filtros aplicados" : "Sin datos de distribución por ubicación"}
          description={filtered ? "Ajusta o limpia los filtros de distribución." : "La consulta general no devolvió saldos por ubicación."}
        />
      </SectionCard>
    );
  }

  return (
    <SectionCard
      title="Distribución de stock por ubicación física"
      description="Consolidado de unidades físicas, reservas y disponibilidad por centro logístico."
    >
      <Text size="xs" c="dimmed" hiddenFrom="md">
        Desplaza horizontalmente para ver todos los saldos y estados por ubicación.
      </Text>
      <Table.ScrollContainer minWidth={840} type="native" role="region" aria-label="Desplazar distribución por ubicación" tabIndex={0}>
      <Table highlightOnHover>
        <colgroup>
          <col style={{ width: 240 }} />
          <col span={4} style={{ width: 95 }} />
          <col style={{ width: 220 }} />
        </colgroup>
        <Table.Thead>
          <Table.Tr>
            <Table.Th>Ubicación</Table.Th>
            <Table.Th style={{ textAlign: "right" }}>Físico</Table.Th>
            <Table.Th style={{ textAlign: "right" }}>Reservado</Table.Th>
            <Table.Th style={{ textAlign: "right" }}>Bloqueado</Table.Th>
            <Table.Th style={{ textAlign: "right" }}>Disponible</Table.Th>
            <Table.Th>SKUs por estado</Table.Th>
          </Table.Tr>
        </Table.Thead>
        <Table.Tbody>
          {distribution.map((dist) => (
            <Table.Tr key={dist.locationId}>
              <Table.Td>
                <Text size="sm" fw={600}>
                  {dist.locationName ?? "Ubicación sin nombre publicado"}
                </Text>
                <Text size="xs" c="dimmed">
                  Código: {dist.locationId}
                </Text>
              </Table.Td>
              <Table.Td style={{ textAlign: "right" }} fw={600}>
                {dist.onHandTotal}
              </Table.Td>
              <Table.Td style={{ textAlign: "right" }}>
                {dist.reservedTotal}
              </Table.Td>
              <Table.Td style={{ textAlign: "right" }}>
                {dist.blockedTotal === null ? (
                  <Text component="span" size="sm" c="dimmed" fw={600}>
                    Sin datos
                  </Text>
                ) : (
                  dist.blockedTotal
                )}
              </Table.Td>
              <Table.Td style={{ textAlign: "right" }} fw={700}>
                {dist.availableTotal}
              </Table.Td>
              <Table.Td>
                <Group gap={8}>
                  <StatusBadge semantic="success" size="sm">
                    {dist.skusAvailableCount} disp.
                  </StatusBadge>
                  {dist.skusLowStockCount > 0 && (
                    <StatusBadge semantic="warning" size="sm">
                      {dist.skusLowStockCount} bajo
                    </StatusBadge>
                  )}
                  {dist.skusOutOfStockCount > 0 && (
                    <StatusBadge semantic="error" size="sm">
                      {dist.skusOutOfStockCount} agot.
                    </StatusBadge>
                  )}
                </Group>
              </Table.Td>
            </Table.Tr>
          ))}
        </Table.Tbody>
      </Table>
      </Table.ScrollContainer>
      <Text size="xs" c="dimmed" mt="sm">
        &quot;Sin datos&quot; indica que la operación del contrato no publica ese
        valor para la ubicación; no equivale a cero.
      </Text>
    </SectionCard>
  );
}
