# E-01 — Inventario de rutas, patrones y componentes UI/UX H6

Inventario real del código fuente de `G6-Productos-Ofertas-frontend` (`src/app/routes/AppRoutes.tsx`, `src/app/routes/productRoutes.tsx`, `src/app/routes/demoRoutes.tsx`).

## 1. Cobertura por componente compartido y patrón transversal

| Categoría / Patrón | Componentes reales | Requisitos cubiertos | Pruebas automatizadas | Evidencia | Limitación / vacío conocido |
|---|---|---|---|---|---|
| Shell, Header y Skip link | `ApplicationShell.tsx`, `ThemeToggle.tsx`, `app.module.css` | UIUX-02, UIUX-03, UIUX-04, UIUX-05 | `ui-ux-extension-h6.spec.ts`, `auth-general.spec.ts` | `E03`, `E04`, `E05`, `E06` | Ninguno en ámbito frontend mock/local |
| Navegación y Sidebar adaptable | `ApplicationNavigation.tsx`, `CollapsedNavTooltip.tsx`, `useCollapsedTooltip.ts`, `navigation.ts` | UIUX-02, UIUX-03, UIUX-05 | `ui-ux-extension-h6.spec.ts`, `visual-castilla.spec.ts` | `E03`, `E04`, `E06` | Ninguno |
| Transición SPA y foco post-ruta | `RouteTransition.tsx`, `global.css` | UIUX-01, UIUX-05 | `ui-ux-extension-h6.spec.ts` | `E02`, `E06` | Ninguno |
| Preferencias y Tema Claro/Oscuro | `uiPreferences.ts`, `UiPreferencesProvider.tsx`, `tokens.ts`, `theme.ts`, `public/theme-init.js` | UIUX-03, UIUX-04 | `uiPreferences.test.ts`, `ui-ux-extension-h6.spec.ts` | `E05`, `E05-claro-oscuro/*` | Certificación WCAG 2.2 AA con lector humano pendiente fuera de alcance |
| Formularios, validación y protección | `FormErrorSummary.tsx`, `UnsavedChangesModal.tsx`, `focusFirstFormError.ts`, `useUnsavedChangesGuard.ts`, `CatalogImageUploadField.tsx` | UIUX-01, UIUX-02, UIUX-04, UIUX-05 | `ux-p0.spec.ts`, `ui-ux-extension-h6.spec.ts`, `ux-p0-primitives.spec.tsx` | `E05/S01`, `E05/S02`, `E06` | Ninguno |
| Tablas, filtros y paginación | `EntityTable.tsx`, `FilterBar.tsx`, `SearchField.tsx`, `LocationDistributionTable.tsx` | UIUX-02, UIUX-04, UIUX-05 | `foundation.spec.ts`, `ui-ux-extension-h6.spec.ts` | `E03`, `E05`, `E06` | Ninguno |
| Pestañas y pasos | `Tabs` (`PricingPatternsPage.tsx`), `Stepper` (`BulkLayout`) | UIUX-01, UIUX-02, UIUX-04, UIUX-05 | `ui-ux-extension-h6.spec.ts` | `E02`, `E05/088-foundation-pricing.png` | Tabs productivas actualmente solo en demo/foundation; patrón global CSS y teclado activo |
| Loading/Skeleton, Empty, Error y Alertas | `PageSkeleton.tsx`, `EmptyState.tsx`, `FeedbackAlert.tsx`, `StatusBadge.tsx`, `DashboardAlerts.tsx` | UIUX-02, UIUX-04, UIUX-05 | `FeedbackAlert.test.tsx`, `h6-inventario-entrega.spec.ts`, `ui-ux-extension-h6.spec.ts` | `E05/S03`, `E05/087-foundation-estados.png`, `E06` | Ninguno |
| Modales, Drawers y Menús | `ConfirmDialog.tsx`, `ReceiveTransferModal.tsx`, `StockDetailDrawer.tsx`, `Menu`, `Select` | UIUX-02, UIUX-03, UIUX-04, UIUX-05 | `h6-inventario-entrega.spec.ts`, `ui-ux-extension-h6.spec.ts` | `E04`, `E05/S01`, `E05/S05`, `E06` | Ninguno |
| Favicon institucional | `public/favicon.svg`, `favicon-16x16.png`, `favicon-32x32.png`, `apple-touch-icon.png`, `index.html` | UIUX-06 | `ui-ux-extension-h6.spec.ts`, `verify-production.mjs` | `E08-favicon-login-y-rutas.png`, `E08-verificacion-favicon.md` | Ninguno |

