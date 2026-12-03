import crypto from "crypto";
import { describe, expect, it } from "vitest";
import {
  isAdminEmailAllowed,
  resolveConfiguredAdminIdentity,
  verifyConfiguredAdminPassword,
} from "@/lib/admin/auth";
import { evaluateAdminGate } from "@/lib/admin/gate";
import {
  decryptAdminSecret,
  encryptAdminSecret,
  generateRecoveryCodes,
  generateTotpCode,
  generateTotpSecret,
  hashRecoveryCode,
  verifyTotpCode,
} from "@/lib/admin/totp";

describe("Admin host & secret path 404 gating", () => {
  it("blocks /admin, /api/admin, and secret prefixes with 404 on public hosts", () => {
    for (const path of [
      "/admin",
      "/admin/login",
      "/admin/payments",
      "/api/admin/auth/login",
      "/api/admin/webhooks/123/replay",
      "/ops-9f2a",
      "/ops-9f2a/payments",
    ]) {
      expect(
        evaluateAdminGate({
          host: "citruslabs.com",
          pathname: path,
          adminHost: "admin.citruslabs.com",
          adminPathPrefix: "ops-9f2a",
        })
      ).toEqual({ action: "block_404" });
    }

    expect(
      evaluateAdminGate({
        host: "citruslabs.com",
        pathname: "/gallery",
        adminHost: "admin.citruslabs.com",
        adminPathPrefix: "ops-9f2a",
      })
    ).toEqual({ action: "allow_public" });
  });

  it("blocks admin paths when ADMIN_HOST is unset", () => {
    expect(
      evaluateAdminGate({
        host: "localhost:3000",
        pathname: "/admin",
        adminHost: "",
      })
    ).toEqual({ action: "block_404" });
  });

  it("enforces ADMIN_PATH_PREFIX on ADMIN_HOST and rewrites valid routes", () => {
    expect(
      evaluateAdminGate({
        host: "admin.citruslabs.com",
        pathname: "/admin/payments",
        adminHost: "admin.citruslabs.com",
        adminPathPrefix: "ops-9f2a",
      })
    ).toEqual({ action: "block_404" });

    expect(
      evaluateAdminGate({
        host: "admin.citruslabs.com",
        pathname: "/ops-9f2a",
        adminHost: "admin.citruslabs.com",
        adminPathPrefix: "ops-9f2a",
      })
    ).toEqual({ action: "rewrite", targetPath: "/admin" });

    expect(
      evaluateAdminGate({
        host: "admin.citruslabs.com",
        pathname: "/ops-9f2a/api/webhooks/1/replay",
        adminHost: "admin.citruslabs.com",
        adminPathPrefix: "ops-9f2a",
      })
    ).toEqual({
      action: "rewrite",
      targetPath: "/api/admin/webhooks/1/replay",
    });

    expect(
      evaluateAdminGate({
        host: "admin.citruslabs.com",
        pathname: "/robots.txt",
        adminHost: "admin.citruslabs.com",
        adminPathPrefix: "ops-9f2a",
      })
    ).toEqual({ action: "admin_robots" });

    expect(
      evaluateAdminGate({
        host: "admin.citruslabs.com",
        pathname: "/brand/logo-lockup.png",
        adminHost: "admin.citruslabs.com",
        adminPathPrefix: "ops-9f2a",
      })
    ).toEqual({ action: "allow_admin_asset" });

    expect(
      evaluateAdminGate({
        host: "admin.citruslabs.com",
        pathname: "/api/media/thumbnails/test-thumb.webp",
        adminHost: "admin.citruslabs.com",
        adminPathPrefix: "ops-9f2a",
      })
    ).toEqual({ action: "allow_admin_asset" });
  });
});

describe("Admin allow-list, TOTP 2FA, encryption, and recovery codes", () => {
  it("checks ADMIN_EMAILS allow-list case-insensitively", () => {
    const allow = "founder@citruslabs.com, Ops@CitrusLabs.com";
    expect(isAdminEmailAllowed("Founder@citruslabs.com", allow)).toBe(true);
    expect(isAdminEmailAllowed("ops@citruslabs.com", allow)).toBe(true);
    expect(isAdminEmailAllowed("attacker@evil.com", allow)).toBe(false);
    expect(isAdminEmailAllowed("founder@citruslabs.com", "")).toBe(false);
  });

  it("verifies configured admin userId and plaintext or scrypt password safely", () => {
    expect(verifyConfiguredAdminPassword("anything", "")).toBe(false);
    expect(verifyConfiguredAdminPassword("wrong", "secret-pass")).toBe(false);
    expect(verifyConfiguredAdminPassword("secret-pass", "secret-pass")).toBe(true);

    const salt = "randomsalt16";
    const hash = crypto.scryptSync("strong-pass", salt, 64).toString("hex");
    const scryptValue = `scrypt:${salt}:${hash}`;
    expect(verifyConfiguredAdminPassword("strong-pass", scryptValue)).toBe(true);
    expect(verifyConfiguredAdminPassword("wrong-pass", scryptValue)).toBe(false);

    expect(
      resolveConfiguredAdminIdentity({
        userId: "Basim",
        adminUsername: "basim",
        adminEmails: "basim@citruslabs.co",
      })
    ).toBe("basim@citruslabs.co");
    expect(
      resolveConfiguredAdminIdentity({
        userId: "basim",
        adminUsername: "basim",
        adminEmails: "",
      })
    ).toBe("basim");
    expect(
      resolveConfiguredAdminIdentity({
        userId: "attacker",
        adminUsername: "basim",
        adminEmails: "basim@citruslabs.co",
      })
    ).toBeNull();
  });

  it("generates and verifies RFC 6238 TOTP codes with +/- 1 step drift", () => {
    const secret = generateTotpSecret();
    const nowMs = 1_700_000_000_000;
    const code = generateTotpCode(secret, nowMs);

    expect(code).toMatch(/^\d{6}$/);
    expect(verifyTotpCode({ secretBase32: secret, code, timeMs: nowMs })).toBe(
      true
    );
    expect(
      verifyTotpCode({ secretBase32: secret, code, timeMs: nowMs + 25_000 })
    ).toBe(true);
    expect(
      verifyTotpCode({ secretBase32: secret, code, timeMs: nowMs + 120_000 })
    ).toBe(false);
    expect(
      verifyTotpCode({ secretBase32: secret, code: "000000", timeMs: nowMs })
    ).toBe(false);
  });

  it("encrypts and decrypts TOTP secrets with AES-256-GCM and hashes recovery codes", () => {
    const secret = generateTotpSecret();
    const encrypted = encryptAdminSecret(secret, "super-strong-auth-secret-key");
    expect(encrypted).not.toContain(secret);
    expect(decryptAdminSecret(encrypted, "super-strong-auth-secret-key")).toBe(
      secret
    );

    const { plaintextCodes, codeHashes } = generateRecoveryCodes(8);
    expect(plaintextCodes).toHaveLength(8);
    expect(codeHashes[0]).toBe(hashRecoveryCode(plaintextCodes[0].toLowerCase()));
  });
});
