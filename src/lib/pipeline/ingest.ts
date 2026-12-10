import crypto from "crypto";
import {
  Orientation,
  PrismaClient,
  WallpaperTier,
} from "@prisma/client";
import sharp from "sharp";
import { StorageDriver } from "../storage";
import { extractDominantColor } from "./color";
import { slugify } from "./csv";
import {
  generateDeviceVariant,
  getDeviceSpecsForTarget,
  inferSourceOrientation,
  MOBILE_DEVICE_TYPES,
  OutputFormat,
} from "./variants";
import {
  createWatermarkedPreview,
  createWatermarkedThumbnail,
} from "./watermark";

export interface IngestWallpaperInput {
  prisma: PrismaClient;
  storage: StorageDriver;
  sourceBuffer: Buffer;
  title: string;
  slug?: string;
  wallpaperId?: string;
  categoryName: string;
  additionalCategories?: string[];
  tags: string[];
  tierRequired: WallpaperTier;
  description?: string | null;
  orientation?: Orientation;
  format?: OutputFormat;
  published?: boolean;
  mobileOnly?: boolean;
  mobileBuffer?: Buffer | null;
  force?: boolean;
  dryRun?: boolean;
  /** If true, reject when slug already exists and existingId is not provided */
  failIfExists?: boolean;
}

export interface IngestWallpaperResult {
  status: "uploaded" | "unchanged" | "dry_run";
  wallpaperId?: string;
  slug: string;
  title: string;
  dominantHex?: string;
  colorFamily?: string;
  orientation: Orientation;
  variantCount: number;
}

async function resolveAndUpsertCategories(
  prisma: PrismaClient,
  primaryName: string,
  additionalNames: string[] = []
): Promise<{ primaryCategory: { id: string }; allCategoryIds: string[] }> {
  const primarySlug = slugify(primaryName);
  if (!primarySlug) {
    throw new Error("Category name is required.");
  }

  const primaryCategory = await prisma.category.upsert({
    where: { slug: primarySlug },
    update: { name: primaryName.trim() },
    create: { name: primaryName.trim(), slug: primarySlug },
  });

  const allCategoryIds: string[] = [primaryCategory.id];
  const seenSlugs = new Set<string>([primarySlug]);

  for (const extraName of additionalNames) {
    const trimmed = extraName.trim();
    const extraSlug = slugify(trimmed);
    if (!trimmed || !extraSlug || seenSlugs.has(extraSlug)) continue;
    seenSlugs.add(extraSlug);

    const extraCategory = await prisma.category.upsert({
      where: { slug: extraSlug },
      update: { name: trimmed },
      create: { name: trimmed, slug: extraSlug },
    });
    allCategoryIds.push(extraCategory.id);
  }

  return { primaryCategory, allCategoryIds };
}

async function syncWallpaperCategories(
  tx: {
    wallpaperCategory?: {
      deleteMany?: (args: { where: { wallpaperId: string } }) => Promise<unknown>;
      createMany?: (args: {
        data: Array<{ wallpaperId: string; categoryId: string }>;
        skipDuplicates?: boolean;
      }) => Promise<unknown>;
    };
  },
  wallpaperId: string,
  allCategoryIds: string[]
) {
  if (!tx.wallpaperCategory?.deleteMany || !tx.wallpaperCategory?.createMany) {
    return;
  }
  await tx.wallpaperCategory.deleteMany({ where: { wallpaperId } });
  if (allCategoryIds.length > 0) {
    await tx.wallpaperCategory.createMany({
      data: allCategoryIds.map((categoryId) => ({ wallpaperId, categoryId })),
      skipDuplicates: true,
    });
  }
}

