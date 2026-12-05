import { Box, Button, Group, Paper, Skeleton, Stack } from "@mantine/core";
import { IconArrowRight } from "@tabler/icons-react";
import { Link } from "react-router-dom";
import { FeedbackAlert } from "../../../components/shared";
import type { InventoryAlert } from "../services/inventoryTypes";

interface DashboardAlertsProps {
  alerts: InventoryAlert[];
  loading?: boolean;
  error?: string | null;
  blockedReason?: string | null;
  onRetry?: () => void;
}

export function DashboardAlerts(props: DashboardAlertsProps) {
  return (
    <Box
      role="region"
      aria-label="Listado de alertas operativas"
      aria-busy={props.loading}
      tabIndex={0}
      style={{ height: "clamp(10rem, 24vh, 14rem)", overflowY: "auto", scrollbarGutter: "stable" }}
    >
      <DashboardAlertContents {...props} />
    </Box>
  );
}

function DashboardAlertContents({
  alerts,
  loading,
  error,
  blockedReason,
  onRetry,
}: DashboardAlertsProps) {
  if (blockedReason) {
    return (
      <FeedbackAlert
        semantic="warning"
        title="Alertas no verificables con el contrato vigente"
      >
        {blockedReason}
      </FeedbackAlert>
    );
  }

  if (error) {
    return (
      <FeedbackAlert
        semantic="error"
        title="No se pudieron cargar las alertas"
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

  if (loading) {
    return (
      <Paper withBorder p="md" h="100%" data-skeleton-region="inventory-alerts" aria-hidden="true">
        <Stack gap="md" h="100%">
          <Group wrap="nowrap">
            <Skeleton height={24} circle />
            <Skeleton height={16} width="40%" />
          </Group>
          <Skeleton style={{ flex: 1 }} />
        </Stack>
      </Paper>
    );
  }

  if (alerts.length === 0) {
    return (
      <FeedbackAlert semantic="success" title="Sin alertas operativas activas">
        No se registran faltantes, roturas críticas ni traslados con discrepancia en el inventario actual.
      </FeedbackAlert>
    );
  }

  return (
    <Stack gap="sm">
      {alerts.map((alt) => (
        <FeedbackAlert
          key={alt.id}
          semantic={alt.severity}
          title={alt.title}
          actions={
            <Button
              component={Link}
              to={alt.targetRoute}
              size="sm"
              variant="subtle"
              rightSection={<IconArrowRight size={14} />}
            >
              {alt.actionLabel}
            </Button>
          }
        >
          {alt.message}
        </FeedbackAlert>
      ))}
    </Stack>
  );
}
