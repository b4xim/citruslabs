"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  Activity,
  BadgeDollarSign,
  Download,
  Images,
  LayoutDashboard,
  LayoutGrid,
  Menu,
  Settings,
  TrendingUp,
  Users,
  X,
} from "lucide-react";
import { AdminLogoutButton } from "./AdminLogoutButton";

export type AdminTabKey =
  | "overview"
  | "sales"
  | "downloads"
  | "funnel"
  | "library"
  | "users"
  | "health"
  | "settings";

interface AdminSidebarNavProps {
  adminEmail: string;
  uiBasePath: string;
  apiBasePath: string;
  activeTab: AdminTabKey;
}

const ICONS: Record<AdminTabKey, typeof LayoutDashboard> = {
  overview: LayoutDashboard,
  sales: BadgeDollarSign,
  funnel: TrendingUp,
  downloads: Download,
  library: Images,
  users: Users,
  health: Activity,
  settings: Settings,
};

export function AdminSidebarNav({
  adminEmail,
  uiBasePath,
  apiBasePath,
  activeTab,
}: AdminSidebarNavProps) {
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    setMobileOpen(false);
  }, [activeTab]);

  const navItems: Array<{
    key: AdminTabKey;
    label: string;
    shortLabel: string;
    href: string;
  }> = [
    { key: "overview", label: "Overview", shortLabel: "Overview", href: uiBasePath },
    { key: "library", label: "Library", shortLabel: "Library", href: `${uiBasePath}/library` },
    { key: "sales", label: "Sales", shortLabel: "Sales", href: `${uiBasePath}/sales` },
    { key: "users", label: "Users", shortLabel: "Users", href: `${uiBasePath}/users` },
    { key: "funnel", label: "Funnel", shortLabel: "Funnel", href: `${uiBasePath}/funnel` },
    { key: "downloads", label: "Downloads", shortLabel: "Downloads", href: `${uiBasePath}/downloads` },
    { key: "health", label: "System Health", shortLabel: "Health", href: `${uiBasePath}/health` },
    { key: "settings", label: "Settings", shortLabel: "Settings", href: `${uiBasePath}/settings` },
  ];

  const primaryBottomTabs: AdminTabKey[] = ["overview", "library", "sales", "users"];
  const isMoreActive = !primaryBottomTabs.includes(activeTab);

  const navLinks = (
    <nav className="space-y-1">
      {navItems.map((item) => {
        const active = activeTab === item.key;
        const Icon = ICONS[item.key];
        return (
          <Link
            key={item.key}
            href={item.href}
            onClick={() => setMobileOpen(false)}
            className={`flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-xs font-medium transition-colors ${
              active
                ? "bg-[#FF5416] text-white shadow-sm"
                : "text-neutral-300 hover:bg-white/[0.06] hover:text-white"
            }`}
          >
            <Icon className="h-4 w-4 shrink-0" />
            <span>{item.label}</span>
          </Link>
        );
      })}
    </nav>
  );

  return (
    <>
      {/* Mobile / tablet sticky app bar with iOS notch safe-area padding */}
      <header className="sticky top-0 z-30 flex items-center justify-between border-b border-white/10 bg-[#111111]/95 px-4 pb-3 pt-[max(0.75rem,env(safe-area-inset-top))] backdrop-blur-xl lg:hidden">
        <div className="flex min-w-0 items-center gap-2.5">
          <Link
            href={uiBasePath}
            className="inline-flex shrink-0 items-center gap-2"
          >
            <img
              src="/brand/logo-mark.png"
              alt="CitrusLabs mark"
              className="h-6 w-auto"
            />
            <img
              src="/brand/logo-wordmark.png"
              alt="CitrusLabs"
              className="h-4.5 w-auto sm:h-5"
            />
          </Link>
          <span className="shrink-0 rounded-full border border-[#FF5416]/35 bg-[#FF5416]/10 px-2 py-0.5 text-[10px] font-medium text-[#FF885C]">
            Admin
          </span>
        </div>

        <button
          type="button"
          onClick={() => setMobileOpen((prev) => !prev)}
          aria-label={mobileOpen ? "Close menu" : "Open menu"}
          className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/15 bg-[#181818] text-neutral-200 active:scale-95 hover:border-white/30"
        >
          {mobileOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
        </button>
      </header>

      {/* Mobile app bottom sheet menu */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <button
            type="button"
            aria-label="Close navigation drawer"
            onClick={() => setMobileOpen(false)}
            className="absolute inset-0 bg-black/70 backdrop-blur-sm"
          />
          <div className="absolute inset-x-0 bottom-0 max-h-[82dvh] overflow-y-auto overscroll-contain rounded-t-3xl border-t border-white/15 bg-[#141414] px-5 pt-3 pb-[max(1.25rem,env(safe-area-inset-bottom))] shadow-2xl">
            <div className="mx-auto mb-4 h-1 w-10 rounded-full bg-white/20" />
            <div className="mb-3 flex items-center justify-between">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-neutral-400">
                Admin Navigation
              </p>
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-white/10 text-neutral-400 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              {navItems.map((item) => {
                const active = activeTab === item.key;
                const Icon = ICONS[item.key];
                return (
                  <Link
                    key={item.key}
                    href={item.href}
                    onClick={() => setMobileOpen(false)}
                    className={`flex min-h-[48px] items-center gap-2.5 rounded-2xl border px-3.5 py-3 text-xs font-medium transition-colors active:scale-[0.98] ${
                      active
                        ? "border-[#FF5416] bg-[#FF5416] text-white"
                        : "border-white/10 bg-[#1B1B1B] text-neutral-200 hover:border-white/25"
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    <span className="truncate">{item.label}</span>
                  </Link>
                );
              })}
            </div>

            <div className="mt-4 flex items-center justify-between gap-3 border-t border-white/10 pt-4">
              <span className="truncate text-xs text-neutral-400">
                {adminEmail}
              </span>
              <AdminLogoutButton apiBasePath={apiBasePath} uiBasePath={uiBasePath} />
            </div>
          </div>
        </div>
      )}

      {/* Fixed iOS/PWA bottom tab bar on mobile & tablet */}
      <nav
        aria-label="Admin bottom navigation"
        className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 gap-1 border-t border-white/10 bg-[#111111]/95 px-2 pt-1.5 pb-[max(0.5rem,env(safe-area-inset-bottom))] backdrop-blur-xl lg:hidden"
      >
        {primaryBottomTabs.map((key) => {
          const item = navItems.find((n) => n.key === key)!;
          const Icon = ICONS[key];
          const active = activeTab === key && !mobileOpen;
          return (
            <Link
              key={key}
              href={item.href}
              className={`flex min-h-[46px] flex-col items-center justify-center gap-1 rounded-xl px-1 py-1 text-[10px] font-medium transition-transform active:scale-95 ${
                active
                  ? "text-[#FF7038]"
                  : "text-neutral-400 hover:text-neutral-200"
              }`}
            >
              <Icon className="h-4 w-4" />
              <span className="truncate">{item.shortLabel}</span>
            </Link>
          );
        })}

        <button
          type="button"
          onClick={() => setMobileOpen((prev) => !prev)}
          className={`flex min-h-[46px] flex-col items-center justify-center gap-1 rounded-xl px-1 py-1 text-[10px] font-medium transition-transform active:scale-95 ${
            mobileOpen || isMoreActive
              ? "text-[#FF7038]"
              : "text-neutral-400 hover:text-neutral-200"
          }`}
        >
          <LayoutGrid className="h-4 w-4" />
          <span>More</span>
        </button>
      </nav>

      {/* Desktop persistent left sidebar */}
      <aside className="hidden lg:sticky lg:top-0 lg:flex lg:h-screen lg:w-64 lg:shrink-0 lg:flex-col lg:justify-between lg:border-r lg:border-white/10 lg:bg-[#111111] lg:p-5">
        <div className="space-y-7">
          <div className="space-y-2.5 px-1">
            <Link
              href={uiBasePath}
              className="inline-flex items-center transition-opacity hover:opacity-90"
            >
              <img
                src="/brand/logo-lockup.png"
                alt="CitrusLabs"
                className="h-7 w-auto"
              />
            </Link>
            <div>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[#FF5416]/35 bg-[#FF5416]/10 px-2.5 py-0.5 text-[10px] font-medium text-[#FF885C]">
                Private Admin Console
              </span>
            </div>
          </div>

          <div>
            <p className="mb-2 px-3 text-[10px] font-semibold uppercase tracking-wider text-neutral-500">
              Dashboard
            </p>
            {navLinks}
          </div>
        </div>

        <div className="space-y-3 border-t border-white/10 pt-4">
          <div className="flex items-center gap-2 px-1">
            <img
              src="/brand/logo-mark.png"
              alt=""
              aria-hidden
              className="h-4 w-4 shrink-0 opacity-85"
            />
            <p
              title={adminEmail}
              className="truncate text-xs text-neutral-400"
            >
              {adminEmail}
            </p>
          </div>
          <AdminLogoutButton apiBasePath={apiBasePath} uiBasePath={uiBasePath} />
        </div>
      </aside>
    </>
  );
}