export async function ingestWallpaperAsset(
  input: IngestWallpaperInput
): Promise<IngestWallpaperResult> {
  const {
    prisma,
    storage,
    sourceBuffer,
    title,
    categoryName,
    additionalCategories = [],
    tags,
    tierRequired,
    description,
    format = "jpg",
    published = true,
    mobileOnly = false,
    mobileBuffer = null,
    force = false,
    dryRun = false,
    failIfExists = false,
  } = input;

  const targetSpecs = getDeviceSpecsForTarget(mobileOnly);
  const hasSeparateMobile = Boolean(mobileBuffer && !mobileOnly);

  const wpSlug = slugify(input.slug?.trim() || title);
  if (!wpSlug) {
    throw new Error("Could not derive a valid URL slug from title.");
  }

  const catSlug = slugify(categoryName);
  if (!catSlug) {
    throw new Error("Category name is required.");
  }

  const sourceChecksum = crypto
    .createHash("sha256")
    .update(sourceBuffer)
    .digest("hex");

  const existing = dryRun
    ? null
    : input.wallpaperId
    ? await prisma.wallpaper.findUnique({
        where: { id: input.wallpaperId },
        include: { files: true },
      })
    : await prisma.wallpaper.findUnique({
        where: { slug: wpSlug },
        include: { files: true },
      });

  if (failIfExists && existing) {
    throw new WallpaperAlreadyExistsError(wpSlug);
  }

  if (input.wallpaperId && existing && existing.slug !== wpSlug) {
    const slugConflict = await prisma.wallpaper.findUnique({
      where: { slug: wpSlug },
      select: { id: true },
    });
    if (slugConflict && slugConflict.id !== existing.id) {
      throw new WallpaperAlreadyExistsError(wpSlug);
    }
  }

  const resolvedCategories = dryRun
    ? null
    : await resolveAndUpsertCategories(prisma, categoryName, additionalCategories);
  const category = resolvedCategories?.primaryCategory ?? null;
  const allCategoryIds = resolvedCategories?.allCategoryIds ?? [];

  const cleanTags = Array.from(
    new Set(tags.map((t) => t.trim()).filter(Boolean))
  );
  const tagIds: string[] = [];

  if (!dryRun) {
    for (const tagName of cleanTags) {
      const tagSlug = slugify(tagName);
      if (!tagSlug) continue;
      const tag = await prisma.tag.upsert({
        where: { slug: tagSlug },
        update: { name: tagName },
        create: { name: tagName, slug: tagSlug },
      });
      tagIds.push(tag.id);
    }
  }

  const hasAllVariants =
    Boolean(existing) &&
    (existing?.files.length ?? 0) === targetSpecs.length;

  if (
    !force &&
    existing &&
    existing.sourceChecksum === sourceChecksum &&
    hasAllVariants
  ) {
    if (!dryRun && category) {
      await prisma.$transaction(async (tx) => {
        await tx.wallpaper.update({
          where: { id: existing.id },
          data: {
            title: title.trim(),
            description: description?.trim() || existing.description,
            categoryId: category.id,
            tierRequired,
            published,
            mobileOnly,
          },
        });
        await syncWallpaperCategories(tx, existing.id, allCategoryIds);
        await tx.wallpaperTag.deleteMany({
          where: { wallpaperId: existing.id },
        });
        if (tagIds.length > 0) {
          await tx.wallpaperTag.createMany({
            data: tagIds.map((tagId) => ({
              wallpaperId: existing.id,
              tagId,
            })),
            skipDuplicates: true,
          });
        }
      });
    }

    return {
      status: "unchanged",
      wallpaperId: existing.id,
      slug: wpSlug,
      title: title.trim(),
      dominantHex: existing.dominantHex,
      colorFamily: existing.colorFamily,
      orientation: existing.orientation,
      variantCount: existing.files.length,
    };
  }

  const [
    dominant,
    orientation,
    previewBuffer,
    thumbBuffer,
    mobilePreviewBuffer,
    mobileThumbBuffer,
  ] = await Promise.all([
    extractDominantColor(sourceBuffer),
    input.orientation
      ? Promise.resolve(input.orientation)
      : inferSourceOrientation(sourceBuffer),
    createWatermarkedPreview(sourceBuffer),
    createWatermarkedThumbnail(sourceBuffer),
    hasSeparateMobile && mobileBuffer
      ? createWatermarkedPreview(mobileBuffer)
      : Promise.resolve(null),
    hasSeparateMobile && mobileBuffer
      ? createWatermarkedThumbnail(mobileBuffer)
      : Promise.resolve(null),
  ]);

  const previewKey = `previews/${wpSlug}-preview.webp`;
  const thumbnailKey = `thumbnails/${wpSlug}-thumb.webp`;
  const mobilePreviewKey =
    hasSeparateMobile ? `previews/${wpSlug}-mobile-preview.webp` : null;
  const mobileThumbnailKey =
    hasSeparateMobile ? `thumbnails/${wpSlug}-mobile-thumb.webp` : null;

  const variants = await Promise.all(
    targetSpecs.map((spec) =>
      generateDeviceVariant(
        hasSeparateMobile &&
          mobileBuffer &&
          MOBILE_DEVICE_TYPES.has(spec.deviceType)
          ? mobileBuffer
          : sourceBuffer,
        spec,
        format
      )
    )
  );

  if (dryRun) {
    return {
      status: "dry_run",
      slug: wpSlug,
      title: title.trim(),
      dominantHex: dominant.hex,
      colorFamily: dominant.colorFamily,
      orientation,
      variantCount: variants.length,
    };
  }

  const uploadTasks: Promise<unknown>[] = [
    storage.putObject({
      visibility: "public",
      key: previewKey,
      body: previewBuffer,
      contentType: "image/webp",
    }),
    storage.putObject({
      visibility: "public",
      key: thumbnailKey,
      body: thumbBuffer,
      contentType: "image/webp",
    }),
    ...variants.map((v) =>
      storage.putObject({
        visibility: "private",
        key: `wallpapers/${wpSlug}/${v.deviceType.toLowerCase()}.${v.format}`,
        body: v.body,
        contentType: v.contentType,
      })
    ),
  ];

  if (mobilePreviewKey && mobilePreviewBuffer) {
    uploadTasks.push(
      storage.putObject({
        visibility: "public",
        key: mobilePreviewKey,
        body: mobilePreviewBuffer,
        contentType: "image/webp",
      })
    );
  }
  if (mobileThumbnailKey && mobileThumbBuffer) {
    uploadTasks.push(
      storage.putObject({
        visibility: "public",
        key: mobileThumbnailKey,
        body: mobileThumbBuffer,
        contentType: "image/webp",
      })
    );
  }

  await Promise.all(uploadTasks);

  const savedId = await prisma.$transaction(async (tx) => {
    const dataPayload = {
      title: title.trim(),
      slug: wpSlug,
      description: description?.trim() || null,
      categoryId: category!.id,
      orientation,
      dominantHex: dominant.hex,
      colorFamily: dominant.colorFamily,
      tierRequired,
      previewKey,
      thumbnailKey,
      mobilePreviewKey,
      mobileThumbnailKey,
      sourceChecksum,
      published,
      mobileOnly,
    };

    const wp = input.wallpaperId
      ? await tx.wallpaper.update({
          where: { id: input.wallpaperId },
          data: dataPayload,
        })
      : await tx.wallpaper.upsert({
          where: { slug: wpSlug },
          update: dataPayload,
          create: dataPayload,
        });

    await syncWallpaperCategories(tx, wp.id, allCategoryIds);
    await tx.wallpaperTag.deleteMany({ where: { wallpaperId: wp.id } });
    if (tagIds.length > 0) {
      await tx.wallpaperTag.createMany({
        data: tagIds.map((tagId) => ({ wallpaperId: wp.id, tagId })),
        skipDuplicates: true,
      });
    }

    const activeDeviceTypes = variants.map((v) => v.deviceType);
    if (existing) {
      const obsoleteFiles = existing.files.filter(
        (f) => !activeDeviceTypes.includes(f.deviceType)
      );
      if (obsoleteFiles.length > 0 && tx.wallpaperFile.deleteMany) {
        await tx.wallpaperFile.deleteMany({
          where: {
            wallpaperId: wp.id,
            deviceType: { notIn: activeDeviceTypes },
          },
        });
        await Promise.allSettled(
          obsoleteFiles.map((f) => storage.deleteObject("private", f.storageKey))
        );
      }
    }

    for (const v of variants) {
      const storageKey = `wallpapers/${wpSlug}/${v.deviceType.toLowerCase()}.${v.format}`;
      await tx.wallpaperFile.upsert({
        where: {
          wallpaperId_deviceType: {
            wallpaperId: wp.id,
            deviceType: v.deviceType,
          },
        },
        update: {
          width: v.width,
          height: v.height,
          format: v.format,
          storageKey,
          sizeBytes: v.sizeBytes,
        },
        create: {
          wallpaperId: wp.id,
          deviceType: v.deviceType,
          width: v.width,
          height: v.height,
          format: v.format,
          storageKey,
          sizeBytes: v.sizeBytes,
        },
      });
    }

    return wp.id;
  });

  return {
    status: "uploaded",
    wallpaperId: savedId,
    slug: wpSlug,
    title: title.trim(),
    dominantHex: dominant.hex,
    colorFamily: dominant.colorFamily,
    orientation,
    variantCount: variants.length,
  };
}

