import { NextRequest, NextResponse } from "next/server";
import { evaluateAdminGate } from "@/lib/admin/gate";

function applyAdminSecurityHeaders(
  res: NextResponse,
  cacheControl = "no-store, private"
): NextResponse {
  res.headers.set("X-Robots-Tag", "noindex, nofollow, noarchive");
  res.headers.set("Cache-Control", cacheControl);
  res.headers.set("X-Frame-Options", "DENY");
  res.headers.set("X-Content-Type-Options", "nosniff");
  res.headers.set("Referrer-Policy", "no-referrer");
  return res;
}

export function middleware(req: NextRequest) {
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
  const decision = evaluateAdminGate({
    host,
    pathname: req.nextUrl.pathname,
    adminHost: process.env.ADMIN_HOST,
    adminPathPrefix: process.env.ADMIN_PATH_PREFIX,
  });

  switch (decision.action) {
    case "allow_public":
    case "allow_admin_asset":
      return NextResponse.next();

    case "block_404":
      return new NextResponse("Not Found", {
        status: 404,
        headers: {
          "Content-Type": "text/plain; charset=utf-8",
          "X-Robots-Tag": "noindex, nofollow",
        },
      });

    case "admin_robots":
      return applyAdminSecurityHeaders(
        new NextResponse("User-agent: *\nDisallow: /\n", {
          status: 200,
          headers: { "Content-Type": "text/plain; charset=utf-8" },
        })
      );

    case "allow_admin":
      return applyAdminSecurityHeaders(
        NextResponse.next(),
        req.nextUrl.pathname === "/admin/manifest.webmanifest"
          ? "private, max-age=3600"
          : "no-store, private"
      );

    case "rewrite": {
      const targetUrl = req.nextUrl.clone();
      targetUrl.pathname = decision.targetPath;
      return applyAdminSecurityHeaders(
        NextResponse.rewrite(targetUrl),
        decision.targetPath === "/admin/manifest.webmanifest"
          ? "private, max-age=3600"
          : "no-store, private"
      );
    }
  }
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
