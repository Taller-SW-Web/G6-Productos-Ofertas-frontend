// @vitest-environment jsdom
import { createElement } from "react";
import { afterEach, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { MantineProvider } from "@mantine/core";
import { MemoryRouter } from "react-router-dom";
import { ProductTypeListPage } from "../taxonomy/pages/ProductTypeListPage";
import { useProductTypeList } from "../taxonomy/hooks/useProductTypeList";
import { useProductTypeSchema } from "../taxonomy/hooks/useProductTypeSchema";
import { DataModeContext } from "../../app/config/DataModeContext";
vi.mock("../taxonomy/hooks/useProductTypeList", () => ({ useProductTypeList: vi.fn() }));
vi.mock("../taxonomy/hooks/useProductTypeSchema", () => ({ useProductTypeSchema: vi.fn() }));
vi.mock("../shared/useMockStateRevision", () => ({ useMockStateRevision: () => 0 }));
Object.defineProperty(window, "matchMedia", { value: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }) });
afterEach(() => { cleanup(); vi.clearAllMocks(); });
function list(count: number | null) {
  vi.mocked(useProductTypeList).mockReturnValue({ state: { status: "success", result: {
    items: [{ tipoProductoId: "type-1", nombre: "Camiseta", estado: "Activo", schemaVersion: 4, caracteristicasAsignadas: count, limiteCaracteristicas: null }], limite: null,
  } } });
  render(createElement(MantineProvider, null, createElement(MemoryRouter, null,
    createElement(DataModeContext.Provider, { value: "api" }, createElement(ProductTypeListPage)))));
}
it("QA-11 muestra el conteo agregado sin N+1 ni botón de consulta", () => {
  list(2);
  expect(screen.getByText("2 asociadas")).toBeTruthy();
  expect(screen.queryByRole("button", { name: "Consultar cantidad" })).toBeNull();
  expect(useProductTypeSchema).not.toHaveBeenCalled();
  expect(screen.getByRole("button", { name: "Ver detalle de Camiseta" })).toBeTruthy();
});
it("QA-11 una revisión antigua sin conteo no se presenta como cero", () => {
  list(null);
  expect(screen.getByText("Conteo no disponible")).toBeTruthy();
  expect(screen.queryByText("0 asociadas")).toBeNull();
  expect(useProductTypeSchema).not.toHaveBeenCalled();
});
