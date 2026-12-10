import crypto from "crypto";
import { AdminRole } from "@prisma/client";
import { cookies, headers } from "next/headers";
import { notFound } from "next/navigation";
import { NextRequest } from "next/server";
import { hashPassword, verifyPasswordMatch } from "@/lib/auth/password";
import { hashToken, verifySameOriginCsrf } from "@/lib/auth/session";
import { prisma } from "@/lib/db";
import { getClientIp } from "@/lib/rate-limit";
import { writeAdminAuditLog } from "./audit";
import { isRequestOnAdminHost } from "./gate";
import {
  decryptAdminSecret,
  encryptAdminSecret,
  generateRecoveryCodes,
  hashRecoveryCode,
  verifyTotpCode,
} from "./totp";

export const ADMIN_SESSION_COOKIE_NAME = "citruslabs_admin_session";
export const ADMIN_PENDING_TOTP_COOKIE_NAME = "citruslabs_admin_pending_totp";
export const ADMIN_SESSION_TTL_DAYS = 7;
export const ADMIN_SESSION_TTL_SECONDS = ADMIN_SESSION_TTL_DAYS * 24 * 60 * 60;
const ADMIN_SESSION_TTL_MS = ADMIN_SESSION_TTL_SECONDS * 1000;
const MAX_AUTH_FAILURES = 5;
const LOCKOUT_MINUTES = 15;

export function getAdminAllowlist(
  envValue: string | undefined = process.env.ADMIN_EMAILS
): Set<string> {
  return new Set(
    (envValue ?? "")
      .split(",")
      .map((e) => e.trim().toLowerCase())
      .filter(Boolean)
  );
}

export function isAdminEmailAllowed(
  email: string,
  envValue: string | undefined = process.env.ADMIN_EMAILS
): boolean {
  const allowlist = getAdminAllowlist(envValue);
  return allowlist.has(email.trim().toLowerCase());
}

function timingSafeStringMatch(a: string, b: string): boolean {
  const digestA = crypto.createHash("sha256").update(a, "utf8").digest();
  const digestB = crypto.createHash("sha256").update(b, "utf8").digest();
  return crypto.timingSafeEqual(digestA, digestB);
}

export function hashAdminPassword(password: string): string {
  return hashPassword(password);
}

export function isBootstrapPrimaryAdmin(
  email: string,
  adminUsername: string | undefined = process.env.ADMIN_USERNAME,
  adminEmails: string | undefined = process.env.ADMIN_EMAILS
): boolean {
  const normalized = email.trim().toLowerCase();
  if (!normalized) return false;
  const allowlist = getAdminAllowlist(adminEmails);
  const firstEmail = allowlist.values().next().value as string | undefined;
  const configuredUsername = (adminUsername ?? "").trim().toLowerCase();
  if (firstEmail && normalized === firstEmail) return true;
  if (!firstEmail && configuredUsername && normalized === configuredUsername) {
    return true;
  }
  return false;
}

export function verifyConfiguredAdminPassword(
  submittedPassword: string,
  configuredPassword: string | undefined = process.env.ADMIN_PASSWORD
): boolean {
  return verifyPasswordMatch(submittedPassword, configuredPassword);
}

export function resolveConfiguredAdminIdentity(params: {
  userId: string;
  adminUsername?: string;
  adminEmails?: string;
}): string | null {
  const candidate = params.userId.trim().toLowerCase();
  if (!candidate) return null;

  const allowlist = getAdminAllowlist(params.adminEmails);
  const configuredUsername = (params.adminUsername ?? "").trim().toLowerCase();

  if (configuredUsername && timingSafeStringMatch(candidate, configuredUsername)) {
    const primaryEmail = allowlist.values().next().value as string | undefined;
    return primaryEmail ?? configuredUsername;
  }

  for (const allowedEmail of allowlist) {
    if (timingSafeStringMatch(candidate, allowedEmail)) {
      return allowedEmail;
    }
  }

  return null;
}

