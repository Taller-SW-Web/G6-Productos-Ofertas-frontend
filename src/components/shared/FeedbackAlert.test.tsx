// @vitest-environment jsdom
import { useState } from "react";
import { MantineProvider } from "@mantine/core";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { FeedbackAlert } from "./FeedbackAlert";
import { useDismissibleValue } from "./useDismissibleValue";

Object.defineProperty(window, "matchMedia", {
  writable: true,
  value: () => ({
    matches: false,
    addEventListener: () => {},
    removeEventListener: () => {},
  }),
});

afterEach(cleanup);

function RenderizaConMantine({ children }: { children: React.ReactNode }) {
  return <MantineProvider>{children}</MantineProvider>;
}

function PanelDeOperaciones() {
  const [operacion, setOperacion] = useState<number | null>(null);
  const aviso = useDismissibleValue(operacion);
  return (
    <main>
      <h1>Panel de operaciones</h1>
      <button onClick={() => setOperacion((actual) => (actual ?? 0) + 1)}>
        Registrar operación
      </button>
      <output data-testid="resultado">
        {operacion ? `resultado-${operacion}` : "sin-resultado"}
      </output>
      {aviso.visible && (
        <FeedbackAlert
          semantic="success"
          title="Resultado confirmado"
          onDismiss={aviso.dismiss}
        >
          La operación {operacion} quedó confirmada.
        </FeedbackAlert>
      )}
      <FeedbackAlert semantic="warning" title="Aviso crítico">
        Este aviso no se descarta.
      </FeedbackAlert>
    </main>
  );
}

function PanelConResultadoRepetido() {
  const [token, setToken] = useState(0);
  const aviso = useDismissibleValue("mismo-id", token);
  return (
    <main>
      <h1>Panel de reintentos</h1>
      <button onClick={() => setToken((actual) => actual + 1)}>
        Registrar operación
      </button>
      {aviso.visible && (
        <FeedbackAlert
          semantic="success"
          title="Resultado confirmado"
          onDismiss={aviso.dismiss}
        >
          Resultado repetido.
        </FeedbackAlert>
      )}
    </main>
  );
}

