import crypto from "crypto";
import { cookies } from "next/headers";
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { EffectiveUserTier, resolveHighestActiveTier } from "./entitlements";
import { hashPassword, verifyPasswordMatch } from "./password";

export const SESSION_COOKIE_NAME = "citruslabs_session";
export const GOOGLE_OAUTH_COOKIE_NAME = "citruslabs_google_oauth";
const SESSION_TTL_DAYS = 30;

export interface AuthenticatedUser {
  id: string;
  email: string;
  name: string | null;
  tier: EffectiveUserTier;
  marketingOptIn: boolean;
}

export function hashToken(rawToken: string): string {
  return crypto.createHash("sha256").update(rawToken, "utf8").digest("hex");
}

export function sanitizeNextRedirect(
  rawNext: string | null | undefined,
  fallback = "/vault"
): string {
  if (
    rawNext &&
    rawNext.startsWith("/") &&
    !rawNext.startsWith("//") &&
    !rawNext.startsWith("/api/auth")
  ) {
    return rawNext;
  }
  return fallback;
}

export function verifySameOriginCsrf(req: NextRequest): boolean {
  const origin = req.headers.get("origin");
  if (!origin) return true;

  const appUrl = process.env.APP_URL;
  const requestOrigin = req.nextUrl.origin;
  const hostHeader = req.headers.get("host");

  if (origin === requestOrigin) return true;
  if (appUrl && origin === appUrl.replace(/\/+$/, "")) return true;
  if (
    hostHeader &&
    (origin === `https://${hostHeader}` || origin === `http://${hostHeader}`)
  ) {
    return true;
  }
  return false;
}

export async function createUserSession(userId: string): Promise<{
  sessionToken: string;
  expiresAt: Date;
}> {
  const sessionToken = crypto.randomBytes(32).toString("hex");
  const expiresAt = new Date(
    Date.now() + SESSION_TTL_DAYS * 24 * 60 * 60 * 1000
  );

  await prisma.session.create({
    data: {
      sessionToken: hashToken(sessionToken),
      userId,
      expires: expiresAt,
    },
  });

  return { sessionToken, expiresAt };
}

export function attachUserSessionCookie(
  res: NextResponse,
  sessionToken: string,
  expiresAt: Date
): void {
  res.cookies.set(SESSION_COOKIE_NAME, sessionToken, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    expires: expiresAt,
  });
}

export async function registerUserWithEmail(params: {
  email: string;
  password: string;
  name?: string;
  marketingOptIn?: boolean;
}): Promise<
  | { ok: true; userId: string; sessionToken: string; expiresAt: Date }
  | { ok: false; status: number; error: string }
> {
  const normalizedEmail = params.email.trim().toLowerCase();
  const cleanName = params.name?.trim() || null;
  const optIn = Boolean(params.marketingOptIn);
  const passwordHash = hashPassword(params.password);

  const existing = await prisma.user.findUnique({
    where: { email: normalizedEmail },
    select: { id: true, passwordHash: true, name: true, marketingOptIn: true },
  });

  if (existing?.passwordHash) {
    return {
      ok: false,
      status: 409,
      error: "An account with this email already exists. Please sign in.",
    };
  }

  const user = existing
    ? await prisma.user.update({
        where: { id: existing.id },
        data: {
          passwordHash,
          name: cleanName ?? existing.name,
          emailVerified: new Date(),
          ...(optIn && !existing.marketingOptIn
            ? { marketingOptIn: true, marketingOptInAt: new Date() }
            : {}),
        },
        select: { id: true },
      })
    : await prisma.user.create({
        data: {
          email: normalizedEmail,
          name: cleanName,
          passwordHash,
          emailVerified: new Date(),
          marketingOptIn: optIn,
          marketingOptInAt: optIn ? new Date() : null,
        },
        select: { id: true },
      });

  const session = await createUserSession(user.id);
  return { ok: true, userId: user.id, ...session };
}

export async function authenticateUserWithPassword(params: {
  email: string;
  password: string;
}): Promise<
  | { ok: true; userId: string; sessionToken: string; expiresAt: Date }
  | { ok: false; error: string }
> {
  const normalizedEmail = params.email.trim().toLowerCase();
  const user = await prisma.user.findUnique({
    where: { email: normalizedEmail },
    select: { id: true, passwordHash: true },
  });

  if (!user || !user.passwordHash) {
    // Perform dummy hash comparison so timing stays consistent
    verifyPasswordMatch(params.password, undefined);
    return { ok: false, error: "Invalid email or password." };
  }

  if (!verifyPasswordMatch(params.password, user.passwordHash)) {
    return { ok: false, error: "Invalid email or password." };
  }

  const session = await createUserSession(user.id);
  return { ok: true, userId: user.id, ...session };
}

export async function findOrCreateGoogleUser(params: {
  googleAccountId: string;
  email: string;
  name?: string | null;
  marketingOptIn?: boolean;
  accessToken?: string;
  refreshToken?: string;
  expiresIn?: number;
  idToken?: string;
}): Promise<{ userId: string; sessionToken: string; expiresAt: Date }> {
  const normalizedEmail = params.email.trim().toLowerCase();
  const cleanName = params.name?.trim() || null;
  const optIn = Boolean(params.marketingOptIn);

  const existingAccount = await prisma.account.findUnique({
    where: {
      provider_providerAccountId: {
        provider: "google",
        providerAccountId: params.googleAccountId,
      },
    },
    select: { userId: true },
  });

  let userId: string;

  if (existingAccount) {
    userId = existingAccount.userId;
    await prisma.user.update({
      where: { id: userId },
      data: {
        emailVerified: new Date(),
        ...(cleanName ? { name: cleanName } : {}),
        ...(optIn ? { marketingOptIn: true, marketingOptInAt: new Date() } : {}),
      },
    });
  } else {
    const userByEmail = await prisma.user.findUnique({
      where: { email: normalizedEmail },
      select: { id: true, name: true, marketingOptIn: true },
    });

    const user = userByEmail
      ? await prisma.user.update({
          where: { id: userByEmail.id },
          data: {
            emailVerified: new Date(),
            name: userByEmail.name ?? cleanName,
            ...(optIn && !userByEmail.marketingOptIn
              ? { marketingOptIn: true, marketingOptInAt: new Date() }
              : {}),
          },
          select: { id: true },
        })
      : await prisma.user.create({
          data: {
            email: normalizedEmail,
            name: cleanName,
            emailVerified: new Date(),
            marketingOptIn: optIn,
            marketingOptInAt: optIn ? new Date() : null,
          },
          select: { id: true },
        });

    userId = user.id;

    await prisma.account.upsert({
      where: {
        provider_providerAccountId: {
          provider: "google",
          providerAccountId: params.googleAccountId,
        },
      },
      update: {
        access_token: params.accessToken,
        refresh_token: params.refreshToken,
        expires_at: params.expiresIn
          ? Math.floor(Date.now() / 1000) + params.expiresIn
          : null,
        id_token: params.idToken,
      },
      create: {
        userId,
        type: "oauth",
        provider: "google",
        providerAccountId: params.googleAccountId,
        access_token: params.accessToken,
        refresh_token: params.refreshToken,
        expires_at: params.expiresIn
          ? Math.floor(Date.now() / 1000) + params.expiresIn
          : null,
        token_type: "Bearer",
        scope: "openid email profile",
        id_token: params.idToken,
      },
    });
  }

  const session = await createUserSession(userId);
  return { userId, ...session };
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
      marketingOptIn: session.user.marketingOptIn,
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
