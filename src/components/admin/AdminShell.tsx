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
    <div className="min-h-screen bg-[#0B0B0B] text-white lg:flex">
      <AdminSidebarNav
        adminEmail={adminEmail}
        uiBasePath={uiBasePath}
        apiBasePath={apiBasePath}
        activeTab={activeTab}
      />

      <main className="min-w-0 flex-1">
        <div className="mx-auto w-full max-w-7xl space-y-8 px-5 py-8 sm:px-6 lg:max-w-[1440px] lg:px-10 2xl:max-w-[1640px]">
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
    </div>
  );
}
