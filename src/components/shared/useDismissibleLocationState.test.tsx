// @vitest-environment jsdom
import { MantineProvider } from "@mantine/core";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, expect, it } from "vitest";
import {
  MemoryRouter,
  useLocation,
  useNavigate,
} from "react-router-dom";
import { FeedbackAlert } from "./FeedbackAlert";
import { useDismissibleLocationState } from "./useDismissibleLocationState";

Object.defineProperty(window, "matchMedia", {
  writable: true,
  value: () => ({
    matches: false,
    addEventListener: () => {},
    removeEventListener: () => {},
  }),
});

afterEach(cleanup);

function PantallaConAviso() {
  const aviso = useDismissibleLocationState("saved");
  const location = useLocation();
  const navigate = useNavigate();
  return (
    <main>
      <h1>Cupones</h1>
      <output data-testid="search">{location.search}</output>
      <output data-testid="focus">{String(location.state?.focusState)}</output>
      <button
        onClick={() =>
          navigate("/cupones?filtro=activo&pagina=2", {
            state: { saved: true, focusState: true },
          })
        }
      >
        Guardar cupón
      </button>
      {aviso.visible && (
        <FeedbackAlert
          semantic="success"
          title="Cupón guardado"
          onDismiss={aviso.dismiss}
        >
          La propuesta quedó guardada.
        </FeedbackAlert>
      )}
    </main>
  );
}

it("descarta la señal de éxito sin perder parámetros ni otro estado de navegación", async () => {
  const user = userEvent.setup();
  render(
    <MantineProvider>
      <MemoryRouter
        initialEntries={[
          {
            pathname: "/cupones",
            search: "?filtro=activo&pagina=2",
            state: { saved: true, focusState: true },
          },
        ]}
      >
        <PantallaConAviso />
      </MemoryRouter>
    </MantineProvider>,
  );

  expect(screen.getByText("La propuesta quedó guardada.")).toBeTruthy();
  expect(screen.getByTestId("search").textContent).toBe(
    "?filtro=activo&pagina=2",
  );
  expect(screen.getByTestId("focus").textContent).toBe("true");

  await user.click(
    screen.getByRole("button", { name: "Cerrar mensaje: Cupón guardado" }),
  );

  expect(screen.queryByText("La propuesta quedó guardada.")).toBeNull();
  expect(screen.getByTestId("search").textContent).toBe(
    "?filtro=activo&pagina=2",
  );
  expect(screen.getByTestId("focus").textContent).toBe("true");
});

it("vuelve a mostrar el aviso cuando una navegación nueva lo declara", async () => {
  const user = userEvent.setup();
  render(
    <MantineProvider>
      <MemoryRouter
        initialEntries={[
          {
            pathname: "/cupones",
            search: "?filtro=activo&pagina=2",
            state: { saved: true, focusState: true },
          },
        ]}
      >
        <PantallaConAviso />
      </MemoryRouter>
    </MantineProvider>,
  );

  await user.click(
    screen.getByRole("button", { name: "Cerrar mensaje: Cupón guardado" }),
  );
  expect(screen.queryByText("La propuesta quedó guardada.")).toBeNull();

  await user.click(screen.getByRole("button", { name: "Guardar cupón" }));
  expect(screen.getByText("La propuesta quedó guardada.")).toBeTruthy();
});
