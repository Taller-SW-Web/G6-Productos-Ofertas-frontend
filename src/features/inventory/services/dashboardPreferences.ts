export const kpiGroups = ["saldos", "sku", "reservas", "traslados"] as const;
export type KpiGroup = (typeof kpiGroups)[number];
export const groupLabels: Record<KpiGroup, string> = {
  saldos: "Saldos", sku: "Estados de SKU", reservas: "Riesgos y reservas", traslados: "Traslados",
};

export const destinations = {
  "/inventario": "Control de stock",
  "/inventario/umbrales": "Umbrales",
  "/inventario/traslados": "Traslados",
} as const;
export type InventoryDestination = keyof typeof destinations;
export interface DashboardPreferences {
  order: KpiGroup[];
  hidden: KpiGroup[];
  favorites: InventoryDestination[];
}
export const defaultPreferences: DashboardPreferences = {
  order: [...kpiGroups], hidden: [], favorites: [],
};
// Clave estable desde #124; el campo `version` del payload gobierna la migraciÃ³n.
const key = "g6:inventario:vista:v1";
const schemaVersion = 2;

function isKpiGroup(value: unknown): value is KpiGroup {
  return typeof value === "string" && (kpiGroups as readonly string[]).includes(value);
}

export function createDefaultPreferences(): DashboardPreferences {
  return { order: [...kpiGroups], hidden: [], favorites: [] };
}

/**
 * Deja exactamente los cuatro grupos, sin duplicados ni valores desconocidos.
 * Los grupos omitidos se aÃ±aden al final en el orden canÃ³nico.
 */
export function normalizeOrder(input: unknown): KpiGroup[] {
  const source = Array.isArray(input) ? input : [];
  const order: KpiGroup[] = [];
  for (const item of source) {
    if (isKpiGroup(item) && !order.includes(item)) order.push(item);
  }
  for (const group of kpiGroups) {
    if (!order.includes(group)) order.push(group);
  }
  return order;
}

/** Devuelve una copia con el grupo movido una posiciÃ³n; no muta la entrada. */
export function moveGroup(order: readonly KpiGroup[], group: KpiGroup, delta: -1 | 1): KpiGroup[] {
  const next = normalizeOrder(order);
  const index = next.indexOf(group);
  const target = index + delta;
  if (index < 0 || target < 0 || target >= next.length) return next;
  next.splice(index, 1);
  next.splice(target, 0, group);
  return next;
}

export function visibleGroups(preferences: DashboardPreferences): KpiGroup[] {
  return preferences.order.filter(group => !preferences.hidden.includes(group));
}

function parseHidden(value: unknown): KpiGroup[] {
  if (!Array.isArray(value)) return [];
  return kpiGroups.filter(group => value.includes(group));
}

function parseFavorites(value: unknown): InventoryDestination[] {
  if (!Array.isArray(value)) return [];
  return (Object.keys(destinations) as InventoryDestination[]).filter(path => value.includes(path));
}

/**
 * Valida el payload antes de renderizar. Acepta el esquema v1 (campo `first`)
 * y lo migra al esquema v2 (`order`); cualquier payload invÃ¡lido usa defaults.
 */
export function parsePreferences(raw: unknown): DashboardPreferences {
  if (!raw || typeof raw !== "object") return createDefaultPreferences();
  const value = raw as Record<string, unknown>;
  let order: KpiGroup[];
  if (value.version === 1) {
    order = normalizeOrder([value.first, ...kpiGroups]);
  } else if (value.version === schemaVersion) {
    order = normalizeOrder(value.order);
  } else {
    return createDefaultPreferences();
  }
  return {
    order,
    hidden: parseHidden(value.hidden),
    favorites: parseFavorites(value.favorites),
  };
}

export function readPreferences(): DashboardPreferences {
  try {
    const stored = sessionStorage.getItem(key);
    return parsePreferences(stored ? JSON.parse(stored) : null);
  } catch { return createDefaultPreferences(); }
}

export function writePreferences({ order, hidden, favorites }: DashboardPreferences) {
  try {
    sessionStorage.setItem(key, JSON.stringify({
      version: schemaVersion,
      order: normalizeOrder(order),
      hidden: parseHidden(hidden),
      favorites: parseFavorites(favorites),
    }));
  } catch { /* This view still uses its in-memory preferences. */ }
}

export function clearDashboardPreferences() {
  try { sessionStorage.removeItem(key); } catch { /* Storage may be unavailable. */ }
}

/** Rutas compatibles con el modo actual; nunca equivale a permiso efectivo de sesiÃ³n G7. */
export function getSupportedFavoriteRoutes(
  mode: string | null | undefined,
  adminApiEnabled: boolean,
  sessionAuthorized: boolean,
): InventoryDestination[] {
  if (!sessionAuthorized) return [];
  return (Object.keys(destinations) as InventoryDestination[]).filter(
    (path) => mode === "mock" || adminApiEnabled || path === "/inventario/umbrales",
  );
}
