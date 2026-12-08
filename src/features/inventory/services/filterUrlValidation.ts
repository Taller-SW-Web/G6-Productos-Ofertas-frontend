export interface EvaluatedUrlFilter {
  /** Valor mostrado en controles/URL; conserva criterios pendientes si hay fallo transitorio. */
  displayValue: string;
  /** Valor evaluado; cuando existe error o carga pendiente del catálogo no se usa para consultar "all". */
  effectiveValue: string;
  /** True mientras hay un parámetro de catálogo en URL esperando a que carguen sus opciones. */
  pendingValidation: boolean;
  /** True cuando hay un parámetro activo en URL cuyo catálogo falló al cargarse. */
  blockedByError: boolean;
  /** True cuando el parámetro debe eliminarse o normalizarse en la URL. */
  shouldPrune: boolean;
  /** True si el valor quedó confirmado contra opciones vigentes (o es "all"). */
  valid: boolean;
}

/**
 * Evalúa un parámetro de filtro de URL separando la espera/presentación del valor
 * efectivo autorizado para consultar al repositorio.
 */
export function evaluateUrlFilter(
  raw: string | null,
  validIds: readonly string[],
  loading: boolean,
  loadError?: string,
  normalize?: (value: string) => string,
): EvaluatedUrlFilter {
  if (!raw || raw === "all") {
    return {
      displayValue: "all",
      effectiveValue: "all",
      pendingValidation: false,
      blockedByError: false,
      shouldPrune: raw === "all",
      valid: true,
    };
  }

  const normalized = normalize ? normalize(raw.trim()) : raw.trim();
  if (!normalized) {
    return {
      displayValue: "all",
      effectiveValue: "all",
      pendingValidation: false,
      blockedByError: false,
      shouldPrune: true,
      valid: false,
    };
  }

  if (loading) {
    return {
      displayValue: normalized,
      effectiveValue: "all",
      pendingValidation: true,
      blockedByError: false,
      shouldPrune: false,
      valid: false,
    };
  }

  if (loadError) {
    return {
      displayValue: normalized,
      effectiveValue: normalized,
      pendingValidation: false,
      blockedByError: true,
      shouldPrune: false,
      valid: false,
    };
  }

  const exists = validIds.includes(normalized);
  return exists
    ? {
        displayValue: normalized,
        effectiveValue: normalized,
        pendingValidation: false,
        blockedByError: false,
        shouldPrune: raw !== normalized,
        valid: true,
      }
    : {
        displayValue: "all",
        effectiveValue: "all",
        pendingValidation: false,
        blockedByError: false,
        shouldPrune: true,
        valid: false,
      };
}

/** Conserva en el selector el valor activo de la URL mientras su catálogo está pendiente o falló. */
export function withPendingSelectOption(
  options: readonly { value: string; label: string }[],
  value?: string,
): { value: string; label: string }[] {
  if (!value || value === "all" || options.some((opt) => opt.value === value)) {
    return [...options];
  }
  return [...options, { value, label: value }];
}

/** Limpia o normaliza en URLSearchParams únicamente los filtros marcados con `shouldPrune`. */
export function pruneEvaluatedFilterParams(
  current: URLSearchParams,
  evaluated: Record<string, EvaluatedUrlFilter>,
  options?: { resetPageOnChange?: boolean },
): URLSearchParams | null {
  let changed = false;
  const next = new URLSearchParams(current);

  for (const [key, state] of Object.entries(evaluated)) {
    const raw = current.get(key);
    if (raw === null || !state.shouldPrune) continue;
    if (state.effectiveValue === "all") {
      next.delete(key);
    } else {
      next.set(key, state.effectiveValue);
    }
    changed = true;
  }

  if (changed && options?.resetPageOnChange) {
    next.delete("pagina");
  }

  return changed ? next : null;
}
