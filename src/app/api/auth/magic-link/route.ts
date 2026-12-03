import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  createMagicLinkToken,
  verifySameOriginCsrf,
} from "@/lib/auth/session";
import { sendEmail } from "@/lib/email";
import { buildMagicLinkEmail } from "@/lib/email/templates";
import { checkSlidingMemoryRateLimit, getClientIp } from "@/lib/rate-limit";

const MagicLinkSchema = z.object({
  email: z
    .string()
    .trim()
    .email("Please enter a valid email address.")
    .toLowerCase(),
  next: z.string().optional(),
});

export async function POST(req: NextRequest) {
  if (!verifySameOriginCsrf(req)) {
    return NextResponse.json({ error: "Invalid origin" }, { status: 403 });
  }

  const ip = getClientIp(req);
  const ipLimit = checkSlidingMemoryRateLimit({
    key: `magic-link:ip:${ip}`,
    limit: 15,
    windowMs: 60 * 60 * 1000,
  });
  if (!ipLimit.allowed) {
    return NextResponse.json(
      { error: "Too many sign-in requests. Please wait before trying again." },
      { status: 429 }
    );
  }

  const body = await req.json();
  const parsed = MagicLinkSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid email address." },
      { status: 400 }
    );
  }

  const emailLimit = checkSlidingMemoryRateLimit({
    key: `magic-link:email:${parsed.data.email}`,
    limit: 6,
    windowMs: 60 * 60 * 1000,
  });
  if (!emailLimit.allowed) {
    return NextResponse.json(
      { error: "Too many sign-in links sent to this email. Check your inbox." },
      { status: 429 }
    );
  }

  const { rawToken } = await createMagicLinkToken(parsed.data.email);
  const appUrl = (process.env.APP_URL ?? req.nextUrl.origin).replace(/\/+$/, "");

  const nextPath =
    parsed.data.next && parsed.data.next.startsWith("/") && !parsed.data.next.startsWith("//")
      ? parsed.data.next
      : "/vault";

  const magicLinkUrl = `${appUrl}/api/auth/verify?token=${encodeURIComponent(
    rawToken
  )}&email=${encodeURIComponent(parsed.data.email)}&next=${encodeURIComponent(
    nextPath
  )}`;

  const mail = buildMagicLinkEmail({ magicLinkUrl });
  await sendEmail({
    to: parsed.data.email,
    ...mail,
  });

  // In non-production console fallback, log link clearly to server stdout for local testing
  if (process.env.NODE_ENV !== "production" && !process.env.RESEND_API_KEY && !process.env.SMTP_USER) {
    console.info(`[auth:dev-magic-link] ${parsed.data.email} -> ${magicLinkUrl}`);
  }

  return NextResponse.json({
    ok: true,
    message: "Check your email for a single-use sign-in link (expires in 15 minutes).",
  });
}
