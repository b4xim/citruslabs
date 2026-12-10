import { NextRequest, NextResponse } from "next/server";
import { Orientation, WallpaperTier } from "@prisma/client";
import { z } from "zod";
import { OutputFormat } from "@/lib/pipeline/variants";
import {
  MAX_WALLPAPER_UPLOAD_BYTES,
  parseTagsInput,
} from "@/lib/pipeline/ingest";

const WallpaperFieldsSchema = z.object({
  title: z
    .string()
    .trim()
    .min(1, "Title is required.")
    .max(140, "Title must be 140 characters or less."),
  slug: z.string().trim().max(160).optional().default(""),
  description: z.string().trim().max(1000).optional().default(""),
  categoryName: z
    .string()
    .trim()
    .min(1, "Category is required.")
    .max(80, "Category must be 80 characters or less."),
  tags: z.string().optional().default(""),
  tierRequired: z
    .string()
    .trim()
    .transform((v) => v.toUpperCase())
    .pipe(z.nativeEnum(WallpaperTier)),
  orientation: z
    .string()
    .trim()
    .optional()
    .default("AUTO")
    .transform((v) => v.toUpperCase())
    .refine(
      (v) =>
        v === "AUTO" ||
        v === Orientation.LANDSCAPE ||
        v === Orientation.ULTRAWIDE ||
        v === Orientation.PORTRAIT ||
        v === Orientation.SQUARE,
      "Invalid orientation."
    ),
  format: z
    .string()
    .trim()
    .optional()
    .default("jpg")
    .transform((v) => (v.toLowerCase() === "png" ? "png" : "jpg") as OutputFormat),
  published: z
    .string()
    .optional()
    .default("true")
    .transform((v) => v !== "false" && v !== "0"),
  mobileOnly: z
    .string()
    .optional()
    .default("false")
    .transform((v) => v === "true" || v === "1"),
});

export interface ParsedWallpaperForm {
  title: string;
  slug: string;
  description: string;
  categoryName: string;
  additionalCategories: string[];
  tags: string[];
  tierRequired: WallpaperTier;
  orientation?: Orientation;
  format: OutputFormat;
  published: boolean;
  mobileOnly: boolean;
  fileBuffer: Buffer | null;
  mobileFileBuffer: Buffer | null;
}

async function readOptionalFileBuffer(
  formData: FormData,
  fieldName: string,
  label: string
): Promise<Buffer | null> {
  const rawFile = formData.get(fieldName);
  if (rawFile && typeof rawFile === "object" && "arrayBuffer" in rawFile) {
    const fileObj = rawFile as File;
    if (fileObj.size > 0) {
      if (fileObj.size > MAX_WALLPAPER_UPLOAD_BYTES) {
        throw new Error(`${label} exceeds the 50 MB limit.`);
      }
      return Buffer.from(await fileObj.arrayBuffer());
    }
  }
  return null;
}

function parseAdditionalCategoriesInput(
  formData: FormData,
  primaryCategoryName: string
): string[] {
  const rawEntries = [
    ...formData.getAll("additionalCategories"),
    ...formData.getAll("additionalCategory"),
  ];
  const candidates: string[] = [];

  for (const entry of rawEntries) {
    if (typeof entry !== "string") continue;
    const trimmed = entry.trim();
    if (!trimmed) continue;

    if (trimmed.startsWith("[")) {
      try {
        const parsed = JSON.parse(trimmed);
        if (Array.isArray(parsed)) {
          for (const item of parsed) {
            if (typeof item === "string" && item.trim()) {
              candidates.push(item.trim());
            }
          }
          continue;
        }
      } catch {
        // Fall through to delimiter split if malformed JSON
      }
    }

    for (const part of trimmed.split(/[;|,]/)) {
      const cleaned = part.trim();
      if (cleaned) candidates.push(cleaned);
    }
  }

  const normalizeKey = (val: string) =>
    val.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
  const primaryKey = normalizeKey(primaryCategoryName);
  const seen = new Set<string>(primaryKey ? [primaryKey] : []);
  const result: string[] = [];

  for (const name of candidates) {
    if (name.length > 80) {
      throw new Error("Additional category name must be 80 characters or less.");
    }
    const key = normalizeKey(name);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    result.push(name);
  }

  return result;
}

export async function parseWallpaperMultipart(
  formData: FormData
): Promise<ParsedWallpaperForm> {
  const getString = (key: string): string => {
    const val = formData.get(key);
    return typeof val === "string" ? val : "";
  };

  const parsed = WallpaperFieldsSchema.safeParse({
    title: getString("title"),
    slug: getString("slug"),
    description: getString("description"),
    categoryName: getString("categoryName") || getString("category"),
    tags: getString("tags"),
    tierRequired: getString("tierRequired") || "PRO",
    orientation: getString("orientation") || "AUTO",
    format: getString("format") || "jpg",
    published: getString("published") || "true",
    mobileOnly: getString("mobileOnly") || "false",
  });

  if (!parsed.success) {
    throw new Error(
      parsed.error.issues[0]?.message ?? "Invalid wallpaper metadata."
    );
  }

  const additionalCategories = parseAdditionalCategoriesInput(
    formData,
    parsed.data.categoryName
  );

  const [fileBuffer, mobileFileBuffer] = await Promise.all([
    readOptionalFileBuffer(formData, "file", "Uploaded image"),
    readOptionalFileBuffer(formData, "mobileFile", "Uploaded mobile image"),
  ]);

  return {
    title: parsed.data.title,
    slug: parsed.data.slug,
    description: parsed.data.description,
    categoryName: parsed.data.categoryName,
    additionalCategories,
    tags: parseTagsInput(parsed.data.tags),
    tierRequired: parsed.data.tierRequired,
    orientation:
      parsed.data.orientation === "AUTO"
        ? undefined
        : (parsed.data.orientation as Orientation),
    format: parsed.data.format,
    published: parsed.data.published,
    mobileOnly: parsed.data.mobileOnly,
    fileBuffer,
    mobileFileBuffer,
  };
}

/**
 * Parses multipart form data for admin wallpaper create/update requests,
 * preserving distinct errors for invalid Content-Type vs truncated/oversized streams.
 */
export async function readWallpaperFormData(
  req: NextRequest
): Promise<{ formData: FormData } | { errorResponse: NextResponse }> {
  const contentType = req.headers.get("content-type")?.toLowerCase() ?? "";
  if (!contentType.includes("multipart/form-data")) {
    return {
      errorResponse: NextResponse.json(
        { error: "Expected multipart/form-data request." },
        { status: 400 }
      ),
    };
  }

  try {
    const formData = await req.formData();
    return { formData };
  } catch (err) {
    console.error("[admin/wallpapers] Failed to read multipart formData:", err);
    return {
      errorResponse: NextResponse.json(
        {
          error:
            "Upload stream could not be parsed (the image may exceed the upload limit or the connection was interrupted).",
        },
        { status: 400 }
      ),
    };
  }
}
