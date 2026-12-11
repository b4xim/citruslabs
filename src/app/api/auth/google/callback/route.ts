import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import {
  attachUserSessionCookie,
  findOrCreateGoogleUser,
  GOOGLE_OAUTH_COOKIE_NAME,
  sanitizeNextRedirect,
} from "@/lib/auth/session";
import { prisma } from "@/lib/db";
import { syncResendAudienceContact } from "@/lib/email/audience";

function redirectWithError(req: NextRequest, error: string, nextPath = "/vault") {
  const url = new URL("/login", req.url);
  url.searchParams.set("error", error);
  if (nextPath !== "/vault") url.searchParams.set("next", nextPath);
  const res = NextResponse.redirect(url);
  res.cookies.delete(GOOGLE_OAUTH_COOKIE_NAME);
  return res;
}

function timingSafeMatch(a: string, b: string): boolean {
  const bufA = Buffer.from(a, "utf8");
  const bufB = Buffer.from(b, "utf8");
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export async function GET(req: NextRequest) {
  const clientId = process.env.GOOGLE_CLIENT_ID?.trim();
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET?.trim();
  if (!clientId || !clientSecret) {
    return redirectWithError(req, "google_not_configured");
  }

  const oauthError = req.nextUrl.searchParams.get("error");
  if (oauthError) {
    return redirectWithError(req, "google_denied");
  }

  const code = req.nextUrl.searchParams.get("code") ?? "";
  const returnedState = req.nextUrl.searchParams.get("state") ?? "";
  const rawCookie = req.cookies.get(GOOGLE_OAUTH_COOKIE_NAME)?.value ?? "";

  if (!code || !returnedState || !rawCookie) {
    return redirectWithError(req, "google_state");
  }

  let stored: {
    state: string;
    codeVerifier: string;
    next: string;
    marketingOptIn?: boolean;
  };
  try {
    stored = JSON.parse(Buffer.from(rawCookie, "base64url").toString("utf8"));
  } catch {
    return redirectWithError(req, "google_state");
  }

  const nextPath = sanitizeNextRedirect(stored.next, "/vault");
  if (!stored.state || !timingSafeMatch(returnedState, stored.state)) {
    return redirectWithError(req, "google_state", nextPath);
  }

  const appUrl = (process.env.APP_URL ?? req.nextUrl.origin).replace(/\/+$/, "");
  const redirectUri = `${appUrl}/api/auth/google/callback`;

  try {
    const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        code,
        client_id: clientId,
        client_secret: clientSecret,
        redirect_uri: redirectUri,
        grant_type: "authorization_code",
        code_verifier: stored.codeVerifier,
      }),
    });

    if (!tokenRes.ok) {
      return redirectWithError(req, "google_failed", nextPath);
    }

    const tokenData = (await tokenRes.json()) as {
      access_token?: string;
      refresh_token?: string;
      expires_in?: number;
      id_token?: string;
    };

    if (!tokenData.access_token) {
      return redirectWithError(req, "google_failed", nextPath);
    }

    const userInfoRes = await fetch(
      "https://openidconnect.googleapis.com/v1/userinfo",
      {
        headers: { Authorization: `Bearer ${tokenData.access_token}` },
      }
    );

    if (!userInfoRes.ok) {
      return redirectWithError(req, "google_failed", nextPath);
    }

    const profile = (await userInfoRes.json()) as {
      sub?: string;
      email?: string;
      email_verified?: boolean;
      name?: string;
    };

    if (!profile.sub || !profile.email || !profile.email_verified) {
      return redirectWithError(req, "google_unverified", nextPath);
    }

    const marketingOptIn = Boolean(stored.marketingOptIn);
    const session = await findOrCreateGoogleUser({
      googleAccountId: profile.sub,
      email: profile.email,
      name: profile.name ?? null,
      marketingOptIn,
      accessToken: tokenData.access_token,
      refreshToken: tokenData.refresh_token,
      expiresIn: tokenData.expires_in,
      idToken: tokenData.id_token,
    });

    if (marketingOptIn) {
      await prisma.emailSignup
        .upsert({
          where: { email: profile.email.toLowerCase() },
          update: { marketingOptIn: true },
          create: {
            email: profile.email.toLowerCase(),
            source: "google",
            marketingOptIn: true,
          },
        })
        .catch(() => {});

      await syncResendAudienceContact({
        email: profile.email,
        name: profile.name ?? null,
        subscribed: true,
      });
    }

    const res = NextResponse.redirect(new URL(nextPath, req.url));
    res.cookies.delete(GOOGLE_OAUTH_COOKIE_NAME);
    attachUserSessionCookie(res, session.sessionToken, session.expiresAt);
    return res;
  } catch (err) {
    console.error("[auth:google] callback error:", err);
    return redirectWithError(req, "google_failed", nextPath);
  }
}
