import { ActionIcon, Button, Checkbox, Fieldset, Group, Modal, Stack, Text, VisuallyHidden } from "@mantine/core";
import { IconChevronDown, IconChevronUp } from "@tabler/icons-react";
import { useContext, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { AdminApiContext } from "../../../app/config/AdminApiContext";
import { DataModeContext } from "../../../app/config/DataModeContext";
import { useAuthSession } from "../../../app/config/useAuthSession";
import { canAdminister } from "../../auth/authorization";
import {
  createDefaultPreferences, destinations, getSupportedFavoriteRoutes, groupLabels, kpiGroups, moveGroup,
  type DashboardPreferences, type KpiGroup,
} from "../services/dashboardPreferences";

interface Props { value: DashboardPreferences; onChange: (next: DashboardPreferences) => void }

type MoveDirection = "up" | "down";
const directionDelta: Record<MoveDirection, -1 | 1> = { up: -1, down: 1 };

export function DashboardPersonalization({ value, onChange }: Props) {
  const [opened, setOpened] = useState(false);
  const [announcement, setAnnouncement] = useState("");
  const buttonRefs = useRef(new Map<string, HTMLButtonElement>());
  const pendingFocusRef = useRef<string | null>(null);
  const { session, view } = useAuthSession();
  const adminApiEnabled = useContext(AdminApiContext);
  const mode = useContext(DataModeContext);
  const sessionAuthorized = mode === "mock" || !session || canAdminister(view.user);
  // AdminApiContext habilita rutas compatibles en el runtime; la autorización real se valida por sesión/endpoint.
  const supportedRoutes = getSupportedFavoriteRoutes(mode, adminApiEnabled, sessionAuthorized);
  const refKey = (group: KpiGroup, direction: MoveDirection) => `${group}:${direction}`;

  // El reordenamiento mueve nodos del DOM y pierde el foco: se restaura en el
  // mismo botón (o en el opuesto si quedó deshabilitado en el extremo).
  useEffect(() => {
    const pending = pendingFocusRef.current;
    if (!pending) return;
    pendingFocusRef.current = null;
    buttonRefs.current.get(pending)?.focus();
  }, [value.order]);

  const move = (group: KpiGroup, direction: MoveDirection) => {
    const nextOrder = moveGroup(value.order, group, directionDelta[direction]);
    if (nextOrder.join("|") === value.order.join("|")) return;
    const nextIndex = nextOrder.indexOf(group);
    const sameDirectionDisabled = (direction === "up" && nextIndex === 0)
      || (direction === "down" && nextIndex === nextOrder.length - 1);
    const focusDirection = sameDirectionDisabled
      ? (direction === "up" ? "down" : "up")
      : direction;
    pendingFocusRef.current = refKey(group, focusDirection);
    setAnnouncement(`${groupLabels[group]} está ahora en la posición ${nextIndex + 1} de ${nextOrder.length}.`);
    onChange({ ...value, order: nextOrder });
  };

  const close = () => {
    setAnnouncement("");
    setOpened(false);
  };

  return (
    <Group gap="xs">
      {supportedRoutes.filter(path => value.favorites.includes(path)).map(path => (
        <Button key={path} component={Link} to={path} size="compact-sm" variant="subtle">{destinations[path]}</Button>
      ))}
      <Button size="compact-sm" variant="outline" onClick={() => setOpened(true)}>Personalizar panel</Button>
      <Modal opened={opened} onClose={close} title="Personalizar panel" closeButtonProps={{ "aria-label": "Cerrar preferencias" }}>
        <Stack>
          <Fieldset legend="Orden de los grupos">
            <Text size="sm" c="dimmed" mb="xs">
              El primer grupo aparece al inicio del panel. El orden se guarda en esta pestaña.
            </Text>
            <Stack component="ol" gap="xs" ps={0} my={0} style={{ listStyle: "none" }}>
              {value.order.map((group, index) => (
                <Group component="li" key={group} justify="space-between" gap="sm" wrap="nowrap">
                  <Group gap={6} wrap="nowrap">
                    <Text size="sm" c="dimmed" aria-hidden="true">{index + 1}.</Text>
                    <Text size="sm" c={value.hidden.includes(group) ? "dimmed" : undefined}>
                      {groupLabels[group]}
                    </Text>
                  </Group>
                  <Group gap={4} wrap="nowrap">
                    <ActionIcon
                      variant="subtle"
                      size="sm"
                      aria-label={`Subir ${groupLabels[group]}`}
                      disabled={index === 0}
                      ref={(node) => {
                        if (node) buttonRefs.current.set(refKey(group, "up"), node);
                        else buttonRefs.current.delete(refKey(group, "up"));
                      }}
                      onClick={() => move(group, "up")}
                    >
                      <IconChevronUp size={16} aria-hidden="true" />
                    </ActionIcon>
                    <ActionIcon
                      variant="subtle"
                      size="sm"
                      aria-label={`Bajar ${groupLabels[group]}`}
                      disabled={index === value.order.length - 1}
                      ref={(node) => {
                        if (node) buttonRefs.current.set(refKey(group, "down"), node);
                        else buttonRefs.current.delete(refKey(group, "down"));
                      }}
                      onClick={() => move(group, "down")}
                    >
                      <IconChevronDown size={16} aria-hidden="true" />
                    </ActionIcon>
                  </Group>
                </Group>
              ))}
            </Stack>
            <VisuallyHidden role="status" aria-live="polite">{announcement}</VisuallyHidden>
          </Fieldset>
          <Fieldset legend="Indicadores visibles">
            <Stack gap="xs">{kpiGroups.map(group => (
              <Checkbox key={group} label={groupLabels[group]} checked={!value.hidden.includes(group)}
                onChange={event => onChange({ ...value, hidden: event.currentTarget.checked
                  ? value.hidden.filter(item => item !== group) : [...value.hidden, group] })} />
            ))}</Stack>
          </Fieldset>
          {supportedRoutes.length > 0 && (
            <Fieldset legend="Favoritos de acceso rápido">
              <Text size="sm" c="dimmed" mb="xs">
                Atajos de navegación; tu sesión G7 valida los permisos efectivos al abrir cada vista (Traslados requiere permiso de lectura).
              </Text>
              <Stack gap="xs">{supportedRoutes.map(path => (
                <Checkbox key={path} label={destinations[path]} checked={value.favorites.includes(path)}
                  onChange={event => onChange({ ...value, favorites: event.currentTarget.checked
                    ? [...value.favorites, path] : value.favorites.filter(item => item !== path) })} />
              ))}</Stack>
            </Fieldset>
          )}
          <Group justify="space-between">
            <Button variant="subtle" onClick={() => {
              onChange(createDefaultPreferences());
              setAnnouncement("Vista restablecida al orden predeterminado.");
            }}>Restablecer vista</Button>
            <Button onClick={close}>Listo</Button>
          </Group>
        </Stack>
      </Modal>
    </Group>
  );
}
