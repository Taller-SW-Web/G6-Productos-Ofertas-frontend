import { useRef, useState, type ReactNode } from "react";
import { Box, Menu, NavLink, Stack, Text } from "@mantine/core";
import {
  IconBox,
  IconCalculator,
  IconChevronRight,
  IconFolder,
  IconLayoutList,
  IconPackages,
  IconTags,
  type TablerIcon,
} from "@tabler/icons-react";
import { Link, useLocation } from "react-router-dom";
import { tokens } from "../../theme/tokens";
import { CollapsedTooltipPopover } from "./CollapsedNavTooltip";
import { useCollapsedTooltip } from "./useCollapsedTooltip";
import {
  bulkNavigation,
  productNavigation,
  taxonomyNavigation,
  type NavigationItem,
} from "./navigation";
import classes from "../app.module.css";

const groupIcons: Record<string, TablerIcon> = {
  Consultas: IconLayoutList,
  Catálogo: IconPackages,
  Promociones: IconTags,
  Precios: IconCalculator,
  Inventario: IconBox,
  Taxonomía: IconFolder,
};

interface CollapsedGroupMenuProps {
  label: string;
  items: readonly NavigationItem[];
  isItemActive: (to: string) => boolean;
}

function CollapsedGroupMenu({
  label,
  items,
  isItemActive,
}: CollapsedGroupMenuProps) {
  const [menuOpened, setMenuOpened] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const navigatingRef = useRef(false);
  const tooltip = useCollapsedTooltip(menuOpened);
  const GroupIcon = groupIcons[label] ?? IconFolder;
  const groupActive = items.some((item) => isItemActive(item.to));

  return (
    <Menu
      opened={menuOpened}
      onChange={setMenuOpened}
      onClose={() => {
        if (navigatingRef.current) {
          navigatingRef.current = false;
          return;
        }
        window.requestAnimationFrame(() => triggerRef.current?.focus());
      }}
      position="right-start"
      offset={10}
      closeOnEscape
      zIndex={tokens.layer.dialogFloating}
    >
      <CollapsedTooltipPopover
        opened={tooltip.opened}
        label={label}
        dropdownProps={tooltip.dropdownProps}
      >
        <Menu.Target>
          <button
            ref={triggerRef}
            type="button"
            className={classes.collapsedGroupTrigger}
            data-group-active={groupActive ? "true" : undefined}
            aria-label={`Submenú de ${label}`}
            aria-haspopup="menu"
            aria-expanded={menuOpened}
            {...tooltip.triggerProps}
            onClick={() => {
              tooltip.closeImmediately();
            }}
          >
            <GroupIcon size={15} stroke={2} aria-hidden="true" />
            <IconChevronRight size={12} stroke={2} aria-hidden="true" />
          </button>
        </Menu.Target>
      </CollapsedTooltipPopover>
      <Menu.Dropdown aria-label={`Destinos de ${label}`}>
        <Menu.Label>{label}</Menu.Label>
        {items.map(({ to, label: itemLabel, icon: Icon }) => {
          const active = isItemActive(to);
          return (
            <Menu.Item
              key={to}
              component={Link}
              to={to}
              leftSection={<Icon size={16} stroke={2} aria-hidden="true" />}
              aria-current={active ? "page" : undefined}
              onClick={() => {
                navigatingRef.current = true;
              }}
              style={
                active
                  ? {
                      background: "var(--po-selection)",
                      color: "var(--po-ink)",
                      fontWeight: 600,
                    }
                  : undefined
              }
            >
              {itemLabel}
            </Menu.Item>
          );
        })}
      </Menu.Dropdown>
    </Menu>
  );
}

interface CollapsedNavItemProps {
  to: string;
  label: string;
  icon: TablerIcon;
  active: boolean;
  onNavigate?: () => void;
}

function CollapsedNavItem({
  to,
  label,
  icon: Icon,
  active,
  onNavigate,
}: CollapsedNavItemProps) {
  const tooltip = useCollapsedTooltip(false);
  return (
    <CollapsedTooltipPopover
      opened={tooltip.opened}
      label={label}
      dropdownProps={tooltip.dropdownProps}
    >
      <Link
        to={to}
        aria-label={label}
        aria-current={active ? "page" : undefined}
        data-active={active ? "true" : undefined}
        className={classes.collapsedNavLink}
        {...tooltip.triggerProps}
        onClick={() => {
          tooltip.closeImmediately();
          onNavigate?.();
        }}
      >
        <Icon size={20} stroke={2} aria-hidden="true" />
      </Link>
    </CollapsedTooltipPopover>
  );
}

export interface ApplicationNavigationProps {
  collapsed?: boolean;
  id?: string;
  onNavigate?: () => void;
}

export function ApplicationNavigation({
  collapsed = false,
  id,
  onNavigate,
}: ApplicationNavigationProps): ReactNode {
  const { pathname } = useLocation();
  const allCommercialNav = [...productNavigation, ...bulkNavigation];
  const activeDestination = allCommercialNav
    .flatMap((item) =>
      [item.to, ...(item.matchPaths ?? [])].map((prefix) => ({
        to: item.to,
        prefix,
      })),
    )
    .filter(
      (item) =>
        pathname === item.prefix || pathname.startsWith(`${item.prefix}/`),
    )
    .sort((a, b) => b.prefix.length - a.prefix.length)[0]?.to;

  const isItemActive = (to: string) =>
    allCommercialNav.some((item) => item.to === to)
      ? activeDestination === to
      : pathname === to || pathname.startsWith(`${to}/`);

  const groups = [
    ...Array.from(
      new Set(allCommercialNav.map((item) => item.group ?? "Navegación")),
    ).map((label) => ({
      label,
      items: allCommercialNav.filter(
        (item) => (item.group ?? "Navegación") === label,
      ),
    })),
    { label: "Taxonomía", items: taxonomyNavigation },
  ];

  if (collapsed) {
    return (
      <Box id={id} component="nav" aria-label="Navegación de la aplicación">
        <Stack gap="sm" align="center">
          {groups.map((group) => (
            <Stack key={group.label} gap={4} align="center">
              {group.items.length > 1 && (
                <CollapsedGroupMenu
                  label={group.label}
                  items={group.items}
                  isItemActive={isItemActive}
                />
              )}
              {group.items.map(({ to, label, icon }) => (
                <CollapsedNavItem
                  key={to}
                  to={to}
                  label={label}
                  icon={icon}
                  active={isItemActive(to)}
                  onNavigate={onNavigate}
                />
              ))}
            </Stack>
          ))}
        </Stack>
      </Box>
    );
  }

  return (
    <Box id={id} component="nav" aria-label="Navegación de la aplicación">
      <Stack gap="lg">
        {groups.map((group) => (
          <Box key={group.label}>
            <Text size="xs" fw={600} c="dimmed" mb="sm">
              {group.label.toLocaleUpperCase("es")}
            </Text>
            <Stack gap="xs">
              {group.items.map(({ to, label, icon: Icon }) => {
                const active = isItemActive(to);
                return (
                  <NavLink
                    key={to}
                    component={Link}
                    to={to}
                    active={active}
                    aria-current={active ? "page" : undefined}
                    label={label}
                    onClick={onNavigate}
                    leftSection={
                      <Icon size={20} stroke={2} aria-hidden="true" />
                    }
                  />
                );
              })}
            </Stack>
          </Box>
        ))}
      </Stack>
    </Box>
  );
}