export class WallpaperAlreadyExistsError extends Error {
  constructor(slug: string) {
    super(`A wallpaper with slug "${slug}" already exists.`);
    this.name = "WallpaperAlreadyExistsError";
  }
}

export const MAX_WALLPAPER_UPLOAD_BYTES = 50 * 1024 * 1024;
const ALLOWED_IMAGE_FORMATS = new Set(["jpeg", "png", "webp", "tiff", "avif"]);

export function parseTagsInput(raw: string): string[] {
  return Array.from(
    new Set(
      raw
        .split(/[;|,]/)
        .map((t) => t.trim())
        .filter(Boolean)
    )
  );
}

export async function validateUploadedWallpaperImage(
  buffer: Buffer
): Promise<{ width: number; height: number; format: string }> {
  if (buffer.byteLength === 0) {
    throw new Error("Uploaded image file is empty.");
  }
  if (buffer.byteLength > MAX_WALLPAPER_UPLOAD_BYTES) {
    throw new Error("Uploaded image exceeds the 50 MB limit.");
  }
  const meta = await sharp(buffer).metadata();
  if (!meta.format || !ALLOWED_IMAGE_FORMATS.has(meta.format)) {
    throw new Error(
      "Unsupported image format. Upload JPEG, PNG, WebP, TIFF, or AVIF."
    );
  }
  if (!meta.width || !meta.height) {
    throw new Error("Could not read image dimensions.");
  }
  return { width: meta.width, height: meta.height, format: meta.format };
}

