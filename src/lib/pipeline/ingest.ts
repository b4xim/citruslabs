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
  tags: string[];
  tierRequired: WallpaperTier;
  description?: string | null;
  orientation?: Orientation;
  format?: OutputFormat;
  published?: boolean;
  mobileOnly?: boolean;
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

export async function ingestWallpaperAsset(
  input: IngestWallpaperInput
): Promise<IngestWallpaperResult> {
  const {
    prisma,
    storage,
    sourceBuffer,
    title,
    categoryName,
    tags,
    tierRequired,
    description,
    format = "jpg",
    published = true,
    mobileOnly = false,
    force = false,
    dryRun = false,
    failIfExists = false,
  } = input;

  const targetSpecs = getDeviceSpecsForTarget(mobileOnly);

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

  const category = dryRun
    ? null
    : await prisma.category.upsert({
        where: { slug: catSlug },
        update: { name: categoryName.trim() },
        create: { name: categoryName.trim(), slug: catSlug },
      });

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

  const [dominant, orientation, previewBuffer, thumbBuffer] = await Promise.all([
    extractDominantColor(sourceBuffer),
    input.orientation
      ? Promise.resolve(input.orientation)
      : inferSourceOrientation(sourceBuffer),
    createWatermarkedPreview(sourceBuffer),
    createWatermarkedThumbnail(sourceBuffer),
  ]);

  const previewKey = `previews/${wpSlug}-preview.webp`;
  const thumbnailKey = `thumbnails/${wpSlug}-thumb.webp`;

  const variants = await Promise.all(
    targetSpecs.map((spec) =>
      generateDeviceVariant(sourceBuffer, spec, format)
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

  await Promise.all([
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
  ]);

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

  const catSlug = slugify(categoryName);
  if (!catSlug) {
    throw new Error("Category name is required.");
  }

  const category = await prisma.category.upsert({
    where: { slug: catSlug },
    update: { name: categoryName.trim() },
    create: { name: categoryName.trim(), slug: catSlug },
  });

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
