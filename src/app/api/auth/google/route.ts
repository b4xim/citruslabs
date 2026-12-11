import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import {
  GOOGLE_OAUTH_COOKIE_NAME,
  sanitizeNextRedirect,
} from "@/lib/auth/session";

export async function GET(req: NextRequest) {
  const clientId = process.env.GOOGLE_CLIENT_ID?.trim();
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET?.trim();
  const nextPath = sanitizeNextRedirect(
    req.nextUrl.searchParams.get("next"),
    "/vault"
  );
  const marketingOptIn = req.nextUrl.searchParams.get("marketing") === "1";

  if (!clientId || !clientSecret) {
    return NextResponse.redirect(
      new URL(
        `/login?error=google_not_configured&next=${encodeURIComponent(nextPath)}`,
        req.url
      )
    );
  }

  const appUrl = (process.env.APP_URL ?? req.nextUrl.origin).replace(/\/+$/, "");
  const redirectUri = `${appUrl}/api/auth/google/callback`;

  const state = crypto.randomBytes(24).toString("hex");
  const codeVerifier = crypto.randomBytes(32).toString("base64url");
  const codeChallenge = crypto
    .createHash("sha256")
    .update(codeVerifier, "utf8")
    .digest("base64url");

  const googleAuthUrl = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  googleAuthUrl.searchParams.set("client_id", clientId);
  googleAuthUrl.searchParams.set("redirect_uri", redirectUri);
  googleAuthUrl.searchParams.set("response_type", "code");
  googleAuthUrl.searchParams.set("scope", "openid email profile");
  googleAuthUrl.searchParams.set("state", state);
  googleAuthUrl.searchParams.set("code_challenge", codeChallenge);
  googleAuthUrl.searchParams.set("code_challenge_method", "S256");
  googleAuthUrl.searchParams.set("prompt", "select_account");

  const payload = Buffer.from(
    JSON.stringify({ state, codeVerifier, next: nextPath, marketingOptIn }),
    "utf8"
  ).toString("base64url");

  const res = NextResponse.redirect(googleAuthUrl);
  res.cookies.set(GOOGLE_OAUTH_COOKIE_NAME, payload, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 600,
  });

  return res;
}
