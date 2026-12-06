import { Button, Group } from "@mantine/core";
import { Link, useSearchParams } from "react-router-dom";
import { IconAdjustments, IconArrowLeft, IconBox, IconChartBar, IconTruckDelivery } from "@tabler/icons-react";
import { PageHeader } from "../../../components/shared";

const views = {
  stock: {
    title: "Control de stock y disponibilidad",
    description: "Consulta saldos por SKU y ubicación, unidades disponibles y reservas.",
    section: "Control de stock",
  },
  thresholds: {
    title: "Configuración de umbrales de stock",
    description: "Establece los niveles mínimos de alerta de stock bajo a nivel global o por SKU.",
    section: "Umbrales",
  },
  transfers: {
    title: "Traslados y recepciones de inventario",
    description: "Gestión de transferencias entre almacenes y confirmación de recepciones.",
    section: "Traslados",
  },
  dashboard: {
    title: "Dashboard analítico y alertas de stock",
    description: "Monitorea disponibilidad, bloqueos y traslados por ubicación sin modificar los saldos.",
    section: "Dashboard analítico",
  },
};

export type InventoryView = keyof typeof views;

export function InventoryPageHeader({ view }: { view: InventoryView }) {
  const [params] = useSearchParams();
  const { title, description, section } = views[view];
  const returnsToStock = view === "thresholds" || view === "transfers";
  const stockFilters = new URLSearchParams();
  if (view === "dashboard") {
    for (const key of ["search", "locationId", "status"]) {
      const value = params.get(key);
      if (value && value !== "all") stockFilters.set(key, value);
    }
  }
  return (
    <PageHeader
      title={title}
      description={description}
      breadcrumbs={[
        { label: "Inventario" },
        ...(returnsToStock ? [{ label: "Control de stock", to: "/inventario" }] : []),
        { label: section },
      ]}
      actions={view === "stock" ? (
        <Group gap="xs">
          <Button component={Link} to="/inventario/umbrales" variant="outline" leftSection={<IconAdjustments size={16} />}>
            Umbrales
          </Button>
          <Button component={Link} to="/inventario/traslados" variant="outline" leftSection={<IconTruckDelivery size={16} />}>
            Traslados
          </Button>
          <Button component={Link} to="/inventario/dashboard" leftSection={<IconChartBar size={16} />}>
            Dashboard analítico
          </Button>
        </Group>
      ) : (
        <Button
          component={Link}
          to={{ pathname: "/inventario", search: stockFilters.toString() }}
          variant="outline"
          leftSection={view === "dashboard" ? <IconBox size={16} /> : <IconArrowLeft size={16} />}
        >
          {view === "dashboard" ? "Ir a Control de stock" : "Volver a Control de stock"}
        </Button>
      )}
    />
  );
}
