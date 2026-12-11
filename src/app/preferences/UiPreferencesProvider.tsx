import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { MantineProvider } from "@mantine/core";
import { theme as mantineTheme, cssVariablesResolver } from "../../theme/theme";
import {
  applyDocumentTheme,
  readUiPreferences,
  writeUiPreferences,
  type ThemeMode,
  type UiPreferences,
} from "./uiPreferences";
import {
  UiPreferencesContext,
  type UiPreferencesContextValue,
} from "./uiPreferencesContext";

export interface UiPreferencesProviderProps {
  children: ReactNode;
}

export function UiPreferencesProvider({ children }: UiPreferencesProviderProps) {
  const [preferences, setPreferences] = useState<UiPreferences>(() =>
    readUiPreferences(),
  );

  useEffect(() => {
    applyDocumentTheme(preferences.theme, { animate: false });
  }, [preferences.theme]);

  const setTheme = useCallback((nextTheme: ThemeMode) => {
    setPreferences((current) => {
      if (current.theme === nextTheme) return current;
      const updated: UiPreferences = { ...current, theme: nextTheme };
      applyDocumentTheme(nextTheme, { animate: true });
      writeUiPreferences(updated);
      return updated;
    });
  }, []);

  const toggleTheme = useCallback(() => {
    setPreferences((current) => {
      const nextTheme: ThemeMode = current.theme === "dark" ? "light" : "dark";
      const updated: UiPreferences = { ...current, theme: nextTheme };
      applyDocumentTheme(nextTheme, { animate: true });
      writeUiPreferences(updated);
      return updated;
    });
  }, []);

  const setSidebarCollapsed = useCallback((collapsed: boolean) => {
    setPreferences((current) => {
      if (current.sidebarCollapsed === collapsed) return current;
      const updated: UiPreferences = { ...current, sidebarCollapsed: collapsed };
      writeUiPreferences(updated);
      return updated;
    });
  }, []);

  const toggleSidebarCollapsed = useCallback(() => {
    setPreferences((current) => {
      const updated: UiPreferences = {
        ...current,
        sidebarCollapsed: !current.sidebarCollapsed,
      };
      writeUiPreferences(updated);
      return updated;
    });
  }, []);

  const value = useMemo<UiPreferencesContextValue>(
    () => ({
      preferences,
      theme: preferences.theme,
      sidebarCollapsed: preferences.sidebarCollapsed,
      setTheme,
      toggleTheme,
      setSidebarCollapsed,
      toggleSidebarCollapsed,
    }),
    [
      preferences,
      setTheme,
      toggleTheme,
      setSidebarCollapsed,
      toggleSidebarCollapsed,
    ],
  );

  return (
    <UiPreferencesContext.Provider value={value}>
      <MantineProvider
        theme={mantineTheme}
        cssVariablesResolver={cssVariablesResolver}
        forceColorScheme={preferences.theme}
      >
        {children}
      </MantineProvider>
    </UiPreferencesContext.Provider>
  );
}
