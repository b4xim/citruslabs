import {
  ColorFamily,
  DeviceType,
  Orientation,
  Prisma,
  WallpaperTier,
} from "@prisma/client";
import { prisma } from "@/lib/db";
import { getStorageDriver } from "@/lib/storage";
export { COLOR_FAMILY_META, DEVICE_LABELS } from "@/lib/constants";

export interface PublicGalleryFilters {
  category?: string;
  colorFamily?: ColorFamily;
  tier?: WallpaperTier;
  orientation?: Orientation;
  deviceType?: DeviceType;
  mobileOnly?: boolean;
  q?: string;
  sort?: "newest" | "oldest" | "title";
}

export interface PublicWallpaperSummary {
  id: string;
  title: string;
  slug: string;
  description: string | null;
  orientation: Orientation;
  mobileOnly: boolean;
  dominantHex: string;
  colorFamily: ColorFamily;
  tierRequired: WallpaperTier;
  previewUrl: string | null;
  thumbnailUrl: string | null;
  mobilePreviewUrl: string | null;
  mobileThumbnailUrl: string | null;
  category: {
    id: string;
    name: string;
    slug: string;
  };
  categories: {
    id: string;
    name: string;
    slug: string;
  }[];
  tags: { id: string; name: string; slug: string }[];
  variants: {
    id: string;
    deviceType: DeviceType;
    width: number;
    height: number;
    format: string;
    sizeBytes: number;
  }[];
  createdAt: Date;
}

export async function getPublicWallpapers(
  filters: PublicGalleryFilters = {}
): Promise<PublicWallpaperSummary[]> {
  const storage = getStorageDriver();

  const where: Prisma.WallpaperWhereInput = {
    published: true,
    ...(filters.category
      ? {
          OR: [
            { category: { slug: filters.category } },
            {
              categories: {
                some: { category: { slug: filters.category } },
              },
            },
          ],
        }
      : {}),
    ...(filters.colorFamily ? { colorFamily: filters.colorFamily } : {}),
    ...(filters.tier ? { tierRequired: filters.tier } : {}),
    ...(filters.orientation ? { orientation: filters.orientation } : {}),
    ...(filters.mobileOnly === true
      ? {
          AND: [
            {
              OR: [
                { mobileOnly: true },
                { mobilePreviewKey: { not: null } },
              ],
            },
          ],
        }
      : filters.mobileOnly === false
        ? { mobileOnly: false }
        : {}),
    ...(filters.deviceType
      ? { files: { some: { deviceType: filters.deviceType } } }
      : {}),
    ...(filters.q
      ? {
          OR: [
            { title: { contains: filters.q, mode: "insensitive" } },
            { description: { contains: filters.q, mode: "insensitive" } },
            {
              tags: {
                some: {
                  tag: {
                    name: { contains: filters.q, mode: "insensitive" },
                  },
                },
              },
            },
          ],
        }
      : {}),
  };

  let orderBy: Prisma.WallpaperOrderByWithRelationInput = { createdAt: "desc" };
  if (filters.sort === "oldest") orderBy = { createdAt: "asc" };
  if (filters.sort === "title") orderBy = { title: "asc" };

  const records = await prisma.wallpaper.findMany({
    where,
    orderBy,
    include: {
      category: {
        select: { id: true, name: true, slug: true },
      },
      categories: {
        include: {
          category: { select: { id: true, name: true, slug: true } },
        },
        orderBy: { category: { sortOrder: "asc" } },
      },
      tags: {
        include: {
          tag: { select: { id: true, name: true, slug: true } },
        },
      },
      files: {
        select: {
          id: true,
          deviceType: true,
          width: true,
          height: true,
          format: true,
          sizeBytes: true,
        },
        orderBy: { width: "desc" },
      },
    },
  });

  return records.map((wp) => mapWallpaperSummary(wp, storage));
}

function mapWallpaperSummary(
  wp: {
    id: string;
    title: string;
    slug: string;
    description: string | null;
    orientation: Orientation;
    mobileOnly: boolean;
    dominantHex: string;
    colorFamily: ColorFamily;
    tierRequired: WallpaperTier;
    previewKey: string | null;
    thumbnailKey: string | null;
    mobilePreviewKey: string | null;
    mobileThumbnailKey: string | null;
    category: { id: string; name: string; slug: string };
    categories?: { category: { id: string; name: string; slug: string } }[];
    tags: { tag: { id: string; name: string; slug: string } }[];
    files: {
      id: string;
      deviceType: DeviceType;
      width: number;
      height: number;
      format: string;
      sizeBytes: number;
    }[];
    createdAt: Date;
  },
  storage: ReturnType<typeof getStorageDriver>
): PublicWallpaperSummary {
  const seenCategoryIds = new Set<string>([wp.category.id]);
  const allCategories = [wp.category];
  for (const link of wp.categories ?? []) {
    if (!seenCategoryIds.has(link.category.id)) {
      seenCategoryIds.add(link.category.id);
      allCategories.push(link.category);
    }
  }

  return {
    id: wp.id,
    title: wp.title,
    slug: wp.slug,
    description: wp.description,
    orientation: wp.orientation,
    mobileOnly: wp.mobileOnly,
    dominantHex: wp.dominantHex,
    colorFamily: wp.colorFamily,
    tierRequired: wp.tierRequired,
    previewUrl: wp.previewKey ? storage.getPublicUrl(wp.previewKey) : null,
    thumbnailUrl: wp.thumbnailKey ? storage.getPublicUrl(wp.thumbnailKey) : null,
    mobilePreviewUrl: wp.mobilePreviewKey
      ? storage.getPublicUrl(wp.mobilePreviewKey)
      : null,
    mobileThumbnailUrl: wp.mobileThumbnailKey
      ? storage.getPublicUrl(wp.mobileThumbnailKey)
      : null,
    category: wp.category,
    categories: allCategories,
    tags: wp.tags.map((wt) => wt.tag),
    variants: wp.files,
    createdAt: wp.createdAt,
  };
}

export async function getPublicWallpaperBySlug(
  slug: string
): Promise<PublicWallpaperSummary | null> {
  const storage = getStorageDriver();

  const wp = await prisma.wallpaper.findFirst({
    where: { slug, published: true },
    include: {
      category: { select: { id: true, name: true, slug: true } },
      categories: {
        include: {
          category: { select: { id: true, name: true, slug: true } },
        },
        orderBy: { category: { sortOrder: "asc" } },
      },
      tags: {
        include: {
          tag: { select: { id: true, name: true, slug: true } },
        },
      },
      files: {
        select: {
          id: true,
          deviceType: true,
          width: true,
          height: true,
          format: true,
          sizeBytes: true,
        },
        orderBy: { width: "desc" },
      },
    },
  });

  if (!wp) return null;

  return mapWallpaperSummary(wp, storage);
}

export async function getPublicCategories() {
  const rows = await prisma.category.findMany({
    orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
    include: {
      wallpapers: {
        where: { published: true },
        select: { id: true },
      },
      wallpaperCategories: {
        where: { wallpaper: { published: true } },
        select: { wallpaperId: true },
      },
    },
  });

  return rows.map(({ wallpapers, wallpaperCategories, ...cat }) => {
    const distinctIds = new Set<string>([
      ...wallpapers.map((w) => w.id),
      ...wallpaperCategories.map((wc) => wc.wallpaperId),
    ]);
    return {
      ...cat,
      _count: { wallpapers: distinctIds.size },
    };
  });
}
