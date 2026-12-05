import { lazy, Suspense, useContext, type ReactNode } from "react";
import {
  createBrowserRouter,
  Link,
  Navigate,
  RouterProvider,
  useLocation,
} from "react-router-dom";
import { Anchor, Stack } from "@mantine/core";
import { ContextNote, PageSkeleton } from "../../components/shared";
import { ApplicationShell } from "../layout/ApplicationShell";
import { NotFoundPage } from "../pages/NotFoundPage";
import { demoRoutes } from "./demoRoutes";
import { productRoutes } from "./productRoutes";
import { RequireSession } from "./RequireSession";
import { LoginPage } from "../../features/auth/pages/LoginPage";
import { DataModeContext } from "../config/DataModeContext";
import { AdminApiContext } from "../config/AdminApiContext";
import { consultaEntries, consultaHref } from "./publicReadEntries";
import { RouteErrorPage } from "./RouteErrorPage";

const G6ReadDemoApp = lazy(() =>
  import("../../features/catalog/pages/G6ReadDemoApp").then((module) => ({
    default: module.G6ReadDemoApp,
  })),
);
const ReadOnlyPage = lazy(() =>
  import("../../features/reads/ReadOnlyPage").then((module) => ({
    default: module.ReadOnlyPage,
  })),
);

function PublicReadEntry({ children }: { children: ReactNode }) {
  const mode = useContext(DataModeContext);
  const adminApi = useContext(AdminApiContext);
  const { pathname } = useLocation();
  const entry = consultaEntries[pathname];
  if (mode !== "api" || !entry || adminApi) return children;
  return (
    <Stack gap="md">
      <ContextNote title="Limitación del contrato administrativo:">
        {`${entry.limitation} `}
        <Anchor component={Link} to={consultaHref(entry.operationId)}>
          Abrir en Consultas de los módulos
        </Anchor>
        .
      </ContextNote>
      {children}
    </Stack>
  );
}

const router = createBrowserRouter([
  { path: "/login", element: <LoginPage /> },
  ...(import.meta.env.VITE_G6_READ_DEMO === "true"
    ? [
        {
          path: "/demo/g6/*",
          element: (
            <Suspense fallback={<PageSkeleton variant="list" label="Cargando catálogo…" />}>
              <G6ReadDemoApp />
            </Suspense>
          ),
        },
      ]
    : []),
  {
    element: <RequireSession />,
    errorElement: <RouteErrorPage />,
    children: [
      {
        element: <ApplicationShell />,
        children: [
          { path: "/", element: <Navigate to="/productos" replace /> },
          ...productRoutes.map((route) => ({
            ...route,
            element: <PublicReadEntry>{route.element}</PublicReadEntry>,
          })),
          {
            path: "/consultas",
            element: (
              <Suspense fallback={<PageSkeleton variant="list" label="Cargando consultas…" />}>
                <ReadOnlyPage />
              </Suspense>
            ),
          },
          ...(import.meta.env.DEV ? demoRoutes : []),
          { path: "*", element: <NotFoundPage /> },
        ],
      },
    ],
  },
]);

export function AppRoutes() {
  return <RouterProvider router={router} />;
}
