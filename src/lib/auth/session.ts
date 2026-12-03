import crypto from "crypto";
import { cookies } from "next/headers";
import { NextRequest } from "next/server";
import { prisma } from "@/lib/db";
import { EffectiveUserTier, resolveHighestActiveTier } from "./entitlements";

export const SESSION_COOKIE_NAME = "citruslabs_session";
const SESSION_TTL_DAYS = 30;
const MAGIC_LINK_TTL_MINUTES = 15;

export interface AuthenticatedUser {
  id: string;
  email: string;
  name: string | null;
  tier: EffectiveUserTier;
}

export function hashToken(rawToken: string): string {
  return crypto.createHash("sha256").update(rawToken, "utf8").digest("hex");
}

export function verifySameOriginCsrf(req: NextRequest): boolean {
  const origin = req.headers.get("origin");
  if (!origin) return true; // Non-browser clients / same-origin form posts without Origin

  const appUrl = process.env.APP_URL;
  const requestOrigin = req.nextUrl.origin;
  const hostHeader = req.headers.get("host");

  if (origin === requestOrigin) return true;
  if (appUrl && origin === appUrl.replace(/\/+$/, "")) return true;
  if (hostHeader && (origin === `https://${hostHeader}` || origin === `http://${hostHeader}`)) {
    return true;
  }
  return false;
}

export async function createMagicLinkToken(email: string): Promise<{
  rawToken: string;
  expiresAt: Date;
}> {
  const normalizedEmail = email.trim().toLowerCase();
  const rawToken = crypto.randomBytes(32).toString("hex");
  const tokenHash = hashToken(rawToken);
  const expiresAt = new Date(Date.now() + MAGIC_LINK_TTL_MINUTES * 60 * 1000);

  // Remove stale tokens for this identifier
  await prisma.verificationToken.deleteMany({
    where: {
      identifier: normalizedEmail,
      expires: { lt: new Date() },
    },
  });

  await prisma.verificationToken.create({
    data: {
      identifier: normalizedEmail,
      token: tokenHash,
      expires: expiresAt,
    },
  });

  return { rawToken, expiresAt };
}

export async function verifyMagicLinkAndCreateSession(params: {
  email: string;
  rawToken: string;
}): Promise<{ sessionToken: string; expiresAt: Date; userId: string } | null> {
  const normalizedEmail = params.email.trim().toLowerCase();
  const tokenHash = hashToken(params.rawToken);

  const record = await prisma.verificationToken.findUnique({
    where: {
      identifier_token: {
        identifier: normalizedEmail,
        token: tokenHash,
      },
    },
  });

  if (!record || record.expires < new Date()) {
    if (record) {
      await prisma.verificationToken.delete({
        where: {
          identifier_token: {
            identifier: normalizedEmail,
            token: tokenHash,
          },
        },
      }).catch(() => {});
    }
    return null;
  }

  // Single-use token: delete atomically
  const deleted = await prisma.verificationToken.deleteMany({
    where: {
      identifier: normalizedEmail,
      token: tokenHash,
    },
  });
  if (deleted.count !== 1) return null;

  const user = await prisma.user.upsert({
    where: { email: normalizedEmail },
    update: { emailVerified: new Date() },
    create: {
      email: normalizedEmail,
      emailVerified: new Date(),
    },
  });

  const sessionToken = crypto.randomBytes(32).toString("hex");
  const expiresAt = new Date(
    Date.now() + SESSION_TTL_DAYS * 24 * 60 * 60 * 1000
  );

  await prisma.session.create({
    data: {
      sessionToken: hashToken(sessionToken),
      userId: user.id,
      expires: expiresAt,
    },
  });

  return { sessionToken, expiresAt, userId: user.id };
}

export async function getCurrentUser(): Promise<AuthenticatedUser | null> {
  try {
    const cookieStore = await cookies();
    const rawSession = cookieStore.get(SESSION_COOKIE_NAME)?.value;
    if (!rawSession) return null;

    const session = await prisma.session.findUnique({
      where: { sessionToken: hashToken(rawSession) },
      include: {
        user: {
          include: {
            entitlements: {
              where: { revokedAt: null },
              select: { tier: true, revokedAt: true },
            },
          },
        },
      },
    });

    if (!session || session.expires < new Date()) {
      return null;
    }

    return {
      id: session.user.id,
      email: session.user.email,
      name: session.user.name,
      tier: resolveHighestActiveTier(session.user.entitlements),
    };
  } catch {
    return null;
  }
}

export async function deleteSessionByCookie(): Promise<void> {
  try {
    const cookieStore = await cookies();
    const rawSession = cookieStore.get(SESSION_COOKIE_NAME)?.value;
    if (!rawSession) return;

    await prisma.session.deleteMany({
      where: { sessionToken: hashToken(rawSession) },
    });
  } catch {
    // ignore cleanup failures
  }
}
