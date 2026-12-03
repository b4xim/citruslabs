import { NextRequest, NextResponse } from "next/server";
import {
  SESSION_COOKIE_NAME,
  verifyMagicLinkAndCreateSession,
} from "@/lib/auth/session";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const token = req.nextUrl.searchParams.get("token") ?? "";
  const email = req.nextUrl.searchParams.get("email") ?? "";
  const nextRaw = req.nextUrl.searchParams.get("next") ?? "/vault";

  const safeNext =
    nextRaw.startsWith("/") && !nextRaw.startsWith("//") ? nextRaw : "/vault";

  if (!token || !email) {
    return NextResponse.redirect(new URL("/login?error=invalid_link", req.url));
  }

  const session = await verifyMagicLinkAndCreateSession({
    email,
    rawToken: token,
  });

  if (!session) {
    return NextResponse.redirect(new URL("/login?error=expired_link", req.url));
  }

  const res = NextResponse.redirect(new URL(safeNext, req.url));
  res.cookies.set(SESSION_COOKIE_NAME, session.sessionToken, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    expires: session.expiresAt,
  });

  return res;
}