## 2. Inventario completo de rutas verificadas (89 rutas · 178 vistas Claro/Oscuro)

Todas las rutas fueron renderizadas y capturadas en Chromium a `1440 × 900` tanto en tema Claro como Oscuro (`0` `pageerror`, `0` desbordamientos horizontales).

| # | Grupo | Ruta verificada | Encabezado observado (`h1`) | Requisitos | Evidencia comparativa |
|---|---|---|---|---|---|
| 1 | Auth | `/login` | INICIAR SESIÓN | UIUX-04, UIUX-05, UIUX-06 | [`001-login.png`](E05-claro-oscuro/001-login.png) |
| 2 | Combos | `/combos` | GESTIÓN DE COMBOS | UIUX-01..UIUX-06 | [`002-combos-lista.png`](E05-claro-oscuro/002-combos-lista.png) |
| 3 | Combos | `/combos/nuevo` | CREAR COMBO | UIUX-01..UIUX-06 | [`003-combos-nuevo.png`](E05-claro-oscuro/003-combos-nuevo.png) |
| 4 | Combos | `/combos/combo-001` | DETALLE DEL COMBO | UIUX-01..UIUX-06 | [`004-combos-detalle.png`](E05-claro-oscuro/004-combos-detalle.png) |
| 5 | Combos | `/combos/combo-001/editar` | EDITAR COMBO | UIUX-01..UIUX-06 | [`005-combos-editar.png`](E05-claro-oscuro/005-combos-editar.png) |
| 6 | Combos | `/combos/combo-001/no-disponible` | DETALLE DEL COMBO | UIUX-01..UIUX-06 | [`006-combos-no-disponible.png`](E05-claro-oscuro/006-combos-no-disponible.png) |
| 7 | Catálogo | `/productos` | GESTIÓN DE PRODUCTOS | UIUX-01..UIUX-06 | [`007-productos-lista.png`](E05-claro-oscuro/007-productos-lista.png) |
| 8 | Catálogo | `/productos/nuevo` | CREAR PRODUCTO | UIUX-01..UIUX-06 | [`008-productos-nuevo.png`](E05-claro-oscuro/008-productos-nuevo.png) |
| 9 | Catálogo | `/productos/PROD-RUN-001` | CAMISETA RUNNING ENDURANCE | UIUX-01..UIUX-06 | [`009-productos-detalle.png`](E05-claro-oscuro/009-productos-detalle.png) |
| 10 | Catálogo | `/productos/PROD-RUN-001/editar` | EDITAR: CAMISETA RUNNING ENDURANCE | UIUX-01..UIUX-06 | [`010-productos-editar.png`](E05-claro-oscuro/010-productos-editar.png) |
| 11 | Catálogo | `/productos/PROD-RUN-001/preparacion` | PREPARACIÓN DEL PRODUCTO | UIUX-01..UIUX-06 | [`011-productos-preparacion.png`](E05-claro-oscuro/011-productos-preparacion.png) |
| 12 | Catálogo | `/productos/PROD-RUN-001/activar` | CAMISETA RUNNING ENDURANCE | UIUX-01..UIUX-06 | [`012-productos-activar.png`](E05-claro-oscuro/012-productos-activar.png) |
| 13 | Catálogo | `/productos/PROD-RUN-001/desactivar` | CAMISETA RUNNING ENDURANCE | UIUX-01..UIUX-06 | [`013-productos-desactivar.png`](E05-claro-oscuro/013-productos-desactivar.png) |
| 14 | Catálogo | `/productos/PROD-RUN-001/variantes` | VARIANTES DE CAMISETA RUNNING ENDURANCE | UIUX-01..UIUX-06 | [`014-variantes-lista.png`](E05-claro-oscuro/014-variantes-lista.png) |
| 15 | Catálogo | `/productos/PROD-RUN-001/variantes/nueva` | NUEVA VARIANTE (SKU) | UIUX-01..UIUX-06 | [`015-variantes-nueva.png`](E05-claro-oscuro/015-variantes-nueva.png) |
| 16 | Catálogo | `/productos/PROD-RUN-001/variantes/VAR-RUN-BLA-M` | VARIANTE: CAM-RUN-BLA-M | UIUX-01..UIUX-06 | [`016-variantes-detalle.png`](E05-claro-oscuro/016-variantes-detalle.png) |
| 17 | Catálogo | `/productos/PROD-RUN-001/variantes/VAR-RUN-BLA-M/editar` | EDITAR VARIANTE: CAM-RUN-BLA-M | UIUX-01..UIUX-06 | [`017-variantes-editar.png`](E05-claro-oscuro/017-variantes-editar.png) |
| 18 | Catálogo | `/productos/PROD-RUN-001/variantes/VAR-RUN-BLA-M/preparacion` | PREPARACIÓN DE INVENTARIO: CAM-RUN-BLA-M | UIUX-01..UIUX-06 | [`018-variantes-preparacion.png`](E05-claro-oscuro/018-variantes-preparacion.png) |
| 19 | Precios | `/precios` | GESTIÓN DE PRECIOS | UIUX-01..UIUX-06 | [`019-precios-actual.png`](E05-claro-oscuro/019-precios-actual.png) |
| 20 | Precios | `/precios/editar` | EDITAR PRECIO | UIUX-01..UIUX-06 | [`020-precios-editar.png`](E05-claro-oscuro/020-precios-editar.png) |
| 21 | Precios | `/precios/programaciones` | PROGRAMACIONES DE PRECIO | UIUX-01..UIUX-06 | [`021-precios-programaciones.png`](E05-claro-oscuro/021-precios-programaciones.png) |
| 22 | Precios | `/precios/importar` | IMPORTAR PRECIOS | UIUX-01..UIUX-06 | [`022-precios-importar.png`](E05-claro-oscuro/022-precios-importar.png) |
| 23 | Precios | `/precios/importaciones/batch-001` | RESULTADO DE IMPORTACIÓN | UIUX-01..UIUX-06 | [`023-precios-importacion-lote.png`](E05-claro-oscuro/023-precios-importacion-lote.png) |
| 24 | Precios | `/precios/historico` | PRECIO EN UNA FECHA | UIUX-01..UIUX-06 | [`024-precios-historico.png`](E05-claro-oscuro/024-precios-historico.png) |
| 25 | Auditoría Precios | `/precios/auditoria` | HISTORIAL DE PRECIOS | UIUX-01..UIUX-06 | [`025-auditoria-historial.png`](E05-claro-oscuro/025-auditoria-historial.png) |
| 26 | Auditoría Precios | `/precios/auditoria/asientos/aud-014-mod-01` | HISTORIAL DE PRECIOS | UIUX-01..UIUX-06 | [`026-auditoria-asiento.png`](E05-claro-oscuro/026-auditoria-asiento.png) |
| 27 | Auditoría Precios | `/precios/auditoria/exportar/csv` | EXPORTAR HISTORIAL EN CSV | UIUX-01..UIUX-06 | [`027-auditoria-export-csv.png`](E05-claro-oscuro/027-auditoria-export-csv.png) |
| 28 | Auditoría Precios | `/precios/auditoria/exportar/pdf` | EXPORTAR HISTORIAL EN PDF | UIUX-01..UIUX-06 | [`028-auditoria-export-pdf.png`](E05-claro-oscuro/028-auditoria-export-pdf.png) |
| 29 | Taxonomía | `/categorias` | CATEGORÍAS | UIUX-01..UIUX-06 | [`029-categorias-arbol.png`](E05-claro-oscuro/029-categorias-arbol.png) |
| 30 | Taxonomía | `/categorias/nueva` | CREAR CATEGORÍA | UIUX-01..UIUX-06 | [`030-categorias-nueva.png`](E05-claro-oscuro/030-categorias-nueva.png) |
| 31 | Taxonomía | `/categorias/confirmar-slug` | CREAR CATEGORÍA | UIUX-01..UIUX-06 | [`031-categorias-confirmar-slug.png`](E05-claro-oscuro/031-categorias-confirmar-slug.png) |
| 32 | Taxonomía | `/categorias/calzado` | CALZADO | UIUX-01..UIUX-06 | [`032-categorias-detalle.png`](E05-claro-oscuro/032-categorias-detalle.png) |
| 33 | Taxonomía | `/categorias/calzado/editar` | EDITAR CATEGORÍA | UIUX-01..UIUX-06 | [`033-categorias-editar.png`](E05-claro-oscuro/033-categorias-editar.png) |
| 34 | Taxonomía | `/categorias/calzado/desactivar` | DESACTIVAR CATEGORÍA | UIUX-01..UIUX-06 | [`034-categorias-desactivar.png`](E05-claro-oscuro/034-categorias-desactivar.png) |
| 35 | Taxonomía | `/categorias/calzado/reactivar` | CALZADO | UIUX-01..UIUX-06 | [`035-categorias-reactivar.png`](E05-claro-oscuro/035-categorias-reactivar.png) |
| 36 | Taxonomía | `/caracteristicas` | GESTIÓN DE CARACTERÍSTICAS | UIUX-01..UIUX-06 | [`036-caracteristicas-lista.png`](E05-claro-oscuro/036-caracteristicas-lista.png) |
| 37 | Taxonomía | `/caracteristicas/nueva` | CREAR CARACTERÍSTICA | UIUX-01..UIUX-06 | [`037-caracteristicas-nueva.png`](E05-claro-oscuro/037-caracteristicas-nueva.png) |
| 38 | Taxonomía | `/caracteristicas/talla` | TALLA | UIUX-01..UIUX-06 | [`038-caracteristicas-detalle.png`](E05-claro-oscuro/038-caracteristicas-detalle.png) |
| 39 | Taxonomía | `/caracteristicas/talla/editar` | EDITAR CARACTERÍSTICA | UIUX-01..UIUX-06 | [`039-caracteristicas-editar.png`](E05-claro-oscuro/039-caracteristicas-editar.png) |
| 40 | Taxonomía | `/caracteristicas/talla/valores` | VALORES DE: TALLA | UIUX-01..UIUX-06 | [`040-caracteristicas-valores.png`](E05-claro-oscuro/040-caracteristicas-valores.png) |
| 41 | Taxonomía | `/caracteristicas/talla/estado` | ESTADO DE: TALLA | UIUX-01..UIUX-06 | [`041-caracteristicas-estado.png`](E05-claro-oscuro/041-caracteristicas-estado.png) |
| 42 | Taxonomía | `/tipos-producto` | TIPOS DE PRODUCTO | UIUX-01..UIUX-06 | [`042-tipos-producto-lista.png`](E05-claro-oscuro/042-tipos-producto-lista.png) |
| 43 | Taxonomía | `/tipos-producto/nuevo` | NUEVO TIPO DE PRODUCTO | UIUX-01..UIUX-06 | [`043-tipos-producto-nuevo.png`](E05-claro-oscuro/043-tipos-producto-nuevo.png) |
| 44 | Taxonomía | `/tipos-producto/ropa` | ROPA DE ENTRENAMIENTO | UIUX-01..UIUX-06 | [`044-tipos-producto-detalle.png`](E05-claro-oscuro/044-tipos-producto-detalle.png) |
| 45 | Taxonomía | `/tipos-producto/ropa/asociar` | ASOCIAR CARACTERÍSTICA | UIUX-01..UIUX-06 | [`045-tipos-producto-asociar.png`](E05-claro-oscuro/045-tipos-producto-asociar.png) |
| 46 | Taxonomía | `/tipos-producto/ropa/esquema` | ROPA DE ENTRENAMIENTO | UIUX-01..UIUX-06 | [`046-tipos-producto-esquema.png`](E05-claro-oscuro/046-tipos-producto-esquema.png) |
| 47 | Taxonomía | `/marcas` | MARCAS | UIUX-01..UIUX-06 | [`047-marcas-lista.png`](E05-claro-oscuro/047-marcas-lista.png) |
| 48 | Taxonomía | `/marcas/nueva` | NUEVA MARCA | UIUX-01..UIUX-06 | [`048-marcas-nueva.png`](E05-claro-oscuro/048-marcas-nueva.png) |
| 49 | Taxonomía | `/marcas/nike` | NIKE | UIUX-01..UIUX-06 | [`049-marcas-detalle.png`](E05-claro-oscuro/049-marcas-detalle.png) |
| 50 | Taxonomía | `/marcas/nike/editar` | EDITAR MARCA | UIUX-01..UIUX-06 | [`050-marcas-editar.png`](E05-claro-oscuro/050-marcas-editar.png) |
| 51 | Taxonomía | `/seo` | SEO Y METADATOS | UIUX-01..UIUX-06 | [`051-seo-lista.png`](E05-claro-oscuro/051-seo-lista.png) |
| 52 | Taxonomía | `/seo/cat-ropa` | CONFIGURAR SEO Y METADATOS | UIUX-01..UIUX-06 | [`052-seo-config.png`](E05-claro-oscuro/052-seo-config.png) |
| 53 | Promociones | `/recomendaciones` | VENTA CRUZADA Y UPSELLING | UIUX-01..UIUX-06 | [`053-recomendaciones-lista.png`](E05-claro-oscuro/053-recomendaciones-lista.png) |
| 54 | Promociones | `/recomendaciones/nueva/venta-cruzada` | CREAR REGLA DE VENTA CRUZADA | UIUX-01..UIUX-06 | [`054-recomendaciones-nueva-cross.png`](E05-claro-oscuro/054-recomendaciones-nueva-cross.png) |
| 55 | Promociones | `/recomendaciones/nueva/venta-cruzada/productos` | SELECCIONAR PRODUCTOS RECOMENDADOS | UIUX-01..UIUX-06 | [`055-recomendaciones-nueva-cross-prod.png`](E05-claro-oscuro/055-recomendaciones-nueva-cross-prod.png) |
| 56 | Promociones | `/recomendaciones/nueva/upselling` | CREAR REGLA DE UPSELLING | UIUX-01..UIUX-06 | [`056-recomendaciones-nueva-upsell.png`](E05-claro-oscuro/056-recomendaciones-nueva-upsell.png) |
| 57 | Promociones | `/recomendaciones/nueva/upselling/productos` | SELECCIONAR PRODUCTOS RECOMENDADOS | UIUX-01..UIUX-06 | [`057-recomendaciones-nueva-upsell-prod.png`](E05-claro-oscuro/057-recomendaciones-nueva-upsell-prod.png) |
| 58 | Promociones | `/recomendaciones/mejora-rendimiento` | MEJORA TU RENDIMIENTO | UIUX-01..UIUX-06 | [`058-recomendaciones-detalle.png`](E05-claro-oscuro/058-recomendaciones-detalle.png) |
| 59 | Promociones | `/recomendaciones/mejora-rendimiento/editar` | EDITAR REGLA — MEJORA TU RENDIMIENTO | UIUX-01..UIUX-06 | [`059-recomendaciones-editar.png`](E05-claro-oscuro/059-recomendaciones-editar.png) |
| 60 | Promociones | `/recomendaciones/mejora-rendimiento/editar/productos` | SELECCIONAR PRODUCTOS RECOMENDADOS | UIUX-01..UIUX-06 | [`060-recomendaciones-editar-prod.png`](E05-claro-oscuro/060-recomendaciones-editar-prod.png) |
| 61 | Promociones | `/recomendaciones/mejora-rendimiento/estado` | MEJORA TU RENDIMIENTO | UIUX-01..UIUX-06 | [`061-recomendaciones-estado.png`](E05-claro-oscuro/061-recomendaciones-estado.png) |
| 62 | Promociones | `/promociones` | OFERTAS Y PROMOCIONES | UIUX-01..UIUX-06 | [`062-promociones-lista.png`](E05-claro-oscuro/062-promociones-lista.png) |
| 63 | Promociones | `/promociones/nueva` | CREAR PROMOCIÓN | UIUX-01..UIUX-06 | [`063-promociones-nueva.png`](E05-claro-oscuro/063-promociones-nueva.png) |
| 64 | Promociones | `/promociones/nueva/alcance` | SELECCIONAR ALCANCE | UIUX-01..UIUX-06 | [`064-promociones-nueva-alcance.png`](E05-claro-oscuro/064-promociones-nueva-alcance.png) |
| 65 | Promociones | `/promociones/carrera` | CARRERA DE OCTUBRE | UIUX-01..UIUX-06 | [`065-promociones-detalle.png`](E05-claro-oscuro/065-promociones-detalle.png) |
| 66 | Promociones | `/promociones/carrera/editar` | EDITAR PROMOCIÓN — CARRERA DE OCTUBRE | UIUX-01..UIUX-06 | [`066-promociones-editar.png`](E05-claro-oscuro/066-promociones-editar.png) |
| 67 | Promociones | `/promociones/carrera/editar/alcance` | SELECCIONAR ALCANCE | UIUX-01..UIUX-06 | [`067-promociones-editar-alcance.png`](E05-claro-oscuro/067-promociones-editar-alcance.png) |
| 68 | Promociones | `/promociones/carrera/estado` | CARRERA DE OCTUBRE | UIUX-01..UIUX-06 | [`068-promociones-estado.png`](E05-claro-oscuro/068-promociones-estado.png) |
| 69 | Promociones | `/cupones` | CUPONES DE DESCUENTO | UIUX-01..UIUX-06 | [`069-cupones-lista.png`](E05-claro-oscuro/069-cupones-lista.png) |
| 70 | Promociones | `/cupones/nuevo` | CREAR CUPÓN | UIUX-01..UIUX-06 | [`070-cupones-nuevo.png`](E05-claro-oscuro/070-cupones-nuevo.png) |
| 71 | Promociones | `/cupones/run10` | CUPÓN — RUN10 | UIUX-01..UIUX-06 | [`071-cupones-detalle.png`](E05-claro-oscuro/071-cupones-detalle.png) |
| 72 | Promociones | `/cupones/run10/editar` | EDITAR CUPÓN — RUN10 | UIUX-01..UIUX-06 | [`072-cupones-editar.png`](E05-claro-oscuro/072-cupones-editar.png) |
| 73 | Promociones | `/cupones/run10/estado` | CUPÓN — RUN10 | UIUX-01..UIUX-06 | [`073-cupones-estado.png`](E05-claro-oscuro/073-cupones-estado.png) |
| 74 | Promociones | `/cupones/run10/limites` | LÍMITES Y USO — RUN10 | UIUX-01..UIUX-06 | [`074-cupones-limites.png`](E05-claro-oscuro/074-cupones-limites.png) |
| 75 | Carga masiva | `/carga-masiva` | CARGA MASIVA DE PRODUCTOS | UIUX-01..UIUX-06 | [`075-carga-masiva-subir.png`](E05-claro-oscuro/075-carga-masiva-subir.png) |
| 76 | Carga masiva | `/carga-masiva/revisar` | REVISIÓN DE ARCHIVO | UIUX-01..UIUX-06 | [`076-carga-masiva-revisar.png`](E05-claro-oscuro/076-carga-masiva-revisar.png) |
| 77 | Carga masiva | `/carga-masiva/importaciones/batch-completed` | SEGUIMIENTO DE IMPORTACIÓN: BATCH-COMPLETED | UIUX-01..UIUX-06 | [`077-carga-masiva-lote.png`](E05-claro-oscuro/077-carga-masiva-lote.png) |
| 78 | Carga masiva | `/carga-masiva/importaciones/batch-completed/resultado` | RESULTADO DE IMPORTACIÓN: BATCH-COMPLETED | UIUX-01..UIUX-06 | [`078-carga-masiva-resultado.png`](E05-claro-oscuro/078-carga-masiva-resultado.png) |
| 79 | Carga masiva | `/carga-masiva/descargas` | DESCARGAS Y EXPORTACIÓN MASIVA | UIUX-01..UIUX-06 | [`079-carga-masiva-descargas.png`](E05-claro-oscuro/079-carga-masiva-descargas.png) |
| 80 | Inventario | `/inventario` | CONTROL DE STOCK Y DISPONIBILIDAD | UIUX-01..UIUX-06 | [`080-inventario-stock.png`](E05-claro-oscuro/080-inventario-stock.png) |
| 81 | Inventario | `/inventario/umbrales` | CONFIGURACIÓN DE UMBRALES DE STOCK | UIUX-01..UIUX-06 | [`081-inventario-umbrales.png`](E05-claro-oscuro/081-inventario-umbrales.png) |
| 82 | Inventario | `/inventario/traslados` | TRASLADOS Y RECEPCIONES DE INVENTARIO | UIUX-01..UIUX-06 | [`082-inventario-traslados.png`](E05-claro-oscuro/082-inventario-traslados.png) |
| 83 | Inventario | `/inventario/dashboard` | DASHBOARD ANALÍTICO Y ALERTAS DE STOCK | UIUX-01..UIUX-06 | [`083-inventario-dashboard.png`](E05-claro-oscuro/083-inventario-dashboard.png) |
| 84 | Consultas | `/consultas` | CONSULTAS DE LOS MÓDULOS | UIUX-01..UIUX-06 | [`084-consultas.png`](E05-claro-oscuro/084-consultas.png) |
| 85 | Foundation (DEV) | `/foundation/listados` | LISTADOS Y FILTROS | UIUX-01..UIUX-06 | [`085-foundation-listados.png`](E05-claro-oscuro/085-foundation-listados.png) |
| 86 | Foundation (DEV) | `/foundation/formularios` | FORMULARIOS Y CONFIRMACIÓN | UIUX-01..UIUX-06 | [`086-foundation-formularios.png`](E05-claro-oscuro/086-foundation-formularios.png) |
| 87 | Foundation (DEV) | `/foundation/estados` | MENSAJES Y ESTADOS | UIUX-01..UIUX-06 | [`087-foundation-estados.png`](E05-claro-oscuro/087-foundation-estados.png) |
| 88 | Foundation (DEV) | `/foundation/pricing` | COMPONENTES PARA PRICING | UIUX-01..UIUX-06 | [`088-foundation-pricing.png`](E05-claro-oscuro/088-foundation-pricing.png) |
| 89 | Fallback | `/ruta-inexistente` | PÁGINA NO ENCONTRADA | UIUX-01..UIUX-06 | [`089-not-found.png`](E05-claro-oscuro/089-not-found.png) |

