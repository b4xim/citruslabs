# CitrusLabs Private Admin Security & Network Hardening

## Defense-in-Depth Layers

1. **Subdomain Isolation (`ADMIN_HOST`) & Secret Prefix (`ADMIN_PATH_PREFIX`):**
   - Requests to `/admin*` or `/api/admin*` on any host other than `ADMIN_HOST` receive `404 Not Found` directly from Next.js middleware.
   - When `ADMIN_PATH_PREFIX` is set (e.g. `ops-8f3c2a`), direct `/admin` and `/api/admin` paths also return `404`, and only `https://<ADMIN_HOST>/<ADMIN_PATH_PREFIX>/...` resolves.
   - `/robots.txt` on `ADMIN_HOST` returns `Disallow: /`, and all responses include `X-Robots-Tag: noindex, nofollow, noarchive`.

2. **Allow-Listed Magic Link + Mandatory TOTP 2FA:**
   - Only emails listed in `ADMIN_EMAILS` can generate a 10-minute single-use login link. Non-allow-listed emails receive a generic `200` response without sending mail or leaking membership.
   - Sessions expire after 12 hours, use `httpOnly` + `SameSite=Strict` cookies, and require a verified TOTP code (or single-use recovery code).
   - 5 consecutive failed TOTP attempts lock the admin account for 15 minutes and log `admin.totp_locked` to `admin_audit_log`.

3. **Audit Logging:**
   - Every login, TOTP enrollment, failure/lockout, logout, and mutating admin action writes `(admin_email, action, target, metadata, ip, timestamp)` to `admin_audit_log`.

---

## Network Access Options (Choose One)

### Option A: Caddy IP Allowlist
Use [Caddyfile.admin.example](../Caddyfile.admin.example) and uncomment `@not_allowed not remote_ip {$ADMIN_ALLOWED_IPS}` with your home/VPN CIDR in `.env`. Unauthorized IPs receive `404`.

### Option B: Tailscale / WireGuard (Recommended for Zero Public Exposure)
1. Install Tailscale or WireGuard on your OCI Ubuntu VM.
2. Bind the admin Caddy block to your Tailscale/WireGuard interface IP only (e.g. `bind 100.x.y.z` in Caddy, or expose admin via Tailscale Serve / private DNS) instead of public ports `80/443`.
3. Public internet scanners cannot reach `ADMIN_HOST` at all.

### Option C: Cloudflare Access (Zero Trust)
1. Proxy `admin.yourdomain.com` through Cloudflare (orange cloud) and restrict OCI Security List ingress on `80/443` to Cloudflare IP ranges.
2. Create a Cloudflare Access Self-Hosted application for `admin.yourdomain.com` requiring email OTP / IdP SSO before traffic reaches Caddy.
3. Keep CitrusLabs' own allow-list + TOTP enabled as a second independent layer.
