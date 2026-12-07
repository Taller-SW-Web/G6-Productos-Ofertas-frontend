// @vitest-environment jsdom
import { MantineProvider } from "@mantine/core";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it } from "vitest";
import type { InventoryAlert } from "../services/inventoryTypes";
import { DashboardAlerts } from "./DashboardAlerts";

Object.defineProperty(window, "matchMedia", {
  writable: true,
  value: () => ({
    matches: false,
    addEventListener: () => {},
    removeEventListener: () => {},
  }),
});
globalThis.ResizeObserver = class {
  observe() {}
  unobserve() {}
  disconnect() {}
};

const alertsFixture: InventoryAlert[] = [
  {
    id: "err-1",
    severity: "error",
    title: "SKU agotado 1",
    message: "Sin stock en Almacén Central.",
    actionLabel: "Revisar stock",
    targetRoute: "/inventario?sku=SKU-ERR-1",
  },
  {
    id: "err-2",
    severity: "error",
    title: "SKU agotado 2",
    message: "Sin stock en Tienda Norte.",
    actionLabel: "Revisar stock",
    targetRoute: "/inventario?sku=SKU-ERR-2",
  },
  {
    id: "err-3",
    severity: "error",
    title: "SKU agotado 3",
    message: "Sin stock en Tienda Sur.",
    actionLabel: "Revisar stock",
    targetRoute: "/inventario?sku=SKU-ERR-3",
  },
  {
    id: "warn-1",
    severity: "warning",
    title: "Stock bajo 1",
    message: "Por debajo del umbral.",
    actionLabel: "Ver saldo",
    targetRoute: "/inventario?sku=SKU-WARN-1",
  },
  {
    id: "warn-2",
    severity: "warning",
    title: "Stock bajo 2",
    message: "Cerca de agotarse.",
    actionLabel: "Ver saldo",
    targetRoute: "/inventario?sku=SKU-WARN-2",
  },
  {
    id: "info-1",
    severity: "info",
    title: "Traslado completado",
    message: "Recepción confirmada en tienda.",
    actionLabel: "Ver traslado",
    targetRoute: "/inventario/traslados",
  },
  {
    id: "info-2",
    severity: "info",
    title: "Umbral actualizado",
    message: "Umbral configurado para SKU-INFO-2.",
    actionLabel: "Ver umbrales",
    targetRoute: "/inventario/umbrales",
  },
];

describe("DashboardAlerts (P2-04 / G6-12)", () => {
  afterEach(() => cleanup());

  it("limita a 2 resúmenes principales (rojo y amarillo), separa avisos info y abre detalle filtrado con navegación", async () => {
    const { container } = render(
      <MemoryRouter>
        <MantineProvider>
          <DashboardAlerts alerts={alertsFixture} />
        </MantineProvider>
      </MemoryRouter>,
    );

    // Máximo 2 tarjetas de resumen principales (error y warning).
    const primarySummaries = container.querySelectorAll("[data-alert-summary]");
    expect(primarySummaries).toHaveLength(2);
    expect(screen.getByText("3 alertas críticas activas")).toBeTruthy();
    expect(screen.getByText("2 alertas operativas activas")).toBeTruthy();

    // Las alertas informativas no se pierden ni ocupan una tercera tarjeta principal.
    const secondary = screen.getByRole("status", {
      name: "Avisos informativos secundarios",
    });
    expect(secondary.textContent).toContain("2 avisos informativos adicionales");

    // Abrir modal filtrado de críticas (3) y verificar enlace de navegación.
    fireEvent.click(
      screen.getByRole("button", {
        name: "Ver más (3) · Alertas críticas de inventario",
      }),
    );
    expect(await screen.findByText("SKU agotado 1")).toBeTruthy();
    expect(screen.getByText("SKU agotado 3")).toBeTruthy();
    const firstLink = screen.getAllByRole("link", { name: "Revisar stock" })[0];
    expect(firstLink?.getAttribute("href")).toBe("/inventario?sku=SKU-ERR-1");
    fireEvent.click(screen.getByRole("button", { name: "Cerrar alertas" }));

    // Abrir detalle secundario de informativas (2).
    fireEvent.click(
      screen.getByRole("button", { name: "Ver detalle informativo (2)" }),
    );
    expect(await screen.findByText("Traslado completado")).toBeTruthy();
    const infoLink = screen.getByRole("link", { name: "Ver traslado" });
    expect(infoLink.getAttribute("href")).toBe("/inventario/traslados");
  });
});
