import { NextRequest, NextResponse } from "next/server";
import {
  ADMIN_SESSION_COOKIE_NAME,
  verifyAdminMagicLinkAndCreateSession,
} from "@/lib/admin/auth";
import { getAdminUiBasePath, isRequestOnAdminHost } from "@/lib/admin/gate";
import { getClientIp } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
  if (!isRequestOnAdminHost(host, process.env.ADMIN_HOST)) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const token = req.nextUrl.searchParams.get("token") ?? "";
  const email = req.nextUrl.searchParams.get("email") ?? "";
  const basePath = getAdminUiBasePath();

  if (!token || !email) {
    return NextResponse.redirect(
      new URL(`${basePath}/login?error=invalid`, req.url)
    );
  }

  const session = await verifyAdminMagicLinkAndCreateSession({
    email,
    rawToken: token,
    ip: getClientIp(req),
  });

  if (!session) {
    return NextResponse.redirect(
      new URL(`${basePath}/login?error=expired`, req.url)
    );
  }

  const res = NextResponse.redirect(new URL(`${basePath}/totp`, req.url));
  res.cookies.set(ADMIN_SESSION_COOKIE_NAME, session.sessionToken, {
    httpOnly: true,
    sameSite: "strict",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    expires: session.expiresAt,
  });

  return res;
}
