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

| ID | Pantalla / módulo | Evidencia visual exigida | Condición de captura / reproducción | Issue | PR | SHA probado | Pruebas y resultado real | Revisión / observaciones |
|---|---|---|---|---|---|---|---|---|
| UX-P0-01 | Errores en Catalog, Pricing, Inventory, Combos, promociones y Bulk | GIF cuando cambia de error a recuperación; PNG opcional de estado estático | Error contractual/local real o fixture identificado; mostrar contexto conservado y acción de recuperación | PENDIENTE | PENDIENTE | PENDIENTE | PENDIENTE | PENDIENTE |
| UX-P0-02 | Skeleton contextual por vista | **GIF obligatorio**; PNG solo complementario | Mostrar solicitud iniciada, skeleton de estructura real, fin de carga, contenido que lo reemplaza y ausencia de salto innecesario. Latencia controlada declarada si aplica | PENDIENTE | PENDIENTE | PENDIENTE | PENDIENTE | PENDIENTE |
| UX-P0-03 | Carga, éxito y fallo | GIF obligatorio | Mostrar ciclo real de una acción/consulta y los estados disponibles; `202` no se presenta como éxito terminal | PENDIENTE | PENDIENTE | PENDIENTE | PENDIENTE | PENDIENTE |
| UX-P0-04 | Validación y foco de formularios | GIF obligatorio | Intento inválido, error contextual, salto/foco al campo, corrección y recuperación; sin perder entradas válidas | PENDIENTE | PENDIENTE | PENDIENTE | PENDIENTE | PENDIENTE |
| UX-P0-05 | Protección de cambios sin guardar | GIF obligatorio | Editar, intentar navegar/cerrar, observar advertencia y elegir conservar o descartar explícitamente | PENDIENTE | PENDIENTE | PENDIENTE | PENDIENTE | PENDIENTE |
| UX-P0-06 | Prevención de envíos duplicados | GIF obligatorio + registro/test no visual | Mostrar doble activación y feedback; adjuntar prueba o registro que confirme una sola solicitud/mutación según contrato | PENDIENTE | PENDIENTE | PENDIENTE | PENDIENTE | PENDIENTE |
| UX-P0-07 | Optimización HTTP/rendimiento percibido | GIF si demuestra interacción/refresh | Mostrar consulta/filtro y contexto conservado; prueba focalizada de respuesta obsoleta o solicitudes redundantes según el cambio. No se exige p50/p95 si solo se eliminan solicitudes redundantes o respuestas obsoletas | PENDIENTE | PENDIENTE | PENDIENTE | PENDIENTE | PENDIENTE |
| UX-P0-08 | Operación Bulk y progreso | GIF obligatorio | Mostrar únicamente transiciones/contadores que el contrato y runtime entregan; no fabricar porcentaje ni finalización | PENDIENTE | PENDIENTE | PENDIENTE | PENDIENTE | PENDIENTE |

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