## 3. Estados especiales y breakpoints comparativos (`E-05`)

| ID | Escenario | Evidencia comparativa |
|---|---|---|
| `S01` | Modal `ReceiveTransferModal` + `UnsavedChangesModal` tras Escape con cambios sin guardar | [`S01-modal-unsaved.png`](E05-claro-oscuro/S01-modal-unsaved.png) |
| `S02` | Formulario con `FormErrorSummary` y errores enlazados (`aria-invalid`/`aria-describedby`) | [`S02-form-validation.png`](E05-claro-oscuro/S02-form-validation.png) |
| `S03` | Estado vacío tras búsqueda sin coincidencias (`EmptyState`) | [`S03-empty-search.png`](E05-claro-oscuro/S03-empty-search.png) |
| `S04` | Responsive `375 px` — Dashboard analítico claro/oscuro sin scroll horizontal | [`S04-mobile-375-dashboard.png`](E05-claro-oscuro/S04-mobile-375-dashboard.png) |
| `S05` | Responsive `375 px` — Drawer modal de navegación abierto claro/oscuro | [`S05-mobile-375-drawer.png`](E05-claro-oscuro/S05-mobile-375-drawer.png) |

> Nota de alcance: La ruta condicional `/demo/g6/*` requiere `VITE_G6_READ_DEMO=true` junto a `VITE_DATA_MODE=api` y `VITE_GATEWAY_ORIGIN`; comparte los mismos tokens `UiPreferencesProvider` / `theme.ts` / `primitives.module.css` pero no se activa en build estándar `mock`.
