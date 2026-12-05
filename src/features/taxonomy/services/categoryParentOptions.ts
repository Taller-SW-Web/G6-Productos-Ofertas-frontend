import type { CategoryNode } from "../types";

export interface CategoryParentOption {
  value: string;
  label: string;
  disabled?: boolean;
}

/** Formats parent category selector options with explicit level and parent context (max depth 3). */
export function buildCategoryParentOptions(
  nodos: CategoryNode[],
  excludeCategoryId?: string,
): CategoryParentOption[] {
  const opciones: CategoryParentOption[] = [];

  const recorrer = (
    items: CategoryNode[],
    profundidad: number,
    padreNombre?: string,
  ) => {
    for (const nodo of items) {
      if (excludeCategoryId && nodo.id === excludeCategoryId) continue;
      const nivel = profundidad + 1;
      const contexto = padreNombre ? ` (en ${padreNombre})` : "";
      const esLimiteMaximo = nivel >= 3;
      opciones.push({
        value: nodo.id,
        label: `Nivel ${nivel} — ${nodo.nombre}${contexto}${esLimiteMaximo ? " · límite máximo" : ""}`,
        ...(esLimiteMaximo ? { disabled: true } : {}),
      });
      if (nodo.hijas?.length) {
        recorrer(nodo.hijas, profundidad + 1, nodo.nombre);
      }
    }
  };

  recorrer(nodos, 0);
  return opciones;
}
