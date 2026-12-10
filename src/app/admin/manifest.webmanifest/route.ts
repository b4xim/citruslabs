import { NextRequest, NextResponse } from "next/server";
import { getAdminUiBasePath, isRequestOnAdminHost } from "@/lib/admin/gate";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
  if (!isRequestOnAdminHost(host, process.env.ADMIN_HOST)) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const uiBase = getAdminUiBasePath();

  const body = {
    name: "CitrusLabs Admin",
    short_name: "Citrus Admin",
    description: "Private CitrusLabs operations, analytics, and library console.",
    id: uiBase,
    start_url: uiBase,
    scope: uiBase,
    display: "standalone",
    orientation: "portrait",
    background_color: "#0B0B0B",
    theme_color: "#0B0B0B",
    icons: [
      {
        src: "/pwa/admin-icon-192.png",
        sizes: "192x192",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/pwa/admin-icon-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "any",
      },
    ],
  };

  return new NextResponse(JSON.stringify(body), {
    status: 200,
    headers: {
      "Content-Type": "application/manifest+json; charset=utf-8",
      "Cache-Control": "private, max-age=3600",
      "X-Robots-Tag": "noindex, nofollow, noarchive",
    },
  });
}