export function isAdminSessionIdentityAllowed(
  identity: string,
  adminUsername: string | undefined = process.env.ADMIN_USERNAME,
  adminEmails: string | undefined = process.env.ADMIN_EMAILS
): boolean {
  const normalized = identity.trim().toLowerCase();
  if (!normalized) return false;
  if (isAdminEmailAllowed(normalized, adminEmails)) return true;
  const configuredUser = (adminUsername ?? "").trim().toLowerCase();
  return Boolean(configuredUser && normalized === configuredUser);
}

export function getAdminEncryptionSecret(): string {
  const secret = process.env.AUTH_SECRET;
  if (secret && secret.length >= 16) return secret;
  if (process.env.NODE_ENV !== "production") {
    return "dev-only-insecure-admin-auth-secret";
  }
  throw new Error("AUTH_SECRET is required in production.");
}

export async function authenticateAdminWithPassword(params: {
  userId: string;
  password: string;
  ip: string;
}): Promise<
  | {
      ok: true;
      sessionToken: string;
      expiresAt: Date;
      adminUserId: string;
      totpEnabled: boolean;
    }
  | { ok: false; locked?: boolean; error: string }
> {
  const candidate = params.userId.trim().toLowerCase();
  if (!candidate) {
    verifyConfiguredAdminPassword(params.password);
    return { ok: false, error: "Invalid user ID or password." };
  }

  let dbAdmin = await prisma.adminUser.findFirst({
    where: {
      OR: [{ email: candidate }, { username: candidate }],
    },
  });

  const resolvedEnvIdentity = resolveConfiguredAdminIdentity({
    userId: params.userId,
    adminUsername: process.env.ADMIN_USERNAME,
    adminEmails: process.env.ADMIN_EMAILS,
  });

  if (!dbAdmin && resolvedEnvIdentity) {
    const primaryBootstrap = isBootstrapPrimaryAdmin(resolvedEnvIdentity);
    const superAdminCount = await prisma.adminUser.count({
      where: { role: AdminRole.SUPERADMIN },
    });
    const bootstrapUsername = (process.env.ADMIN_USERNAME ?? "")
      .trim()
      .toLowerCase();
    const canAttachUsername =
      primaryBootstrap &&
      bootstrapUsername &&
      !(await prisma.adminUser.findUnique({
        where: { username: bootstrapUsername },
        select: { id: true },
      }));

    dbAdmin = await prisma.adminUser.upsert({
      where: { email: resolvedEnvIdentity },
      update: {},
      create: {
        email: resolvedEnvIdentity,
        username: canAttachUsername ? bootstrapUsername : null,
        role:
          primaryBootstrap || superAdminCount === 0
            ? AdminRole.SUPERADMIN
            : AdminRole.ADMIN,
      },
    });
  }

  if (!dbAdmin) {
    verifyConfiguredAdminPassword(params.password);
    return { ok: false, error: "Invalid user ID or password." };
  }

  if (!dbAdmin.isActive) {
    return {
      ok: false,
      error: "This administrator account has been disabled.",
    };
  }

  if (dbAdmin.lockedUntil && dbAdmin.lockedUntil > new Date()) {
    return {
      ok: false,
      locked: true,
      error: "Account temporarily locked due to repeated failed attempts.",
    };
  }

  const passwordValid = dbAdmin.passwordHash
    ? verifyConfiguredAdminPassword(params.password, dbAdmin.passwordHash)
    : Boolean(resolvedEnvIdentity) && verifyConfiguredAdminPassword(params.password);

  if (!passwordValid) {
    const locked = await recordFailedAttempt(
      dbAdmin.id,
      dbAdmin.email,
      dbAdmin.failedAttempts,
      params.ip,
      "password"
    );
    return {
      ok: false,
      locked,
      error: locked
        ? "Too many failed sign-in attempts. Locked for 15 minutes."
        : "Invalid user ID or password.",
    };
  }

  let nextRole = dbAdmin.role;
  if (
    nextRole !== AdminRole.SUPERADMIN &&
    isBootstrapPrimaryAdmin(dbAdmin.email)
  ) {
    const superCount = await prisma.adminUser.count({
      where: { role: AdminRole.SUPERADMIN },
    });
    if (superCount === 0) {
      nextRole = AdminRole.SUPERADMIN;
    }
  }

  const sessionToken = crypto.randomBytes(32).toString("hex");
  const expiresAt = new Date(Date.now() + ADMIN_SESSION_TTL_MS);

  await prisma.$transaction([
    prisma.adminUser.update({
      where: { id: dbAdmin.id },
      data: {
        failedAttempts: 0,
        lockedUntil: null,
        ...(nextRole !== dbAdmin.role ? { role: nextRole } : {}),
      },
    }),
    prisma.adminSession.create({
      data: {
        adminUserId: dbAdmin.id,
        sessionToken: hashToken(sessionToken),
        totpVerified: false,
        ip: params.ip,
        expires: expiresAt,
      },
    }),
  ]);

  return {
    ok: true,
    sessionToken,
    expiresAt,
    adminUserId: dbAdmin.id,
    totpEnabled: dbAdmin.totpEnabled,
  };
}

