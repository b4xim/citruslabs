import { NextRequest, NextResponse } from "next/server";
import { getStorageDriver, verifySignedDownloadToken } from "@/lib/storage";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const token = req.nextUrl.searchParams.get("token") ?? "";
  if (!token) {
    return NextResponse.json({ error: "Missing download token." }, { status: 400 });
  }

  const storage = getStorageDriver();
  if (storage.driverName !== "local") {
    return NextResponse.json(
      { error: "Local signed download route is inactive for S3 driver." },
      { status: 404 }
    );
  }

  const secret =
    process.env.STORAGE_SIGNING_SECRET ??
    (process.env.NODE_ENV !== "production"
      ? "dev-only-insecure-storage-signing-secret"
      : "");

  const verified = verifySignedDownloadToken({ token, secret });
  if (!verified.valid) {
    const status = verified.reason === "expired" ? 403 : 403;
    return NextResponse.json(
      { error: `Download link ${verified.reason}. Please request a new link.` },
      { status }
    );
  }

  try {
    const obj = await storage.getObject("private", verified.payload.key);
    const filename = (verified.payload.filename ?? "citruslabs-wallpaper.jpg").replace(
      /["\\/\r\n]/g,
      "_"
    );

    return new NextResponse(new Uint8Array(obj.body), {
      status: 200,
      headers: {
        "Content-Type": obj.contentType,
        "Content-Length": String(obj.sizeBytes),
        "Content-Disposition": `attachment; filename="${filename}"`,
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch {
    return NextResponse.json(
      { error: "Master file not found in private storage." },
      { status: 404 }
    );
  }
}
