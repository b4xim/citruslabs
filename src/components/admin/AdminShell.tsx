import Link from "next/link";
import { AdminLogoutButton } from "./AdminLogoutButton";

interface AdminShellProps {
  adminEmail: string;
  uiBasePath: string;
  apiBasePath: string;
  activeTab:
    | "overview"
    | "sales"
    | "downloads"
    | "funnel"
    | "library"
    | "users"
    | "health";
  title: string;
  subtitle?: string;
  children: React.ReactNode;
}

export function AdminShell({
  adminEmail,
  uiBasePath,
  apiBasePath,
  activeTab,
  title,
  subtitle,
  children,
}: AdminShellProps) {
  const navItems: Array<{
    key: AdminShellProps["activeTab"];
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
  ];

  return (
    <main className="min-h-screen bg-[#0B0B0B] text-white">
      <header className="border-b border-white/10 bg-[#111111]">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-5 py-4 sm:px-6 lg:max-w-[1440px] lg:px-10 2xl:max-w-[1640px]">
          <div className="flex items-center gap-4">
            <Link href={uiBasePath} className="inline-flex items-center gap-2">
              <img
                src="/brand/logo-lockup.png"
                alt="CitrusLabs"
                className="h-6 w-auto"
              />
            </Link>
            <span className="rounded-full border border-[#FF5416]/35 bg-[#FF5416]/10 px-2.5 py-0.5 text-[11px] font-medium text-[#FF885C]">
              Private Admin
            </span>
          </div>

          <div className="flex items-center gap-3">
            <span className="hidden text-xs text-neutral-400 sm:inline">
              {adminEmail}
            </span>
            <AdminLogoutButton apiBasePath={apiBasePath} uiBasePath={uiBasePath} />
          </div>
        </div>

        <nav className="mx-auto flex max-w-7xl gap-2 overflow-x-auto px-5 pb-3 sm:px-6 lg:max-w-[1440px] lg:px-10 2xl:max-w-[1640px]">
          {navItems.map((item) => {
            const active = activeTab === item.key;
            return (
              <Link
                key={item.key}
                href={item.href}
                className={`whitespace-nowrap rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors ${
                  active
                    ? "bg-[#FF5416] text-white"
                    : "border border-white/10 bg-[#181818] text-neutral-300 hover:border-white/25 hover:text-white"
                }`}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>
      </header>

      <div className="mx-auto max-w-7xl space-y-8 px-5 py-8 sm:px-6 lg:max-w-[1440px] lg:px-10 2xl:max-w-[1640px]">
        <div>
          <h1 className="text-3xl font-semibold tracking-[-0.03em] text-white">
            {title}
          </h1>
          {subtitle && (
            <p className="mt-1 text-xs text-neutral-400">{subtitle}</p>
          )}
        </div>
        {children}
      </div>
    </main>
  );
}
