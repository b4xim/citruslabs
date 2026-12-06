import type { MetadataRoute } from "next";
import { prisma } from "@/lib/db";

export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const baseUrl = (process.env.APP_URL ?? "http://localhost:3000").replace(
    /\/+$/,
    ""
  );

  const staticRoutes = [
    "",
    "/gallery",
    "/mobile",
    "/checkout",
    "/terms",
    "/privacy",
    "/refund-policy",
    "/shipping-policy",
    "/licence",
    "/contact",
  ].map((path) => ({
    url: `${baseUrl}${path}`,
    lastModified: new Date(),
  }));

  try {
    const [categories, wallpapers] = await Promise.all([
      prisma.category.findMany({ select: { slug: true, createdAt: true } }),
      prisma.wallpaper.findMany({
        where: { published: true },
        select: { slug: true, updatedAt: true },
      }),
    ]);

    const categoryRoutes = categories.map((cat) => ({
      url: `${baseUrl}/gallery/category/${cat.slug}`,
      lastModified: cat.createdAt,
    }));

    const wallpaperRoutes = wallpapers.map((wp) => ({
      url: `${baseUrl}/gallery/${wp.slug}`,
      lastModified: wp.updatedAt,
    }));

    return [...staticRoutes, ...categoryRoutes, ...wallpaperRoutes];
  } catch {
    return staticRoutes;
  }
}
