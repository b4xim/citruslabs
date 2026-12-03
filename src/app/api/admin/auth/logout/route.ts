import { NextRequest, NextResponse } from "next/server";
import {
  ADMIN_PENDING_TOTP_COOKIE_NAME,
  ADMIN_SESSION_COOKIE_NAME,
  deleteAdminSessionByCookie,
} from "@/lib/admin/auth";
import { isRequestOnAdminHost } from "@/lib/admin/gate";
import { verifySameOriginCsrf } from "@/lib/auth/session";

export async function POST(req: NextRequest) {
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
  if (
    !isRequestOnAdminHost(host, process.env.ADMIN_HOST) ||
    !verifySameOriginCsrf(req)
  ) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  await deleteAdminSessionByCookie(req);
  const res = NextResponse.json({ ok: true });
  res.cookies.delete(ADMIN_SESSION_COOKIE_NAME);
  res.cookies.delete(ADMIN_PENDING_TOTP_COOKIE_NAME);
  return res;
}
