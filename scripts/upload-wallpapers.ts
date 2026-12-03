import "dotenv/config";
import crypto from "crypto";
import fs from "fs/promises";
import path from "path";
import { parseArgs } from "util";
import { PrismaClient } from "@prisma/client";
import { extractDominantColor } from "../src/lib/pipeline/color";
import { parseMetadataCsv, slugify } from "../src/lib/pipeline/csv";
import {
  DEVICE_VARIANT_SPECS,
  generateDeviceVariant,
  inferSourceOrientation,
  OutputFormat,
} from "../src/lib/pipeline/variants";
import {
  createWatermarkedPreview,
  createWatermarkedThumbnail,
} from "../src/lib/pipeline/watermark";
import { createStorageDriverFromEnv } from "../src/lib/storage";

const prisma = new PrismaClient();

async function main() {
  const { values } = parseArgs({
    options: {
      dir: { type: "string" },
      csv: { type: "string" },
      format: { type: "string", default: "jpg" },
      force: { type: "boolean", default: false },
      "dry-run": { type: "boolean", default: false },
    },
  });

  if (!values.dir || !values.csv) {
    console.error(
      "Usage: tsx scripts/upload-wallpapers.ts --dir <source-folder> --csv <metadata.csv> [--format jpg|png] [--force] [--dry-run]"
    );
    process.exit(1);
  }

  const format: OutputFormat = values.format === "png" ? "png" : "jpg";
  const force = Boolean(values.force);
  const dryRun = Boolean(values["dry-run"]);

  const sourceDir = path.resolve(values.dir);
  const csvPath = path.resolve(values.csv);

  const csvRaw = await fs.readFile(csvPath, "utf8");
  const rows = parseMetadataCsv(csvRaw);
  const storage = createStorageDriverFromEnv();

  console.log(
    `Processing ${rows.length} wallpaper(s) from ${sourceDir} [driver=${storage.driverName}, format=${format}, force=${force}, dryRun=${dryRun}]`
  );

  let processed = 0;
  let skippedUnchanged = 0;

  for (const row of rows) {
    const filePath = path.resolve(sourceDir, row.filename);
    if (!filePath.startsWith(sourceDir + path.sep) && filePath !== sourceDir) {
      throw new Error(`Unsafe filename outside source dir: ${row.filename}`);
    }

    const sourceBuffer = await fs.readFile(filePath);
    const sourceChecksum = crypto
      .createHash("sha256")
      .update(sourceBuffer)
      .digest("hex");

    const wpSlug = slugify(row.title);
    const catSlug = slugify(row.category);
    const tagNames = row.tags
      .split(/[;|,]/)
      .map((t) => t.trim())
      .filter(Boolean);

    const existing = dryRun
      ? null
      : await prisma.wallpaper.findUnique({
          where: { slug: wpSlug },
          include: { files: true },
        });

    const category = dryRun
      ? null
      : await prisma.category.upsert({
          where: { slug: catSlug },
          update: { name: row.category },
          create: { name: row.category, slug: catSlug },
        });

    const tagIds: string[] = [];
    if (!dryRun) {
      for (const tagName of tagNames) {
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
      existing && existing.files.length >= DEVICE_VARIANT_SPECS.length;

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
              title: row.title,
              description: row.description || existing.description,
              categoryId: category.id,
              tierRequired: row.tier_required,
              published: true,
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
      skippedUnchanged += 1;
      console.log(`  [unchanged] ${row.title} (${wpSlug}) — metadata synced`);
      continue;
    }

    const [dominant, orientation, previewBuffer, thumbBuffer] =
      await Promise.all([
        extractDominantColor(sourceBuffer),
        row.orientation
          ? Promise.resolve(row.orientation)
          : inferSourceOrientation(sourceBuffer),
        createWatermarkedPreview(sourceBuffer),
        createWatermarkedThumbnail(sourceBuffer),
      ]);

    const previewKey = `previews/${wpSlug}-preview.webp`;
    const thumbnailKey = `thumbnails/${wpSlug}-thumb.webp`;

    const variants = await Promise.all(
      DEVICE_VARIANT_SPECS.map((spec) =>
        generateDeviceVariant(sourceBuffer, spec, format)
      )
    );

    if (dryRun) {
      console.log(
        `  [dry-run] ${row.title} -> color=${dominant.hex} (${dominant.colorFamily}), orientation=${orientation}, variants=${variants.length}`
      );
      processed += 1;
      continue;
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

    await prisma.$transaction(async (tx) => {
      const wp = await tx.wallpaper.upsert({
        where: { slug: wpSlug },
        update: {
          title: row.title,
          description: row.description || null,
          categoryId: category!.id,
          orientation,
          dominantHex: dominant.hex,
          colorFamily: dominant.colorFamily,
          tierRequired: row.tier_required,
          previewKey,
          thumbnailKey,
          sourceChecksum,
          published: true,
        },
        create: {
          title: row.title,
          slug: wpSlug,
          description: row.description || null,
          categoryId: category!.id,
          orientation,
          dominantHex: dominant.hex,
          colorFamily: dominant.colorFamily,
          tierRequired: row.tier_required,
          previewKey,
          thumbnailKey,
          sourceChecksum,
          published: true,
        },
      });

      await tx.wallpaperTag.deleteMany({ where: { wallpaperId: wp.id } });
      if (tagIds.length > 0) {
        await tx.wallpaperTag.createMany({
          data: tagIds.map((tagId) => ({ wallpaperId: wp.id, tagId })),
          skipDuplicates: true,
        });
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
    });

    processed += 1;
    console.log(
      `  [uploaded] ${row.title} (${wpSlug}) — ${dominant.hex} ${dominant.colorFamily}, ${variants.length} variants`
    );
  }

  console.log(
    `Done. Uploaded/updated: ${processed}, Skipped (unchanged): ${skippedUnchanged}.`
  );
}

main()
  .catch((err) => {
    console.error("Upload pipeline failed:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
