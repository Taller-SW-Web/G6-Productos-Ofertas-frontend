import { IconMoon, IconSun } from "@tabler/icons-react";
import { useUiPreferences } from "../preferences/uiPreferencesContext";
import classes from "./ThemeToggle.module.css";

export interface ThemeToggleProps {
  surface?: "header" | "page";
}

export function ThemeToggle({ surface = "header" }: ThemeToggleProps) {
  const { theme, setTheme } = useUiPreferences();

  return (
    <div
      className={classes.toggle}
      data-surface={surface}
      role="group"
      aria-label="Tema de la interfaz"
    >
      <button
        type="button"
        className={classes.option}
        aria-pressed={theme === "light"}
        aria-label="Claro"
        onClick={() => setTheme("light")}
      >
        <IconSun size={16} stroke={2} aria-hidden="true" />
        <span className={classes.label}>Claro</span>
      </button>
      <button
        type="button"
        className={classes.option}
        aria-pressed={theme === "dark"}
        aria-label="Oscuro"
        onClick={() => setTheme("dark")}
      >
        <IconMoon size={16} stroke={2} aria-hidden="true" />
        <span className={classes.label}>Oscuro</span>
      </button>
    </div>
  );
}
