import fs from "fs/promises";
import os from "os";
import path from "path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  clampSignedUrlTtl,
  createSignedDownloadToken,
  LocalStorageDriver,
  normalizeStorageKey,
  verifySignedDownloadToken,
} from "@/lib/storage";

const TEST_SECRET = "test-signing-secret-with-sufficient-entropy-1234";

describe("Storage key normalization and signed URL TTL", () => {
  it("normalizes valid keys and blocks path traversal attempts", () => {
    expect(normalizeStorageKey("/wallpapers/sunset/laptop.png")).toBe(
      "wallpapers/sunset/laptop.png"
    );
    expect(() => normalizeStorageKey("../etc/passwd")).toThrow();
    expect(() => normalizeStorageKey("wallpapers/../../secret.png")).toThrow();
    expect(() => normalizeStorageKey("wallpapers/\0bad.png")).toThrow();
    expect(() => normalizeStorageKey("")).toThrow();
  });

  it("clamps signed URL TTL strictly between 60s and 600s (5-10 min window)", () => {
    expect(clampSignedUrlTtl(undefined)).toBe(300);
    expect(clampSignedUrlTtl(10)).toBe(60);
    expect(clampSignedUrlTtl(450)).toBe(450);
    expect(clampSignedUrlTtl(3600)).toBe(600);
  });
});

describe("Signed-URL token creation and expiry verification", () => {
  it("accepts a valid token before expiry and rejects once expired", () => {
    const startMs = 1_700_000_000_000;
    const { token, expiresInSeconds } = createSignedDownloadToken({
      key: "wallpapers/amber-ridge/laptop_16_9.png",
      secret: TEST_SECRET,
      expiresInSeconds: 300,
      filename: "amber-ridge-4k.png",
      nowMs: startMs,
    });

    expect(expiresInSeconds).toBe(300);

    // 4 minutes later: still valid
    const beforeExpiry = verifySignedDownloadToken({
      token,
      secret: TEST_SECRET,
      nowMs: startMs + 240_000,
    });
    expect(beforeExpiry).toEqual({
      valid: true,
      payload: {
        key: "wallpapers/amber-ridge/laptop_16_9.png",
        exp: Math.floor(startMs / 1000) + 300,
        filename: "amber-ridge-4k.png",
      },
    });

    // Exactly at expiry (300s): rejected as expired
    const atExpiry = verifySignedDownloadToken({
      token,
      secret: TEST_SECRET,
      nowMs: startMs + 300_000,
    });
    expect(atExpiry).toEqual({ valid: false, reason: "expired" });

    // After expiry (305s): rejected as expired
    const afterExpiry = verifySignedDownloadToken({
      token,
      secret: TEST_SECRET,
      nowMs: startMs + 305_000,
    });
    expect(afterExpiry).toEqual({ valid: false, reason: "expired" });
  });

  it("rejects tampered tokens or wrong secrets", () => {
    const startMs = 1_700_000_000_000;
    const { token } = createSignedDownloadToken({
      key: "wallpapers/amber-ridge/laptop_16_9.png",
      secret: TEST_SECRET,
      expiresInSeconds: 300,
      nowMs: startMs,
    });

    const tampered = token.slice(0, -4) + "AAAA";
    expect(
      verifySignedDownloadToken({
        token: tampered,
        secret: TEST_SECRET,
        nowMs: startMs + 10_000,
      })
    ).toEqual({ valid: false, reason: "invalid_signature" });

    expect(
      verifySignedDownloadToken({
        token,
        secret: "completely-different-secret-value-9999",
        nowMs: startMs + 10_000,
      })
    ).toEqual({ valid: false, reason: "invalid_signature" });

    expect(
      verifySignedDownloadToken({
        token: "not-a-valid-token",
        secret: TEST_SECRET,
      })
    ).toEqual({ valid: false, reason: "malformed" });
  });
});

describe("LocalStorageDriver private vs public separation", () => {
  let tempRoot: string;
  let driver: LocalStorageDriver;

  beforeEach(async () => {
    tempRoot = await fs.mkdtemp(path.join(os.tmpdir(), "atelier-storage-"));
    driver = new LocalStorageDriver({
      rootDir: tempRoot,
      appUrl: "https://vault.example.com",
      publicBaseUrl: "/api/media",
      signingSecret: TEST_SECRET,
      defaultSignedUrlTtlSeconds: 300,
    });
  });

  afterEach(async () => {
    await fs.rm(tempRoot, { recursive: true, force: true });
  });

  it("stores private and public objects in separate roots and issues expiring signed URLs", async () => {
    const privateData = Buffer.from("full-resolution-png-bytes");
    const publicData = Buffer.from("watermarked-preview-webp");

    await driver.putObject({
      visibility: "private",
      key: "wallpapers/demo/laptop_16_9.png",
      body: privateData,
      contentType: "image/png",
    });

    await driver.putObject({
      visibility: "public",
      key: "previews/demo-preview.webp",
      body: publicData,
      contentType: "image/webp",
    });

    expect(await driver.exists("private", "wallpapers/demo/laptop_16_9.png")).toBe(
      true
    );
    expect(await driver.exists("public", "wallpapers/demo/laptop_16_9.png")).toBe(
      false
    );
    expect(await driver.exists("public", "previews/demo-preview.webp")).toBe(true);

    expect(driver.getPublicUrl("previews/demo-preview.webp")).toBe(
      "/api/media/previews/demo-preview.webp"
    );

    const nowMs = 1_700_000_000_000;
    const signed = await driver.getSignedPrivateUrl({
      key: "wallpapers/demo/laptop_16_9.png",
      expiresInSeconds: 420,
      downloadFilename: "demo-4k.png",
      nowMs,
    });

    const parsedUrl = new URL(signed.url);
    expect(parsedUrl.origin).toBe("https://vault.example.com");
    expect(parsedUrl.pathname).toBe("/api/downloads/signed");
    const token = parsedUrl.searchParams.get("token");
    expect(token).toBeTruthy();

    const validResult = verifySignedDownloadToken({
      token: token!,
      secret: TEST_SECRET,
      nowMs: nowMs + 60_000,
    });
    expect(validResult.valid).toBe(true);

    const expiredResult = verifySignedDownloadToken({
      token: token!,
      secret: TEST_SECRET,
      nowMs: nowMs + 421_000,
    });
    expect(expiredResult).toEqual({ valid: false, reason: "expired" });

    await driver.deleteObject("private", "wallpapers/demo/laptop_16_9.png");
    expect(await driver.exists("private", "wallpapers/demo/laptop_16_9.png")).toBe(
      false
    );
  });
});