export interface VerifiedAdminContext {
  sessionId: string;
  adminUserId: string;
  email: string;
  username: string | null;
  role: AdminRole;
  totpEnabled: boolean;
  totpVerified: boolean;
}

export async function getCurrentAdminSession(): Promise<VerifiedAdminContext | null> {
  try {
    const cookieStore = await cookies();
    const raw = cookieStore.get(ADMIN_SESSION_COOKIE_NAME)?.value;
    if (!raw) return null;

    const session = await prisma.adminSession.findUnique({
      where: { sessionToken: hashToken(raw) },
      include: { adminUser: true },
    });

    if (!session || session.expires < new Date()) {
      return null;
    }

    if (!session.adminUser.isActive) {
      return null;
    }

    const dbManaged = Boolean(session.adminUser.passwordHash);
    if (!dbManaged && !isAdminSessionIdentityAllowed(session.adminUser.email)) {
      return null;
    }

    let role = session.adminUser.role;
    if (
      role !== AdminRole.SUPERADMIN &&
      isBootstrapPrimaryAdmin(session.adminUser.email)
    ) {
      const superCount = await prisma.adminUser.count({
        where: { role: AdminRole.SUPERADMIN },
      });
      if (superCount === 0) {
        await prisma.adminUser.update({
          where: { id: session.adminUser.id },
          data: { role: AdminRole.SUPERADMIN },
        });
        role = AdminRole.SUPERADMIN;
      }
    }

    return {
      sessionId: session.id,
      adminUserId: session.adminUser.id,
      email: session.adminUser.email,
      username: session.adminUser.username,
      role,
      totpEnabled: session.adminUser.totpEnabled,
      totpVerified: session.totpVerified,
    };
  } catch {
    return null;
  }
}

/**
 * Enforces ADMIN_HOST + verified TOTP session for Server Component admin pages.
 * Calls notFound() (404) if unauthorized.
 */
export async function requireVerifiedAdminPage(): Promise<VerifiedAdminContext> {
  const reqHeaders = await headers();
  const host = reqHeaders.get("x-forwarded-host") ?? reqHeaders.get("host");
  if (!isRequestOnAdminHost(host, process.env.ADMIN_HOST)) {
    notFound();
  }

  const session = await getCurrentAdminSession();
  if (!session || !session.totpVerified) {
    notFound();
  }

  return session;
}

/**
 * Enforces ADMIN_HOST + CSRF + verified TOTP session for Admin API endpoints.
 * Returns null so callers return HTTP 404 (never 403) when unauthorized.
 */
