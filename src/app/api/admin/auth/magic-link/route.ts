import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createAdminMagicLinkToken } from "@/lib/admin/auth";
import { getAdminApiBasePath, isRequestOnAdminHost } from "@/lib/admin/gate";
import { verifySameOriginCsrf } from "@/lib/auth/session";
import { sendEmail } from "@/lib/email";
import { checkSlidingMemoryRateLimit, getClientIp } from "@/lib/rate-limit";

const AdminLoginSchema = z.object({
  email: z.string().trim().email("Enter a valid email address.").toLowerCase(),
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
    limit: 10,
    windowMs: 60 * 60 * 1000,
  });
  if (!ipLimit.allowed) {
    return NextResponse.json(
      { error: "Too many sign-in requests. Try again later." },
      { status: 429 }
    );
  }

  const body = await req.json();
  const parsed = AdminLoginSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid email." },
      { status: 400 }
    );
  }

  const email = parsed.data.email;
  const emailLimit = checkSlidingMemoryRateLimit({
    key: `admin-login:email:${email}`,
    limit: 5,
    windowMs: 60 * 60 * 1000,
  });

  if (emailLimit.allowed) {
    const token = await createAdminMagicLinkToken(email);
    if (token) {
      const proto = req.headers.get("x-forwarded-proto") ?? "https";
      const adminOrigin = host ? `${proto}://${host}` : req.nextUrl.origin;
      const verifyUrl = `${adminOrigin}${getAdminApiBasePath()}/auth/verify?token=${encodeURIComponent(
        token.rawToken
      )}&email=${encodeURIComponent(email)}`;

      await sendEmail({
        to: email,
        subject: "CitrusLabs Admin Sign-In Link",
        text: `Use this single-use admin sign-in link (expires in 10 minutes):\n\n${verifyUrl}`,
        html: `<p>Use this single-use admin sign-in link (expires in 10 minutes):</p><p><a href="${verifyUrl}">${verifyUrl}</a></p>`,
      });

      if (
        process.env.NODE_ENV !== "production" &&
        !process.env.RESEND_API_KEY &&
        !process.env.SMTP_USER
      ) {
        console.info(`[admin:dev-magic-link] ${email} -> ${verifyUrl}`);
      }
    }
  }

  // Never disclose allow-list membership
  return NextResponse.json({
    ok: true,
    message:
      "If this address is on the admin allow-list, a single-use sign-in link has been sent.",
  });
}
