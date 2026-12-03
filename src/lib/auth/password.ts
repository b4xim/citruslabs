import crypto from "crypto";

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const hash = crypto.scryptSync(password, salt, 64).toString("hex");
  return `scrypt:${salt}:${hash}`;
}

export function verifyPasswordMatch(
  submittedPassword: string,
  configuredPasswordOrHash: string | undefined
): boolean {
  if (!configuredPasswordOrHash || configuredPasswordOrHash.length === 0) {
    return false;
  }

  if (configuredPasswordOrHash.startsWith("scrypt:")) {
    const parts = configuredPasswordOrHash.split(":");
    if (parts.length !== 3) return false;
    const [, salt, expectedHex] = parts;
    if (!salt || !expectedHex) return false;
    const derived = crypto.scryptSync(submittedPassword, salt, 64);
    const expected = Buffer.from(expectedHex, "hex");
    if (derived.length !== expected.length) return false;
    return crypto.timingSafeEqual(derived, expected);
  }

  const digestA = crypto.createHash("sha256").update(submittedPassword, "utf8").digest();
  const digestB = crypto.createHash("sha256").update(configuredPasswordOrHash, "utf8").digest();
  return crypto.timingSafeEqual(digestA, digestB);
}
