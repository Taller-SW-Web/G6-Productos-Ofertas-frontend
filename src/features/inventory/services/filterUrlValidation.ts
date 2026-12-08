/** Resuelve un parámetro de filtro restaurado desde URL validándolo contra las opciones vigentes. */
export function resolveUrlFilterOption(
  raw: string | null,
  validIds: readonly string[],
  loading: boolean,
  loadError?: string,
  normalize?: (value: string) => string,
): string {
  if (!raw || raw === "all") return "all";
  const normalized = normalize ? normalize(raw) : raw;
  if (loading || Boolean(loadError)) return normalized;
  return validIds.includes(normalized) ? normalized : "all";
}

/** Limpia de URLSearchParams los filtros inválidos u obsoletos ya resueltos. */
export function pruneInvalidFilterParams(
  current: URLSearchParams,
  resolved: Record<string, string>,
): URLSearchParams | null {
  let changed = false;
  const next = new URLSearchParams(current);

  for (const [key, value] of Object.entries(resolved)) {
    const raw = current.get(key);
    if (raw === null) continue;
    if (value === "all" || value === "") {
      next.delete(key);
      changed = true;
    } else if (raw !== value) {
      next.set(key, value);
      changed = true;
    }
  }

  return changed ? next : null;
}
