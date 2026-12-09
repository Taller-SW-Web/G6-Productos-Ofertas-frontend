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
  first: KpiGroup;
  hidden: KpiGroup[];
  favorites: InventoryDestination[];
}
export const defaultPreferences: DashboardPreferences = { first: "saldos", hidden: [], favorites: [] };
const key = "g6:inventario:vista:v1";

export function readPreferences(): DashboardPreferences {
  try {
    const value = JSON.parse(sessionStorage.getItem(key) ?? "null");
    if (!value || value.version !== 1 || !kpiGroups.includes(value.first)
      || !Array.isArray(value.hidden) || !Array.isArray(value.favorites)) return defaultPreferences;
    return {
      first: value.first,
      hidden: kpiGroups.filter(group => value.hidden.includes(group)),
      favorites: (Object.keys(destinations) as InventoryDestination[]).filter(path => value.favorites.includes(path)),
    };
  } catch { return defaultPreferences; }
}

export function writePreferences({ first, hidden, favorites }: DashboardPreferences) {
  try { sessionStorage.setItem(key, JSON.stringify({ version: 1, first, hidden, favorites })); }
  catch { /* This view still uses its in-memory preferences. */ }
}

export function clearDashboardPreferences() {
  try { sessionStorage.removeItem(key); } catch { /* Storage may be unavailable. */ }
}

/** Rutas compatibles con el modo actual; nunca equivale a permiso efectivo de sesión G7. */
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
