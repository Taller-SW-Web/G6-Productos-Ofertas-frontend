import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { tokens } from "../../theme/tokens";
import classes from "../app.module.css";

export interface CollapsedTooltipPopoverProps {
  opened: boolean;
  label: string;
  dropdownProps: {
    id: string;
    role: "tooltip";
    onMouseEnter: () => void;
    onMouseLeave: () => void;
  };
  children: ReactNode;
}

interface TooltipCoords {
  top: number;
  left: number;
}

export function CollapsedTooltipPopover({
  opened,
  label,
  dropdownProps,
  children,
}: CollapsedTooltipPopoverProps) {
  const anchorRef = useRef<HTMLSpanElement>(null);
  const tooltipRef = useRef<HTMLDivElement>(null);
  const [coords, setCoords] = useState<TooltipCoords | null>(null);

  useLayoutEffect(() => {
    if (!opened) return;

    const updatePosition = () => {
      const anchorEl = anchorRef.current?.firstElementChild ?? anchorRef.current;
      const tipEl = tooltipRef.current;
      if (!anchorEl) return;
      const rect = anchorEl.getBoundingClientRect();
      const tipWidth = tipEl?.offsetWidth ?? 160;
      const tipHeight = tipEl?.offsetHeight ?? 32;
      const margin = 8;
      const gap = 10;

      let left = rect.right + gap;
      if (left + tipWidth + margin > window.innerWidth) {
        left = Math.max(margin, rect.left - tipWidth - gap);
      }

      let top = rect.top + (rect.height - tipHeight) / 2;
      top = Math.max(
        margin,
        Math.min(top, window.innerHeight - tipHeight - margin),
      );

      setCoords({ top, left });
    };

    updatePosition();
    window.addEventListener("resize", updatePosition);
    window.addEventListener("scroll", updatePosition, true);
    return () => {
      window.removeEventListener("resize", updatePosition);
      window.removeEventListener("scroll", updatePosition, true);
    };
  }, [opened, label]);

  return (
    <>
      <span ref={anchorRef} style={{ display: "inline-flex" }}>
        {children}
      </span>
      {opened &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            ref={tooltipRef}
            id={dropdownProps.id}
            role={dropdownProps.role}
            className={classes.tooltipDropdown}
            onMouseEnter={dropdownProps.onMouseEnter}
            onMouseLeave={dropdownProps.onMouseLeave}
            style={{
              position: "fixed",
              top: coords ? `${coords.top}px` : "-9999px",
              left: coords ? `${coords.left}px` : "-9999px",
              zIndex: tokens.layer.dialogFloating,
            }}
          >
            {label}
          </div>,
          document.body,
        )}
    </>
  );
}
