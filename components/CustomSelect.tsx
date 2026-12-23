"use client";

import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";
import { AppIcon } from "@/components/AppIcon";

export interface SelectOption {
  value: string;
  label: string;
  description?: string;
  badge?: string;
  icon?: string;
  disabled?: boolean;
}

export type CustomSelectVariant =
  | "light"
  | "toolbar-light"
  | "dark-glass"
  | "inline-dark";

interface CustomSelectProps {
  value: string;
  onChange: (value: string) => void;
  options: SelectOption[];
  placeholder?: string;
  ariaLabel?: string;
  id?: string;
  variant?: CustomSelectVariant;
  align?: "left" | "right" | "stretch";
  menuMinWidth?: number;
  leadingIcon?: string;
  leadingIconClassName?: string;
  className?: string;
  buttonClassName?: string;
  menuClassName?: string;
  disabled?: boolean;
  emptyText?: string;
}

interface MenuCoords {
  left: number;
  width: number;
  top?: number;
  bottom?: number;
  maxHeight: number;
  placeAbove: boolean;
}

export function CustomSelect({
  value,
  onChange,
  options,
  placeholder = "Select an option",
  ariaLabel,
  id,
  variant = "light",
  align = "stretch",
  menuMinWidth,
  leadingIcon,
  leadingIconClassName = "",
  className = "",
  buttonClassName = "",
  menuClassName = "",
  disabled = false,
  emptyText = "No options available",
}: CustomSelectProps) {
  const generatedId = useId();
  const listboxId = `${id || generatedId}-listbox`;

  const [open, setOpen] = useState(false);
  const [highlightedIndex, setHighlightedIndex] = useState<number>(-1);
  const [coords, setCoords] = useState<MenuCoords | null>(null);

  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const optionRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const selectedIndex = useMemo(
    () => options.findIndex((o) => o.value === value),
    [options, value]
  );

  const selectedOption =
    selectedIndex >= 0 ? options[selectedIndex] : undefined;

  const isDark = variant === "dark-glass" || variant === "inline-dark";

  const findNextEnabledIndex = useCallback(
    (startIndex: number, delta: 1 | -1) => {
      if (options.length === 0) return -1;
      let idx = startIndex;
      for (let i = 0; i < options.length; i++) {
        idx = (idx + delta + options.length) % options.length;
        if (!options[idx].disabled) return idx;
      }
      return -1;
    },
    [options]
  );

  const updatePosition = useCallback(() => {
    const trigger = triggerRef.current;
    if (!trigger) return;
    const rect = trigger.getBoundingClientRect();
    const estimatedHeight = Math.min(
      320,
      Math.max(88, options.length * 46 + 16)
    );
    const spaceBelow = window.innerHeight - rect.bottom - 12;
    const spaceAbove = rect.top - 12;
    const placeAbove = spaceBelow < estimatedHeight && spaceAbove > spaceBelow;

    const minW = menuMinWidth ?? (variant === "inline-dark" ? 264 : 210);
    const rawWidth =
      align === "stretch"
        ? Math.max(rect.width, menuMinWidth ?? 0)
        : Math.max(rect.width, minW);
    const width = Math.min(rawWidth, window.innerWidth - 16);

    let left = align === "right" ? rect.right - width : rect.left;
    left = Math.max(8, Math.min(left, window.innerWidth - width - 8));

    const maxHeight = Math.max(
      140,
      Math.min(320, placeAbove ? spaceAbove : spaceBelow)
    );

    setCoords({
      left,
      width,
      top: placeAbove ? undefined : rect.bottom + 6,
      bottom: placeAbove ? window.innerHeight - rect.top + 6 : undefined,
      maxHeight,
      placeAbove,
    });
  }, [align, menuMinWidth, options.length, variant]);

  useLayoutEffect(() => {
    if (!open) return;
    updatePosition();
    const onScrollOrResize = () => updatePosition();
    window.addEventListener("resize", onScrollOrResize);
    window.addEventListener("scroll", onScrollOrResize, true);
    return () => {
      window.removeEventListener("resize", onScrollOrResize);
      window.removeEventListener("scroll", onScrollOrResize, true);
    };
  }, [open, updatePosition]);

  // Close on outside click or Escape
  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: MouseEvent | TouchEvent) => {
      const target = e.target as Node | null;
      if (!target) return;
      if (
        triggerRef.current?.contains(target) ||
        menuRef.current?.contains(target)
      ) {
        return;
      }
      setOpen(false);
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        setOpen(false);
        triggerRef.current?.focus();
      } else if (e.key === "Tab") {
        setOpen(false);
      }
    };

    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("touchstart", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("touchstart", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  // Scroll highlighted option into view
  useEffect(() => {
    if (!open || highlightedIndex < 0) return;
    const el = optionRefs.current[highlightedIndex];
    if (el) {
      el.scrollIntoView({ block: "nearest" });
    }
  }, [open, highlightedIndex]);

  const openMenu = (preferredIndex?: number) => {
    if (disabled || options.length === 0) return;
    const initial =
      typeof preferredIndex === "number" && preferredIndex >= 0
        ? preferredIndex
        : selectedIndex >= 0 && !options[selectedIndex]?.disabled
        ? selectedIndex
        : findNextEnabledIndex(-1, 1);
    setHighlightedIndex(initial);
    setOpen(true);
  };

  const selectValue = (opt: SelectOption) => {
    if (opt.disabled) return;
    onChange(opt.value);
    setOpen(false);
    triggerRef.current?.focus();
  };

  const handleTriggerKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>) => {
    if (disabled) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      if (!open) {
        openMenu(
          selectedIndex >= 0
            ? selectedIndex
            : findNextEnabledIndex(-1, 1)
        );
      } else {
        setHighlightedIndex((prev) => findNextEnabledIndex(prev, 1));
      }
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      if (!open) {
        openMenu(
          selectedIndex >= 0
            ? selectedIndex
            : findNextEnabledIndex(0, -1)
        );
      } else {
        setHighlightedIndex((prev) => findNextEnabledIndex(prev, -1));
      }
    } else if (e.key === "Home" && open) {
      e.preventDefault();
      setHighlightedIndex(findNextEnabledIndex(-1, 1));
    } else if (e.key === "End" && open) {
      e.preventDefault();
      setHighlightedIndex(findNextEnabledIndex(0, -1));
    } else if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      if (!open) {
        openMenu();
      } else if (highlightedIndex >= 0 && options[highlightedIndex]) {
        selectValue(options[highlightedIndex]);
      }
    } else if (
      open &&
      e.key.length === 1 &&
      !e.ctrlKey &&
      !e.metaKey &&
      !e.altKey
    ) {
      const char = e.key.toLowerCase();
      const start = highlightedIndex >= 0 ? highlightedIndex + 1 : 0;
      const ordered = [...options.slice(start), ...options.slice(0, start)];
      const match = ordered.find(
        (o) => !o.disabled && o.label.toLowerCase().startsWith(char)
      );
      if (match) {
        setHighlightedIndex(options.indexOf(match));
      }
    }
  };

  const triggerVariantClass = (() => {
    switch (variant) {
      case "dark-glass":
        return `w-full flex items-center justify-between gap-2 text-left text-[13px] font-semibold text-white bg-transparent focus:outline-none cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed`;
      case "inline-dark":
        return `flex items-center justify-between gap-1.5 text-left text-xs font-semibold text-white bg-transparent focus:outline-none cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed`;
      case "toolbar-light":
        return `flex items-center justify-between gap-2 text-left text-xs sm:text-sm font-semibold text-slate-900 bg-slate-50 hover:bg-slate-100/90 px-3 py-1.5 rounded-xl border transition-all cursor-pointer focus:outline-none disabled:opacity-50 disabled:cursor-not-allowed ${
          open
            ? "border-secondary ring-2 ring-secondary/15 bg-white"
            : "border-slate-200/80"
        }`;
      case "light":
      default:
        return `w-full flex items-center justify-between gap-2 text-left px-3 py-2.5 rounded-xl border text-xs font-medium text-on-surface transition-all cursor-pointer focus:outline-none disabled:opacity-50 disabled:cursor-not-allowed ${
          open
            ? "border-secondary ring-2 ring-secondary/15 bg-white"
            : "border-slate-200 bg-slate-50 hover:bg-slate-100/70 focus:bg-white focus:border-secondary"
        }`;
    }
  })();

  const menuContainerClass = isDark
    ? "bg-slate-950/95 backdrop-blur-xl border border-white/15 shadow-[0_20px_50px_rgba(2,6,23,0.72)] text-white"
    : "bg-white border border-slate-200/90 shadow-[0_16px_42px_rgba(15,23,42,0.14)] text-slate-900";

  return (
    <div className={`relative ${className}`}>
      <button
        ref={triggerRef}
        id={id}
        type="button"
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listboxId : undefined}
        aria-label={ariaLabel}
        disabled={disabled}
        onClick={() => (open ? setOpen(false) : openMenu())}
        onKeyDown={handleTriggerKeyDown}
        className={`${triggerVariantClass} ${buttonClassName}`}
      >
        <span className="flex items-center gap-2 min-w-0 flex-1">
          {leadingIcon && (
            <AppIcon
              name={leadingIcon}
              className={`text-[16px] shrink-0 ${
                leadingIconClassName ||
                (isDark ? "text-amber-400" : "text-secondary")
              }`}
            />
          )}
          <span className="truncate">
            {selectedOption ? (
              selectedOption.label
            ) : (
              <span className={isDark ? "text-slate-400" : "text-slate-400"}>
                {placeholder}
              </span>
            )}
          </span>
        </span>
        <AppIcon
          name="expand_more"
          className={`text-[17px] shrink-0 transition-transform duration-200 ${
            open ? "rotate-180" : "rotate-0"
          } ${isDark ? "text-slate-300" : "text-slate-500"}`}
        />
      </button>

      {typeof document !== "undefined" &&
        open &&
        coords &&
        createPortal(
          <div
            ref={menuRef}
            id={listboxId}
            role="listbox"
            aria-label={ariaLabel}
            style={{
              position: "fixed",
              left: coords.left,
              width: coords.width,
              top: coords.top,
              bottom: coords.bottom,
              maxHeight: coords.maxHeight,
              zIndex: 9999,
            }}
            className={`rounded-xl p-1.5 overflow-y-auto overscroll-contain dropdown-menu-enter ${menuContainerClass} ${menuClassName}`}
          >
            {options.length === 0 ? (
              <div
                className={`px-3 py-2.5 text-xs ${
                  isDark ? "text-slate-400" : "text-slate-500"
                }`}
              >
                {emptyText}
              </div>
            ) : (
              <div className="space-y-0.5">
                {options.map((opt, idx) => {
                  const isSelected = opt.value === value;
                  const isHighlighted = idx === highlightedIndex;

                  const itemClasses = isDark
                    ? isSelected
                      ? "bg-emerald-500/18 text-emerald-200 border border-emerald-400/25"
                      : isHighlighted
                      ? "bg-white/10 text-white border border-transparent"
                      : "text-slate-200 hover:bg-white/[0.08] hover:text-white border border-transparent"
                    : isSelected
                    ? "bg-emerald-50 text-emerald-950 border border-emerald-200/70"
                    : isHighlighted
                    ? "bg-slate-100 text-slate-900 border border-transparent"
                    : "text-slate-700 hover:bg-slate-50 hover:text-slate-900 border border-transparent";

                  return (
                    <button
                      key={opt.value}
                      ref={(el) => {
                        optionRefs.current[idx] = el;
                      }}
                      type="button"
                      role="option"
                      aria-selected={isSelected}
                      disabled={opt.disabled}
                      onMouseEnter={() => setHighlightedIndex(idx)}
                      onClick={() => selectValue(opt)}
                      className={`w-full flex items-center justify-between gap-2.5 px-2.5 py-2 rounded-lg text-left transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${itemClasses}`}
                    >
                      <div className="flex items-start gap-2.5 min-w-0 flex-1">
                        {opt.icon && (
                          <AppIcon
                            name={opt.icon}
                            className={`text-[16px] mt-0.5 shrink-0 ${
                              isSelected
                                ? isDark
                                  ? "text-emerald-400"
                                  : "text-secondary"
                                : isDark
                                ? "text-slate-400"
                                : "text-slate-400"
                            }`}
                          />
                        )}
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5">
                            <span
                              className={`text-xs truncate ${
                                isSelected ? "font-bold" : "font-semibold"
                              }`}
                            >
                              {opt.label}
                            </span>
                            {opt.badge && (
                              <span
                                className={`px-1.5 py-0.5 rounded-full text-[10px] font-mono font-semibold shrink-0 ${
                                  isDark
                                    ? "bg-white/10 text-amber-300"
                                    : "bg-slate-100 text-slate-600"
                                }`}
                              >
                                {opt.badge}
                              </span>
                            )}
                          </div>
                          {opt.description && (
                            <p
                              className={`text-[11px] leading-snug mt-0.5 truncate ${
                                isSelected
                                  ? isDark
                                    ? "text-emerald-200/80"
                                    : "text-emerald-800/80"
                                  : isDark
                                  ? "text-slate-400"
                                  : "text-slate-500"
                              }`}
                            >
                              {opt.description}
                            </p>
                          )}
                        </div>
                      </div>

                      {isSelected && (
                        <AppIcon
                          name="check"
                          className={`text-[15px] shrink-0 ${
                            isDark ? "text-emerald-400" : "text-secondary"
                          }`}
                        />
                      )}
                    </button>
                  );
                })}
              </div>
            )}
          </div>,
          document.body
        )}
    </div>
  );
}
