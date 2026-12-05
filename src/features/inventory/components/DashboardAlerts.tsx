import { useState } from "react";
import { Button, Group, Modal, Skeleton, Stack, Text } from "@mantine/core";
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

export function DashboardAlerts({
  alerts,
  loading,
  error,
  blockedReason,
  onRetry,
}: DashboardAlertsProps) {
  const [activeGroup, setActiveGroup] = useState<{
    title: string;
    items: InventoryAlert[];
  } | null>(null);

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
      <Stack gap="sm">
        <Skeleton height={64} radius="sm" />
        <Skeleton height={64} radius="sm" />
      </Stack>
    );
  }

  if (alerts.length === 0) {
    return (
      <FeedbackAlert semantic="success" title="Sin alertas operativas activas">
        No se registran faltantes, roturas críticas ni traslados con discrepancia en el inventario actual.
      </FeedbackAlert>
    );
  }

  const criticalAlerts = alerts.filter((alt) => alt.severity === "error");
  const warningAlerts = alerts.filter((alt) => alt.severity !== "error");

  const summaryGroups = [
    ...(criticalAlerts.length > 0
      ? [
          {
            key: "error" as const,
            semantic: "error" as const,
            groupTitle: "Alertas críticas de stock",
            items: criticalAlerts,
          },
        ]
      : []),
    ...(warningAlerts.length > 0
      ? [
          {
            key: "warning" as const,
            semantic: "warning" as const,
            groupTitle: "Alertas de stock bajo y seguimiento",
            items: warningAlerts,
          },
        ]
      : []),
  ];

  return (
    <>
      <Stack gap="sm">
        {summaryGroups.map((group) => {
          const single = group.items.length === 1 ? group.items[0]! : null;
          if (single) {
            return (
              <FeedbackAlert
                key={single.id}
                semantic={single.severity}
                title={single.title}
                actions={
                  <Button
                    component={Link}
                    to={single.targetRoute}
                    size="sm"
                    variant="subtle"
                    rightSection={<IconArrowRight size={14} />}
                  >
                    {single.actionLabel}
                  </Button>
                }
              >
                {single.message}
              </FeedbackAlert>
            );
          }

          const first = group.items[0]!;
          return (
            <FeedbackAlert
              key={group.key}
              semantic={group.semantic}
              title={`${group.items.length} ${group.semantic === "error" ? "alertas críticas activas" : "alertas operativas activas"}`}
              actions={
                <Group gap="xs">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() =>
                      setActiveGroup({
                        title: group.groupTitle,
                        items: group.items,
                      })
                    }
                  >
                    Ver más ({group.items.length})
                  </Button>
                  <Button
                    component={Link}
                    to={first.targetRoute}
                    size="sm"
                    variant="subtle"
                    rightSection={<IconArrowRight size={14} />}
                  >
                    {first.actionLabel}
                  </Button>
                </Group>
              }
            >
              <Text size="sm">
                Incluye «{first.title}» y {group.items.length - 1} alerta(s) adicional(es).
              </Text>
            </FeedbackAlert>
          );
        })}
      </Stack>

      <Modal
        opened={Boolean(activeGroup)}
        onClose={() => setActiveGroup(null)}
        title={activeGroup?.title ?? "Alertas operativas"}
        size="lg"
      >
        <Stack gap="sm">
          {activeGroup?.items.map((alt) => (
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
                  onClick={() => setActiveGroup(null)}
                >
                  {alt.actionLabel}
                </Button>
              }
            >
              {alt.message}
            </FeedbackAlert>
          ))}
        </Stack>
      </Modal>
    </>
  );
}