export async function updateWallpaperMetadata(params: {
  prisma: PrismaClient;
  wallpaperId: string;
  title: string;
  slug?: string;
  categoryName: string;
  additionalCategories?: string[];
  tags: string[];
  tierRequired: WallpaperTier;
  description?: string | null;
  orientation?: Orientation;
  published: boolean;
  mobileOnly?: boolean;
}) {
  const {
    prisma,
    wallpaperId,
    title,
    categoryName,
    additionalCategories = [],
    tags,
    tierRequired,
    description,
    orientation,
    published,
    mobileOnly,
  } = params;

  const existing = await prisma.wallpaper.findUnique({
    where: { id: wallpaperId },
    select: { id: true, slug: true, orientation: true, mobileOnly: true },
  });
  if (!existing) return null;

  const wpSlug = slugify(params.slug?.trim() || title);
  if (!wpSlug) {
    throw new Error("Could not derive a valid URL slug from title.");
  }

  if (wpSlug !== existing.slug) {
    const conflict = await prisma.wallpaper.findUnique({
      where: { slug: wpSlug },
      select: { id: true },
    });
    if (conflict && conflict.id !== existing.id) {
      throw new WallpaperAlreadyExistsError(wpSlug);
    }
  }

  const { primaryCategory: category, allCategoryIds } =
    await resolveAndUpsertCategories(prisma, categoryName, additionalCategories);

  const cleanTags = Array.from(
    new Set(tags.map((t) => t.trim()).filter(Boolean))
  );
  const tagIds: string[] = [];
  for (const tagName of cleanTags) {
    const tagSlug = slugify(tagName);
    if (!tagSlug) continue;
    const tag = await prisma.tag.upsert({
      where: { slug: tagSlug },
      update: { name: tagName },
      create: { name: tagName, slug: tagSlug },
    });
    tagIds.push(tag.id);
  }

  return prisma.$transaction(async (tx) => {
    const updated = await tx.wallpaper.update({
      where: { id: wallpaperId },
      data: {
        title: title.trim(),
        slug: wpSlug,
        description: description?.trim() || null,
        categoryId: category.id,
        tierRequired,
        orientation: orientation ?? existing.orientation,
        published,
        mobileOnly: mobileOnly ?? existing.mobileOnly,
      },
      select: {
        id: true,
        slug: true,
        title: true,
        published: true,
        mobileOnly: true,
        tierRequired: true,
      },
    });

    await syncWallpaperCategories(tx, wallpaperId, allCategoryIds);
    await tx.wallpaperTag.deleteMany({ where: { wallpaperId } });
    if (tagIds.length > 0) {
      await tx.wallpaperTag.createMany({
        data: tagIds.map((tagId) => ({ wallpaperId, tagId })),
        skipDuplicates: true,
      });
    }

    return updated;
  });
}