export async function requireVerifiedAdminApi(
  req: NextRequest
): Promise<VerifiedAdminContext | null> {
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
  if (!isRequestOnAdminHost(host, process.env.ADMIN_HOST)) {
    return null;
  }

  if (req.method !== "GET" && req.method !== "HEAD") {
    if (!verifySameOriginCsrf(req)) {
      return null;
    }
  }

  const session = await getCurrentAdminSession();
  if (!session || !session.totpVerified) {
    return null;
  }

  return session;
}

export async function requireSuperAdminApi(req: NextRequest): Promise<
  | { ok: true; admin: VerifiedAdminContext }
  | { ok: false; status: 403 | 404 }
> {
  const admin = await requireVerifiedAdminApi(req);
  if (!admin) {
    return { ok: false, status: 404 };
  }
  if (admin.role !== AdminRole.SUPERADMIN) {
    return { ok: false, status: 403 };
  }
  return { ok: true, admin };
}

export function attachAdminSessionCookie(
  res: {
    cookies: {
      set: (
        name: string,
        value: string,
        options: {
          httpOnly?: boolean;
          sameSite?: "lax" | "strict" | "none";
          secure?: boolean;
          path?: string;
          expires?: Date;
          maxAge?: number;
        }
      ) => void;
    };
  },
  sessionToken: string,
  expiresAt: Date
): void {
  const maxAge = Math.max(
    1,
    Math.floor((expiresAt.getTime() - Date.now()) / 1000)
  );
  res.cookies.set(ADMIN_SESSION_COOKIE_NAME, sessionToken, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    expires: expiresAt,
    maxAge,
  });
}

export async function verifyOrEnrollAdminTotp(params: {
  session: VerifiedAdminContext;
  code: string;
  pendingTotpSecret?: string;
  ip: string;
}): Promise<
  | { ok: true; expiresAt: Date; recoveryCodes?: string[] }
  | { ok: false; error: string; locked?: boolean }
