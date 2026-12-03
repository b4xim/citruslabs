import "dotenv/config";
import fs from "fs/promises";
import path from "path";
import { parseArgs } from "util";
import { PrismaClient } from "@prisma/client";
import { parseMetadataCsv } from "../src/lib/pipeline/csv";
import { ingestWallpaperAsset } from "../src/lib/pipeline/ingest";
import { OutputFormat } from "../src/lib/pipeline/variants";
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
    const tagNames = row.tags
      .split(/[;|,]/)
      .map((t) => t.trim())
      .filter(Boolean);

    const result = await ingestWallpaperAsset({
      prisma,
      storage,
      sourceBuffer,
      title: row.title,
      categoryName: row.category,
      tags: tagNames,
      tierRequired: row.tier_required,
      description: row.description,
      orientation: row.orientation,
      format,
      published: true,
      force,
      dryRun,
    });

    if (result.status === "unchanged") {
      skippedUnchanged += 1;
      console.log(`  [unchanged] ${result.title} (${result.slug}) — metadata synced`);
    } else if (result.status === "dry_run") {
      processed += 1;
      console.log(
        `  [dry-run] ${result.title} -> color=${result.dominantHex} (${result.colorFamily}), orientation=${result.orientation}, variants=${result.variantCount}`
      );
    } else {
      processed += 1;
      console.log(
        `  [uploaded] ${result.title} (${result.slug}) — ${result.dominantHex} ${result.colorFamily}, ${result.variantCount} variants`
      );
    }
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
