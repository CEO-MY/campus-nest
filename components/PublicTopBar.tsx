"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CampusNestIcon } from "@/components/Logo";
import { AppIcon } from "@/components/AppIcon";
import { CustomSelect, SelectOption } from "@/components/CustomSelect";

export type PublicNavTabId = "hostels" | "escrow" | "bookings" | "agent";

interface SessionUser {
  userId: string;
  phone: string;
  role: "STUDENT" | "AGENT" | "HOSTEL_MANAGER" | "ADMIN";
  fullName?: string | null;
}

interface PublicTopBarProps {
  activeTab: PublicNavTabId;
  onSelectSection?: (tab: "hostels" | "escrow") => void;
  campusFilter?: {
    value: string;
    onChange: (value: string) => void;
  };
  compareAction?: {
    count: number;
    onClick: () => void;
  };
}

interface PillRect {
  left: number;
  width: number;
}

const NAV_ITEMS: Array<{
  id: PublicNavTabId;
  label: string;
  icon: string;
  href: string;
  section?: "hostels" | "escrow";
}> = [
  { id: "hostels", label: "Find Hostels", icon: "hotel", href: "/", section: "hostels" },
  {
    id: "escrow",
    label: "How Escrow Works",
    icon: "shield",
    href: "/#how-escrow-works",
    section: "escrow",
  },
  { id: "bookings", label: "My Bookings", icon: "key", href: "/bookings" },
  { id: "agent", label: "Agent Portal", icon: "support_agent", href: "/dashboard" },
];

const ROLE_PORTAL: Record<
  SessionUser["role"],
  { label: string; portalTitle: string; href: string; icon: string }
> = {
  STUDENT: { label: "Student", portalTitle: "Student Pass Hub", href: "/bookings", icon: "key" },
  AGENT: { label: "Agent HQ", portalTitle: "Agent Mission Control", href: "/dashboard", icon: "support_agent" },
  HOSTEL_MANAGER: { label: "Manager", portalTitle: "Manager Portal", href: "/manager", icon: "apartment" },
  ADMIN: { label: "Admin", portalTitle: "Admin Console", href: "/admin", icon: "verified_user" },
};

const CAMPUS_AREA_OPTIONS: SelectOption[] = [
  {
    value: "All Campuses (UPSA & Legon)",
    label: "All Campuses (UPSA & Legon)",
    description: "All verified hostels near UPSA & Legon",
    icon: "location_on",
  },
  {
    value: "UPSA (Legon East / Madina)",
    label: "UPSA (Gate / Madina / Agbogba)",
    description: "Walkable routes around UPSA Main Gate",
    icon: "school",
  },
  {
    value: "UG Legon (Legon East / TF)",
    label: "UG Legon (Legon East / TF)",
    description: "Evandy, TF Hostel & Legon East corridor",
    icon: "apartment",
  },
];

