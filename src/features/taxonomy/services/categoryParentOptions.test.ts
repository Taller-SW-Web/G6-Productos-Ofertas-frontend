import { describe, expect, it } from "vitest";
import { buildCategoryParentOptions } from "./categoryParentOptions";
import type { CategoryNode } from "../types";

const treeFixture: CategoryNode[] = [
  {
    id: "cat-root-1",
    nombre: "Ropa",
    slug: "ropa",
    estado: "Activo",
    nivel: 1,
    orden: 1,
    hijas: [
      {
        id: "cat-child-1",
        nombre: "Deportiva",
        slug: "deportiva",
        estado: "Activo",
        nivel: 2,
        orden: 1,
        hijas: [
          {
            id: "cat-grand-1",
            nombre: "Running",
            slug: "running",
            estado: "Activo",
            nivel: 3,
            orden: 1,
            hijas: [],
          },
        ],
      },
    ],
  },
  {
    id: "cat-root-2",
    nombre: "Calzado",
    slug: "calzado",
    estado: "Activo",
    nivel: 1,
    orden: 2,
    hijas: [],
  },
];

describe("buildCategoryParentOptions (G6-15)", () => {
  it("etiqueta niveles 0/1/2 con contexto de padre y bloquea nivel 2 como límite máximo", () => {
    const options = buildCategoryParentOptions(treeFixture);
    expect(options).toEqual([
      { value: "cat-root-1", label: "Nivel 0 — Ropa" },
      { value: "cat-child-1", label: "Nivel 1 — Deportiva (en Ropa)" },
      {
        value: "cat-grand-1",
        label: "Nivel 2 — Running (en Deportiva) · límite máximo",
        disabled: true,
      },
      { value: "cat-root-2", label: "Nivel 0 — Calzado" },
    ]);
  });

  it("excluye la categoría editada y toda su descendencia para prevenir ciclos", () => {
    const options = buildCategoryParentOptions(treeFixture, "cat-root-1");
    expect(options).toEqual([{ value: "cat-root-2", label: "Nivel 0 — Calzado" }]);
  });
});
