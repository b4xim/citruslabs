import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  ADMIN_SESSION_COOKIE_NAME,
  authenticateAdminWithPassword,
} from "@/lib/admin/auth";
import { getAdminUiBasePath, isRequestOnAdminHost } from "@/lib/admin/gate";
import { verifySameOriginCsrf } from "@/lib/auth/session";
import { checkSlidingMemoryRateLimit, getClientIp } from "@/lib/rate-limit";

const AdminPasswordLoginSchema = z.object({
  userId: z.string().trim().min(1, "Enter your admin user ID."),
  password: z.string().min(1, "Enter your password."),
});

export async function POST(req: NextRequest) {
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
  if (!isRequestOnAdminHost(host, process.env.ADMIN_HOST)) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  if (!verifySameOriginCsrf(req)) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const ip = getClientIp(req);
  const ipLimit = checkSlidingMemoryRateLimit({
    key: `admin-login:ip:${ip}`,
    limit: 15,
    windowMs: 15 * 60 * 1000,
  });
  if (!ipLimit.allowed) {
    return NextResponse.json(
      { error: "Too many sign-in attempts. Try again later." },
      { status: 429 }
    );
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }

  const parsed = AdminPasswordLoginSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid credentials." },
      { status: 400 }
    );
  }

  const result = await authenticateAdminWithPassword({
    userId: parsed.data.userId,
    password: parsed.data.password,
    ip,
  });

  if (!result.ok) {
    return NextResponse.json(
      { error: result.error },
      { status: result.locked ? 423 : 401 }
    );
  }

  const basePath = getAdminUiBasePath();
  const res = NextResponse.json({
    ok: true,
    redirectTo: `${basePath}/totp`,
  });

  res.cookies.set(ADMIN_SESSION_COOKIE_NAME, result.sessionToken, {
    httpOnly: true,
    sameSite: "strict",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    expires: result.expiresAt,
  });

  return res;
}
