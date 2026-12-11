// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MantineProvider } from "@mantine/core";
import { DismissibleAlert } from "./DismissibleAlert";
import { FeedbackAlert } from "./FeedbackAlert";

afterEach(cleanup);
Object.defineProperty(window, "matchMedia", { writable: true, value: vi.fn().mockImplementation(() => ({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() })) });

describe("P1-02: cierre de presentación sin mutaciones de dominio", () => {
  it.each(["info", "success"] as const)("%s desaparece completamente y reaparece para un mensaje nuevo", semantic => {
    const view = render(<MantineProvider><FeedbackAlert semantic={semantic} title="Aviso">Detalle inicial</FeedbackAlert></MantineProvider>);
    fireEvent.click(screen.getByRole("button", { name: "Cerrar mensaje" }));
    expect(screen.queryByText("Aviso")).toBeNull();
    expect(screen.queryByText("Detalle inicial")).toBeNull();
    expect(screen.queryByRole("button", { name: /Mostrar mensaje/ })).toBeNull();
    view.rerender(<MantineProvider><FeedbackAlert semantic={semantic} title="Aviso">Detalle nuevo</FeedbackAlert></MantineProvider>);
    expect(screen.getByText("Detalle nuevo")).toBeTruthy();
  });
  it.each(["error", "warning"] as const)("%s conserva resumen y recuperación sin desbloquear una operación", semantic => {
    const recover = vi.fn();
    render(<MantineProvider><FeedbackAlert semantic={semantic} title="Operación bloqueada" actions={<button onClick={recover}>Consultar resultado</button>}>Resultado incierto</FeedbackAlert><button disabled>Enviar</button></MantineProvider>);
    fireEvent.click(screen.getByRole("button", { name: "Cerrar mensaje" }));
    expect(screen.getByText("Operación bloqueada")).toBeTruthy();
    expect(screen.queryByText("Resultado incierto")).toBeNull();
    expect((screen.getByRole("button", { name: "Enviar" }) as HTMLButtonElement).disabled).toBe(true);
    expect(recover).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Mostrar mensaje" }));
    fireEvent.click(screen.getByRole("button", { name: "Consultar resultado" }));
    expect(recover).toHaveBeenCalledOnce();
  });
  it("permite conservar avisos informativos que condicionan operaciones", () => {
    render(<MantineProvider><FeedbackAlert semantic="info" dismissBehavior="collapse" title="Solicitud en cola">No volver a enviar</FeedbackAlert></MantineProvider>);
    fireEvent.click(screen.getByRole("button", { name: "Cerrar mensaje" }));
    expect(screen.getByText("Solicitud en cola")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Mostrar mensaje" })).toBeTruthy();
  });
  it("cerrar nunca ejecuta un callback de dominio onClose", () => {
    const reset = vi.fn();
    render(<MantineProvider><DismissibleAlert dismissBehavior="dismiss" title="Información" onClose={reset}>Detalle</DismissibleAlert></MantineProvider>);
    fireEvent.click(screen.getByRole("button", { name: "Cerrar mensaje" }));
    expect(reset).not.toHaveBeenCalled();
  });
  it.each(["warning", "error", "info"] as const)("contraer %s ignora onDismiss y enfoca recuperación", async semantic => {
    const dismiss = vi.fn();
    render(<MantineProvider><FeedbackAlert semantic={semantic} dismissBehavior="collapse" title="Solicitud incierta" onDismiss={dismiss}>No reenviar</FeedbackAlert><button disabled>Enviar</button></MantineProvider>);
    fireEvent.click(screen.getByRole("button", { name: /Cerrar mensaje/ }));
    expect(dismiss).not.toHaveBeenCalled();
    expect(screen.getByText("Solicitud incierta")).toBeTruthy();
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole("button", { name: "Mostrar mensaje" })));
    expect((screen.getByRole("button", { name: "Enviar" }) as HTMLButtonElement).disabled).toBe(true);
  });

});
