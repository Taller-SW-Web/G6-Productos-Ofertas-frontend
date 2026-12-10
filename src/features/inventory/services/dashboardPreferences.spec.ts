import { describe, expect, it } from "vitest";
import {
  createDefaultPreferences, defaultPreferences, kpiGroups, moveGroup, normalizeOrder, parsePreferences, visibleGroups,
} from "./dashboardPreferences";

describe("dashboardPreferences", () => {
  it("usa los cuatro grupos en orden canónico por defecto", () => {
    expect(defaultPreferences.order).toEqual([...kpiGroups]);
    expect(createDefaultPreferences()).toEqual({ order: [...kpiGroups], hidden: [], favorites: [] });
  });

  it("migra el esquema v1 conservando el grupo inicial", () => {
    expect(parsePreferences({
      version: 1, first: "traslados", hidden: ["saldos"], favorites: ["/inventario/umbrales"],
    })).toEqual({
      order: ["traslados", "saldos", "sku", "reservas"],
      hidden: ["saldos"],
      favorites: ["/inventario/umbrales"],
    });
  });

  it("sanea duplicados y grupos desconocidos del esquema v2", () => {
    expect(parsePreferences({
      version: 2, order: ["sku", "sku", "otro", "saldos"], hidden: [], favorites: [],
    }).order).toEqual(["sku", "saldos", "reservas", "traslados"]);
  });

  it("completa los grupos faltantes en orden canónico", () => {
    expect(normalizeOrder(["traslados"])).toEqual(["traslados", "saldos", "sku", "reservas"]);
  });

  it("descarta payloads inválidos y conserva los defaults", () => {
    expect(parsePreferences(null)).toEqual(createDefaultPreferences());
    expect(parsePreferences("vista")).toEqual(createDefaultPreferences());
    expect(parsePreferences({ version: 99, order: ["sku"] })).toEqual(createDefaultPreferences());
    expect(parsePreferences({ version: 1, first: "desconocido" })).toEqual(createDefaultPreferences());
  });

  it("filtra ocultos y favoritos desconocidos", () => {
    const parsed = parsePreferences({
      version: 2,
      order: ["saldos"],
      hidden: ["saldos", "otro"],
      favorites: ["/inventario", "https://example.invalid/privado"],
    });
    expect(parsed.hidden).toEqual(["saldos"]);
    expect(parsed.favorites).toEqual(["/inventario"]);
  });

  it("mueve un grupo sin mutar la entrada y respeta los extremos", () => {
    const order = ["saldos", "sku", "reservas", "traslados"] as const;
    expect(moveGroup(order, "traslados", -1)).toEqual(["saldos", "sku", "traslados", "reservas"]);
    expect(order).toEqual(["saldos", "sku", "reservas", "traslados"]);
    expect(moveGroup(order, "saldos", -1)).toEqual([...order]);
    expect(moveGroup(order, "traslados", 1)).toEqual([...order]);
  });

  it("excluye los grupos ocultos al renderizar sin perder su posición", () => {
    expect(visibleGroups({
      order: ["traslados", "saldos", "sku", "reservas"], hidden: ["saldos"], favorites: [],
    })).toEqual(["traslados", "sku", "reservas"]);
  });
});
