import {
  DeleteObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import {
  BucketVisibility,
  clampSignedUrlTtl,
  GetObjectResult,
  inferContentType,
  normalizeStorageKey,
  PutObjectInput,
  PutObjectResult,
  SignedUrlOptions,
  SignedUrlResult,
  StorageDriver,
} from "./types";

export interface S3StorageConfig {
  endpoint: string;
  region: string;
  accessKeyId: string;
  secretAccessKey: string;
  privateBucket: string;
  publicBucket: string;
  publicBaseUrl: string;
  forcePathStyle?: boolean;
  defaultSignedUrlTtlSeconds?: number;
}

export class S3StorageDriver implements StorageDriver {
  public readonly driverName = "s3" as const;
  private readonly client: S3Client;
  private readonly privateBucket: string;
  private readonly publicBucket: string;
  private readonly publicBaseUrl: string;
  private readonly defaultTtl?: number;

  constructor(config: S3StorageConfig) {
    this.privateBucket = config.privateBucket;
    this.publicBucket = config.publicBucket;
    this.publicBaseUrl = config.publicBaseUrl.replace(/\/+$/, "");
    this.defaultTtl = config.defaultSignedUrlTtlSeconds;

    this.client = new S3Client({
      region: config.region,
      endpoint: config.endpoint,
      forcePathStyle: config.forcePathStyle ?? true,
      credentials: {
        accessKeyId: config.accessKeyId,
        secretAccessKey: config.secretAccessKey,
      },
    });
  }

  private bucketFor(visibility: BucketVisibility): string {
    return visibility === "private" ? this.privateBucket : this.publicBucket;
  }

  async putObject(input: PutObjectInput): Promise<PutObjectResult> {
    const safeKey = normalizeStorageKey(input.key);
    const bucket = this.bucketFor(input.visibility);

    await this.client.send(
      new PutObjectCommand({
        Bucket: bucket,
        Key: safeKey,
        Body: input.body,
        ContentType: input.contentType,
        CacheControl:
          input.cacheControl ??
          (input.visibility === "public"
            ? "public, max-age=31536000, immutable"
            : "private, no-store"),
      })
    );

    return {
      key: safeKey,
      sizeBytes: input.body.byteLength,
    };
  }

  async getObject(
    visibility: BucketVisibility,
    key: string
  ): Promise<GetObjectResult> {
    const safeKey = normalizeStorageKey(key);
    const bucket = this.bucketFor(visibility);

    const response = await this.client.send(
      new GetObjectCommand({
        Bucket: bucket,
        Key: safeKey,
      })
    );

    if (!response.Body) {
      throw new Error(`Object not found in S3: ${bucket}/${safeKey}`);
    }

    const bytes = await response.Body.transformToByteArray();
    const body = Buffer.from(bytes);

    return {
      body,
      contentType: response.ContentType ?? inferContentType(safeKey),
      sizeBytes: body.byteLength,
    };
  }

  async deleteObject(visibility: BucketVisibility, key: string): Promise<void> {
    const safeKey = normalizeStorageKey(key);
    const bucket = this.bucketFor(visibility);

    await this.client.send(
      new DeleteObjectCommand({
        Bucket: bucket,
        Key: safeKey,
      })
    );
  }

  async exists(visibility: BucketVisibility, key: string): Promise<boolean> {
    const safeKey = normalizeStorageKey(key);
    const bucket = this.bucketFor(visibility);

    try {
      await this.client.send(
        new HeadObjectCommand({
          Bucket: bucket,
          Key: safeKey,
        })
      );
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
    const safeKey = normalizeStorageKey(options.key);
    const expiresInSeconds = clampSignedUrlTtl(
      options.expiresInSeconds ?? this.defaultTtl
    );
    const nowMs = options.nowMs ?? Date.now();
    const expiresAt = new Date(nowMs + expiresInSeconds * 1000);

    const sanitizedFilename = options.downloadFilename
      ? options.downloadFilename.replace(/["\\/\r\n]/g, "_")
      : undefined;

    const command = new GetObjectCommand({
      Bucket: this.privateBucket,
      Key: safeKey,
      ...(sanitizedFilename
        ? { ResponseContentDisposition: `attachment; filename="${sanitizedFilename}"` }
        : {}),
    });

    const url = await getSignedUrl(this.client, command, {
      expiresIn: expiresInSeconds,
    });

    return {
      url,
      expiresAt,
      expiresInSeconds,
    };
  }
}
