import { cookies } from "next/headers";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  ADMIN_PENDING_TOTP_COOKIE_NAME,
  ADMIN_SESSION_COOKIE_NAME,
  attachAdminSessionCookie,
  getAdminEncryptionSecret,
  getCurrentAdminSession,
  verifyOrEnrollAdminTotp,
} from "@/lib/admin/auth";
import { getAdminUiBasePath, isRequestOnAdminHost } from "@/lib/admin/gate";
import { decryptAdminSecret } from "@/lib/admin/totp";
import { verifySameOriginCsrf } from "@/lib/auth/session";
import { checkSlidingMemoryRateLimit, getClientIp } from "@/lib/rate-limit";

const TotpVerifySchema = z.object({
  code: z.string().trim().min(6).max(16),
});

export async function POST(req: NextRequest) {
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
  if (
    !isRequestOnAdminHost(host, process.env.ADMIN_HOST) ||
    !verifySameOriginCsrf(req)
  ) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const session = await getCurrentAdminSession();
  if (!session) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const ip = getClientIp(req);
  const ipLimit = checkSlidingMemoryRateLimit({
    key: `admin-totp:ip:${ip}`,
    limit: 20,
    windowMs: 15 * 60 * 1000,
  });
  if (!ipLimit.allowed) {
    return NextResponse.json(
      { error: "Too many verification attempts. Wait 15 minutes." },
      { status: 429 }
    );
  }

  const body = await req.json();
  const parsed = TotpVerifySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Enter a 6-digit authenticator code or recovery code." },
      { status: 400 }
    );
  }

  const cookieStore = await cookies();
  let pendingTotpSecret: string | undefined;
  if (!session.totpEnabled) {
    const encryptedPending = cookieStore.get(
      ADMIN_PENDING_TOTP_COOKIE_NAME
    )?.value;
    if (encryptedPending) {
      try {
        pendingTotpSecret = decryptAdminSecret(
          encryptedPending,
          getAdminEncryptionSecret()
        );
      } catch {
        pendingTotpSecret = undefined;
      }
    }
  }

  const result = await verifyOrEnrollAdminTotp({
    session,
    code: parsed.data.code,
    pendingTotpSecret,
    ip,
  });

  if (!result.ok) {
    return NextResponse.json(
      { error: result.error },
      { status: result.locked ? 429 : 401 }
    );
  }

  const res = NextResponse.json({
    ok: true,
    recoveryCodes: result.recoveryCodes,
    redirectTo: getAdminUiBasePath(),
  });
  const currentSessionCookie = cookieStore.get(ADMIN_SESSION_COOKIE_NAME)?.value;
  if (currentSessionCookie) {
    attachAdminSessionCookie(res, currentSessionCookie, result.expiresAt);
  }
  res.cookies.delete(ADMIN_PENDING_TOTP_COOKIE_NAME);
  return res;
}
