import { AdminRole } from "@prisma/client";
import { AdminSettingsClient } from "@/components/admin/AdminSettingsClient";
import { AdminShell } from "@/components/admin/AdminShell";
import { requireVerifiedAdminPage } from "@/lib/admin/auth";
import { getAdminApiBasePath, getAdminUiBasePath } from "@/lib/admin/gate";
import { prisma } from "@/lib/db";
import { getSiteMaintenanceState } from "@/lib/settings";

export const dynamic = "force-dynamic";

export default async function AdminSettingsPage() {
  const admin = await requireVerifiedAdminPage();
  const uiBase = getAdminUiBasePath();
  const apiBase = getAdminApiBasePath();
  const isSuperAdmin = admin.role === AdminRole.SUPERADMIN;

  const [maintenance, adminUsers] = isSuperAdmin
    ? await Promise.all([
        getSiteMaintenanceState(),
        prisma.adminUser.findMany({
          orderBy: [{ role: "asc" }, { createdAt: "asc" }],
          select: {
            id: true,
            email: true,
            username: true,
            role: true,
            isActive: true,
            totpEnabled: true,
            lastLoginAt: true,
            createdAt: true,
          },
        }),
      ])
    : [null, null];

  return (
    <AdminShell
      adminEmail={admin.email}
      uiBasePath={uiBase}
      apiBasePath={apiBase}
      activeTab="settings"
      title="Admin Settings"
      subtitle="Update your password and, for Superadmins, manage Maintenance Mode and Administrator accounts."
    >
      <AdminSettingsClient
        apiBasePath={apiBase}
        currentAdmin={{
          id: admin.adminUserId,
          email: admin.email,
          username: admin.username,
          role: admin.role,
        }}
        initialMaintenance={
          maintenance
            ? {
                maintenanceMode: maintenance.maintenanceMode,
                maintenanceMessage: maintenance.maintenanceMessage,
                updatedBy: maintenance.updatedBy,
              }
            : null
        }
        adminUsers={
          adminUsers
            ? adminUsers.map((u) => ({
                id: u.id,
                email: u.email,
                username: u.username,
                role: u.role,
                isActive: u.isActive,
                totpEnabled: u.totpEnabled,
                lastLoginAt: u.lastLoginAt?.toISOString() ?? null,
                createdAt: u.createdAt.toISOString(),
              }))
            : null
        }
      />
    </AdminShell>
  );
}
