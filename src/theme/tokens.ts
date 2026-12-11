// ux/mockups/DESIGN.md 1.1.0 — Docs master @ be5c2db16aca6d6d18b3005a2da4205f724038e3, §4–7.
// Paleta oscura semántica definida y verificada para contraste WCAG 2.2 AA en H6-06 (UIUX-04).
export const designSource = {
  version: "1.1.0",
  branch: "master",
  commit: "be5c2db16aca6d6d18b3005a2da4205f724038e3",
  path: "ux/mockups/DESIGN.md",
} as const;

export const tokens = {
  color: {
    cloud: "#F7F5F0",
    surface: "#FFFFFF",
    subtle: "#EDEAE2",
    ink: "#1B1812",
    secondary: "#495057",
    disabled: "#868E96",
    border: "#DEE2E6",
    control: "#868E96",
    primary: "#F76707",
    primaryHover: "#C2410C",
    selection: "#FCE3D0",
    focus: "#4361EE",
    signalSoft: "#E1E6FB",
    volt: "#C3E504",
    voltSoft: "#EEF7B0",
    success: "#2F9E44",
    successBg: "#EBFBEE",
    successText: "#1C6B30",
    warning: "#F08C00",
    warningBg: "#FFF9DB",
    warningText: "#8A4B00",
    error: "#E03131",
    errorBg: "#FFF5F5",
    errorText: "#B42318",
    info: "#1971C2",
    infoBg: "#E7F5FF",
  },
  font: {
    body: 'Inter, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
    heading: 'Oswald, "Segoe UI", sans-serif',
  },
  spacing: { xs: 4, sm: 8, md: 16, lg: 24, xl: 32, inset: 12 },
  radius: { xs: 4, sm: 8, md: 12, lg: 16, full: 999 },
  layout: {
    header: 64,
    sidebar: 256,
    sidebarCollapsed: 72,
    padding: 32,
    form: 880,
    briefForm: 640,
  },
  shadow: {
    floating: "0 4px 12px rgba(27,24,18,0.12)",
    dialog: "0 12px 32px rgba(27,24,18,0.18)",
  },
  overlay: "rgba(27,24,18,0.40)",
  layer: {
    sticky: 100,
    floating: 200,
    overlay: 300,
    dialog: 310,
    dialogFloating: 320,
    notification: 400,
  },
} as const;

export const darkTokens = {
  color: {
    cloud: "#121417",
    surface: "#1A1D21",
    subtle: "#242930",
    ink: "#F1F3F5",
    secondary: "#ADB5BD",
    disabled: "#6C757D",
    border: "#343A40",
    control: "#868E96",
    primary: "#F76707",
    primaryHover: "#FF922B",
    selection: "#3D2414",
    focus: "#748FFC",
    signalSoft: "#222B4A",
    volt: "#C3E504",
    voltSoft: "#2B3210",
    success: "#2F9E44",
    successBg: "#132B1C",
    successText: "#69DB7C",
    warning: "#F08C00",
    warningBg: "#2F250D",
    warningText: "#FFD43B",
    error: "#FA5252",
    errorBg: "#351819",
    errorText: "#FF8787",
    info: "#74C0FC",
    infoBg: "#132A3E",
  },
  shadow: {
    floating: "0 4px 16px rgba(0,0,0,0.45)",
    dialog: "0 12px 36px rgba(0,0,0,0.60)",
  },
  overlay: "rgba(0,0,0,0.65)",
} as const;

export type Semantic =
  | "neutral"
  | "info"
  | "success"
  | "warning"
  | "error"
  | "promotion";

export const semanticTokens = {
  neutral: {
    background: "var(--po-semantic-neutral-bg, #EDEAE2)",
    text: "var(--po-semantic-neutral-text, #1B1812)",
    border: "var(--po-semantic-neutral-border, #DEE2E6)",
  },
  info: {
    background: "var(--po-semantic-info-bg, #E7F5FF)",
    text: "var(--po-semantic-info-text, #1971C2)",
    border: "var(--po-semantic-info-border, #1971C2)",
  },
  success: {
    background: "var(--po-semantic-success-bg, #EBFBEE)",
    text: "var(--po-semantic-success-text, #1C6B30)",
    border: "var(--po-semantic-success-border, #2F9E44)",
  },
  warning: {
    background: "var(--po-semantic-warning-bg, #FFF9DB)",
    text: "var(--po-semantic-warning-text, #8A4B00)",
    border: "var(--po-semantic-warning-border, #8A4B00)",
  },
  error: {
    background: "var(--po-semantic-error-bg, #FFF5F5)",
    text: "var(--po-semantic-error-text, #B42318)",
    border: "var(--po-semantic-error-border, #E03131)",
  },
  promotion: {
    background: "var(--po-semantic-promotion-bg, #EEF7B0)",
    text: "var(--po-semantic-promotion-text, #1B1812)",
    border: "var(--po-semantic-promotion-border, #1B1812)",
  },
} satisfies Record<
  Semantic,
  { background: string; text: string; border: string }
>;
