# Cobertura de cargas iniciales UX-P0-02

PR [#119](https://github.com/Taller-SW-Web/G6-Productos-Ofertas-frontend/pull/119) · Issue [#114](https://github.com/Taller-SW-Web/G6-Productos-Ofertas-frontend/issues/114)

**Inventario, agrupación de alertas, filtro vacío y umbrales** `2fba2baf23a990319a98bc8b4aaa9bcabac683a4`. Las capturas históricas de carga y contenido del dashboard corresponden a `340b384d5488ef69f9058b277b9822e01d555d5b`.

**Inventario, navegación fría del Dashboard y Umbrales, y paginación de Stock** `aaeeaa406ee16f9fde288c41bae9a9ffdad9c81f`.

**Rutas lazy, Variantes y paginación de Catálogo, y nueva captura de Inventario** `5a403e942d8394e65a23cd64ce8dad5fe1475b78`.

**Catálogo, edición y detalle simple y con variantes, código comprobado y capturas actualizadas** `deb893444764548a2822fc356218d88ca7255836`.

Las grabaciones de Preparación de producto, Pricing y Bulk corresponden a `dfe9d848122b7615f9654a2d7049a1dba978b619`. Los clips de Combos, Marca, Categoría, Promoción, Recomendación y Cupón se conservan de `006cf917e10445494a086a2bcb21e74efdfc82c0`.

Las pruebas esperan una lectura controlada de un fixture mock en Chromium a 1440 × 900. La aplicación conserva sus tiempos normales. Los GIF de navegación fría se graban desde Chromium con el shimmer en movimiento durante la consulta y terminan en el contenido cargado. Únicamente se muestran elementos de la aplicación. La evidencia de Stock incluye el paginador y la del Dashboard incluye un GIF centrado en la región de filtros y tabla SKU.

| Área | Estructura comprobada | Evidencia |
| --- | --- | --- |
| Catálogo, edición | Cuatro paneles en el ancho del formulario. Identidad y clasificación, modelo de venta y precio, perfil físico, e imagen y características. La carga posterior del esquema se indica dentro de su sección. | [Transición](P0/skeletons/catalogo-edicion.gif) · [Comparación de las cuatro secciones](P0/skeletons/catalogo-edicion-comparacion.png) |
| Catálogo, detalle | Acciones en una fila propia. La carga reserva identidad, área de SKU, características y columna lateral. La sección SKU muestra el perfil físico o la tabla de variantes al confirmar el modelo. | [Detalle con variantes](P0/ux-p0-02-skeleton-loading.gif) · [Detalle simple](P0/skeletons/catalogo-simple.gif) |
| Catálogo, listado | El módulo y la consulta reservan diez filas y el área del paginador. La regresión usa un fixture de más de diez productos, mide el paginador con la primera página completa y navega a la segunda. | [Listado en tres fases](P0/skeletons/catalogo-listado.gif) |
| Variantes, alta y edición | Se comparte la estructura de identidad y SKU, grupos de atributos e imagen y perfil físico. La prueba retrasa módulo y consulta, compara el ancho y la disposición con el formulario y verifica la fila de cuatro medidas. | [Alta](P0/skeletons/variante-alta.gif) · [Edición](P0/skeletons/variante-edicion.gif) |
| Otras rutas comerciales | El registro asigna familias de carga a listados, fichas, editores y lotes. Las regresiones demoran por separado JavaScript y datos en edición de precios, detalle de promoción y seguimiento de Bulk. | [Pricing](P0/skeletons/fria-precios-edicion.gif) · [Promociones](P0/skeletons/fria-promociones.gif) · [Bulk](P0/skeletons/fria-carga-masiva.gif) |
| Catálogo, preparación | Tarjetas de Pricing e Inventario y checklist. | [Preparación](P0/skeletons/preparacion-producto.gif) |
| Inventario | Las alertas se agrupan por gravedad en una región de altura estable. Cada grupo permite abrir los detalles por teclado. Los mensajes distinguen consulta general vacía, filtro sin coincidencias y fallo. Los KPI y la distribución se conservan al buscar o filtrar por estado. | [Resumen de alertas](P0/skeletons/inventario-alertas-resumen.png) · [Detalle del grupo](P0/skeletons/inventario-alertas-agrupadas.png) · [Filtro sin coincidencias](P0/skeletons/inventario-sin-coincidencias.png) · [Ciclo histórico de carga](P0/skeletons/inventario.gif) |
| Inventario, apertura del Dashboard | Playwright demora por separado el módulo y la consulta. Comprueba cabecera, alertas, KPI, buscador, cuatro filtros, el botón Limpiar y la posición relativa de la tabla SKU de diez columnas. La diferencia máxima entre módulo y consulta admitida en la región SKU es de 12 px. | [Vista inicial en tres fases](P0/skeletons/inventario-ruta-fria.gif) · [Filtros y tabla en tres fases](P0/skeletons/inventario-dashboard-filtros-sku.gif) |
| Inventario, apertura de Umbrales | La carga del módulo y la consulta comparten el mismo diseño. Dos tarjetas en columnas en escritorio y la sección de excepciones debajo. Se comparan anchura, posición y orden con el formulario final. | [Umbrales en tres fases](P0/skeletons/inventario-umbrales.gif) |
| Inventario, stock paginado | La primera consulta reserva veinte filas y espacio para el paginador. Con el fixture de treinta saldos, Playwright compara el paginador antes y después de mostrar veinte resultados, con tolerancia de 32 px, y navega a la segunda página de diez saldos. | [Primera página y paginador](P0/skeletons/inventario-stock-paginado.png) |
| Combos | Resumen comercial, precios de referencia y componentes. | [Detalle de combo](P0/skeletons/combos.gif) |
| Taxonomía | Marca, categoría, valores y asociación de características. Las vistas con cabecera propia la conservan. | [Marca](P0/skeletons/taxonomia.gif) · [Categoría](P0/skeletons/categorias.gif) |
| Promociones | Configuración, alcance y política de combinación. | [Promoción](P0/skeletons/promociones.gif) |
| Recomendaciones | Datos de la regla y productos candidatos. | [Regla de recomendación](P0/skeletons/recomendaciones.gif) |
| Cupones | Configuración y límites. | [Detalle de cupón](P0/skeletons/cupones.gif) |
| Pricing y Price Audit | Edición con resumen, importe, moneda, acciones de oferta y motivo. Lote de precios con tres contadores y cinco columnas; auditoría con filtros y siete columnas. | [Edición de precio](P0/skeletons/precios-edicion.gif) · Pruebas de lote de precios y auditoría |
| Bulk | Seguimiento y resultado con contadores, dominios y ocho columnas. | [Evidencias de estados Bulk](#estados-de-bulk) |

`tests/skeleton-families.spec.ts` comprueba transiciones representativas. En Catálogo compara el ancho, la columna y la posición vertical de las regiones entre la carga y el contenido. La tolerancia horizontal es de 2 px y la posición inicial de la primera tarjeta admite hasta 8 px de diferencia. Las tolerancias de las secciones posteriores contemplan contenido variable, como la cantidad de filas de variantes. El resultado verifica medidas físicas en el producto simple, la tabla SKU en el producto con variantes y las cuatro secciones editables con Guardar habilitado.

En Inventario mide las posiciones de alertas, KPI, distribución y tabla SKU para cero, una, dos y muchas alertas, con una tolerancia de 2 px. Comprueba el contador, los accesos visibles a los grupos, el recorrido hasta el último enlace con Tab y la devolución del foco al cerrar con Escape. `tests/inventory.spec.ts` diferencia consulta vacía, filtro sin coincidencias y fallo, y verifica que Control de stock recibe los filtros de SKU, ubicación y estado que admite. `useInventoryDashboardH4.spec.ts` comprueba el número de llamadas y la cancelación independiente del detalle.

La tabla analítica por SKU se conserva como parte de [MK-016-S01](https://github.com/Taller-SW-Web/G6-Productos-Ofertas-docs/blob/master/ux/mockups/MK-016/component-spec.md). En Umbrales, `tests/inventory-adapter.spec.ts` comprueba con un repositorio inyectado que los negativos siguen visibles y no generan escrituras, que restaurar los valores permite salir y que un cero explícito se guarda.

Las regresiones de navegación fría en `tests/skeleton-families.spec.ts` demoran el módulo Vite y las lecturas mock por separado en Chromium a 1440 × 900. La paginación se comprueba con un repositorio inyectado que reproduce el contrato de la pantalla. La navegación fría cubre Inventario, listado de Catálogo, alta y edición de Variantes, Pricing, Promociones y Bulk. La asignación de familias se registra en `productRoutes.tsx`. La cobertura dinámica es representativa. Sigue pendiente medir visualmente estas transiciones con latencia de servicios desplegados.

## Estados de Bulk

| Estado | Fixture o recorrido | Evidencia |
| --- | --- | --- |
| Admisión `202` | Alta CSV en modo mock. Respuesta en cola. | [Admisión](P0/ux-p0-03-06-08-estados-bulk.gif) |
| Procesamiento | Fixture mock `batch-processing`. | [Seguimiento](P0/skeletons/carga-masiva.gif) |
| Éxito terminal | Fixture mock `batch-completed`. | [Completado](P0/skeletons/bulk-exito.gif) |
| Resultado mixto terminal | Fixture mock `batch-partial`. | [Completado con observaciones](P0/skeletons/bulk-mixto.gif) |
| Fallo terminal | Fixture mock `batch-failed-general`. | [Fallo general](P0/skeletons/bulk-fallo.gif) |

Los fixtures terminales son lotes independientes con resultados preparados. El flujo Bulk y su semántica de estados ya existían. Este PR ajusta sus cargas iniciales y prueba y documenta esos estados. La evidencia autenticada de una importación terminal en servicios reales sigue pendiente.

[Matriz de los ocho criterios P0 y backlog P1/P2](MATRIZ_EVIDENCIAS_UI_UX_H6.md).
