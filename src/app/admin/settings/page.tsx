import { AdminRole } from "@prisma/client";
import { AdminSettingsClient } from "@/components/admin/AdminSettingsClient";
import { AdminShell } from "@/components/admin/AdminShell";
import { requireVerifiedAdminPage } from "@/lib/admin/auth";
import { getAdminApiBasePath, getAdminUiBasePath } from "@/lib/admin/gate";
import { prisma } from "@/lib/db";
import { getPublicCategories, getPublicWallpapers } from "@/lib/catalog";
import { getActiveTierPricesTable } from "@/lib/payments/pricing";
import {
  DEFAULT_HERO_IMAGE_URL,
  getHomepageMediaSettings,
  getOfferSettings,
  getSiteMaintenanceState,
} from "@/lib/settings";

export const dynamic = "force-dynamic";

export default async function AdminSettingsPage() {
  const admin = await requireVerifiedAdminPage();
  const uiBase = getAdminUiBasePath();
  const apiBase = getAdminApiBasePath();
  const isSuperAdmin = admin.role === AdminRole.SUPERADMIN;

  const [
    homepageSettings,
    offerSettings,
    actualPrices,
    publishedWallpapers,
    categories,
    superAdminData,
  ] = await Promise.all([
    getHomepageMediaSettings(),
    getOfferSettings(),
    getActiveTierPricesTable(),
    getPublicWallpapers({ sort: "newest" }),
    getPublicCategories(),
    isSuperAdmin
      ? Promise.all([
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
      : Promise.resolve<[null, null]>([null, null]),
  ]);

  const [maintenance, adminUsers] = superAdminData;

  return (
    <AdminShell
      adminEmail={admin.email}
      uiBasePath={uiBase}
      apiBasePath={apiBase}
      activeTab="settings"
      title="Admin Settings"
      subtitle="Manage homepage visuals, update your password, and (for Superadmins) configure Maintenance Mode and Administrator accounts."
    >
      <AdminSettingsClient
        apiBasePath={apiBase}
        offerSettings={offerSettings}
        actualPrices={actualPrices}
        homepageSettings={{
          heroImageUrl: homepageSettings.heroImageUrl,
          defaultHeroUrl: DEFAULT_HERO_IMAGE_URL,
          showcaseWallpaperIds: homepageSettings.showcaseWallpaperIds,
          homepageCategorySlugs: homepageSettings.homepageCategorySlugs,
        }}
        categories={categories.map((c) => ({
          id: c.id,
          name: c.name,
          slug: c.slug,
          publishedCount: c._count.wallpapers,
        }))}
        publishedWallpapers={publishedWallpapers.map((wp) => ({
          id: wp.id,
          title: wp.title,
          slug: wp.slug,
          categoryName: wp.category.name,
          tierRequired: wp.tierRequired,
          thumbnailUrl: wp.thumbnailUrl ?? wp.previewUrl ?? null,
        }))}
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