> {
  const adminUser = await prisma.adminUser.findUnique({
    where: { id: params.session.adminUserId },
  });
  if (!adminUser) {
    return { ok: false, error: "Admin account not found." };
  }

  if (adminUser.lockedUntil && adminUser.lockedUntil > new Date()) {
    return {
      ok: false,
      locked: true,
      error: "Account temporarily locked due to repeated failed attempts.",
    };
  }

  const appSecret = getAdminEncryptionSecret();

  // Enrollment path (first login when totpEnabled === false)
  if (!adminUser.totpEnabled) {
    if (!params.pendingTotpSecret) {
      return {
        ok: false,
        error: "TOTP setup session expired. Refresh to generate a new QR code.",
      };
    }

    const valid = verifyTotpCode({
      secretBase32: params.pendingTotpSecret,
      code: params.code,
    });

    if (!valid) {
      await recordFailedAttempt(adminUser.id, adminUser.email, adminUser.failedAttempts, params.ip);
      return { ok: false, error: "Invalid 6-digit authenticator code." };
    }

    const encrypted = encryptAdminSecret(params.pendingTotpSecret, appSecret);
    const { plaintextCodes, codeHashes } = generateRecoveryCodes(8);
    const verifiedExpiresAt = new Date(Date.now() + ADMIN_SESSION_TTL_MS);

    await prisma.$transaction(async (tx) => {
      await tx.adminUser.update({
        where: { id: adminUser.id },
        data: {
          totpSecretEncrypted: encrypted,
          totpEnabled: true,
          failedAttempts: 0,
          lockedUntil: null,
          lastLoginAt: new Date(),
        },
      });
      await tx.adminRecoveryCode.deleteMany({
        where: { adminUserId: adminUser.id },
      });
      await tx.adminRecoveryCode.createMany({
        data: codeHashes.map((codeHash) => ({
          adminUserId: adminUser.id,
          codeHash,
        })),
      });
      await tx.adminSession.update({
        where: { id: params.session.sessionId },
        data: {
          totpVerified: true,
          expires: verifiedExpiresAt,
        },
      });
    });

    await writeAdminAuditLog({
      adminEmail: adminUser.email,
      action: "admin.totp_enrolled",
      target: adminUser.email,
      ip: params.ip,
    });

    return {
      ok: true,
      expiresAt: verifiedExpiresAt,
      recoveryCodes: plaintextCodes,
    };
  }

  // Standard verification path (TOTP or recovery code)
  const storedSecret = adminUser.totpSecretEncrypted
    ? decryptAdminSecret(adminUser.totpSecretEncrypted, appSecret)
    : "";

  let verified = storedSecret
    ? verifyTotpCode({ secretBase32: storedSecret, code: params.code })
    : false;
  let usedRecovery = false;

  if (!verified) {
    const candidateHash = hashRecoveryCode(params.code);
    const recovery = await prisma.adminRecoveryCode.findFirst({
      where: {
        adminUserId: adminUser.id,
        codeHash: candidateHash,
        usedAt: null,
      },
    });
    if (recovery) {
      await prisma.adminRecoveryCode.update({
        where: { id: recovery.id },
        data: { usedAt: new Date() },
      });
      verified = true;
      usedRecovery = true;
    }
  }

  if (!verified) {
    const locked = await recordFailedAttempt(
      adminUser.id,
      adminUser.email,
      adminUser.failedAttempts,
      params.ip
    );
    return {
      ok: false,
      locked,
      error: locked
        ? "Too many failed verification attempts. Locked for 15 minutes."
        : "Invalid authenticator or recovery code.",
    };
  }

  const verifiedExpiresAt = new Date(Date.now() + ADMIN_SESSION_TTL_MS);

  await prisma.$transaction([
    prisma.adminUser.update({
      where: { id: adminUser.id },
      data: {
        failedAttempts: 0,
        lockedUntil: null,
        lastLoginAt: new Date(),
      },
    }),
    prisma.adminSession.update({
      where: { id: params.session.sessionId },
      data: {
        totpVerified: true,
        expires: verifiedExpiresAt,
      },
    }),
  ]);

  await writeAdminAuditLog({
    adminEmail: adminUser.email,
    action: usedRecovery ? "admin.login_recovery_code" : "admin.login",
    target: adminUser.email,
    ip: params.ip,
  });

  return { ok: true, expiresAt: verifiedExpiresAt };
}

async function recordFailedAttempt(
  adminUserId: string,
  adminEmail: string,
  currentFailures: number,
  ip: string,
  kind: "password" | "totp" = "totp"
): Promise<boolean> {
  const nextFailures = currentFailures + 1;
  const shouldLock = nextFailures >= MAX_AUTH_FAILURES;

  await prisma.adminUser.update({
    where: { id: adminUserId },
    data: {
      failedAttempts: nextFailures,
      ...(shouldLock
        ? { lockedUntil: new Date(Date.now() + LOCKOUT_MINUTES * 60 * 1000) }
        : {}),
    },
  });

  await writeAdminAuditLog({
    adminEmail,
    action: shouldLock
      ? `admin.${kind}_locked`
      : `admin.${kind}_failed`,
    target: adminEmail,
    metadata: { attempts: nextFailures },
    ip,
  });

  return shouldLock;
}

export async function deleteAdminSessionByCookie(req?: NextRequest): Promise<void> {
  try {
    const cookieStore = await cookies();
    const raw = cookieStore.get(ADMIN_SESSION_COOKIE_NAME)?.value;
    if (!raw) return;

    const session = await prisma.adminSession.findUnique({
      where: { sessionToken: hashToken(raw) },
      include: { adminUser: true },
    });

    await prisma.adminSession.deleteMany({
      where: { sessionToken: hashToken(raw) },
    });

    if (session) {
      await writeAdminAuditLog({
        adminEmail: session.adminUser.email,
        action: "admin.logout",
        target: session.adminUser.email,
        ip: req ? getClientIp(req) : null,
      });
    }
  } catch {
    // ignore cleanup failures
  }
}
