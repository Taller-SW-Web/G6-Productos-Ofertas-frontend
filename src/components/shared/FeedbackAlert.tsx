import { useRef, type ReactNode } from "react";
import { Box } from "@mantine/core";
import { DismissibleAlert as Alert, type DismissibleAlertProps } from "./DismissibleAlert";
import {
  IconAlertCircle,
  IconAlertTriangle,
  IconCircleCheck,
  IconInfoCircle,
} from "@tabler/icons-react";
import { semanticTokens } from "../../theme/tokens";

type FeedbackSemantic = "info" | "success" | "warning" | "error";
const icons = {
  info: IconInfoCircle,
  success: IconCircleCheck,
  warning: IconAlertTriangle,
  error: IconAlertCircle,
};

/**
 * Resuelve el contexto estable que recibe el foco al cerrar un mensaje.
 * Se calcula antes de desmontar el aviso, porque un nodo desconectado no
 * puede describir su posición en el documento. Se prefiere el encabezado más
 * cercano (la sección que contenía el aviso) para no desplazar la lectura al
 * inicio del documento.
 */
function resolveFocusTarget(source: HTMLElement | null): HTMLElement | null {
  if (typeof document === "undefined") return null;
  const headingSelector = "h1, h2, h3, h4, h5, h6";
  const main =
    source?.closest<HTMLElement>("main, [role='main']") ??
    document.querySelector<HTMLElement>("main, [role='main']") ??
    null;

  let target: HTMLElement | null = null;
  let node = source?.parentElement ?? null;
  while (node && node !== main && !target) {
    target = node.querySelector<HTMLElement>(headingSelector);
    node = node.parentElement;
  }
  if (!target && source) {
    const headings = Array.from(
      document.querySelectorAll<HTMLElement>(headingSelector),
    );
    const previous = headings.filter(
      (heading) =>
        source.compareDocumentPosition(heading) &
        Node.DOCUMENT_POSITION_PRECEDING,
    );
    target = previous.length > 0 ? (previous[previous.length - 1] ?? null) : null;
  }
  if (!target) {
    target =
      main?.querySelector<HTMLElement>(headingSelector) ??
      main?.querySelector<HTMLElement>(
        "button, a[href], input, select, textarea",
      ) ??
      main;
  }
  return target;
}

function focusTarget(target: HTMLElement | null) {
  if (!target) return;
  const addedTabIndex = !target.hasAttribute("tabindex");
  if (addedTabIndex) target.setAttribute("tabindex", "-1");
  target.focus();
  if (addedTabIndex) {
    target.addEventListener("blur", () => target.removeAttribute("tabindex"), {
      once: true,
    });
  }
}

export interface FeedbackAlertProps {
  semantic: FeedbackSemantic;
  title: string;
  children: ReactNode;
  actions?: ReactNode;
  /**
   * Callback de presentación para cierre completo. Nunca se ejecuta al
   * contraer; no debe destruir estado del negocio ni protecciones de reenvío.
   */
  onDismiss?: () => void;
  dismissBehavior?: DismissibleAlertProps["dismissBehavior"];
}

export function FeedbackAlert({
  semantic,
  title,
  children,
  actions,
  onDismiss,
  dismissBehavior = semantic === "info" || semantic === "success" ? "dismiss" : "collapse",
}: FeedbackAlertProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const colors = semanticTokens[semantic];
  const Icon = icons[semantic];

  const handleClose = () => {
    if (dismissBehavior !== "dismiss") return;
    const target = resolveFocusTarget(rootRef.current);
    onDismiss?.();
    // Se espera al siguiente frame para mover el foco cuando el mensaje ya
    // desapareció del árbol, sin perder el contexto resuelto antes.
    if (typeof window !== "undefined" && typeof window.requestAnimationFrame === "function") {
      window.requestAnimationFrame(() => focusTarget(target));
    } else {
      focusTarget(target);
    }
  };

  return (
    <Alert
      ref={rootRef}
      dismissBehavior={dismissBehavior}
      onDismiss={handleClose}
      title={title}
      icon={<Icon size={20} stroke={2} aria-hidden="true" />}
      role={semantic === "error" ? "alert" : "status"}
      closeButtonLabel={onDismiss ? `Cerrar mensaje: ${title}` : "Cerrar mensaje"}
      styles={{
        root: {
          background: colors.background,
          border: `1px solid ${colors.border}`,
        },
        icon: { color: colors.text },
        title: {
          color: "var(--po-ink)",
          fontSize: 14,
          lineHeight: "20px",
          fontWeight: 600,
        },
        message: { color: "var(--po-ink)", fontSize: 14, lineHeight: "20px" },
      }}
    >
      {children}
      {actions && <Box mt="md">{actions}</Box>}
    </Alert>
  );
}
