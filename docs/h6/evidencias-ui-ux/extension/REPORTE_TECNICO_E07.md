# E-07 — Reporte Técnico de Implementación y Verificación

- **Rama:** `trabajo/vera/extension-requisitos-ui-ux-h6` (PR #128)
- **Base `master`:** `7cfe4cbf603080f1cebdd114e8f7a66cbb1532f1`
- **Docs normativos referenciados:** `EXTENSION_REQUISITOS_UI_UX_H6.md`, `MATRIZ_VERIFICACION_UI_UX_EXTENSION_H6.csv` (`Productos-y-Ofertas-docs @ master`)
- **Entorno local:** Windows 11, Node `v24.15.0`, Chromium (Playwright `1.64.0`), `gitleaks 8.30.1` (SHA-256 verificado), `VITE_DATA_MODE=mock` para pruebas UI/evidencias y compilación validada en `mock` y `api`.

## Correcciones aplicadas tras auditorías de PR #128

- **P1-01 (Gitleaks — falso positivo binario):** se localizó el falso positivo binario en `docs/h6/evidencias-ui-ux/extension/E05-claro-oscuro/018-variantes-preparacion.png` (chunks PNG puros `IHDR`/`IDAT`/`IEND`; la compresión zlib inicial emitía fortuitamente una palabra clave de la regla en base85 a `149` líneas del hash SHA-1 de la cabecera `index` dentro del mismo bloque de lectura). Se recompiló la misma imagen con nivel de compresión zlib `6` (y `E06` con paleta `255` para evitar colisión equivalente con `public/apple-touch-icon.png`) sin modificar el contenido visual ni desactivar o excluir reglas de Gitleaks, logrando salida `0` (`no leaks found`) con `gitleaks 8.30.1`.
- **P1-02 (Selector de tema en móvil):** se corrigió `ApplicationShell.tsx`, `app.module.css` y `ThemeToggle.module.css` para usar encabezado de dos filas en `< 48em` tanto autenticado como sin usuario autenticado, con layout holgado en `320`, `375`, `768` y `1024` px. Se añadieron aserciones Playwright de `boundingBox()` y operabilidad por teclado en ambos estados (`ui-ux-extension-h6.spec.ts` y `auth-general.spec.ts`) y se regeneraron `S04`, `S05` y `E04`.
- **P1-03 (`T-40` keyboard-only real):** se añadió el test `T-40 (P1-03)` ejecutado exclusivamente con `Tab`, `Shift+Tab`, `Enter`, `Space`, `ArrowDown`, `Escape` y `keyboard.type()` (sin `.click()`, `.fill()`, `.focus()` ni puntero). Durante su ejecución se detectaron y corrigieron 4 incidencias reales de teclado: retorno de foco en `CollapsedGroupMenu`, re-enfoque indebido al editar en `ProductCreatePage`/`ProductEditPage`, espera del skeleton en `RouteTransition` y apilamiento `Modal.Stack` (`ConfirmDialog`/`UnsavedChangesModal`/`ReceiveTransferModal`). Se regeneró `E06`.
- **P2-01 anterior (`T-38` determinista):** se eliminó el condicional `if (count > 0)` en `tests/ui-ux-extension-h6.spec.ts`; ahora activa `"Simular operación confirmada"` por teclado, comprueba la presencia obligatoria de `"Cerrar mensaje: Operación confirmada"`, lo cierra con `Enter` y en un segundo ciclo con `Space`, verificando desaparición y foco de retorno.
- **P1-04 (Contraste WCAG AA en `Alert variant="light"` y badges oscuros):** en tema oscuro, `--mantine-color-white: #1A1D21` hacía que `.mantine-Alert-message[data-variant="light"]` heredara `rgb(26, 29, 33)` sobre fondos oscuros (`1.44:1` en `green`, `1.20:1` en `blue`, `1.36:1` en `teal`, con borde transparente) y que `Badge variant="filled" color="dark"` tuviera texto oscuro sobre `#343A40`. Se implementó una solución compartida en `src/theme/theme.ts`, `src/theme/component-defaults.ts` (`Alert.extend`) y `src/theme/primitives.module.css` (`.alert*` + `.badge[data-variant="filled"]`), más limpieza de tonos fijos en `VariantDeactivationDialog.tsx`, `VariantPreparationPage.tsx` y `TransfersPage.tsx`. Se añadió `UIUX-04 (P1-04)` en `tests/ui-ux-extension-h6.spec.ts` midiendo contrastes reales renderizados (`>= 4.5:1` en texto/títulos/badges y `>= 3:1` en iconos/bordes: `13.22:1`–`16.72:1` en texto, `4.52:1`–`10.59:1` en iconos y `3.21:1`–`6.81:1` en bordes) y se regeneraron las evidencias `003`, `009`, `011`, `014`, `016`, `018`.
- **P2-01 (`S05-mobile-375-drawer.png`):** se confirmó que el contenido trasero visible en oscuro se debió a capturar a `220 ms` durante la transición del `Drawer` (`opacity < 1`). Al esperar el término de la animación (`opacity === "1"`), `.mantine-Drawer-content` y `.mantine-Drawer-body` renderizan `backgroundColor: rgb(26, 29, 33)` opaco (`rgb(255, 255, 255)` en claro). Se añadieron aserciones en `UIUX-03` y se regeneraron `S05` y `E04`.

## Comandos ejecutados y resultados reales

| Verificación | Comando | Resultado | Detalle observado |
|---|---|---|---|
| Gitleaks diff completo | `git diff --no-ext-diff --binary <merge-base> \| gitleaks stdin --no-banner --redact --exit-code 42` | **PASS** | `gitleaks 8.30.1`: `29.39 MB` escaneados, `no leaks found` (exit `0`) |
| Fixture negativo Gitleaks | `node --test scripts/h5/security/gitleaks.fixture.test.mjs` | **PASS** | `1 passed`, `0 failed` |
| TypeScript | `npm run typecheck` | **PASS** | `tsc --noEmit` sin errores |
| Linter | `npm run lint` | **PASS** | `eslint .` sin errores ni advertencias |
| Formato / Git | `git diff --check` | **PASS** | Sin errores de espacios en blanco |
| Suite unitaria completa | `npm test` | **PASS** | `1116 passed`, `0 failed` (`combos` 509, `bulk` 101+139, `inventory` 13+8, `pricing` 176, `taxonomy` 135, `release:policy` 35) |
| Release boundary | `npm run test:release:boundary` | **PASS** | `27 passed`, `0 failed` |
| Scripts CI | `node --test scripts/ejecutar-e2e-balanceado.test.mjs scripts/build-vercel.test.mjs scripts/clasificar-cambios-ci.test.mjs scripts/ci/verificar-resultados.test.mjs scripts/ci/verify-real-playwright.test.mjs scripts/ci/draft-ready-policy.test.mjs` | **PASS** | `96 passed`, `0 failed` |
| Smoke E2E | `npm run test:e2e:smoke` | **PASS** | `10 passed`, `0 failed` |
| E2E Pricing | `npm run test:e2e:pricing -- --reporter=line` | **PASS** | `7 passed`, `0 failed` |
| Regresión + UI/UX H6 + Visual E2E | `npx playwright test tests/foundation.spec.ts tests/ux-p0.spec.ts tests/h6-inventario-entrega.spec.ts tests/auth-general.spec.ts tests/visual-castilla.spec.ts tests/promotions-visual.spec.ts tests/ui-ux-extension-h6.spec.ts --reporter=line` | **PASS** | `96 passed`, `0 failed` (incluye `UIUX-04 (P1-04)` contraste WCAG, `P2-01` drawer opaco, `T-40` keyboard-only, `T-38` incondicional, `promotions-visual` y `boundingBox` 320/375/768/1024 px) |
| Build Mock | `VITE_DATA_MODE=mock npm run build` | **PASS** | `built in 2.75s` |
| Build API + Bundle check | `VITE_DATA_MODE=api VITE_G6_ADMIN_API_ENABLED=true npm run build` + `node scripts/h5/security/bundle-check.mjs dist` | **PASS** | `built in 2.01s`; `bundle-check` PASS (`208` archivos, `sha256` registrado) |

## Limitaciones y alcance

- Las pruebas UI/E2E y capturas visuales se ejecutaron localmente con `VITE_DATA_MODE=mock` (y `auth-general.spec.ts` contra proveedor G7 loopback aislado). No acreditan por sí mismas integración con backend productivo ni permisos G7 en Azure.
- Conforme a §1 y §8 de `EXTENSION_REQUISITOS_UI_UX_H6.md`, se verificaron controles, foco, flujos sin mouse y ratios de contraste WCAG 2.2 AA medidos sobre estilos computados reales, sin declarar certificación integral con lector de pantalla humano.
- La ejecución de GitHub Actions (`Gitleaks` y `validate`) sobre el nuevo `HEAD` se verifica en el PR #128 tras publicar el commit.
