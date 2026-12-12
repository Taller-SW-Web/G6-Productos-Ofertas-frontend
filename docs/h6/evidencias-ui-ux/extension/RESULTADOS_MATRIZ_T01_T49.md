# Matriz de Verificación T-01 a T-49 — Resultados de Ejecución

Resultados verificados sobre la implementación completa de la extensión UI/UX H6 (`UIUX-01` a `UIUX-06`) en Chromium (`1440×900`, `1024×900`, `768×800`, `375×812`, `320×740`) con `VITE_DATA_MODE=mock` y compilación `mock`/`api` verificada en local.

| ID | Requisito | Escenario | Estado | Verificación y evidencia |
|---|---|---|---|---|
| T-01 | UIUX-01 | Cambiar entre módulos | **PASS** | `ui-ux-extension-h6.spec.ts` (UIUX-01) · [`E02`](E02-navegacion-fade-y-reduced-motion.gif) |
| T-02 | UIUX-01 | Cambiar pestañas internas | **PASS** | `ui-ux-extension-h6.spec.ts` (`/foundation/pricing` `Tabs`) · [`E02`](E02-navegacion-fade-y-reduced-motion.gif) |
| T-03 | UIUX-01 | Navegación repetida rápida | **PASS** | `ui-ux-extension-h6.spec.ts` (5 cambios consecutivos; opacidad final `1`, shell montado) · [`E02`](E02-navegacion-fade-y-reduced-motion.gif) |
| T-04 | UIUX-01/UIUX-05 | Navegar con formulario sin guardar | **PASS** | `ui-ux-extension-h6.spec.ts` (`/productos/nuevo` `UnsavedChangesModal` conserva borrador) · [`E02`](E02-navegacion-fade-y-reduced-motion.gif) |
| T-05 | UIUX-02 | Hover en sidebar | **PASS** | `ui-ux-extension-h6.spec.ts` (`aria-current="page"` y `data-active="true"` persistentes) · [`E03`](E03-estados-interactivos-claro-oscuro.gif) |
| T-06 | UIUX-02 | Hover en botones y acciones | **PASS** | `ui-ux-extension-h6.spec.ts` (`transition-duration: 0.15s`), `foundation.spec.ts` · [`E03`](E03-estados-interactivos-claro-oscuro.gif) |
| T-07 | UIUX-02 | Controles disabled | **PASS** | `ui-ux-extension-h6.spec.ts` (`Limpiar filtros` disabled con `cursor: not-allowed`) · [`E03`](E03-estados-interactivos-claro-oscuro.gif) |
| T-08 | UIUX-02/UIUX-05 | Navegar mediante teclado | **PASS** | `ui-ux-extension-h6.spec.ts` (`focus-visible` sólido en claro y oscuro) · [`E03`](E03-estados-interactivos-claro-oscuro.gif) / [`E06`](E06-recorrido-sin-mouse-teclado.gif) |
| T-09 | UIUX-03 | Contraer sidebar desktop | **PASS** | `ui-ux-extension-h6.spec.ts` (`256px` → `72px` con Enter, tooltips activos) · [`E04`](E04-sidebar-tooltips-submenus-movil-resize.gif) |
| T-10 | UIUX-03 | Expandir sidebar desktop | **PASS** | `ui-ux-extension-h6.spec.ts` (`72px` → `256px`, nombres completos visibles) · [`E04`](E04-sidebar-tooltips-submenus-movil-resize.gif) |
| T-11 | UIUX-03 | Recargar con sidebar contraído | **PASS** | `ui-ux-extension-h6.spec.ts` (`g6:ui:preferences:v1` restaura `72px`) · [`E04`](E04-sidebar-tooltips-submenus-movil-resize.gif) |
| T-12 | UIUX-03 | Abrir y cerrar menú móvil | **PASS** | `ui-ux-extension-h6.spec.ts` + `auth-general.spec.ts` (`Burger`, `Escape`, clic exterior y navegación) · [`E04`](E04-sidebar-tooltips-submenus-movil-resize.gif) |
| T-13 | UIUX-03 | Cambiar escritorio a móvil y regresar | **PASS** | `ui-ux-extension-h6.spec.ts` (`1440 → 768 → 375 → 1024`, preferencia desktop `72px` conservada) · [`E04`](E04-sidebar-tooltips-submenus-movil-resize.gif) |
| T-14 | UIUX-04 | Primera visita sin preferencia | **PASS** | `uiPreferences.test.ts` + `ui-ux-extension-h6.spec.ts` (`emulateMedia({ colorScheme: "dark" })` inicia en `light`) · [`E05`](E05-claro-oscuro/007-productos-lista.png) |
| T-15 | UIUX-04 | Alternar claro/oscuro | **PASS** | `ui-ux-extension-h6.spec.ts` (cambio sin recarga, transición `180ms`) · [`E05`](E05-claro-oscuro/007-productos-lista.png) |
| T-16 | UIUX-04 | Recargar en tema oscuro | **PASS** | `ui-ux-extension-h6.spec.ts` + `public/theme-init.js` (sin destello claro) · [`E05`](E05-claro-oscuro/007-productos-lista.png) |
| T-17 | UIUX-04 | Recorrer rutas en ambos temas | **PASS** | Recorrido automatizado de 89 rutas (`178` vistas, `0` errores, `0` overflow) · [`E05-claro-oscuro/`](E05-claro-oscuro/) |
| T-18 | UIUX-04 | Modales, gráficos y notificaciones | **PASS** | Capturas comparativas `S01`, `083-inventario-dashboard`, `087-foundation-estados` · [`E05`](E05-claro-oscuro/S01-modal-unsaved.png) |
| T-19 | UIUX-01/02/03/04 | prefers-reduced-motion | **PASS** | `ui-ux-extension-h6.spec.ts` (`animationName: "none"` y `@media (prefers-reduced-motion: reduce)`) · [`E02`](E02-navegacion-fade-y-reduced-motion.gif) / [`E06`](E06-recorrido-sin-mouse-teclado.gif) |
| T-20 | UIUX-03/04 | 375, 768, 1024 y 1440 px | **PASS** | `ui-ux-extension-h6.spec.ts` + `auth-general.spec.ts` (`boundingBox` de selector/botones y `scrollWidth <= innerWidth` en 320/375/768/1024 px, ambos estados) · [`S04`](E05-claro-oscuro/S04-mobile-375-dashboard.png) / [`S05`](E05-claro-oscuro/S05-mobile-375-drawer.png) |
| T-21 | UIUX-04 | Loading, empty, error | **PASS** | `h6-inventario-entrega.spec.ts` + `S02` + `S03` + `087-foundation-estados` · [`S03`](E05-claro-oscuro/S03-empty-search.png) |
| T-22 | Todos | Regresión y CI de frontend | **PASS (local) / CI en PR** | `gitleaks 8.30.1` (`exit 0`), `typecheck`, `lint`, `npm test` (1116), scripts (96), `smoke` (10), `pricing` (7) y 96 Playwright PASS (incluye contrastes WCAG AA y Drawer); CI en PR #128 sobre el nuevo HEAD |
| T-23 | UIUX-03 | Hover icono sidebar contraído | **PASS** | `ui-ux-extension-h6.spec.ts` (tooltip con nombre idéntico y alcanzable por puntero) · [`E04`](E04-sidebar-tooltips-submenus-movil-resize.gif) |
| T-24 | UIUX-03/05 | Tab a icono sidebar contraído | **PASS** | `ui-ux-extension-h6.spec.ts` (tooltip visible inmediatamente + `focus-visible`) · [`E04`](E04-sidebar-tooltips-submenus-movil-resize.gif) / [`E06`](E06-recorrido-sin-mouse-teclado.gif) |
| T-25 | UIUX-03/05 | Escape en tooltip | **PASS** | `ui-ux-extension-h6.spec.ts` (cierra tooltip manteniendo foco en el icono) · [`E04`](E04-sidebar-tooltips-submenus-movil-resize.gif) |
| T-26 | UIUX-03 | Tooltip cerca del borde | **PASS** | `ui-ux-extension-h6.spec.ts` (`1440×600`, icono `SEO` contenido en viewport sin recorte) · [`E04`](E04-sidebar-tooltips-submenus-movil-resize.gif) |
| T-27 | UIUX-05 | Tab por formulario de productos | **PASS** | `ui-ux-extension-h6.spec.ts` (`/productos/nuevo`, orden lógico entre campos y acciones) · [`E06`](E06-recorrido-sin-mouse-teclado.gif) |
| T-28 | UIUX-05 | Shift+Tab por formulario | **PASS** | `ui-ux-extension-h6.spec.ts` (retroceso lógico verificado) · [`E06`](E06-recorrido-sin-mouse-teclado.gif) |
| T-29 | UIUX-05 | Enter en formulario válido | **PASS** | `ux-p0.spec.ts` + `auth-general.spec.ts` + `useSingleFlightAction` (sin envío duplicado) · [`E06`](E06-recorrido-sin-mouse-teclado.gif) |
| T-30 | UIUX-05 | Enter en textarea | **PASS** | `ui-ux-extension-h6.spec.ts` (`Descripción comercial` inserta `\n` sin enviar) · [`E06`](E06-recorrido-sin-mouse-teclado.gif) |
| T-31 | UIUX-05 | Espacio en checkbox/botón | **PASS** | `ui-ux-extension-h6.spec.ts` + `auth-general.spec.ts` (checkbox y Burger con `Space`) · [`E06`](E06-recorrido-sin-mouse-teclado.gif) |
| T-32 | UIUX-05 | Teclado en pestañas internas | **PASS** | `ui-ux-extension-h6.spec.ts` (`ArrowRight`/`Home`/`End` en `PricingPatternsPage`) · [`E02`](E02-navegacion-fade-y-reduced-motion.gif) |
| T-33 | UIUX-05 | Abrir modal y Tab | **PASS** | `h6-inventario-entrega.spec.ts` + `ui-ux-extension-h6.spec.ts` (foco contenido en modal Mantine) · [`E06`](E06-recorrido-sin-mouse-teclado.gif) |
| T-34 | UIUX-05 | Escape en modal | **PASS** | `ui-ux-extension-h6.spec.ts` (`ReceiveTransferModal` dispara `UnsavedChangesModal` y restaura) · [`E06`](E06-recorrido-sin-mouse-teclado.gif) |
| T-35 | UIUX-03/05 | Navegar sidebar sin mouse | **PASS** | `ui-ux-extension-h6.spec.ts` (`Submenú de Catálogo` abierto con Enter, navegación a hijos, Escape retorna foco) · [`E04`](E04-sidebar-tooltips-submenus-movil-resize.gif) |
| T-36 | UIUX-05 | Filtros y dropdowns | **PASS** | `h6-inventario-entrega.spec.ts` + `foundation.spec.ts` (controles `Select` y `TextInput` nativos/Mantine) · [`E06`](E06-recorrido-sin-mouse-teclado.gif) |
| T-37 | UIUX-02/05 | Acciones en tablas | **PASS** | `ui-ux-extension-h6.spec.ts` + auditoría de repo (cero acciones ocultas por hover; foco y Enter en `/promociones`) · [`E06`](E06-recorrido-sin-mouse-teclado.gif) |
| T-38 | UIUX-05 | Cerrar notificaciones | **PASS** | `FeedbackAlert.test.tsx` + `ui-ux-extension-h6.spec.ts` (activación determinista por teclado y cierre con `Enter` y `Space` verificando desaparición y foco) · [`E06`](E06-recorrido-sin-mouse-teclado.gif) |
| T-39 | UIUX-03/04/05 | Navegar en tema oscuro | **PASS** | `ui-ux-extension-h6.spec.ts` (`UIUX-04 (P1-04)`: contrastes reales >= 4.5:1 texto/título/badge y >= 3:1 icono/borde en `Alert`, tooltips y `focus-visible`) · [`E05`](E05-claro-oscuro/011-productos-preparacion.png) |
| T-40 | UIUX-05 | Completar flujo funcional sin mouse | **PASS** | `ui-ux-extension-h6.spec.ts` (`T-40 (P1-03)`: recorrido 100% keyboard-only sin `.click()`/`.fill()`/`.focus()` desde `/productos` a creación de producto y modal con `Escape`) · [`E06`](E06-recorrido-sin-mouse-teclado.gif) |
| T-41 | UIUX-05 | Errores de validación | **PASS** | `ui-ux-extension-h6.spec.ts` + `ux-p0.spec.ts` (`FormErrorSummary` + `aria-invalid`/`aria-describedby` + valores conservados) · [`S02`](E05-claro-oscuro/S02-form-validation.png) |
| T-42 | UIUX-01..05 | Movimiento reducido | **PASS** | `ui-ux-extension-h6.spec.ts` + `ux-p0.spec.ts` (`@media (prefers-reduced-motion: reduce)`) · [`E02`](E02-navegacion-fade-y-reduced-motion.gif) |
| T-43 | UIUX-05 | Skip link | **PASS** | `ui-ux-extension-h6.spec.ts` (`Saltar al contenido principal` primer Tab, mueve foco a `#contenido`) · [`E06`](E06-recorrido-sin-mouse-teclado.gif) |
| T-44 | UIUX-05 | Cambios ruta/panel | **PASS** | `ui-ux-extension-h6.spec.ts` (`RouteTransition` enfoca `h1` destino tras navegación SPA sin robar foco en filtros) · [`E06`](E06-recorrido-sin-mouse-teclado.gif) |
| T-45 | UIUX-06 | Favicon oficial visible en la pestaña del navegador | **PASS** | `ui-ux-extension-h6.spec.ts` + `E08-verificacion-favicon.md` (`INKA_ATHLETICS.svg` + título preservado) · [`E08`](E08-favicon-login-y-rutas.png) |
| T-46 | UIUX-06 | Login, navegación interna y recarga directa de rutas | **PASS** | `ui-ux-extension-h6.spec.ts` + `vite preview` (`/login`, `/productos`, `/inventario/dashboard`, `/ruta-inexistente`) · [`E08`](E08-favicon-login-y-rutas.png) |
| T-47 | UIUX-06 | Legibilidad visual en 16 × 16 y 32 × 32 sobre contextos claros y oscuros | **PASS** | Emblema `#1B1812` con borde `#495057` verificado visualmente en ambos contextos · [`E08`](E08-favicon-login-y-rutas.png) |
| T-48 | UIUX-06 | Resolución de recursos tras compilar | **PASS** | `npm run build` + `vite preview`: `/favicon.svg`, `/favicon-32x32.png`, `/favicon-16x16.png`, `/apple-touch-icon.png` HTTP `200` |
| T-49 | UIUX-06 | Carga inicial y actualización de caché | **PASS** | `vite preview` + recarga directa; `vercel.json` sirve `index.html` con `no-cache, no-store` y archivos públicos actualizados |

**Resumen:** `49/49 PASS`, `0 FAIL`, `0 NO APLICA` (en alcance técnico local/mock; la verificación en CI GitHub Actions se ejecuta al pasar el PR a Ready for Review y la certificación WCAG integral con lector humano permanece fuera de alcance según §1 de la especificación).
