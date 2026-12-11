import { Suspense, useEffect, useRef } from "react";
import { AppShell, Box, Burger, Button, Drawer, Group, Text, VisuallyHidden } from "@mantine/core";
import { useDisclosure, useMediaQuery } from "@mantine/hooks";
import {
  IconLayoutSidebarLeftCollapse,
  IconLayoutSidebarLeftExpand,
  IconLogout,
} from "@tabler/icons-react";
import { Outlet, useMatches } from "react-router-dom";
import { useAuthSession } from "../config/useAuthSession";
import { tokens } from "../../theme/tokens";
import brandLogo from "../../assets/brand/INKA_ATHLETICS.svg";
import { ApplicationNavigation } from "../navigation/ApplicationNavigation";
import { CollapsedTooltipPopover } from "../navigation/CollapsedNavTooltip";
import { useCollapsedTooltip } from "../navigation/useCollapsedTooltip";
import classes from "../app.module.css";
import { CommercialModeGate } from "../config/CommercialModeGate";
import { TaxonomyModeGate } from "../config/TaxonomyModeGate";
import { PageSkeleton } from "../../components/shared";
import { ProductsListLoading } from "../../features/catalog/components/ProductsListLoading";
import type { RouteLoadingHandle } from "../routes/routeLoading";
import { useUiPreferences } from "../preferences/uiPreferencesContext";
import { ThemeToggle } from "./ThemeToggle";
import { RouteTransition } from "./RouteTransition";

