import crypto from "crypto";
import { clampSignedUrlTtl, normalizeStorageKey } from "./types";

export interface SignedTokenPayload {
  key: string;
  /** Expiration Unix timestamp in seconds */
  exp: number;
  filename?: string;
}

export type VerifyTokenResult =
  | { valid: true; payload: SignedTokenPayload }
  | {
      valid: false;
      reason: "malformed" | "invalid_signature" | "expired" | "invalid_key";
    };

function base64UrlEncode(input: Buffer | string): string {
  return Buffer.from(input)
    .toString("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/g, "");
}

function base64UrlDecode(input: string): Buffer {
  const padded = input.replace(/-/g, "+").replace(/_/g, "/");
  const padLen = (4 - (padded.length % 4)) % 4;
  return Buffer.from(padded + "=".repeat(padLen), "base64");
}

function signData(encodedPayload: string, secret: string): string {
  const hmac = crypto.createHmac("sha256", secret).update(encodedPayload).digest();
  return base64UrlEncode(hmac);
}

export function createSignedDownloadToken(params: {
  key: string;
  secret: string;
  expiresInSeconds?: number;
  filename?: string;
  nowMs?: number;
}): { token: string; expiresAt: Date; expiresInSeconds: number } {
  if (!params.secret || params.secret.length < 16) {
    throw new Error("STORAGE_SIGNING_SECRET must be at least 16 characters.");
  }

  const safeKey = normalizeStorageKey(params.key);
  const ttl = clampSignedUrlTtl(params.expiresInSeconds);
  const nowMs = params.nowMs ?? Date.now();
  const exp = Math.floor(nowMs / 1000) + ttl;

  const payload: SignedTokenPayload = {
    key: safeKey,
    exp,
    ...(params.filename ? { filename: params.filename } : {}),
  };

  const encoded = base64UrlEncode(JSON.stringify(payload));
  const signature = signData(encoded, params.secret);

  return {
    token: `${encoded}.${signature}`,
    expiresAt: new Date(exp * 1000),
    expiresInSeconds: ttl,
  };
}

export function verifySignedDownloadToken(params: {
  token: string;
  secret: string;
  nowMs?: number;
}): VerifyTokenResult {
  if (!params.secret) {
    return { valid: false, reason: "invalid_signature" };
  }

  const parts = params.token.split(".");
  if (parts.length !== 2 || !parts[0] || !parts[1]) {
    return { valid: false, reason: "malformed" };
  }

  const [encoded, providedSig] = parts;
  const expectedSig = signData(encoded, params.secret);

  const providedBuf = Buffer.from(providedSig, "utf8");
  const expectedBuf = Buffer.from(expectedSig, "utf8");

  if (
    providedBuf.length !== expectedBuf.length ||
    !crypto.timingSafeEqual(providedBuf, expectedBuf)
  ) {
    return { valid: false, reason: "invalid_signature" };
  }

  let parsed: unknown;
  try {
    const rawJson = base64UrlDecode(encoded).toString("utf8");
    parsed = JSON.parse(rawJson);
  } catch {
    return { valid: false, reason: "malformed" };
  }

  if (
    typeof parsed !== "object" ||
    parsed === null ||
    typeof (parsed as SignedTokenPayload).key !== "string" ||
    typeof (parsed as SignedTokenPayload).exp !== "number"
  ) {
    return { valid: false, reason: "malformed" };
  }

  const payload = parsed as SignedTokenPayload;

  let safeKey: string;
  try {
    safeKey = normalizeStorageKey(payload.key);
  } catch {
    return { valid: false, reason: "invalid_key" };
  }

  const nowSeconds = Math.floor((params.nowMs ?? Date.now()) / 1000);
  if (nowSeconds >= payload.exp) {
    return { valid: false, reason: "expired" };
  }

  return {
    valid: true,
    payload: {
      key: safeKey,
      exp: payload.exp,
      filename: typeof payload.filename === "string" ? payload.filename : undefined,
    },
  };
}
