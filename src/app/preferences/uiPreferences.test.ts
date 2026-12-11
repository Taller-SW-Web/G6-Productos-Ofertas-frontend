// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  UI_PREFERENCES_STORAGE_KEY,
  UI_PREFERENCES_VERSION,
  defaultUiPreferences,
  parseUiPreferences,
  readUiPreferences,
  writeUiPreferences,
} from "./uiPreferences";

afterEach(() => {
  window.localStorage.clear();
  vi.restoreAllMocks();
});

describe("uiPreferences", () => {
  it("inicia siempre en tema claro y sidebar expandido cuando no hay preferencia guardada", () => {
    window.matchMedia = vi.fn().mockReturnValue({
      matches: true,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    }) as unknown as typeof window.matchMedia;

    expect(readUiPreferences()).toEqual(defaultUiPreferences);
    expect(window.matchMedia).not.toHaveBeenCalled();
  });

  it("descarta versiones desconocidas, valores fuera de allowlist o JSON inválido", () => {
    expect(parseUiPreferences(null)).toEqual(defaultUiPreferences);
    expect(parseUiPreferences([])).toEqual(defaultUiPreferences);
    expect(
      parseUiPreferences({ version: 99, theme: "dark", sidebarCollapsed: true }),
    ).toEqual(defaultUiPreferences);
    expect(
      parseUiPreferences({
        version: UI_PREFERENCES_VERSION,
        theme: "system",
        sidebarCollapsed: "yes",
      }),
    ).toEqual(defaultUiPreferences);

    window.localStorage.setItem(UI_PREFERENCES_STORAGE_KEY, "{json-roto");
    expect(readUiPreferences()).toEqual(defaultUiPreferences);
  });

  it("persiste únicamente versión, tema y estado desktop de sidebar sin tokens ni PII", () => {
    writeUiPreferences({ theme: "dark", sidebarCollapsed: true });
    const raw = window.localStorage.getItem(UI_PREFERENCES_STORAGE_KEY);
    expect(raw).not.toBeNull();
    const parsed = JSON.parse(raw!);
    expect(parsed).toEqual({
      version: UI_PREFERENCES_VERSION,
      theme: "dark",
      sidebarCollapsed: true,
    });
    expect(readUiPreferences()).toEqual({ theme: "dark", sidebarCollapsed: true });
  });

  it("tolera errores de cuota en localStorage sin lanzar excepciones", () => {
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new DOMException("QuotaExceededError", "QuotaExceededError");
    });
    expect(() =>
      writeUiPreferences({ theme: "dark", sidebarCollapsed: true }),
    ).not.toThrow();
  });
});
