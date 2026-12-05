# Matriz de evidencias visuales UI/UX — H6-06

Esta matriz controla los artefactos de cada una de las 21 mejoras del [Plan UI/UX H6 en Docs](https://github.com/Taller-SW-Web/G6-Productos-Ofertas-docs/blob/master/hitos/h6/PLAN_MEJORAS_UI_UX_H6.md). Responsable de implementación y evidencia: Miguel Taco. Auditor funcional/UI: Miguel Taco según criterios; auditoría de código y revisión visual: Marco Castilla.

**Política de evidencia:** conservar los 21 IDs y su prioridad para seguimiento; un mismo GIF puede demostrar varias mejoras relacionadas y no se duplica por subcriterio. El skeleton loading `UX-P0-02` requiere GIF de solicitud → skeleton real → respuesta → reemplazo → estabilidad; las interacciones/transiciones dinámicas se demuestran con GIF y los resultados estáticos con PNG. La evidencia visual no sustituye pruebas focalizadas relevantes ni verificación funcional. Cada issue registra lo entregado y lo pendiente; la implementación no tiene que bloquearse hasta completar los 21 IDs.

## Reglas de captura y almacenamiento

- Guardar medios en `docs/h6/evidencias-ui-ux/P0/`, `P1/` o `P2/` según prioridad. Esta matriz vive en el directorio raíz de evidencias.
- Preferir GIF de 3–10 segundos, área/escala legible, sin pausas innecesarias. Grabar en el navegador de prueba desde la aplicación real. Puede usarse latencia controlada para revelar skeleton, declarando la condición; usar el componente skeleton real. Conversiones/cortes no deben cambiar el comportamiento capturado.
- GIF desde video en Windows PowerShell (ejemplo; instalar FFmpeg por canal autorizado):

```powershell
ffmpeg -y -i .\captura.mp4 -vf "fps=10,scale=960:-1:flags=lanczos,split[a][b];[a]palettegen[p];[b][p]paletteuse" -loop 0 .\evidencia.gif
```

- No exponer datos reales, tokens, correos privados ni secretos. Fixtures se declaran como tales; una demo/mock no se representa como integración real. Si el detalle no es legible en GIF, añadir PNG o video original como artefacto acotado en PR/CI.
- Registrar issue/PR, SHA probado, entorno y resultado. Añadir reproducción y prueba focalizada cuando el comportamiento lo amerite. Dejar campos `PENDIENTE` hasta que exista evidencia; no inventar links, SHA, resultados ni revisión. Para un caso sencillo exitoso basta el resultado y la evidencia visual necesaria al tipo de cambio.
- Priorizar el viewport Desktop previsto por el diseño; probar responsive de forma proporcional a las pantallas y cambios incluidos.

## P0 — Mejoras prioritarias

Las tres columnas de alcance describen la contribución del PR #119, la cobertura verificada del comportamiento que ya existía y el criterio con evidencia pendiente. Los clips identifican su revisión de captura en la matriz de cobertura.

| ID | Implementado en #119 | Existente verificado | Pendiente | Prueba o evidencia | SHA probado |
|---|---|---|---|---|---|
| UX-P0-01 | Mensajes de recuperación en formularios P0. Una escritura con `write_unknown` y HTTP 504 exige verificar el resultado antes de repetirla. Inventario distingue consulta general vacía, filtro sin coincidencias y fallo. | Los errores HTTP explícitos de acceso, validación y conflicto conservan su categoría. | Extender mensajes unificados a formularios secundarios y otros flujos no incluidos. | `ux-p0-primitives.spec.tsx` contrasta el 504 de escritura con el 504 de lectura. `inventory.spec.ts` verifica los mensajes de alertas. [Formularios](P0/ux-p0-01-04-05-formularios-guard.gif) · [Sin coincidencias](P0/skeletons/inventario-sin-coincidencias.png) | dfe9d848122b7615f9654a2d7049a1dba978b619 (formularios), 340b384d5488ef69f9058b277b9822e01d555d5b (alertas) |
| UX-P0-02 | Skeletons fieles a las vistas. Alertas en una región desplazable de altura estable con contador y aviso de desbordamiento. Edición de producto en cuatro paneles y detalle con región SKU neutra hasta confirmar el modelo. Tarjetas de preparación y edición de precio específicas, shimmer de 1,8 s y movimiento reducido. Inventario anticipa su estructura desde la carga del módulo y reserva diez filas y paginación en Control de stock. | La navegación y las cabeceras reales se conservan, igual que el último resultado de una recarga del mismo filtro. | Verificación visual con latencia de servicios desplegados. Fallos de carga lazy fuera de Inventario y hallazgos de skeleton en Variantes y listado de Productos por resolver en Catálogo. | [Cobertura y GIF](COBERTURA_SKELETON_UX_P0_02.md), `skeleton-families.spec.ts` mide las regiones de edición y detalle de producto y verifica la geometría y el acceso por teclado en Inventario. | 6969f877def37289c975aaa48f2609539b4d18b9 (ruta fría y paginación de Inventario), 340b384d5488ef69f9058b277b9822e01d555d5b (alertas de Inventario), deb893444764548a2822fc356218d88ca7255836 (edición y detalle de producto), dfe9d848122b7615f9654a2d7049a1dba978b619 (reauditoría anterior) |
| UX-P0-03 | Estados de carga acotados al contenido y pruebas focalizadas de transiciones. | Bulk distingue admisión `202`, procesamiento, completado, completado con observaciones y fallo general. | Evidencia de una importación terminal contra servicios reales y cobertura de estados secundarios de otros formularios. | [Admisión](P0/ux-p0-03-06-08-estados-bulk.gif) y [terminales con fixtures](COBERTURA_SKELETON_UX_P0_02.md#estados-de-bulk). | dfe9d848122b7615f9654a2d7049a1dba978b619 |
| UX-P0-04 | Mensajes por campo, resumen enlazado y foco. Atributos de TEXTO, NUMERO y LISTA exponen el mismo identificador y conectan su error al control real. | Las validaciones y el esquema de Taxonomía siguen determinando los errores. Valores válidos se conservan. | Extender resumen y foco a formularios secundarios de Variantes y Promociones. | `ux-p0-primitives.spec.tsx`, `ux-p0.spec.ts`. [Resumen](P0/ux-p0-04-form-error-summary.png) | dfe9d848122b7615f9654a2d7049a1dba978b619 |
| UX-P0-05 | Catálogo calcula los cambios a partir del último estado confirmado, incluidos valores predeterminados. Restaurar el valor permite salir sin advertencia. | El diálogo existente permite seguir editando o descartar; se conserva la protección al salir con cambios. | Completar cobertura de formularios secundarios fuera de este bloque. | `ux-p0.spec.ts` prueba aviso, cancelación, restauración y navegación. [Protección](P0/ux-p0-01-04-05-formularios-guard.gif) | dfe9d848122b7615f9654a2d7049a1dba978b619 |
| UX-P0-06 | Bloqueo de envíos duplicados en Catálogo, Umbrales y Marcas. En Marcas se adquiere antes del hash del logo y se aborta al desmontar. | Bulk y Combos conservan sus protecciones existentes. La prueba de Bulk verifica una sola admisión ante doble clic. | Extensión a mutaciones secundarias fuera de este bloque. | `ux-p0-primitives.spec.tsx`, `brandFormConcurrency.ui.test.tsx`, `bulk.spec.ts`. | dfe9d848122b7615f9654a2d7049a1dba978b619 |
| UX-P0-07 | Debounce de 250 ms en Inventario. Dashboard separa agregado de detalle, conserva KPIs al buscar y aborta alertas y stock obsoletos. La ayuda indica qué filtros afectan a alertas, tabla e indicadores. | Filtros de Catálogo, ubicación y estado conservan su semántica por modo. La lectura HTTP compartida del agregado se conserva al desmontar otro consumidor. | Ampliar esta comprobación a búsquedas fuera de Inventario. | `useInventoryDashboardH4.spec.ts` verifica llamadas y cancelación. `inventory.spec.ts` cambia SKU y estado y verifica indicadores y distribución. [Debounce](P0/ux-p0-07-debounce-inventario.gif) | 340b384d5488ef69f9058b277b9822e01d555d5b |
| UX-P0-08 | Skeleton de seguimiento y resultado ajustado a contadores, dominios y ocho columnas. Evidencia y regresión del paso de seguimiento a resultado. | Fases, contadores, resultados por dominio, reporte y reanudación compatibles con el estado pertenecen al flujo Bulk existente. | Resultado terminal autenticado en un entorno integrado. | [Procesamiento y terminales mock](COBERTURA_SKELETON_UX_P0_02.md#estados-de-bulk), `bulk.spec.ts`. | dfe9d848122b7615f9654a2d7049a1dba978b619 |

P1 y P2 continúan pendientes de entrega específica en el Hito 6.

## P1 — Mejoras de experiencia

| ID | Pantalla / módulo | Evidencia visual exigida | Condición de captura / reproducción | Issue | PR | SHA probado | Pruebas y resultado real | Revisión / observaciones |
|---|---|---|---|---|---|---|---|---|
| UX-P1-01 | Microinteracciones/animaciones | GIF obligatorio | Mostrar hover/focus/pressed/transición que forme parte del criterio y confirmar reduced-motion cuando aplica | PENDIENTE | PENDIENTE | PENDIENTE | PENDIENTE | PENDIENTE |
| UX-P1-02 | Estados vacíos | PNG | Vacío, sin coincidencias y no disponible diferenciados; acción solo si funcionalidad/permisos la admiten | PENDIENTE | PENDIENTE | PENDIENTE | PENDIENTE | PENDIENTE |
| UX-P1-03 | Navegación/jerarquía | PNG; GIF cuando se verifica navegación/retorno | Composición final y jerarquía legibles; si aceptación depende del flujo, registrar navegación en GIF | PENDIENTE | PENDIENTE | PENDIENTE | PENDIENTE | PENDIENTE |
| UX-P1-04 | Tablas/información | PNG por vista representativa | Capturar encabezados, unidades, estados textuales, null/cero y disposición; no incluir datos sensibles | PENDIENTE | PENDIENTE | PENDIENTE | PENDIENTE | PENDIENTE |
| UX-P1-05 | Búsqueda/filtros/paginación | GIF obligatorio | Mostrar criterio aplicado, cambio de resultados y conservación del estado/contexto al abrir detalle/regresar cuando aplique | PENDIENTE | PENDIENTE | PENDIENTE | PENDIENTE | PENDIENTE |
| UX-P1-06 | Accesibilidad/teclado | GIF para la interacción demostrada; resultado de test existente si aplica | Mostrar recorrido relevante con teclado; reutilizar pruebas existentes o agregar una focalizada si la lógica/corrección lo amerita. No constituye certificación WCAG completa | PENDIENTE | PENDIENTE | PENDIENTE | PENDIENTE | PENDIENTE |
| UX-P1-07 | Responsive | PNG para el viewport representativo; GIF si la interacción cambia | Priorizar viewport Desktop del diseño; añadir tablet/móvil según el alcance y el riesgo visual del cambio | PENDIENTE | PENDIENTE | PENDIENTE | PENDIENTE | PENDIENTE |
| UX-P1-08 | Confirmaciones/prevención de errores | GIF obligatorio | Mostrar impacto, cancelar sin efecto o confirmar con resultado real; cubrir timeout/desconocido si forma parte del cambio | PENDIENTE | PENDIENTE | PENDIENTE | PENDIENTE | PENDIENTE |

## P2 — Personalización

| ID | Pantalla / módulo | Evidencia visual exigida | Condición de captura / reproducción | Issue | PR | SHA probado | Pruebas y resultado real | Revisión / observaciones |
|---|---|---|---|---|---|---|---|---|
| UX-P2-01 | Dashboard personalizable | GIF obligatorio; PNG final opcional | Mostrar cambiar orden/visibilidad y persistencia después de recargar si ese es el criterio implementado | PENDIENTE | PENDIENTE | PENDIENTE | PENDIENTE | PENDIENTE |
| UX-P2-02 | Accesos rápidos | GIF obligatorio | Añadir/configurar y abrir acceso existente; la navegación vuelve a comprobar autorización y no ejecuta mutaciones indirectas | PENDIENTE | PENDIENTE | PENDIENTE | PENDIENTE | PENDIENTE |
| UX-P2-03 | Favoritos | GIF obligatorio | Añadir, quitar y abrir favorito; incluir persistencia solo si está dentro del criterio probado | PENDIENTE | PENDIENTE | PENDIENTE | PENDIENTE | PENDIENTE |
| UX-P2-04 | Persistencia de filtros | GIF obligatorio | Aplicar filtros, recargar/volver, observar restauración y limpiar; solo parámetros contractuales y no sensibles | PENDIENTE | PENDIENTE | PENDIENTE | PENDIENTE | PENDIENTE |
| UX-P2-05 | Preferencias no sensibles | GIF si hay interacción/persistencia; PNG opcional | Cambiar preferencia y recargar; demostrar que no se almacenan credenciales, identidad ni datos sensibles | PENDIENTE | PENDIENTE | PENDIENTE | PENDIENTE | PENDIENTE |

## Estado de certificación

La matriz es una plantilla de seguimiento, no un reporte de resultados. Marcar solo el alcance realmente entregado, con PR/SHA y el resultado observado; dejar pendientes los demás criterios y comunicar ese alcance en el issue. Las pruebas automatizadas se aplican según riesgo y pueden reutilizarse si son suficientes; un GIF o PNG no demuestra por sí solo lógica crítica. Los 21 IDs se mantienen alineados con el plan Docs; no crear variantes o renumeraciones locales.
