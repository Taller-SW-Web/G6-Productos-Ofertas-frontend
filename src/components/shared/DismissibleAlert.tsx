import { Children, forwardRef, isValidElement, useRef, useState, type ReactNode } from "react";
import { Alert as MantineAlert, Button, type AlertProps } from "@mantine/core";

function contentText(node: ReactNode): string {
  return Children.toArray(node).map(child => {
    if (isValidElement<{ children?: ReactNode }>(child)) return contentText(child.props.children);
    return typeof child === "string" || typeof child === "number" ? String(child) : "";
  }).join(" ");
}

export interface DismissibleAlertProps extends AlertProps {
  dismissBehavior?: "dismiss" | "collapse";
  /** Presentation callback, only for a full dismissal. Never called on collapse. */
  onDismiss?: () => void;
}

/** Presentation only: never invoke domain reset callbacks when closing a message. */
export const DismissibleAlert = forwardRef<HTMLDivElement, DismissibleAlertProps>(function DismissibleAlert({ children, title, dismissBehavior = "collapse", onDismiss, ...props }, ref) {
  const restoreRef = useRef<HTMLButtonElement>(null);
  const signature = `${dismissBehavior}:${props.role ?? ""}:${contentText(title)}:${contentText(children)}`;
  const [hiddenSignature, setHiddenSignature] = useState<string | null>(null);
  const hidden = hiddenSignature === signature;
  if (hidden && dismissBehavior === "dismiss") return null;
  return <MantineAlert {...props} ref={ref} title={hidden && !title ? contentText(children).slice(0, 160) : title} withCloseButton={!hidden}
    closeButtonLabel={props.closeButtonLabel ?? "Cerrar mensaje"} onClose={() => {
      setHiddenSignature(signature);
      if (dismissBehavior === "dismiss") onDismiss?.();
      else requestAnimationFrame(() => restoreRef.current?.focus());
    }}>
    {hidden ? <Button ref={restoreRef} variant="subtle" size="compact-sm" onClick={() => setHiddenSignature(null)}>
      Mostrar mensaje{title ? "" : ": aviso pendiente"}
    </Button> : children}
  </MantineAlert>;
});
