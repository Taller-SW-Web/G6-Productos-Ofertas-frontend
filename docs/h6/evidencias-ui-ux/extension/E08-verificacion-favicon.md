# E-08 — Verificación del Favicon Institucional de Inka Athletics (UIUX-06)

## Fuente institucional utilizada

- **Archivo fuente:** [`src/assets/brand/INKA_ATHLETICS.svg`](../../../../src/assets/brand/INKA_ATHLETICS.svg) (`59 × 44`, PNG incrustado de `447 × 335`).
- **Adaptación cuadrada generada en `public/`:**
  - `public/favicon.svg` (`33,531 bytes`, SVG con recorte fiel del logotipo blanco sobre emblema `#1B1812` con borde `#495057` para contraste en pestañas claras y oscuras)
  - `public/favicon-32x32.png` (`1,173 bytes`)
  - `public/favicon-16x16.png` (`433 bytes`)
  - `public/apple-touch-icon.png` (`13,324 bytes`, `180 × 180 px`)
- **Declaración en HTML de entrada:** [`index.html`](../../../../index.html) (conservando `<title>Productos y Ofertas | Inka Athletics</title>`).

## Verificación en compilación (`npm run build` + `vite preview`)

| Recurso | Ruta en `dist/` | HTTP en `vite preview` | Content-Type | Bytes |
|---|---|---|---|---|
| `/favicon.svg` | `dist/favicon.svg` | `200` | `image/svg+xml` | 33531 |
| `/favicon-32x32.png` | `dist/favicon-32x32.png` | `200` | `image/png` | 1173 |
| `/favicon-16x16.png` | `dist/favicon-16x16.png` | `200` | `image/png` | 433 |
| `/apple-touch-icon.png` | `dist/apple-touch-icon.png` | `200` | `image/png` | 13324 |

## Criterios de aceptación (CA-06.1 a CA-06.7)

- **CA-06.1 Identidad institucional:** PASS — El recurso procede directamente del PNG oficial embebido en `src/assets/brand/INKA_ATHLETICS.svg`, sin iconografía sustituta ni icono de Vite.
- **CA-06.2 Legibilidad:** PASS — Verificado en `16 × 16` y `32 × 32 px` sobre fondos claro (`#F7F5F0`) y oscuro (`#121417`) en [`E08-favicon-login-y-rutas.png`](E08-favicon-login-y-rutas.png).
- **CA-06.3 Rutas:** PASS — Declarado desde `/` en `index.html` y verificado en `/login`, `/productos`, `/inventario/dashboard` y `/ruta-inexistente` (`tests/ui-ux-extension-h6.spec.ts` y `vite preview`).
- **CA-06.4 Recarga y caché:** PASS — Verificado tras carga inicial, recarga directa y actualización en compilación de producción (`vite preview`), manteniendo los títulos exactos.
- **CA-06.5 Compatibilidad visual:** PASS — Declaración combinada SVG + PNG 32×32 + PNG 16×16 + Apple Touch Icon; fondo `#1B1812` y borde `#495057` preservan visibilidad del emblema blanco.
- **CA-06.6 Disponibilidad local:** PASS — Todos los recursos residen localmente en `public/` sin dependencia de API, backend ni servicio externo.
- **CA-06.7 Compilación sin errores:** PASS — Todos los recursos existen en `dist/` tras `npm run build` (`mock` y `api`) y responden HTTP 200 sin errores 404.
