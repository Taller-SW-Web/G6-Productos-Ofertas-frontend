import { Children, isValidElement, useState, type ReactNode } from "react";
import { Alert as MantineAlert, Button, type AlertProps } from "@mantine/core";

function contentText(node: ReactNode): string {
  return Children.toArray(node).map(child => {
    if (isValidElement<{ children?: ReactNode }>(child)) return contentText(child.props.children);
    return typeof child === "string" || typeof child === "number" ? String(child) : "";
  }).join(" ");
}

/** Collapse presentation only. Keep a summary and a way to restore recovery actions. */
export function DismissibleAlert({ children, title, ...props }: AlertProps) {
  const signature = `${contentText(title)}:${contentText(children)}`;
  const [hiddenSignature, setHiddenSignature] = useState<string | null>(null);
  const hidden = hiddenSignature === signature;
  return <MantineAlert {...props} title={hidden && !title ? contentText(children).slice(0, 160) : title} withCloseButton={!hidden}
    closeButtonLabel="Cerrar mensaje" onClose={() => setHiddenSignature(signature)}>
    {hidden ? <Button variant="subtle" size="compact-sm" onClick={() => setHiddenSignature(null)}>
      Mostrar mensaje{title ? "" : ": aviso pendiente"}
    </Button> : children}
  </MantineAlert>;
}
