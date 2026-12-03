"use client";

import { useState } from "react";
import Link from "next/link";
import {
  Activity,
  BadgeDollarSign,
  Download,
  Images,
  LayoutDashboard,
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

  const navItems: Array<{
    key: AdminTabKey;
    label: string;
    href: string;
  }> = [
    { key: "overview", label: "Overview", href: uiBasePath },
    { key: "sales", label: "Sales", href: `${uiBasePath}/sales` },
    { key: "funnel", label: "Funnel", href: `${uiBasePath}/funnel` },
    { key: "downloads", label: "Downloads", href: `${uiBasePath}/downloads` },
    { key: "library", label: "Library", href: `${uiBasePath}/library` },
    { key: "users", label: "Users", href: `${uiBasePath}/users` },
    { key: "health", label: "System Health", href: `${uiBasePath}/health` },
    { key: "settings", label: "Settings", href: `${uiBasePath}/settings` },
  ];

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
      {/* Mobile / tablet top header */}
      <header className="sticky top-0 z-30 flex items-center justify-between border-b border-white/10 bg-[#111111]/95 px-5 py-3.5 backdrop-blur-md lg:hidden">
        <div className="flex items-center gap-3">
          <Link href={uiBasePath} className="inline-flex items-center gap-2">
            <img
              src="/brand/logo-mark.png"
              alt="CitrusLabs mark"
              className="h-6 w-auto"
            />
            <img
              src="/brand/logo-wordmark.png"
              alt="CitrusLabs"
              className="h-5 w-auto"
            />
          </Link>
          <span className="rounded-full border border-[#FF5416]/35 bg-[#FF5416]/10 px-2.5 py-0.5 text-[10px] font-medium text-[#FF885C]">
            Admin
          </span>
        </div>

        <button
          type="button"
          onClick={() => setMobileOpen((prev) => !prev)}
          aria-label={mobileOpen ? "Close menu" : "Open menu"}
          className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-white/15 bg-[#181818] text-neutral-200 hover:border-white/30"
        >
          {mobileOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
        </button>
      </header>

      {/* Mobile collapsible drawer */}
      {mobileOpen && (
        <div className="border-b border-white/10 bg-[#111111] px-5 py-4 lg:hidden">
          {navLinks}
          <div className="mt-4 flex items-center justify-between gap-3 border-t border-white/10 pt-4">
            <span className="truncate text-xs text-neutral-400">
              {adminEmail}
            </span>
            <AdminLogoutButton apiBasePath={apiBasePath} uiBasePath={uiBasePath} />
          </div>
        </div>
      )}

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