/**
 * Replaces mobile-specific variants (PHONE_9_16 & LOCK_SCREEN) and watermarked mobile
 * preview/thumbnail assets for an existing wallpaper without touching desktop files.
 */
export async function updateWallpaperMobileAssets(params: {
  prisma: PrismaClient;
  storage: StorageDriver;
  wallpaperId: string;
  mobileBuffer: Buffer;
  format?: OutputFormat;
}) {
  const { prisma, storage, wallpaperId, mobileBuffer, format = "jpg" } = params;

  const existing = await prisma.wallpaper.findUnique({
    where: { id: wallpaperId },
    select: { id: true, slug: true },
  });
  if (!existing) return null;

  const mobileSpecs = getDeviceSpecsForTarget(true);
  const [mobilePreviewBuffer, mobileThumbBuffer, variants] = await Promise.all([
    createWatermarkedPreview(mobileBuffer),
    createWatermarkedThumbnail(mobileBuffer),
    Promise.all(
      mobileSpecs.map((spec) =>
        generateDeviceVariant(mobileBuffer, spec, format)
      )
    ),
  ]);

  const mobilePreviewKey = `previews/${existing.slug}-mobile-preview.webp`;
  const mobileThumbnailKey = `thumbnails/${existing.slug}-mobile-thumb.webp`;

  await Promise.all([
    storage.putObject({
      visibility: "public",
      key: mobilePreviewKey,
      body: mobilePreviewBuffer,
      contentType: "image/webp",
    }),
    storage.putObject({
      visibility: "public",
      key: mobileThumbnailKey,
      body: mobileThumbBuffer,
      contentType: "image/webp",
    }),
    ...variants.map((v) =>
      storage.putObject({
        visibility: "private",
        key: `wallpapers/${existing.slug}/${v.deviceType.toLowerCase()}.${v.format}`,
        body: v.body,
        contentType: v.contentType,
      })
    ),
  ]);

  await prisma.$transaction(async (tx) => {
    await tx.wallpaper.update({
      where: { id: existing.id },
      data: {
        mobilePreviewKey,
        mobileThumbnailKey,
      },
    });

    for (const v of variants) {
      const storageKey = `wallpapers/${existing.slug}/${v.deviceType.toLowerCase()}.${v.format}`;
      await tx.wallpaperFile.upsert({
        where: {
          wallpaperId_deviceType: {
            wallpaperId: existing.id,
            deviceType: v.deviceType,
          },
        },
        update: {
          width: v.width,
          height: v.height,
          format: v.format,
          storageKey,
          sizeBytes: v.sizeBytes,
        },
        create: {
          wallpaperId: existing.id,
          deviceType: v.deviceType,
          width: v.width,
          height: v.height,
          format: v.format,
          storageKey,
          sizeBytes: v.sizeBytes,
        },
      });
    }
  });

  return {
    wallpaperId: existing.id,
    slug: existing.slug,
    mobilePreviewKey,
    mobileThumbnailKey,
    variantCount: variants.length,
  };
}
