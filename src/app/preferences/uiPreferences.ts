export type ThemeMode = "light" | "dark";

export interface UiPreferences {
  theme: ThemeMode;
  sidebarCollapsed: boolean;
}

export const UI_PREFERENCES_STORAGE_KEY = "g6:ui:preferences:v1";
export const UI_PREFERENCES_VERSION = 1;

export const defaultUiPreferences: UiPreferences = {
  theme: "light",
  sidebarCollapsed: false,
};

let themeTransitionTimer: number | undefined;

function isThemeMode(value: unknown): value is ThemeMode {
  return value === "light" || value === "dark";
}

export function createDefaultUiPreferences(): UiPreferences {
  return { ...defaultUiPreferences };
}

/**
 * Normaliza y valida las preferencias visuales almacenadas por allowlist y versión.
 * Cualquier entrada ausente, malformada o desconocida vuelve de forma segura al
 * tema claro y barra lateral expandida, sin leer `prefers-color-scheme`.
 */
export function parseUiPreferences(raw: unknown): UiPreferences {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return createDefaultUiPreferences();
  }
  const record = raw as Record<string, unknown>;
  if (record.version !== UI_PREFERENCES_VERSION) {
    return createDefaultUiPreferences();
  }
  return {
    theme: isThemeMode(record.theme) ? record.theme : "light",
    sidebarCollapsed:
      typeof record.sidebarCollapsed === "boolean" ? record.sidebarCollapsed : false,
  };
}

export function readUiPreferences(): UiPreferences {
  if (typeof window === "undefined") {
    return createDefaultUiPreferences();
  }
  try {
    const raw = window.localStorage.getItem(UI_PREFERENCES_STORAGE_KEY);
    if (!raw) return createDefaultUiPreferences();
    return parseUiPreferences(JSON.parse(raw));
  } catch {
    return createDefaultUiPreferences();
  }
}

export function writeUiPreferences(preferences: UiPreferences): void {
  if (typeof window === "undefined") return;
  try {
    const sanitized = parseUiPreferences({
      version: UI_PREFERENCES_VERSION,
      theme: preferences.theme,
      sidebarCollapsed: preferences.sidebarCollapsed,
    });
    window.localStorage.setItem(
      UI_PREFERENCES_STORAGE_KEY,
      JSON.stringify({
        version: UI_PREFERENCES_VERSION,
        theme: sanitized.theme,
        sidebarCollapsed: sanitized.sidebarCollapsed,
      }),
    );
  } catch {
    /* Si el almacenamiento falla o está deshabilitado, la sesión conserva estado en memoria. */
  }
}

function prefersReducedMotion(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
    return false;
  }
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

export function applyDocumentTheme(
  mode: ThemeMode,
  options: { animate?: boolean } = {},
): void {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  const animate = Boolean(options.animate) && !prefersReducedMotion();

  if (themeTransitionTimer !== undefined && typeof window !== "undefined") {
    window.clearTimeout(themeTransitionTimer);
    themeTransitionTimer = undefined;
  }

  if (animate) {
    root.dataset.themeTransition = "true";
  } else {
    delete root.dataset.themeTransition;
  }

  root.dataset.mantineColorScheme = mode;
  root.dataset.poTheme = mode;
  root.style.colorScheme = mode;
  root.style.backgroundColor = mode === "dark" ? "#121417" : "#F7F5F0";

  const themeColorMeta = document.querySelector<HTMLMetaElement>(
    'meta[name="theme-color"]',
  );
  if (themeColorMeta) {
    themeColorMeta.content = mode === "dark" ? "#0D0F12" : "#1B1812";
  }

  if (animate && typeof window !== "undefined") {
    themeTransitionTimer = window.setTimeout(() => {
      delete root.dataset.themeTransition;
      themeTransitionTimer = undefined;
    }, 200);
  }
}
