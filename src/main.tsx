import { clearDashboardPreferences } from "./features/inventory/services/dashboardPreferences";
import { StrictMode, lazy, Suspense } from "react";
import { createRoot } from "react-dom/client";
import { MantineProvider } from "@mantine/core";
import { BrowserRouter, Routes, Route } from "react-router-dom";
import "@mantine/core/styles.css";
import "@fontsource/inter/latin-400.css";
import "@fontsource/inter/latin-500.css";
import "@fontsource/inter/latin-600.css";
import "@fontsource/inter/latin-700.css";
import "@fontsource/oswald/latin-700.css";
import { theme, cssVariablesResolver } from "./theme/theme";
import "./theme/global.css";
import { createOptionalAuthSession } from "./app/config/authSessionRuntime";
import { AuthSessionContext } from "./app/config/AuthSessionContext";
import { resolveDataMode } from "./app/config/dataMode";
import { AuthEntry } from "./features/auth/components/AuthEntry";
import { canAdminister } from "./features/auth/authorization";
import { setMockIdentity } from "./features/shared/mockIdentity";
import { loginDestination } from "./app/routes/loginDestination";
import { resolveGatewayOrigin, resolveG7ApiBase, supportsAdministrativeContracts } from "./app/config/gatewayOrigin";

const root = createRoot(document.getElementById("root")!);
const mode = resolveDataMode(import.meta.env.VITE_DATA_MODE, import.meta.env.DEV);
const productionOrigin = import.meta.env.VITE_PRODUCTION_ORIGIN as string | undefined;
const gatewayOrigin = resolveGatewayOrigin(import.meta.env.VITE_GATEWAY_ORIGIN as string | undefined, location, import.meta.env.PROD, { productionOrigin });
const securityApiBase = resolveG7ApiBase(import.meta.env.VITE_G7_API_BASE as string | undefined, location, import.meta.env.PROD, { productionOrigin });
const adminApiEnabled = supportsAdministrativeContracts(import.meta.env.VITE_G6_ADMIN_API_ENABLED === "true", gatewayOrigin);
// Public URLs from the same configuration consumed by the transports. The gate
// compares these values with independent approvals, then restricts real traffic.
const integrations = document.createElement("meta");
integrations.name = "g6-auth-integrations";
integrations.content = JSON.stringify({ g7ApiBase: securityApiBase ?? null, gatewayOrigin: gatewayOrigin ?? null });
document.head.append(integrations);
let notice: unknown;
try {
  notice = sessionStorage.getItem("g6:session-notice");
  sessionStorage.removeItem("g6:session-notice");
} catch { /* Storage denial only removes the optional feedback, never the guard. */ }
const session = createOptionalAuthSession(securityApiBase, notice === "expired" || notice === "logout" ? notice : undefined);
const publicDemo = import.meta.env.VITE_G6_READ_DEMO === "true" && (location.pathname === "/demo/g6" || location.pathname.startsWith("/demo/g6/"));
const bypass = import.meta.env.DEV && mode === "mock" && location.pathname !== "/login";
let identity: string | null = null;
let starting = false;
function start() {
  if (starting) return;
  starting = true;
  void import("./startApplication").then(module => module.startApplication(root, mode, session, gatewayOrigin, securityApiBase, adminApiEnabled)).catch(() => {
    root.render(<MantineProvider theme={theme} cssVariablesResolver={cssVariablesResolver}><div role="alert"><p>No se pudo cargar la aplicación. Puede haber una nueva versión disponible.</p><button onClick={() => location.reload()}>Recargar aplicación</button></div></MantineProvider>);
  });
}
// Providers are rebuilt only after G7 confirms restoration; browser storage is
// never trusted for roles. Logout revocation uses keepalive in G7Session.
session?.subscribe(() => {
  const user = session.snapshot().user;
  if (identity && (user?.id !== identity || !canAdminister(user))) {
    // Expiration closes protected routes through RequireSession while keeping
    // in-memory drafts for reauthentication by this same identity. Explicit
    // logout or a different authenticated identity discards the whole realm.
    clearDashboardPreferences();
    if (!user && session.snapshot().noticeSemantic !== "info") return;
    try { sessionStorage.setItem("g6:session-notice", session.snapshot().noticeSemantic === "info" ? "logout" : "expired"); } catch { /* Optional feedback only. */ }
    history.replaceState(null, "", "/login");
    location.reload();
    return;
  }
  if (user && canAdminister(user) && !identity) {
    identity = user.id;
    setMockIdentity(user.id);
    const from = location.pathname === "/login" ? history.state?.usr?.from : location.pathname + location.search + location.hash;
    history.replaceState(null, "", loginDestination(from));
    start();
  }
});
async function bootstrap() {
  if (bypass) { start(); return; }
  if (!publicDemo && session) {
    root.render(<p role="status">Restaurando sesión…</p>);
    await session.restore();
    if (identity) return;
    clearDashboardPreferences();
  }
  if (!publicDemo && location.pathname !== "/login") {
    const from = location.pathname + location.search + location.hash;
    history.replaceState({ usr: { from }, key: "login", idx: 0 }, "", "/login");
  }
  const PublicDemo = lazy(() => import("./features/catalog/pages/G6ReadDemoApp").then(module => ({ default: module.G6ReadDemoApp })));
  root.render(<StrictMode><MantineProvider theme={theme} cssVariablesResolver={cssVariablesResolver} forceColorScheme="light">
    <AuthSessionContext.Provider value={session}><BrowserRouter><Routes>
      {publicDemo && <Route path="/demo/g6/*" element={<Suspense fallback={<p role="status">Cargando catálogo…</p>}><PublicDemo /></Suspense>} />}
      <Route path="*" element={<AuthEntry />} />
    </Routes></BrowserRouter></AuthSessionContext.Provider>
  </MantineProvider></StrictMode>);
}
void bootstrap();
