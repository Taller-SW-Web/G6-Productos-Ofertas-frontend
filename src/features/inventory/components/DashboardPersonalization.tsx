import { Button, Checkbox, Fieldset, Group, Modal, NativeSelect, Stack, Text } from "@mantine/core";
import { useContext, useState } from "react";
import { Link } from "react-router-dom";
import { AdminApiContext } from "../../../app/config/AdminApiContext";
import { DataModeContext } from "../../../app/config/DataModeContext";
import { useAuthSession } from "../../../app/config/useAuthSession";
import { canAdminister } from "../../auth/authorization";
import {
  defaultPreferences, destinations, groupLabels, kpiGroups,
  type DashboardPreferences, type InventoryDestination,
} from "../services/dashboardPreferences";

interface Props { value: DashboardPreferences; onChange: (next: DashboardPreferences) => void }

export function DashboardPersonalization({ value, onChange }: Props) {
  const [opened, setOpened] = useState(false);
  const { session, view } = useAuthSession();
  const adminApiEnabled = useContext(AdminApiContext);
  const mode = useContext(DataModeContext);
  const sessionAuthorized = mode === "mock" || !session || canAdminister(view.user);
  // AdminApiContext habilita rutas compatibles en el runtime; la autorización real se valida por sesión/endpoint.
  const supportedRoutes = sessionAuthorized
    ? (Object.keys(destinations) as InventoryDestination[]).filter(
        (path) => mode === "mock" || adminApiEnabled || path === "/inventario/umbrales",
      )
    : [];
  return (
    <Group gap="xs">
      {supportedRoutes.filter(path => value.favorites.includes(path)).map(path => (
        <Button key={path} component={Link} to={path} size="compact-sm" variant="subtle">{destinations[path]}</Button>
      ))}
      <Button size="compact-sm" variant="outline" onClick={() => setOpened(true)}>Personalizar panel</Button>
      <Modal opened={opened} onClose={() => setOpened(false)} title="Personalizar panel" closeButtonProps={{ "aria-label": "Cerrar preferencias" }}>
        <Stack>
          <NativeSelect label="Mostrar primero" value={value.first}
            data={kpiGroups.map(group => ({ value: group, label: groupLabels[group] }))}
            onChange={event => {
              const first = kpiGroups.find(group => group === event.currentTarget.value);
              if (first) onChange({ ...value, first, hidden: value.hidden.filter(group => group !== first) });
            }} />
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
            <Button variant="subtle" onClick={() => onChange(defaultPreferences)}>Restablecer vista</Button>
            <Button onClick={() => setOpened(false)}>Listo</Button>
          </Group>
        </Stack>
      </Modal>
    </Group>
  );
}
