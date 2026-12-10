import fs from "fs/promises";
import path from "path";

export interface ServerDiskStats {
  storageDriver: "local" | "s3";
  targetPath: string;
  totalBytes: number;
  freeBytes: number;
  usedBytes: number;
  usedPercent: number;
}

export function formatStorageSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 MB";
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) {
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  }
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(1)} GB`;
}

export function computeDiskStatsFromStatfs(params: {
  bsize: number;
  blocks: number;
  bfree: number;
  bavail: number;
  storageDriver: "local" | "s3";
  targetPath: string;
}): ServerDiskStats | null {
  const { bsize, blocks, bfree, bavail, storageDriver, targetPath } = params;
  if (
    !Number.isFinite(bsize) ||
    !Number.isFinite(blocks) ||
    bsize <= 0 ||
    blocks <= 0
  ) {
    return null;
  }

  const totalBytes = bsize * blocks;
  const freeBytes = Math.max(0, bsize * Math.max(0, bavail));
  const usedBytes = Math.max(0, Math.min(totalBytes, bsize * (blocks - bfree)));
  const usedPercent = Math.min(
    100,
    Math.max(0, Math.round((usedBytes / totalBytes) * 100))
  );

  return {
    storageDriver,
    targetPath,
    totalBytes,
    freeBytes,
    usedBytes,
    usedPercent,
  };
}

export async function getServerDiskStats(
  env: NodeJS.ProcessEnv = process.env
): Promise<ServerDiskStats | null> {
  const storageDriver =
    (env.STORAGE_DRIVER ?? "local").toLowerCase() === "s3" ? "s3" : "local";

  const preferredPath =
    storageDriver === "local"
      ? env.LOCAL_STORAGE_ROOT
        ? path.resolve(env.LOCAL_STORAGE_ROOT)
        : path.resolve(process.cwd(), ".storage")
      : process.cwd();

  const candidates = [
    preferredPath,
    path.dirname(preferredPath),
    process.cwd(),
  ];

  for (const candidate of candidates) {
    try {
      const stat = await fs.statfs(candidate);
      return computeDiskStatsFromStatfs({
        bsize: Number(stat.bsize),
        blocks: Number(stat.blocks),
        bfree: Number(stat.bfree),
        bavail: Number(stat.bavail),
        storageDriver,
        targetPath: preferredPath,
      });
    } catch {
      // Try parent directory if target hasn't been created yet
    }
  }

  return null;
}