export function ApplicationShell() {
  const { session, view } = useAuthSession();
  const { sidebarCollapsed, toggleSidebarCollapsed } = useUiPreferences();
  const isDesktop = useMediaQuery("(min-width: 64em)", true);
  const burgerRef = useRef<HTMLButtonElement>(null);

  const loadingRoutes = useMatches().flatMap(({ id, handle }) => {
    const family = (handle as RouteLoadingHandle | undefined)?.loadingFamily;
    return family ? [{ id, family }] : [];
  });
  const loadingFamily = loadingRoutes.at(-1)?.family;
  const fallback =
    loadingFamily === "product-list" ? (
      <ProductsListLoading />
    ) : loadingFamily ? (
      <div data-route-loading={loadingFamily}>
        <PageSkeleton variant={loadingFamily} label="Cargando página…" />
      </div>
    ) : (
      <VisuallyHidden role="status">Cargando página…</VisuallyHidden>
    );

  const [menuOpened, { toggle: toggleMenu, close: closeMenu }] =
    useDisclosure(false);
  const collapseTooltip = useCollapsedTooltip(!sidebarCollapsed);

  useEffect(() => {
    if (isDesktop && menuOpened) {
      closeMenu();
    }
  }, [isDesktop, menuOpened, closeMenu]);

  const desktopSidebarWidth = sidebarCollapsed
    ? tokens.layout.sidebarCollapsed
    : tokens.layout.sidebar;

  return (
    <>
      <a href="#contenido" className="po-skip-link">
        Saltar al contenido principal
      </a>
      <AppShell
        header={{
          height: view.user
            ? { base: 112, sm: tokens.layout.header }
            : tokens.layout.header,
        }}
        navbar={{
          width: desktopSidebarWidth,
          breakpoint: "64em",
          collapsed: { mobile: true },
        }}
        padding={tokens.layout.padding}
        transitionDuration={220}
        transitionTimingFunction="ease-out"
      >
        <AppShell.Header className={classes.header}>
          <div
            className={classes.headerContent}
            data-authenticated={view.user ? "true" : undefined}
          >
            <Burger
              ref={burgerRef}
              className={classes.mobileBurger}
              opened={menuOpened}
              onClick={toggleMenu}
              color="var(--po-header-fg)"
              aria-label={
                menuOpened
                  ? "Cerrar menú de navegación"
                  : "Abrir menú de navegación"
              }
              aria-expanded={menuOpened}
              aria-controls="menu-principal"
            />
            <Box className={classes.brand}>
              <img
                className={classes.brandLogo}
                src={brandLogo}
                alt="Inka Athletics"
                width={59}
                height={44}
              />
            </Box>
            <Text size="sm" className={classes.productName}>
              Productos y Ofertas
            </Text>
            {!view.user && (
              <Box style={{ marginLeft: "auto" }}>
                <ThemeToggle surface="header" />
              </Box>
            )}
            {view.user && (
              <Group className={classes.identity} gap="md" wrap="nowrap">
                <Text
                  size="sm"
                  className={classes.sessionName}
                  title={`Sesión de ${view.user.nombreCompleto}`}
                >
                  Sesión de {view.user.nombreCompleto}
                </Text>
                <ThemeToggle surface="header" />
                <Button
                  className={classes.logout}
                  variant="outline"
                  leftSection={<IconLogout size={20} aria-hidden="true" />}
                  onClick={() => {
                    void session?.logout();
                  }}
                >
                  Cerrar sesión
                </Button>
              </Group>
            )}
          </div>
        </AppShell.Header>

        <AppShell.Navbar
          id={isDesktop ? "menu-principal" : undefined}
          data-authenticated={view.user ? "true" : undefined}
          data-collapsed={sidebarCollapsed ? "true" : "false"}
          p={sidebarCollapsed ? "sm" : "md"}
          className={classes.navbar}
        >
          {isDesktop && (
            <div className={classes.navbarInner}>
              <div
                className={classes.navbarHeader}
                data-collapsed={sidebarCollapsed ? "true" : undefined}
              >
                {!sidebarCollapsed && (
                  <Text fw={600} size="sm">
                    Navegación
                  </Text>
                )}
                <CollapsedTooltipPopover
                  opened={collapseTooltip.opened}
                  label={sidebarCollapsed ? "Expandir menú" : "Contraer menú"}
                  dropdownProps={collapseTooltip.dropdownProps}
                >
                  <button
                    type="button"
                    className={classes.collapseToggle}
                    data-collapsed={sidebarCollapsed ? "true" : undefined}
                    aria-label={sidebarCollapsed ? "Expandir menú" : "Contraer menú"}
                    aria-expanded={!sidebarCollapsed}
                    aria-controls="menu-principal-lista"
                    {...collapseTooltip.triggerProps}
                    onClick={() => {
                      collapseTooltip.closeImmediately();
                      toggleSidebarCollapsed();
                    }}
                  >
                    {sidebarCollapsed ? (
                      <IconLayoutSidebarLeftExpand size={20} stroke={2} aria-hidden="true" />
                    ) : (
                      <IconLayoutSidebarLeftCollapse size={20} stroke={2} aria-hidden="true" />
                    )}
                    {!sidebarCollapsed && <span>Contraer menú</span>}
                  </button>
                </CollapsedTooltipPopover>
              </div>
              <ApplicationNavigation
                id="menu-principal-lista"
                collapsed={sidebarCollapsed}
              />
            </div>
          )}
        </AppShell.Navbar>

        <Drawer
          id={!isDesktop ? "menu-principal" : undefined}
          opened={!isDesktop && menuOpened}
          onClose={() => {
            closeMenu();
            window.requestAnimationFrame(() => burgerRef.current?.focus());
          }}
          position="left"
          size={280}
          title="Navegación"
          aria-label="Menú de navegación"
          returnFocus={false}
          closeButtonProps={{ "aria-label": "Cerrar panel de navegación", size: 40 }}
          classNames={{ body: classes.drawerBody }}
        >
          <ApplicationNavigation
            id={!isDesktop ? "menu-principal-lista" : undefined}
            onNavigate={closeMenu}
          />
        </Drawer>

        <AppShell.Main id="contenido" tabIndex={-1} style={{ minWidth: 0 }}>
          <RouteTransition>
            <Suspense key={loadingRoutes[0]?.id} fallback={fallback}>
              <CommercialModeGate>
                <TaxonomyModeGate>
                  <Outlet />
                </TaxonomyModeGate>
              </CommercialModeGate>
            </Suspense>
          </RouteTransition>
        </AppShell.Main>
      </AppShell>
    </>
  );
}
