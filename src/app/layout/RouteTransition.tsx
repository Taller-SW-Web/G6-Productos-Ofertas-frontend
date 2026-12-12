import { useEffect, useRef, type ReactNode } from "react";
import { useLocation } from "react-router-dom";

function prefersReducedMotion(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
    return false;
  }
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function focusPrimaryDestination(container: HTMLElement) {
  if (typeof document === "undefined") return false;
  const active = document.activeElement;
  if (active instanceof HTMLElement && active.closest('[role="dialog"]')) {
    return true;
  }

  const heading = container.querySelector<HTMLElement>("h1");
  const target = heading ?? container;
  if (
    !heading &&
    container.querySelector(
      '[data-route-loading], [data-inventory-route-loading], [data-testid="page-skeleton"]',
    )
  ) {
    return false;
  }

  const hadTabIndex = target.hasAttribute("tabindex");
  if (!hadTabIndex) {
    target.setAttribute("tabindex", "-1");
  }
  target.focus({ preventScroll: false });
  if (!hadTabIndex) {
    target.addEventListener(
      "blur",
      () => {
        target.removeAttribute("tabindex");
      },
      { once: true },
    );
  }
  return true;
}

export interface RouteTransitionProps {
  children: ReactNode;
}

/**
 * Aplica transición fade de 180 ms (UIUX-01) y foco programático controlado al
 * encabezado principal tras navegación SPA (UIUX-05) únicamente al cambiar de
 * ruta (`pathname`), sin desmontar layouts anidados ni interferir con filtros.
 */
export function RouteTransition({ children }: RouteTransitionProps) {
  const { pathname } = useLocation();
  const containerRef = useRef<HTMLDivElement>(null);
  const isFirstRenderRef = useRef(true);
  const prevPathnameRef = useRef(pathname);

  useEffect(() => {
    if (isFirstRenderRef.current) {
      isFirstRenderRef.current = false;
      prevPathnameRef.current = pathname;
      return;
    }
    if (prevPathnameRef.current === pathname) return;
    prevPathnameRef.current = pathname;

    const container = containerRef.current;
    if (!container) return;

    container.classList.remove("po-route-fade");
    if (!prefersReducedMotion()) {
      void container.offsetWidth;
      container.classList.add("po-route-fade");
    }

    let cancelled = false;
    let observer: MutationObserver | undefined;
    let fallbackTimer: number | undefined;

    const tryFocus = () => {
      if (cancelled) return true;
      return focusPrimaryDestination(container);
    };

    const rafId = window.requestAnimationFrame(() => {
      if (tryFocus()) return;
      observer = new MutationObserver(() => {
        if (tryFocus()) {
          observer?.disconnect();
          if (fallbackTimer !== undefined) window.clearTimeout(fallbackTimer);
        }
      });
      observer.observe(container, { childList: true, subtree: true });
      fallbackTimer = window.setTimeout(() => {
        observer?.disconnect();
        if (!cancelled) {
          focusPrimaryDestination(container);
        }
      }, 1500);
    });

    return () => {
      cancelled = true;
      window.cancelAnimationFrame(rafId);
      observer?.disconnect();
      if (fallbackTimer !== undefined) window.clearTimeout(fallbackTimer);
    };
  }, [pathname]);

  return (
    <div
      ref={containerRef}
      style={{ minWidth: 0 }}
      onAnimationEnd={(event) => {
        if (event.target === containerRef.current) {
          containerRef.current?.classList.remove("po-route-fade");
        }
      }}
    >
      {children}
    </div>
  );
}
