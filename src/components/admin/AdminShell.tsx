import { AdminSidebarNav, AdminTabKey } from "./AdminSidebarNav";

interface AdminShellProps {
  adminEmail: string;
  uiBasePath: string;
  apiBasePath: string;
  activeTab: AdminTabKey;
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
  return (
    <div className="admin-pwa-root min-h-[100dvh] overflow-x-clip bg-[#0B0B0B] text-white lg:flex">
      <AdminSidebarNav
        adminEmail={adminEmail}
        uiBasePath={uiBasePath}
        apiBasePath={apiBasePath}
        activeTab={activeTab}
      />

      <main className="min-w-0 flex-1">
        <div className="mx-auto w-full max-w-7xl space-y-6 px-4 pb-[calc(6rem+env(safe-area-inset-bottom))] pt-5 sm:space-y-8 sm:px-6 sm:pt-7 lg:max-w-none lg:px-10 lg:pb-10 lg:pt-8 xl:px-12">
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-white/[0.06] pb-4 sm:pb-5">
            <div className="min-w-0">
              <h1 className="break-words text-2xl font-semibold tracking-[-0.03em] text-white sm:text-3xl">
                {title}
              </h1>
              {subtitle && (
                <p className="mt-1 text-xs leading-relaxed text-neutral-400">
                  {subtitle}
                </p>
              )}
            </div>
            <img
              src="/brand/logo-white.png"
              alt="CitrusLabs"
              className="hidden h-5 w-auto opacity-30 lg:block"
            />
          </div>
          {children}
        </div>
      </main>
    </div>
  );
}
