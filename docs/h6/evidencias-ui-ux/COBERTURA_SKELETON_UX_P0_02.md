# Cobertura de cargas iniciales UX-P0-02

PR [#119](https://github.com/Taller-SW-Web/G6-Productos-Ofertas-frontend/pull/119) · Issue [#114](https://github.com/Taller-SW-Web/G6-Productos-Ofertas-frontend/issues/114)

**Frontend probado:** `006cf917e10445494a086a2bcb21e74efdfc82c0`.

El skeleton reserva espacio para la estructura de cada vista. Los indicadores de las mutaciones, búsquedas auxiliares y descargas permanecen junto al control o la sección correspondiente. Los casos de navegador retienen una lectura del adaptador mock antes de liberarla y comprobar el contenido de la pantalla. No se añade latencia en la aplicación.

| Área | Pantallas cubiertas y disposición | Evidencia de transición |
| --- | --- | --- |
| Catálogo | Detalle de producto con identidad, variantes o datos físicos, características y columna lateral de imagen y preparación. Detalle de variante, formularios y preparación de producto/SKU. Los listados usan filtros y esqueletos de columnas, según la vista. | [Detalle de producto](P0/ux-p0-02-skeleton-loading.gif) |
| Inventario | Control de stock y traslados con tablas de su propio ancho y columnas. Umbrales con formulario global y excepciones por SKU. Dashboard con alertas, 12 tarjetas KPI, tabla de distribución y tabla analítica bajo los filtros reales. | [Dashboard](P0/skeletons/inventario.gif) · [Carga completa](P0/skeletons/inventario-estructura.png) · [Contenido completo](P0/skeletons/inventario-contenido.png) |
| Combos | Listado con filtros reales y seis columnas. Detalle con resumen comercial, precios de referencia y tabla de componentes. Edición con datos generales, selección de componentes y precio. | [Detalle de combo](P0/skeletons/combos.gif) |
| Taxonomía | Listados de marcas, árbol de categorías, características, tipos y SEO con sus propias columnas. Detalles de marcas/categorías, valores, estado, edición de características, tipos, esquema y SEO. Las vistas con `PageHeader` conservan la cabecera real y cargan solo el cuerpo. | [Marca](P0/skeletons/taxonomia.gif) · [Categoría](P0/skeletons/categorias.gif) |
| Promociones | Listados con filtros y tablas. Detalle con datos de la promoción, alcance de productos/SKU y política de combinación. Edición con los bloques de configuración y elegibilidad. | [Promoción](P0/skeletons/promociones.gif) |
| Recomendaciones | Listado con filtros y tabla. Detalle con datos de la regla y candidatos. Edición con configuración, selector y tabla de candidatos. | [Regla de recomendación](P0/skeletons/recomendaciones.gif) |
| Cupones | Listado con filtros y tabla. Detalle de configuración y límites. Edición con campos, vigencia y restricciones. | [Detalle de cupón](P0/skeletons/cupones.gif) |
| Bulk | Seguimiento y resultados con estado, tres contadores y tabla de filas. Durante la recarga del mismo lote se conservan los datos confirmados. | [Seguimiento de un lote mock en proceso](P0/skeletons/carga-masiva.gif) |
| Pricing y Price Audit | Consulta inicial de productos/precio con tabla o resumen/desglose. Auditoría de precios con contexto del historial, tabla y detalle de metadatos y variación. Las recargas que ya tienen una lectura de precio la muestran como anterior. | Cubierto por los patrones de tabla/detalle y sus suites funcionales. |

La suite `tests/skeleton-families.spec.ts` verifica la estructura, la sustitución por contenido, la ausencia de encabezados duplicados y la estabilidad de la navegación. `tests/ux-p0.spec.ts` verifica dos ciclos de 1,8 s y el modo de movimiento reducido. La regresión de `useInventoryDashboard` conserva la instantánea durante un refresh del mismo filtro y la retira cuando cambia la consulta.

La evidencia visual se capturó en Chromium con viewport 1440 × 900. Las dos capturas de altura completa de Inventario muestran también las tablas que quedan bajo el primer viewport. Todos los clips utilizan fixtures controlados. Bulk no acredita un resultado terminal real ni una ejecución en un entorno compartido.

**Alcance pendiente.** P0-01, P0-03, P0-04, P0-05 y P0-08 conservan los límites de la [matriz P0/P1/P2](MATRIZ_EVIDENCIAS_UI_UX_H6.md), incluidos formularios secundarios y evidencia terminal real de Bulk. P1-01 a P1-08 y P2-01 a P2-05 siguen pendientes de entrega específica en H6.
