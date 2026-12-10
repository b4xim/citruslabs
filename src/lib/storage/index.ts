import path from "path";
import { LocalStorageDriver } from "./local";
import { S3StorageDriver } from "./s3";
import { StorageDriver } from "./types";

export * from "./types";
export * from "./signed-token";
export * from "./disk";
export { LocalStorageDriver } from "./local";
export { S3StorageDriver } from "./s3";

let cachedDriver: StorageDriver | null = null;

export function createStorageDriverFromEnv(
  env: NodeJS.ProcessEnv = process.env
): StorageDriver {
  const driverMode = (env.STORAGE_DRIVER ?? "local").toLowerCase();
  const defaultTtl = env.SIGNED_URL_TTL_SECONDS
    ? Number(env.SIGNED_URL_TTL_SECONDS)
    : undefined;

  if (driverMode === "s3") {
    const endpoint = env.S3_ENDPOINT;
    const region = env.S3_REGION;
    const accessKeyId = env.S3_ACCESS_KEY_ID;
    const secretAccessKey = env.S3_SECRET_ACCESS_KEY;
    const privateBucket = env.S3_PRIVATE_BUCKET;
    const publicBucket = env.S3_PUBLIC_BUCKET;
    const publicBaseUrl = env.S3_PUBLIC_BASE_URL;

    if (
      !endpoint ||
      !region ||
      !accessKeyId ||
      !secretAccessKey ||
      !privateBucket ||
      !publicBucket ||
      !publicBaseUrl
    ) {
      throw new Error(
        "Missing required S3 environment variables for STORAGE_DRIVER=s3."
      );
    }

    return new S3StorageDriver({
      endpoint,
      region,
      accessKeyId,
      secretAccessKey,
      privateBucket,
      publicBucket,
      publicBaseUrl,
      forcePathStyle: env.S3_FORCE_PATH_STYLE !== "false",
      defaultSignedUrlTtlSeconds: defaultTtl,
    });
  }

  const rootDir = env.LOCAL_STORAGE_ROOT
    ? path.resolve(env.LOCAL_STORAGE_ROOT)
    : path.resolve(process.cwd(), ".storage");

  const signingSecret =
    env.STORAGE_SIGNING_SECRET ??
    (env.NODE_ENV !== "production"
      ? "dev-only-insecure-storage-signing-secret"
      : "");

  if (!signingSecret) {
    throw new Error(
      "STORAGE_SIGNING_SECRET is required in production when using local storage."
    );
  }

  return new LocalStorageDriver({
    rootDir,
    appUrl: env.APP_URL ?? "http://localhost:3000",
    publicBaseUrl: env.LOCAL_PUBLIC_MEDIA_BASE_URL ?? "/api/media",
    signingSecret,
    defaultSignedUrlTtlSeconds: defaultTtl,
  });
}

export function getStorageDriver(): StorageDriver {
  if (!cachedDriver) {
    cachedDriver = createStorageDriverFromEnv();
  }
  return cachedDriver;
}
