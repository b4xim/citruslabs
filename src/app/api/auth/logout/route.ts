import { NextRequest, NextResponse } from "next/server";
import {
  deleteSessionByCookie,
  SESSION_COOKIE_NAME,
  verifySameOriginCsrf,
} from "@/lib/auth/session";

export async function POST(req: NextRequest) {
  if (!verifySameOriginCsrf(req)) {
    return NextResponse.json({ error: "Invalid origin" }, { status: 403 });
  }

  await deleteSessionByCookie();
  const res = NextResponse.json({ ok: true });
  res.cookies.delete(SESSION_COOKIE_NAME);
  return res;
}