export function PublicTopBar({
  activeTab,
  onSelectSection,
  campusFilter,
  compareAction,
}: PublicTopBarProps) {
  const router = useRouter();
  const [scrolled, setScrolled] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const [hoveredTab, setHoveredTab] = useState<PublicNavTabId | null>(null);
  const [activePill, setActivePill] = useState<PillRect>({ left: 0, width: 0 });
  const [hoverPill, setHoverPill] = useState<PillRect>({ left: 0, width: 0 });
  const [authUser, setAuthUser] = useState<SessionUser | null>(null);

  const navRef = useRef<HTMLElement | null>(null);
  const tabRefs = useRef<Partial<Record<PublicNavTabId, HTMLElement | null>>>({});
  const userMenuRef = useRef<HTMLDivElement | null>(null);

  const measureTab = useCallback((tabId: PublicNavTabId): PillRect | null => {
    const el = tabRefs.current[tabId];
    const nav = navRef.current;
    if (!el || !nav) return null;
    return {
      left: el.offsetLeft,
      width: el.offsetWidth,
    };
  }, []);

  const syncActivePill = useCallback(() => {
    const rect = measureTab(activeTab);
    if (rect) {
      setActivePill((prev) =>
        prev.left === rect.left && prev.width === rect.width ? prev : rect
      );
    }
  }, [activeTab, measureTab]);

  useEffect(() => {
    const raf = requestAnimationFrame(syncActivePill);
    return () => cancelAnimationFrame(raf);
  }, [syncActivePill]);

  useEffect(() => {
    const nav = navRef.current;
    if (!nav || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(() => {
      syncActivePill();
    });
    observer.observe(nav);
    Object.values(tabRefs.current).forEach((el) => {
      if (el) observer.observe(el);
    });
    return () => observer.disconnect();
  }, [syncActivePill]);

  useEffect(() => {
    const onScroll = () => {
      setScrolled(window.scrollY > 24);
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    let active = true;
    fetch("/api/auth/me")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (active && data?.user) {
          setAuthUser(data.user);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!userMenuOpen) return;
    const onPointerDown = (e: MouseEvent | TouchEvent) => {
      if (userMenuRef.current && !userMenuRef.current.contains(e.target as Node)) {
        setUserMenuOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setUserMenuOpen(false);
    };
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("touchstart", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("touchstart", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [userMenuOpen]);

  useEffect(() => {
    if (!mobileMenuOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMobileMenuOpen(false);
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [mobileMenuOpen]);

  const handleHoverTab = (tabId: PublicNavTabId) => {
    setHoveredTab(tabId);
    const rect = measureTab(tabId);
    if (rect) setHoverPill(rect);
  };

  const handleLogout = async () => {
    await fetch("/api/auth/logout", { method: "POST" }).catch(() => {});
    setAuthUser(null);
    setUserMenuOpen(false);
    setMobileMenuOpen(false);
    router.refresh();
  };

  const isAgentActive = activeTab === "agent";
  const hasMeasuredPill = activePill.width > 0;
  const showHoverPill = hoveredTab !== null && hoveredTab !== activeTab && hoverPill.width > 0;

  return (
    <header
      className={`fixed top-0 left-0 right-0 z-50 text-white backdrop-blur-xl border-b transition-all duration-300 ${
        scrolled
          ? "bg-slate-950/98 border-white/15 shadow-[0_10px_32px_rgba(2,6,23,0.48)]"
          : "bg-slate-950/95 border-white/10 shadow-[0_2px_16px_rgba(0,0,0,0.28)]"
      }`}
    >
      {/* Top hairline editorial accent */}
      <div className="h-[1px] w-full bg-gradient-to-r from-transparent via-[#9a7020]/35 to-transparent" />

      <div
        className={`max-w-[1440px] mx-auto px-3 sm:px-8 flex items-center justify-between gap-2 lg:gap-3 transition-[height] duration-300 ${
          scrolled ? "h-16" : "h-[74px]"
        }`}
      >
        {/* Left: Brand + Optional Campus Selector */}
        <div className="flex items-center gap-2 xl:gap-2.5 2xl:gap-4 min-w-0">
          <Link href="/" className="flex items-center gap-1.5 sm:gap-2.5 group shrink-0">
            <CampusNestIcon className="h-8 w-8 sm:h-9 sm:w-9 transition-transform duration-200 group-hover:scale-105" />
            <span className="font-headline-sm text-[17px] sm:text-headline-sm text-white tracking-tight font-extrabold">
              Campus<span className="text-emerald-400">Nest</span>
            </span>
          </Link>

          {campusFilter && (
            <>
              <div className="h-6 w-[1px] bg-white/15 hidden xl:block" />
              <div className="hidden xl:flex items-center gap-2 px-3 py-1.5 rounded-full bg-white/[0.05] hover:bg-white/[0.09] border border-white/10 focus-within:border-amber-300/50 transition-colors">
                <AppIcon name="location_on" className="text-[16px] text-amber-400 shrink-0" />
                <div className="flex items-center gap-1.5">
                  <span className="font-label-mono text-[10px] uppercase tracking-wider text-slate-400">
                    Area
                  </span>
                  <CustomSelect
                    ariaLabel="Campus Area"
                    variant="inline-dark"
                    align="left"
                    menuMinWidth={276}
                    value={campusFilter.value}
                    onChange={campusFilter.onChange}
                    options={CAMPUS_AREA_OPTIONS}
                    buttonClassName="max-w-[150px] 2xl:max-w-[195px]"
                  />
                </div>
              </div>
            </>
          )}
        </div>

        {/* Center: Segmented Frosted Pill Dock with Sliding Active Indicator */}
        <nav
          ref={navRef}
          aria-label="Primary Navigation"
          onMouseLeave={() => setHoveredTab(null)}
          className="relative hidden lg:flex items-center gap-0.5 rounded-full bg-white/[0.05] p-1.5 backdrop-blur-md"
        >
          {/* Hover Ghost Pill */}
          <span
            aria-hidden="true"
            style={{
              width: hoverPill.width,
              transform: `translate3d(${hoverPill.left}px, 0, 0)`,
            }}
            className={`pointer-events-none absolute top-1.5 bottom-1.5 left-0 rounded-full bg-white/[0.08] transition-[transform,width,opacity] duration-200 ease-out ${
              showHoverPill ? "opacity-100" : "opacity-0"
            }`}
          />

          {/* Sliding Active Pill */}
          {hasMeasuredPill && (
            <span
              aria-hidden="true"
              style={{
                width: activePill.width,
                transform: `translate3d(${activePill.left}px, 0, 0)`,
              }}
              className={`pointer-events-none absolute top-1.5 bottom-1.5 left-0 rounded-full border transition-[transform,width,background-color,border-color,box-shadow] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                isAgentActive
                  ? "bg-gradient-to-b from-emerald-900/60 via-emerald-950/45 to-emerald-950/30 border-emerald-600/45 shadow-[inset_0_1px_0_rgba(110,231,183,0.12),0_1px_4px_rgba(0,0,0,0.35)]"
                  : "bg-gradient-to-b from-[#785517]/50 via-[#5a3f10]/40 to-[#3c2a0a]/35 border-[#b08026]/45 shadow-[inset_0_1px_0_rgba(212,162,58,0.16),0_1px_4px_rgba(0,0,0,0.35)]"
              }`}
            >
              <span
                className={`absolute -bottom-[1px] left-1/2 -translate-x-1/2 h-[2px] w-7 rounded-full transition-colors duration-300 ${
                  isAgentActive
                    ? "bg-emerald-500/80"
                    : "bg-[#c89632]/85"
                }`}
              />
            </span>
          )}

          {NAV_ITEMS.map((item) => {
            const isActive = activeTab === item.id;
            const isAgentItem = item.id === "agent";
            const ssrFallbackClass =
              !hasMeasuredPill && isActive
                ? isAgentItem
                  ? "bg-emerald-900/50 border border-emerald-600/45"
                  : "bg-[#6b4c14]/45 border border-[#b08026]/45"
                : "border border-transparent";

            const sharedClassName = `group relative z-10 flex items-center gap-1.5 px-3 lg:px-3.5 py-1.5 rounded-full text-xs lg:text-[13px] whitespace-nowrap transition-colors duration-200 cursor-pointer select-none ${ssrFallbackClass} ${
              isActive
                ? "text-white font-semibold"
                : "text-slate-300 hover:text-white font-medium"
            }`;

            const iconClassName = `text-[15px] transition-transform duration-200 ${
              isActive
                ? isAgentItem
                  ? "text-emerald-400 scale-105"
                  : "text-[#d4a23a] scale-105"
                : isAgentItem
                ? "text-emerald-400/75 group-hover:text-emerald-300"
                : "text-slate-400 group-hover:text-slate-200"
            }`;

            if (item.section && onSelectSection) {
              return (
                <button
                  key={item.id}
                  type="button"
                  ref={(el) => {
                    tabRefs.current[item.id] = el;
                  }}
                  aria-current={isActive ? "page" : undefined}
                  onMouseEnter={() => handleHoverTab(item.id)}
                  onClick={() => onSelectSection(item.section!)}
                  className={sharedClassName}
                >
                  <AppIcon name={item.icon} className={iconClassName} />
                  <span>{item.label}</span>
                </button>
              );
            }

            return (
              <Link
                key={item.id}
                href={item.href}
                ref={(el) => {
                  tabRefs.current[item.id] = el;
                }}
                aria-current={isActive ? "page" : undefined}
                onMouseEnter={() => handleHoverTab(item.id)}
                className={sharedClassName}
              >
                <AppIcon name={item.icon} className={iconClassName} />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>

        {/* Right: Compare + Session/Auth + Mobile Menu */}
        <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
          {compareAction && (
            <button
              type="button"
              onClick={compareAction.onClick}
              className={`relative flex items-center gap-1.5 px-2 sm:px-3 py-1.5 rounded-full border text-xs font-semibold transition-all cursor-pointer ${
                compareAction.count > 0
                  ? "bg-[#6b4c14]/35 border-[#b08026]/45 text-[#edd393] hover:bg-[#6b4c14]/50"
                  : "bg-white/[0.04] border-white/10 text-slate-200 hover:bg-white/10 hover:text-white"
              }`}
              title="Compare Hostels"
            >
              <svg
                className="w-4 h-4 shrink-0"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <line x1="18" y1="20" x2="18" y2="10" />
                <line x1="12" y1="20" x2="12" y2="4" />
                <line x1="6" y1="20" x2="6" y2="14" />
              </svg>
              <span className="hidden lg:inline">Compare</span>
              <span
                className={`px-1.5 py-[1px] rounded-full font-label-mono text-[11px] tabular-nums ${
                  compareAction.count > 0
                    ? "bg-amber-400 text-slate-950 font-bold"
                    : "bg-white/15 text-white font-semibold"
                }`}
              >
                {compareAction.count}
              </span>
            </button>
          )}

          {authUser ? (
            <div ref={userMenuRef} className="relative hidden lg:block">
              <button
                type="button"
                onClick={() => setUserMenuOpen((prev) => !prev)}
                aria-haspopup="menu"
                aria-expanded={userMenuOpen}
                className={`flex items-center gap-2 rounded-full border px-2.5 py-1.5 text-xs font-semibold text-white transition-all cursor-pointer ${
                  userMenuOpen
                    ? "bg-white/15 border-white/25"
                    : "bg-white/[0.06] border-white/12 hover:bg-white/10"
                }`}
              >
                <span className="h-2 w-2 rounded-full bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.9)] shrink-0" />
                <span>{ROLE_PORTAL[authUser.role].label}</span>
                <AppIcon
                  name="expand_more"
                  className={`text-[15px] text-slate-300 transition-transform duration-200 ${
                    userMenuOpen ? "rotate-180" : ""
                  }`}
                />
              </button>

              {userMenuOpen && (
                <div
                  role="menu"
                  aria-label="Account menu"
                  className="absolute right-0 mt-2 w-60 rounded-xl bg-slate-950/95 backdrop-blur-xl border border-white/15 shadow-[0_20px_50px_rgba(2,6,23,0.72)] p-1.5 text-white dropdown-menu-enter z-50"
                >
                  <div className="px-3 py-2.5 border-b border-white/10 mb-1">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs font-bold text-white truncate">
                        {authUser.fullName || ROLE_PORTAL[authUser.role].portalTitle}
                      </p>
                      <span className="px-1.5 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-400/25 font-mono text-[9px] font-bold uppercase shrink-0">
                        {ROLE_PORTAL[authUser.role].label}
                      </span>
                    </div>
                    <p className="font-mono text-[11px] text-slate-400 mt-0.5 truncate">
                      {authUser.phone}
                    </p>
                  </div>

                  <Link
                    role="menuitem"
                    href={ROLE_PORTAL[authUser.role].href}
                    onClick={() => setUserMenuOpen(false)}
                    className="flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-semibold text-slate-100 hover:bg-white/10 transition-colors"
                  >
                    <AppIcon
                      name={ROLE_PORTAL[authUser.role].icon}
                      className="text-[16px] text-emerald-400"
                    />
                    <span>Open {ROLE_PORTAL[authUser.role].portalTitle}</span>
                  </Link>

                  {authUser.role !== "STUDENT" && (
                    <Link
                      role="menuitem"
                      href="/bookings"
                      onClick={() => setUserMenuOpen(false)}
                      className="flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium text-slate-200 hover:bg-white/10 transition-colors"
                    >
                      <AppIcon name="key" className="text-[16px] text-amber-300" />
                      <span>My Bookings &amp; Passes</span>
                    </Link>
                  )}

                  <div className="my-1 border-t border-white/10" />

                  <button
                    role="menuitem"
                    type="button"
                    onClick={handleLogout}
                    className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-semibold text-rose-300 hover:bg-rose-500/15 hover:text-rose-200 transition-colors cursor-pointer text-left"
                  >
                    <AppIcon name="logout" className="text-[16px]" />
                    <span>Sign out</span>
                  </button>
                </div>
              )}
            </div>
          ) : (
            <Link
              href="/login"
              className="hidden lg:flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-emerald-600 hover:bg-emerald-500 border border-emerald-400/30 text-white font-label-md text-xs font-bold transition-all shadow-[0_2px_12px_rgba(16,185,129,0.25)]"
            >
              <AppIcon name="key" className="text-[15px]" />
              <span>Sign In</span>
            </Link>
          )}

          {/* Mobile Hamburger Toggle */}
          <button
            type="button"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            className="lg:hidden p-1.5 sm:p-2 rounded-full bg-white/[0.06] border border-white/10 hover:bg-white/12 text-white transition cursor-pointer"
            aria-label={mobileMenuOpen ? "Close navigation menu" : "Open navigation menu"}
            aria-expanded={mobileMenuOpen}
            aria-controls="public-mobile-navigation"
          >
            <AppIcon name={mobileMenuOpen ? "close" : "menu"} className="text-xl" />
          </button>
        </div>
      </div>

      {/* Mobile Slide-Down Pill Menu */}
      {mobileMenuOpen && (
        <div
          id="public-mobile-navigation"
          role="region"
          aria-label="Mobile navigation"
          className="lg:hidden bg-slate-950/98 border-t border-white/10 px-4 py-4 space-y-3 shadow-2xl text-white"
        >
          <div className="grid grid-cols-2 gap-2">
            {NAV_ITEMS.map((item) => {
              const isActive = activeTab === item.id;
              const isAgentItem = item.id === "agent";
              const cardClasses = `relative flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl border text-xs font-semibold transition-all cursor-pointer ${
                isActive
                  ? isAgentItem
                    ? "bg-emerald-900/45 border-emerald-600/45 text-white"
                    : "bg-[#6b4c14]/35 border-[#b08026]/45 text-white"
                  : "bg-white/[0.04] border-white/10 text-slate-300 hover:bg-white/[0.08] hover:text-white"
              }`;

              const inner = (
                <>
                  <span className="flex items-center gap-2 min-w-0">
                    <AppIcon
                      name={item.icon}
                      className={`text-[17px] shrink-0 ${
                        isActive
                          ? isAgentItem
                            ? "text-emerald-400"
                            : "text-[#d4a23a]"
                          : "text-slate-400"
                      }`}
                    />
                    <span className="truncate">{item.label}</span>
                  </span>
                  {isActive && (
                    <span
                      className={`h-2 w-2 rounded-full shrink-0 ${
                        isAgentItem ? "bg-emerald-400" : "bg-[#c89632]"
                      }`}
                    />
                  )}
                </>
              );

              if (item.section && onSelectSection) {
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      onSelectSection(item.section!);
                      setMobileMenuOpen(false);
                    }}
                    className={cardClasses}
                  >
                    {inner}
                  </button>
                );
              }

              return (
                <Link
                  key={item.id}
                  href={item.href}
                  onClick={() => setMobileMenuOpen(false)}
                  className={cardClasses}
                >
                  {inner}
                </Link>
              );
            })}
          </div>

          {campusFilter && (
            <div className="flex items-center justify-between gap-3 px-3 py-2 rounded-xl bg-white/[0.04] border border-white/10">
              <span className="flex items-center gap-1.5 text-[11px] font-label-mono uppercase text-slate-400 shrink-0">
                <AppIcon name="location_on" className="text-[14px] text-amber-400" />
                Area
              </span>
              <CustomSelect
                ariaLabel="Mobile Campus Area"
                variant="inline-dark"
                align="right"
                menuMinWidth={260}
                value={campusFilter.value}
                onChange={campusFilter.onChange}
                options={CAMPUS_AREA_OPTIONS}
                className="min-w-0 flex-1 flex justify-end"
                buttonClassName="justify-end max-w-full"
              />
            </div>
          )}

          <div className="pt-2 border-t border-white/10 flex items-center justify-between">
            {authUser ? (
              <>
                <Link
                  href={ROLE_PORTAL[authUser.role].href}
                  onClick={() => setMobileMenuOpen(false)}
                  className="text-xs font-semibold text-emerald-300 flex items-center gap-1.5"
                >
                  <span className="h-2 w-2 rounded-full bg-emerald-400" />
                  <span>Signed in: {ROLE_PORTAL[authUser.role].label}</span>
                </Link>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="text-xs font-semibold text-slate-300 hover:text-white cursor-pointer"
                >
                  Sign Out
                </button>
              </>
            ) : (
              <Link
                href="/login"
                onClick={() => setMobileMenuOpen(false)}
                className="text-xs font-bold text-amber-300 flex items-center gap-1"
              >
                <AppIcon name="login" className="text-[15px]" />
                <span>Sign In / Switch Role</span>
              </Link>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
