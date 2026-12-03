import { Orientation, WallpaperTier } from "@prisma/client";
import { z } from "zod";

export const MetadataRowSchema = z.object({
  filename: z.string().trim().min(1),
  title: z.string().trim().min(1),
  category: z.string().trim().min(1),
  tags: z.string().default(""),
  tier_required: z
    .string()
    .trim()
    .transform((v) => v.toUpperCase())
    .pipe(z.nativeEnum(WallpaperTier)),
  description: z.string().trim().optional().default(""),
  orientation: z
    .string()
    .trim()
    .optional()
    .transform((v) => (v ? v.toUpperCase() : undefined))
    .pipe(z.nativeEnum(Orientation).optional()),
});

export type MetadataCsvRow = z.infer<typeof MetadataRowSchema>;

export function slugify(input: string): string {
  return input
    .toLowerCase()
    .trim()
    .replace(/['’]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function parseCsvLine(line: string): string[] {
  const fields: string[] = [];
  let current = "";
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (inQuotes) {
      if (ch === '"') {
        if (line[i + 1] === '"') {
          current += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        current += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      fields.push(current.trim());
      current = "";
    } else {
      current += ch;
    }
  }
  fields.push(current.trim());
  return fields;
}

export function parseMetadataCsv(csvContent: string): MetadataCsvRow[] {
  const lines = csvContent
    .replace(/^\uFEFF/, "")
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0 && !l.startsWith("#"));

  if (lines.length < 2) {
    throw new Error("CSV must include a header row and at least one data row.");
  }

  const headers = parseCsvLine(lines[0]).map((h) => h.toLowerCase());
  const required = ["filename", "title", "category", "tags", "tier_required"];
  for (const col of required) {
    if (!headers.includes(col)) {
      throw new Error(`CSV is missing required header column: "${col}"`);
    }
  }

  const rows: MetadataCsvRow[] = [];
  for (let idx = 1; idx < lines.length; idx++) {
    const values = parseCsvLine(lines[idx]);
    const record: Record<string, string> = {};
    headers.forEach((header, colIdx) => {
      record[header] = values[colIdx] ?? "";
    });

    const parsed = MetadataRowSchema.safeParse(record);
    if (!parsed.success) {
      throw new Error(
        `Invalid CSV row ${idx + 1} (${record.filename || "unknown"}): ${parsed.error.issues
          .map((issue) => `${issue.path.join(".")}: ${issue.message}`)
          .join("; ")}`
      );
    }
    rows.push(parsed.data);
  }

  return rows;
}
