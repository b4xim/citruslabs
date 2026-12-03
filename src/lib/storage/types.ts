export type BucketVisibility = "private" | "public";

export interface PutObjectInput {
  visibility: BucketVisibility;
  key: string;
  body: Buffer;
  contentType: string;
  cacheControl?: string;
}

export interface PutObjectResult {
  key: string;
  sizeBytes: number;
}

export interface GetObjectResult {
  body: Buffer;
  contentType: string;
  sizeBytes: number;
}

export interface SignedUrlOptions {
  key: string;
  /** Expiry in seconds. Clamped between 60 and 600 (5-10 min recommended, default 300). */
  expiresInSeconds?: number;
  downloadFilename?: string;
  /** Override current timestamp (epoch ms) for deterministic testing. */
  nowMs?: number;
}

export interface SignedUrlResult {
  url: string;
  expiresAt: Date;
  expiresInSeconds: number;
}

export interface StorageDriver {
  readonly driverName: "local" | "s3";
  putObject(input: PutObjectInput): Promise<PutObjectResult>;
  getObject(visibility: BucketVisibility, key: string): Promise<GetObjectResult>;
  deleteObject(visibility: BucketVisibility, key: string): Promise<void>;
  exists(visibility: BucketVisibility, key: string): Promise<boolean>;
  getPublicUrl(key: string): string;
  getSignedPrivateUrl(options: SignedUrlOptions): Promise<SignedUrlResult>;
}

export const MIN_SIGNED_URL_TTL_SECONDS = 60;
export const DEFAULT_SIGNED_URL_TTL_SECONDS = 300; // 5 minutes
export const MAX_SIGNED_URL_TTL_SECONDS = 600; // 10 minutes

export function clampSignedUrlTtl(expiresInSeconds?: number): number {
  const raw = expiresInSeconds ?? DEFAULT_SIGNED_URL_TTL_SECONDS;
  if (!Number.isFinite(raw)) return DEFAULT_SIGNED_URL_TTL_SECONDS;
  return Math.min(
    MAX_SIGNED_URL_TTL_SECONDS,
    Math.max(MIN_SIGNED_URL_TTL_SECONDS, Math.floor(raw))
  );
}

/**
 * Validates and normalizes an object storage key to prevent path traversal
 * and inconsistent leading/trailing slashes.
 */
export function normalizeStorageKey(rawKey: string): string {
  if (!rawKey || rawKey.includes("\0")) {
    throw new Error("Invalid storage key: empty or contains null byte.");
  }
  const forward = rawKey.replace(/\\/g, "/").replace(/^\/+/, "");
  const segments = forward.split("/").filter(Boolean);
  if (segments.length === 0) {
    throw new Error("Invalid storage key: no path segments.");
  }
  for (const seg of segments) {
    if (seg === "." || seg === "..") {
      throw new Error(`Invalid storage key: forbidden segment "${seg}".`);
    }
  }
  return segments.join("/");
}

const MIME_BY_EXT: Record<string, string> = {
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".svg": "image/svg+xml",
  ".json": "application/json",
};

export function inferContentType(key: string): string {
  const dot = key.lastIndexOf(".");
  if (dot === -1) return "application/octet-stream";
  const ext = key.slice(dot).toLowerCase();
  return MIME_BY_EXT[ext] ?? "application/octet-stream";
}
