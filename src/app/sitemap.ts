import type { MetadataRoute } from "next";
import { prisma } from "@/lib/db";
import { getSiteUrl, toAbsoluteUrl } from "@/lib/seo";
import { getStorageDriver } from "@/lib/storage";

export const dynamic = "force-dynamic";

const STATIC_ROUTE_CONFIG: Array<{
  path: string;
  changeFrequency: MetadataRoute.Sitemap[number]["changeFrequency"];
  priority: number;
}> = [
  { path: "", changeFrequency: "daily", priority: 1.0 },
  { path: "/gallery", changeFrequency: "daily", priority: 0.9 },
  { path: "/mobile", changeFrequency: "daily", priority: 0.9 },
  { path: "/checkout", changeFrequency: "weekly", priority: 0.7 },
  { path: "/licence", changeFrequency: "monthly", priority: 0.4 },
  { path: "/terms", changeFrequency: "monthly", priority: 0.3 },
  { path: "/privacy", changeFrequency: "monthly", priority: 0.3 },
  { path: "/refund-policy", changeFrequency: "monthly", priority: 0.3 },
  { path: "/shipping-policy", changeFrequency: "monthly", priority: 0.3 },
  { path: "/contact", changeFrequency: "monthly", priority: 0.4 },
];

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const baseUrl = getSiteUrl();
  const now = new Date();

  const staticRoutes: MetadataRoute.Sitemap = STATIC_ROUTE_CONFIG.map((item) => ({
    url: `${baseUrl}${item.path}`,
    lastModified: now,
    changeFrequency: item.changeFrequency,
    priority: item.priority,
  }));

  try {
    const storage = getStorageDriver();
    const [categories, wallpapers] = await Promise.all([
      prisma.category.findMany({
        where: {
          OR: [
            { wallpapers: { some: { published: true } } },
            { wallpaperCategories: { some: { wallpaper: { published: true } } } },
          ],
        },
        select: { slug: true, createdAt: true },
      }),
      prisma.wallpaper.findMany({
        where: { published: true },
        select: {
          slug: true,
          updatedAt: true,
          previewKey: true,
          mobilePreviewKey: true,
        },
        orderBy: { updatedAt: "desc" },
      }),
    ]);

    const categoryRoutes: MetadataRoute.Sitemap = categories.map((cat) => ({
      url: `${baseUrl}/gallery/category/${cat.slug}`,
      lastModified: cat.createdAt,
      changeFrequency: "weekly",
      priority: 0.8,
    }));

    const wallpaperRoutes: MetadataRoute.Sitemap = wallpapers.map((wp) => {
      const imagePaths = [wp.previewKey, wp.mobilePreviewKey]
        .filter((k): k is string => Boolean(k))
        .map((key) => toAbsoluteUrl(storage.getPublicUrl(key)));

      return {
        url: `${baseUrl}/gallery/${wp.slug}`,
        lastModified: wp.updatedAt,
        changeFrequency: "monthly",
        priority: 0.85,
        ...(imagePaths.length > 0 ? { images: imagePaths } : {}),
      };
    });

    return [...staticRoutes, ...categoryRoutes, ...wallpaperRoutes];
  } catch {
    return staticRoutes;
  }
}
