import { NextRequest, NextResponse } from "next/server";
import QRCode from "qrcode";
import {
  ADMIN_PENDING_TOTP_COOKIE_NAME,
  getAdminEncryptionSecret,
  getCurrentAdminSession,
} from "@/lib/admin/auth";
import { isRequestOnAdminHost } from "@/lib/admin/gate";
import {
  buildTotpUri,
  encryptAdminSecret,
  generateTotpSecret,
} from "@/lib/admin/totp";
import { verifySameOriginCsrf } from "@/lib/auth/session";

export async function POST(req: NextRequest) {
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
  if (
    !isRequestOnAdminHost(host, process.env.ADMIN_HOST) ||
    !verifySameOriginCsrf(req)
  ) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const session = await getCurrentAdminSession();
  if (!session || session.totpEnabled) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const secretBase32 = generateTotpSecret();
  const otpauthUri = buildTotpUri({
    secret: secretBase32,
    email: session.email,
  });
  const qrDataUrl = await QRCode.toDataURL(otpauthUri, {
    width: 220,
    margin: 1,
  });

  const encryptedPending = encryptAdminSecret(
    secretBase32,
    getAdminEncryptionSecret()
  );

  const res = NextResponse.json({
    qrDataUrl,
    manualSecret: secretBase32,
  });

  res.cookies.set(ADMIN_PENDING_TOTP_COOKIE_NAME, encryptedPending, {
    httpOnly: true,
    sameSite: "strict",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 600,
  });

  return res;
}
