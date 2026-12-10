export type AdminGateDecision =
  | { action: "allow_public" }
  | { action: "allow_admin_asset" }
  | { action: "allow_admin" }
  | { action: "admin_robots" }
  | { action: "rewrite"; targetPath: string }
  | { action: "block_404" };

export function normalizeAdminPrefix(rawPrefix?: string | null): string {
  const cleaned = (rawPrefix ?? "").trim().replace(/^\/+|\/+$/g, "");
  return cleaned ? `/${cleaned}` : "";
}

export function isRequestOnAdminHost(
  requestHostHeader: string | null | undefined,
  configuredAdminHost: string | null | undefined
): boolean {
  const adminHost = (configuredAdminHost ?? "").trim().toLowerCase();
  if (!adminHost || !requestHostHeader) return false;

  const reqHost = requestHostHeader.trim().toLowerCase();
  if (adminHost.includes(":")) {
    return reqHost === adminHost;
  }

  const reqHostnameOnly = reqHost.split(":")[0];
  return reqHostnameOnly === adminHost;
}

export function getAdminUiBasePath(
  rawPrefix: string | undefined = process.env.ADMIN_PATH_PREFIX
): string {
  const prefix = normalizeAdminPrefix(rawPrefix);
  return prefix || "/admin";
}

export function getAdminApiBasePath(
  rawPrefix: string | undefined = process.env.ADMIN_PATH_PREFIX
): string {
  const prefix = normalizeAdminPrefix(rawPrefix);
  return prefix ? `${prefix}/api` : "/api/admin";
}

export function evaluateAdminGate(params: {
  host: string | null | undefined;
  pathname: string;
  adminHost: string | null | undefined;
  adminPathPrefix?: string | null;
}): AdminGateDecision {
  const { pathname } = params;
  const prefix = normalizeAdminPrefix(params.adminPathPrefix);
  const onAdminHost = isRequestOnAdminHost(params.host, params.adminHost);

  const isInternalAdminPath =
    pathname === "/admin" ||
    pathname.startsWith("/admin/") ||
    pathname === "/api/admin" ||
    pathname.startsWith("/api/admin/");

  const isPrefixPath =
    Boolean(prefix) &&
    (pathname === prefix || pathname.startsWith(`${prefix}/`));

  if (!onAdminHost) {
    if (isInternalAdminPath || isPrefixPath) {
      return { action: "block_404" };
    }
    return { action: "allow_public" };
  }

  // Request is on ADMIN_HOST
  if (pathname === "/robots.txt") {
    return { action: "admin_robots" };
  }

  if (
    pathname.startsWith("/_next") ||
    pathname.startsWith("/brand/") ||
    pathname.startsWith("/pwa/") ||
    pathname.startsWith("/api/media/") ||
    pathname === "/favicon.ico" ||
    pathname === "/icon.png" ||
    pathname === "/apple-icon.png" ||
    pathname === "/sw.js"
  ) {
    return { action: "allow_admin_asset" };
  }

  if (prefix) {
    // When ADMIN_PATH_PREFIX is configured, direct /admin or /api/admin access must 404
    if (isInternalAdminPath) {
      return { action: "block_404" };
    }
    if (!isPrefixPath) {
      return { action: "block_404" };
    }
    if (pathname === prefix || pathname === `${prefix}/`) {
      return { action: "rewrite", targetPath: "/admin" };
    }
    const rest = pathname.slice(prefix.length);
    if (rest === "/api" || rest.startsWith("/api/")) {
      return {
        action: "rewrite",
        targetPath: `/api/admin${rest.slice("/api".length)}`,
      };
    }
    return { action: "rewrite", targetPath: `/admin${rest}` };
  }

  // No prefix: root "/" on ADMIN_HOST maps to /admin; /admin* and /api/admin* allowed
  if (pathname === "/") {
    return { action: "rewrite", targetPath: "/admin" };
  }
  if (isInternalAdminPath) {
    return { action: "allow_admin" };
  }

  return { action: "block_404" };
}
