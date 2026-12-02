/**
 * Clasificación compartida de errores recuperables para UI/UX P0 (UX-P0-01 / UX-P0-03).
 * Distingue validación, conflicto, acceso/sesión, indisponibilidad y resultado incierto
 * sin inventar códigos de contrato ni ocultar el contexto conservado por el formulario.
 */

export type UiErrorCategory =
  | "validation"
  | "conflict"
  | "auth"
  | "not_found"
  | "unavailable"
  | "timeout_unknown"
  | "unknown";

export interface ClassifiedUiError {
  category: UiErrorCategory;
  title: string;
  message: string;
  recoveryHint: string;
  retryable: boolean;
}

interface ErrorLike {
  message?: string;
  kind?: string;
  category?: string;
  code?: string;
  status?: number;
}

const CONTEXT_PRESERVED_BY_CATEGORY: Record<UiErrorCategory, string> = {
  validation:
    "Tus valores válidos se conservan. Revisa los campos señalados antes de reintentar.",
  conflict:
    "Tus cambios siguen intactos en el formulario. Recarga o compara los datos vigentes antes de guardar.",
  auth:
    "La operación no modificó el recurso. Verifica tu sesión o permisos y vuelve a intentarlo.",
  not_found:
    "No se aplicaron cambios porque el recurso o referencia no existe o fue retirado.",
  unavailable:
    "Tus datos ingresados permanecen en pantalla. Espera unos instantes y usa la acción de reintento.",
  timeout_unknown:
    "No se reenviará automáticamente para evitar duplicados. Tus datos se conservan; consulta el estado actual antes de repetir.",
  unknown:
    "Tus datos ingresados se conservan. Revisa la conexión o reintenta la operación.",
};

/** Clasifica un error de dominio, transporte o HTTP en un mensaje accionable y seguro. */
export function classifyUiError(
  error: unknown,
  fallbackMessage = "No se pudo completar la operación.",
): ClassifiedUiError {
  const err: ErrorLike =
    error && typeof error === "object" ? (error as ErrorLike) : {};
  const rawMessage =
    error instanceof Error && error.message
      ? error.message
      : typeof error === "string" && error.trim()
        ? error
        : typeof err.message === "string" && err.message.trim()
          ? err.message
          : fallbackMessage;

  const status = typeof err.status === "number" ? err.status : undefined;
  const kind = err.kind ?? err.category ?? err.code ?? "";
  const lower = rawMessage.toLowerCase();

  if (
    kind === "write_unknown" ||
    kind === "communication" ||
    err.code === "ETIMEDOUT" ||
    lower.includes("timeout") ||
    lower.includes("tiempo de espera") ||
    lower.includes("resultado incierto") ||
    lower.includes("resultado desconocido")
  ) {
    return {
      category: "timeout_unknown",
      title: "Resultado pendiente o conexión interrumpida",
      message: rawMessage,
      recoveryHint: CONTEXT_PRESERVED_BY_CATEGORY.timeout_unknown,
      retryable: false,
    };
  }

  if (
    status === 409 ||
    kind === "version_conflict" ||
    kind === "duplicate_sku" ||
    kind === "CONFLICTO" ||
    lower.includes("409") ||
    lower.includes("conflicto") ||
    lower.includes("ya existe")
  ) {
    return {
      category: "conflict",
      title: "Conflicto con el estado vigente (409)",
      message: rawMessage,
      recoveryHint: CONTEXT_PRESERVED_BY_CATEGORY.conflict,
      retryable: false,
    };
  }

  if (
    status === 401 ||
    status === 403 ||
    kind === "forbidden" ||
    kind === "session" ||
    lower.includes("sesión") ||
    lower.includes("permisos") ||
    lower.includes("401") ||
    lower.includes("403")
  ) {
    return {
      category: "auth",
      title:
        status === 403 || kind === "forbidden"
          ? "Acceso denegado (403)"
          : "Sesión requerida o expirada (401)",
      message: rawMessage,
      recoveryHint: CONTEXT_PRESERVED_BY_CATEGORY.auth,
      retryable: false,
    };
  }

  if (status === 404 || lower.includes("no encontrado") || lower.includes("404")) {
    return {
      category: "not_found",
      title: "Recurso no encontrado (404)",
      message: rawMessage,
      recoveryHint: CONTEXT_PRESERVED_BY_CATEGORY.not_found,
      retryable: false,
    };
  }

  if (
    status === 400 ||
    status === 422 ||
    kind === "invalid_physical" ||
    kind === "active_rejected" ||
    kind === "validation"
  ) {
    return {
      category: "validation",
      title: "Validación requerida",
      message: rawMessage,
      recoveryHint: CONTEXT_PRESERVED_BY_CATEGORY.validation,
      retryable: false,
    };
  }

  if (
    status === 502 ||
    status === 503 ||
    status === 504 ||
    kind === "CONTRATO_BLOQUEADO" ||
    lower.includes("503") ||
    lower.includes("no disponible") ||
    lower.includes("indispon")
  ) {
    return {
      category: "unavailable",
      title: "Servicio temporalmente no disponible",
      message: rawMessage,
      recoveryHint: CONTEXT_PRESERVED_BY_CATEGORY.unavailable,
      retryable: true,
    };
  }

  return {
    category: "unknown",
    title: "No se pudo completar la operación",
    message: rawMessage,
    recoveryHint: CONTEXT_PRESERVED_BY_CATEGORY.unknown,
    retryable: true,
  };
}
