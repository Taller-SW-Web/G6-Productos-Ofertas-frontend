import {
  useEffect,
  useId,
  useRef,
  useState,
  type FocusEvent,
  type KeyboardEvent,
} from "react";

export function useCollapsedTooltip(disabled = false) {
  const [opened, setOpened] = useState(false);
  const tooltipId = useId();
  const openTimerRef = useRef<number | undefined>(undefined);
  const closeTimerRef = useRef<number | undefined>(undefined);

  const clearTimers = () => {
    if (openTimerRef.current !== undefined) {
      window.clearTimeout(openTimerRef.current);
      openTimerRef.current = undefined;
    }
    if (closeTimerRef.current !== undefined) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = undefined;
    }
  };

  useEffect(() => clearTimers, []);

  const isVisible = opened && !disabled;

  const scheduleOpen = () => {
    if (disabled) return;
    clearTimers();
    openTimerRef.current = window.setTimeout(() => {
      setOpened(true);
    }, 180);
  };

  const scheduleClose = () => {
    clearTimers();
    closeTimerRef.current = window.setTimeout(() => {
      setOpened(false);
    }, 140);
  };

  const handleFocus = (event: FocusEvent<HTMLElement>) => {
    if (disabled) return;
    clearTimers();
    if (event.currentTarget.matches(":focus-visible") || !event.relatedTarget) {
      setOpened(true);
    }
  };

  const handleBlur = () => {
    clearTimers();
    setOpened(false);
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    if (event.key === "Escape" && isVisible) {
      event.preventDefault();
      event.stopPropagation();
      clearTimers();
      setOpened(false);
    }
  };

  const closeImmediately = () => {
    clearTimers();
    setOpened(false);
  };

  return {
    opened: isVisible,
    setOpened,
    tooltipId,
    triggerProps: {
      "aria-describedby": isVisible ? tooltipId : undefined,
      onMouseEnter: scheduleOpen,
      onMouseLeave: scheduleClose,
      onFocus: handleFocus,
      onBlur: handleBlur,
      onKeyDown: handleKeyDown,
    },
    dropdownProps: {
      id: tooltipId,
      role: "tooltip" as const,
      onMouseEnter: () => {
        clearTimers();
        setOpened(true);
      },
      onMouseLeave: scheduleClose,
    },
    closeImmediately,
  };
}
