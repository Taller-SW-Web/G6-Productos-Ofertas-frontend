import { useEffect, useId, useRef, useState, type Ref } from "react";
import { Box, Button, Group, Modal, Paper, Skeleton, Stack, Text } from "@mantine/core";
import { IconAlertCircle, IconAlertTriangle, IconArrowRight, IconChevronDown, IconInfoCircle } from "@tabler/icons-react";
import { Link } from "react-router-dom";
import { FeedbackAlert } from "../../../components/shared";
import { semanticTokens } from "../../../theme/tokens";
import type { InventoryAlert } from "../services/inventoryTypes";

interface DashboardAlertsProps {
  alerts: InventoryAlert[];
  filtered?: boolean;
  loading?: boolean;
  error?: string | null;
  blockedReason?: string | null;
  onRetry?: () => void;
}

const primaryAlertGroups = [
  { severity: "error", title: "Alertas críticas de inventario", description: "alertas críticas activas", Icon: IconAlertCircle },
  { severity: "warning", title: "Alertas de stock bajo y seguimiento", description: "alertas operativas activas", Icon: IconAlertTriangle },
] as const;

const infoAlertGroup = {
  severity: "info",
  title: "Alertas informativas de inventario",
  description: "alertas informativas activas",
  Icon: IconInfoCircle,
} as const;

const alertGroups = [...primaryAlertGroups, infoAlertGroup] as const;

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
    <GroupedAlerts alerts={alerts} listRef={listRef} />
  );
}

function AlertCard({ alert, onOpenDetail }: { alert: InventoryAlert; onOpenDetail?: () => void }) {
  return (
    <FeedbackAlert
      semantic={alert.severity}
      title={alert.title}
      actions={
        <Button
          component={Link}
          to={alert.targetRoute}
          onClick={onOpenDetail}
          size="sm"
          variant="subtle"
          rightSection={<IconArrowRight size={14} />}
        >
          {alert.actionLabel}
        </Button>
      }
    >
      {alert.message}
    </FeedbackAlert>
  );
}

function GroupedAlerts({ alerts, listRef }: { alerts: InventoryAlert[]; listRef: Ref<HTMLDivElement> }) {
  const [openSeverity, setOpenSeverity] = useState<InventoryAlert["severity"] | null>(null);
  const groups = alertGroups.map((group) => ({
    ...group,
    alerts: alerts.filter((alert) => alert.severity === group.severity),
  }));
  const primaryGroups = groups.filter((group) => group.severity !== "info");
  const infoGroup = groups.find((group) => group.severity === "info");
  const active = groups.find(
    (group) =>
      group.severity === openSeverity &&
      (group.severity === "info" ? group.alerts.length > 0 : group.alerts.length > 1),
  );
  const close = () => setOpenSeverity(null);

  return (
    <>
      <Stack gap="sm" ref={listRef}>
        {primaryGroups.map(({ severity, title, description, Icon, alerts: items }) => {
          const [first] = items;
          if (!first) return null;
          if (items.length === 1) return <AlertCard key={severity} alert={first} />;
          const colors = semanticTokens[severity];

          return (
            <Paper
              key={severity}
              data-alert-summary={severity}
              p="sm"
              style={{ background: colors.background, borderColor: colors.border }}
            >
              <Group justify="space-between" gap="sm">
                <Group gap="xs" wrap="nowrap">
                  <Icon size={20} aria-hidden="true" color={colors.text} />
                  <Text size="sm" fw={600}>{items.length} {description}</Text>
                </Group>
                <Button
                  size="xs"
                  variant="outline"
                  aria-haspopup="dialog"
                  aria-label={`Ver más (${items.length}) · ${title}`}
                  onClick={() => setOpenSeverity(severity)}
                >
                  Ver más ({items.length})
                </Button>
              </Group>
            </Paper>
          );
        })}
        {infoGroup && infoGroup.alerts.length > 0 && (
          <Group
            justify="space-between"
            gap="xs"
            px="xs"
            py={4}
            role="status"
            aria-label="Avisos informativos secundarios"
          >
            <Group gap="xs" wrap="nowrap">
              <IconInfoCircle size={16} aria-hidden="true" color={semanticTokens.info.text} />
              <Text size="xs" c="dimmed">
                {infoGroup.alerts.length} {infoGroup.alerts.length === 1 ? "aviso informativo adicional" : "avisos informativos adicionales"}
              </Text>
            </Group>
            <Button
              size="xs"
              variant="subtle"
              aria-haspopup="dialog"
              aria-label={`Ver detalle informativo (${infoGroup.alerts.length})`}
              onClick={() => setOpenSeverity("info")}
            >
              Ver detalle ({infoGroup.alerts.length})
            </Button>
          </Group>
        )}
      </Stack>
      <Modal opened={Boolean(active)} onClose={close} title={active?.title} size="lg" closeButtonProps={{ "aria-label": "Cerrar alertas" }}>
        <Stack gap="sm">
          {active?.alerts.map((alert) => (
            <AlertCard key={alert.id} alert={alert} onOpenDetail={close} />
          ))}
        </Stack>
      </Modal>
    </>
  );
}