describe("FeedbackAlert descartable", () => {
  it("permite contraer un error conservando su resumen sin callback", async () => {    render(
      <RenderizaConMantine>
        <FeedbackAlert semantic="error" title="Consulta no disponible">
          Error persistente.
        </FeedbackAlert>
      </RenderizaConMantine>,
    );
    expect(screen.getByRole("alert")).toBeTruthy();
    await userEvent.click(screen.getByRole("button", { name: "Cerrar mensaje" }));
    expect(screen.getByRole("alert")).toBeTruthy();
    expect(screen.queryByText("Error persistente.")).toBeNull();
    expect(screen.getByRole("button", { name: "Mostrar mensaje" })).toBeTruthy();
  });

  it("cierra el mensaje sin afectar el resultado de la operación", async () => {
    const user = userEvent.setup();
    render(
      <RenderizaConMantine>
        <PanelDeOperaciones />
      </RenderizaConMantine>,
    );

    await user.click(screen.getByRole("button", { name: "Registrar operación" }));
    expect(screen.getByText(/quedó confirmada/)).toBeTruthy();
    expect(screen.getByTestId("resultado").textContent).toBe("resultado-1");

    await user.click(
      screen.getByRole("button", { name: "Cerrar mensaje: Resultado confirmado" }),
    );

    expect(screen.queryByText(/quedó confirmada/)).toBeNull();
    expect(screen.getByTestId("resultado").textContent).toBe("resultado-1");
    expect(screen.getByText("Aviso crítico")).toBeTruthy();
  });

  it("vuelve a mostrar la notificación tras una operación nueva", async () => {
    const user = userEvent.setup();
    render(
      <RenderizaConMantine>
        <PanelDeOperaciones />
      </RenderizaConMantine>,
    );

    await user.click(screen.getByRole("button", { name: "Registrar operación" }));
    await user.click(
      screen.getByRole("button", { name: "Cerrar mensaje: Resultado confirmado" }),
    );
    expect(screen.queryByText(/quedó confirmada/)).toBeNull();

    await user.click(screen.getByRole("button", { name: "Registrar operación" }));
    expect(screen.getByText(/La operación 2 quedó confirmada/)).toBeTruthy();
    expect(screen.getByTestId("resultado").textContent).toBe("resultado-2");
  });

  it("se opera con teclado y mantiene un foco razonable al cerrar", async () => {
    const user = userEvent.setup();
    render(
      <RenderizaConMantine>
        <PanelDeOperaciones />
      </RenderizaConMantine>,
    );

    await user.click(screen.getByRole("button", { name: "Registrar operación" }));
    const cerrar = screen.getByRole("button", {
      name: "Cerrar mensaje: Resultado confirmado",
    });
    cerrar.focus();
    expect(document.activeElement).toBe(cerrar);
    await user.keyboard("{Enter}");

    await waitFor(() => {
      expect(screen.queryByText(/quedó confirmada/)).toBeNull();
      expect(document.activeElement).toBe(
        screen.getByRole("heading", { name: "Panel de operaciones" }),
      );
    });
  });

  it("mantiene el descarte tras un rerender sin duplicar el mensaje", async () => {
    const user = userEvent.setup();
    const { rerender } = render(
      <RenderizaConMantine>
        <PanelDeOperaciones />
      </RenderizaConMantine>,
    );

    await user.click(screen.getByRole("button", { name: "Registrar operación" }));
    expect(screen.getAllByText(/quedó confirmada/)).toHaveLength(1);
    await user.click(
      screen.getByRole("button", { name: "Cerrar mensaje: Resultado confirmado" }),
    );

    rerender(
      <RenderizaConMantine>
        <PanelDeOperaciones />
      </RenderizaConMantine>,
    );

    expect(screen.queryByText(/quedó confirmada/)).toBeNull();
    expect(screen.getAllByText("Aviso crítico")).toHaveLength(1);
  });

  it("no hace descartable un resultado incierto ni una validación", async () => {
    render(
      <RenderizaConMantine>
        <FeedbackAlert semantic="warning" title="Verificación no concluyente">
          La operación pudo haberse aplicado. Debe verificarse antes de repetir.
        </FeedbackAlert>
        <FeedbackAlert semantic="info" dismissBehavior="collapse" title="Solicitud recibida">
          La admisión no equivale a una operación terminada.
        </FeedbackAlert>
      </RenderizaConMantine>,
    );

    for (const close of screen.getAllByRole("button", { name: /Cerrar mensaje/ })) await userEvent.click(close);
    expect(screen.getByText("Verificación no concluyente")).toBeTruthy();
    expect(screen.getByText("Solicitud recibida")).toBeTruthy();
  });

  it("enfoca la sección del aviso y no el inicio del documento", async () => {
    function PantallaConSeccion() {
      const [visible, setVisible] = useState(true);
      return (
        <main>
          <h1>Panel</h1>
          <p>Contenido previo.</p>
          <section>
            <h2>Mensajes descartables</h2>
            {visible && (
              <FeedbackAlert
                semantic="success"
                title="Operación confirmada"
                onDismiss={() => setVisible(false)}
              >
                Resultado confirmado.
              </FeedbackAlert>
            )}
          </section>
        </main>
      );
    }
    const user = userEvent.setup();
    render(
      <RenderizaConMantine>
        <PantallaConSeccion />
      </RenderizaConMantine>,
    );

    await user.click(
      screen.getByRole("button", { name: "Cerrar mensaje: Operación confirmada" }),
    );

    await waitFor(() => {
      expect(document.activeElement).toBe(
        screen.getByRole("heading", { name: "Mensajes descartables" }),
      );
    });
  });

  it("conserva el rol alert/status y las acciones de recuperación", async () => {
    const recuperar = vi.fn();
    const user = userEvent.setup();
    render(
      <RenderizaConMantine>
        <FeedbackAlert
          semantic="error"
          title="No se pudo consultar"
          actions={<button onClick={recuperar}>Volver a consultar</button>}
        >
          Error persistente.
        </FeedbackAlert>
      </RenderizaConMantine>,
    );

    expect(screen.getByRole("alert")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: /Cerrar mensaje/ }));
    await user.click(screen.getByRole("button", { name: "Mostrar mensaje" }));
    expect(screen.getByRole("alert")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Volver a consultar" }));
    expect(recuperar).toHaveBeenCalledOnce();
  });

  it("vuelve a notificar operaciones sucesivas aunque el valor sea el mismo", async () => {
    const user = userEvent.setup();
    render(
      <RenderizaConMantine>
        <PanelConResultadoRepetido />
      </RenderizaConMantine>,
    );

    await user.click(
      screen.getByRole("button", { name: "Cerrar mensaje: Resultado confirmado" }),
    );
    expect(screen.queryByText("Resultado repetido.")).toBeNull();

    // Nueva operación con el mismo valor: el token cambia y el aviso reaparece.
    await user.click(screen.getByRole("button", { name: "Registrar operación" }));
    expect(screen.getByText("Resultado repetido.")).toBeTruthy();
  });
});
