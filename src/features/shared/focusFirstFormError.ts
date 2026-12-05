/**
 * Utilidades accesibles para enfocar el primer campo inválido en formularios (UX-P0-04).
 */

function escapeSelectorValue(value: string): string {
  if (typeof CSS !== "undefined" && typeof CSS.escape === "function") {
    return CSS.escape(value);
  }
  return value.replace(/[^a-zA-Z0-9_-]/g, "\\$&");
}

function revealParentContainerIfCollapsed(target: HTMLElement): void {
  const details = target.closest("details");
  if (details && !details.open) {
    details.open = true;
  }
}

function focusElement(target: HTMLElement): boolean {
  revealParentContainerIfCollapsed(target);
  if (typeof target.scrollIntoView === "function") {
    target.scrollIntoView({ behavior: "auto", block: "center" });
  }
  target.focus();
  return document.activeElement === target || target.contains(document.activeElement);
}

/** Enfoca un campo específico dentro del contenedor de formulario buscando por data-field, id o name. */
export function focusFieldByKey(
  container: HTMLElement | null,
  fieldKey: string,
): boolean {
  if (!container) return false;
  const escaped = escapeSelectorValue(fieldKey);
  const candidate = container.querySelector<HTMLElement>(
    `[data-field="${escaped}"], [name="${escaped}"], #${escaped}`,
  );
  if (!candidate) return false;

  const focusable =
    candidate.matches("input, select, textarea, button, [tabindex]")
      ? candidate
      : candidate.querySelector<HTMLElement>(
          'input:not([type="hidden"]), select, textarea, button, [tabindex]',
        );
  return focusElement(focusable ?? candidate);
}

/** Enfoca el primer campo inválido según el orden de claves de errores o el DOM aria-invalid. */
export function focusFirstFormError(
  container: HTMLElement | null,
  errors: Record<string, string>,
  preferredOrder?: readonly string[],
): boolean {
  if (!container) return false;
  const keys = preferredOrder
    ? [
        ...preferredOrder.filter((key) => Boolean(errors[key])),
        ...Object.keys(errors).filter((key) => !preferredOrder.includes(key)),
      ]
    : Object.keys(errors);

  for (const key of keys) {
    if (focusFieldByKey(container, key)) {
      return true;
    }
  }

  const fallbackInvalid = container.querySelector<HTMLElement>(
    '[aria-invalid="true"]',
  );
  return fallbackInvalid ? focusElement(fallbackInvalid) : false;
}
