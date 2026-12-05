import { useEffect, useId, useRef, useState, type Ref } from "react";
import { Box, Button, Group, Paper, Skeleton, Stack, Text } from "@mantine/core";
import { IconArrowRight, IconChevronDown } from "@tabler/icons-react";
import { Link } from "react-router-dom";
import { FeedbackAlert } from "../../../components/shared";
import type { InventoryAlert } from "../services/inventoryTypes";

interface DashboardAlertsProps {
  alerts: InventoryAlert[];
  filtered: boolean;
  loading?: boolean;
  error?: string | null;
  blockedReason?: string | null;
  onRetry?: () => void;
}

export function DashboardAlerts(props: DashboardAlertsProps) {
  const listRef = useRef<HTMLDivElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const hintId = useId();
  const [overflows, setOverflows] = useState(false);
  const hasResult = !props.loading && !props.error && !props.blockedReason;
  const hasAlerts = hasResult && props.alerts.length > 0;
  const showHint = hasAlerts && overflows;

  useEffect(() => {
    const scroll = scrollRef.current;
    const list = listRef.current;
    if (!hasAlerts || !scroll || !list) return;
    const observer = new ResizeObserver(() => {
      setOverflows(scroll.scrollHeight > scroll.clientHeight + 1);
    });
    observer.observe(scroll);
    observer.observe(list);
    return () => observer.disconnect();
  }, [hasAlerts]);

  return (
    <Stack h="clamp(10rem, 24vh, 14rem)" gap={4}>
      <Group justify="space-between" wrap="nowrap" mih={20} gap="xs">
        <Text size="xs" fw={600} role="status" aria-atomic="true">
          {props.loading && "Consultando alertas…"}
          {hasResult && `${props.alerts.length} ${props.alerts.length === 1 ? "alerta" : "alertas"}`}
        </Text>
        {showHint && (
          <Group id={hintId} gap={4} wrap="nowrap">
            <IconChevronDown size={14} aria-hidden="true" />
            <Text size="xs">Desplázate para ver más</Text>
          </Group>
        )}
      </Group>
      <Box
        ref={scrollRef}
        role="region"
        aria-label="Listado de alertas operativas"
        aria-describedby={showHint ? hintId : undefined}
        aria-busy={props.loading}
        tabIndex={0}
        style={{ flex: 1, minHeight: 0, overflowY: "auto", scrollbarGutter: "stable" }}
      >
        <DashboardAlertContents {...props} listRef={listRef} />
      </Box>
    </Stack>
  );
}

function DashboardAlertContents({
  alerts,
  filtered,
  loading,
  error,
  blockedReason,
  onRetry,
  listRef,
}: DashboardAlertsProps & { listRef: Ref<HTMLDivElement> }) {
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
    if (filtered) {
      return (
        <FeedbackAlert semantic="info" title="Sin alertas para los filtros aplicados">
          Ajusta o limpia los filtros para consultar otras alertas operativas.
        </FeedbackAlert>
      );
    }
    return (
      <FeedbackAlert semantic="success" title="Sin alertas operativas activas">
        La consulta general de inventario no devolvió alertas operativas.
      </FeedbackAlert>
    );
  }

  return (
    <Stack gap="sm" ref={listRef}>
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
