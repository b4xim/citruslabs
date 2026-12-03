import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  attachUserSessionCookie,
  authenticateUserWithPassword,
  sanitizeNextRedirect,
  verifySameOriginCsrf,
} from "@/lib/auth/session";
import { checkSlidingMemoryRateLimit, getClientIp } from "@/lib/rate-limit";
import { maintenanceJsonResponseIfActive } from "@/lib/settings";

const LoginSchema = z.object({
  email: z
    .string()
    .trim()
    .email("Please enter a valid email address.")
    .toLowerCase(),
  password: z.string().min(1, "Enter your password."),
  next: z.string().optional(),
});

export async function POST(req: NextRequest) {
  const maint = await maintenanceJsonResponseIfActive();
  if (maint) return maint;

  if (!verifySameOriginCsrf(req)) {
    return NextResponse.json({ error: "Invalid origin" }, { status: 403 });
  }

  const ip = getClientIp(req);
  const ipLimit = checkSlidingMemoryRateLimit({
    key: `user-login:ip:${ip}`,
    limit: 25,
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

  const parsed = LoginSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid email or password." },
      { status: 400 }
    );
  }

  const emailLimit = checkSlidingMemoryRateLimit({
    key: `user-login:email:${parsed.data.email}`,
    limit: 12,
    windowMs: 15 * 60 * 1000,
  });
  if (!emailLimit.allowed) {
    return NextResponse.json(
      { error: "Too many sign-in attempts for this account. Wait a few minutes." },
      { status: 429 }
    );
  }

  const result = await authenticateUserWithPassword({
    email: parsed.data.email,
    password: parsed.data.password,
  });

  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: 401 });
  }

  const nextPath = sanitizeNextRedirect(parsed.data.next, "/vault");
  const res = NextResponse.json({ ok: true, redirectTo: nextPath });
  attachUserSessionCookie(res, result.sessionToken, result.expiresAt);
  return res;
}
