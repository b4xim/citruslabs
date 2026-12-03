import { NextRequest, NextResponse } from "next/server";
import { getStorageDriver } from "@/lib/storage";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ key: string[] }> }
) {
  try {
    const { key } = await context.params;
    const joinedKey = key.join("/");
    const storage = getStorageDriver();

    if (storage.driverName !== "local") {
      return NextResponse.json(
        { error: "Public media proxy is only active for local storage driver." },
        { status: 404 }
      );
    }

    const obj = await storage.getObject("public", joinedKey);

    return new NextResponse(new Uint8Array(obj.body), {
      status: 200,
      headers: {
        "Content-Type": obj.contentType,
        "Content-Length": String(obj.sizeBytes),
        "Cache-Control": "public, max-age=86400",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch {
    return NextResponse.json({ error: "Asset not found" }, { status: 404 });
  }
}
