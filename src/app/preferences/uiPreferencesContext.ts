import { createContext, useContext } from "react";
import {
  defaultUiPreferences,
  type ThemeMode,
  type UiPreferences,
} from "./uiPreferences";

export interface UiPreferencesContextValue {
  preferences: UiPreferences;
  theme: ThemeMode;
  sidebarCollapsed: boolean;
  setTheme: (theme: ThemeMode) => void;
  toggleTheme: () => void;
  setSidebarCollapsed: (collapsed: boolean) => void;
  toggleSidebarCollapsed: () => void;
}

export const UiPreferencesContext = createContext<UiPreferencesContextValue>({
  preferences: defaultUiPreferences,
  theme: defaultUiPreferences.theme,
  sidebarCollapsed: defaultUiPreferences.sidebarCollapsed,
  setTheme: () => undefined,
  toggleTheme: () => undefined,
  setSidebarCollapsed: () => undefined,
  toggleSidebarCollapsed: () => undefined,
});

export function useUiPreferences(): UiPreferencesContextValue {
  return useContext(UiPreferencesContext);
}
