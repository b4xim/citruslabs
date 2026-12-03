import fs from "fs/promises";
import path from "path";
import { createSignedDownloadToken } from "./signed-token";
import {
  BucketVisibility,
  GetObjectResult,
  inferContentType,
  normalizeStorageKey,
  PutObjectInput,
  PutObjectResult,
  SignedUrlOptions,
  SignedUrlResult,
  StorageDriver,
} from "./types";

export interface LocalStorageConfig {
  rootDir: string;
  appUrl: string;
  publicBaseUrl: string;
  signingSecret: string;
  defaultSignedUrlTtlSeconds?: number;
}

export class LocalStorageDriver implements StorageDriver {
  public readonly driverName = "local" as const;
  private readonly rootDir: string;
  private readonly appUrl: string;
  private readonly publicBaseUrl: string;
  private readonly signingSecret: string;
  private readonly defaultTtl?: number;

  constructor(config: LocalStorageConfig) {
    this.rootDir = path.resolve(config.rootDir);
    this.appUrl = config.appUrl.replace(/\/+$/, "");
    this.publicBaseUrl = config.publicBaseUrl.replace(/\/+$/, "");
    this.signingSecret = config.signingSecret;
    this.defaultTtl = config.defaultSignedUrlTtlSeconds;
  }

  private resolvePath(visibility: BucketVisibility, key: string): {
    safeKey: string;
    fullPath: string;
  } {
    const safeKey = normalizeStorageKey(key);
    const bucketRoot = path.resolve(this.rootDir, visibility);
    const fullPath = path.resolve(bucketRoot, safeKey);

    if (fullPath !== bucketRoot && !fullPath.startsWith(bucketRoot + path.sep)) {
      throw new Error("Resolved storage path escapes bucket root.");
    }

    return { safeKey, fullPath };
  }

  async putObject(input: PutObjectInput): Promise<PutObjectResult> {
    const { safeKey, fullPath } = this.resolvePath(input.visibility, input.key);
    await fs.mkdir(path.dirname(fullPath), { recursive: true });
    await fs.writeFile(fullPath, input.body);
    return {
      key: safeKey,
      sizeBytes: input.body.byteLength,
    };
  }

  async getObject(
    visibility: BucketVisibility,
    key: string
  ): Promise<GetObjectResult> {
    const { safeKey, fullPath } = this.resolvePath(visibility, key);
    const body = await fs.readFile(fullPath);
    return {
      body,
      contentType: inferContentType(safeKey),
      sizeBytes: body.byteLength,
    };
  }

  async deleteObject(visibility: BucketVisibility, key: string): Promise<void> {
    const { fullPath } = this.resolvePath(visibility, key);
    await fs.rm(fullPath, { force: true });
  }

  async exists(visibility: BucketVisibility, key: string): Promise<boolean> {
    const { fullPath } = this.resolvePath(visibility, key);
    try {
      await fs.access(fullPath);
      return true;
    } catch {
      return false;
    }
  }

  getPublicUrl(key: string): string {
    const safeKey = normalizeStorageKey(key);
    return `${this.publicBaseUrl}/${safeKey}`;
  }

  async getSignedPrivateUrl(options: SignedUrlOptions): Promise<SignedUrlResult> {
    const { token, expiresAt, expiresInSeconds } = createSignedDownloadToken({
      key: options.key,
      secret: this.signingSecret,
      expiresInSeconds: options.expiresInSeconds ?? this.defaultTtl,
      filename: options.downloadFilename,
      nowMs: options.nowMs,
    });

    const url = `${this.appUrl}/api/downloads/signed?token=${encodeURIComponent(
      token
    )}`;

    return {
      url,
      expiresAt,
      expiresInSeconds,
    };
  }
}
