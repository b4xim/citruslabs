# CitrusLabs — Production Go-Live & Infrastructure Setup Guide

Complete production setup checklist covering **Oracle Cloud (OCI)**, **Cloudflare**, **Dodo Payments**, **YouPI-PG**, **Google OAuth**, **Transactional & Promotional Email**, and **Superadmin First-Run**.

---

## 1. Prepare Production `.env` Secrets

Never commit `.env` to git. Generate strong random values on your workstation or OCI VM:

```bash
# Run twice for AUTH_SECRET and STORAGE_SIGNING_SECRET, plus once for POSTGRES_PASSWORD
openssl rand -hex 32
```

Set these core variables in `.env`:

```env
NODE_ENV=production
APP_URL=https://yourdomain.com
SITE_ADDRESS=yourdomain.com

POSTGRES_USER=citruslabs_prod
POSTGRES_PASSWORD=<generated-strong-password>
POSTGRES_DB=citruslabs_prod
DATABASE_URL=postgresql://citruslabs_prod:<generated-strong-password>@db:5432/citruslabs_prod?schema=public

AUTH_SECRET=<32-byte-hex-secret>
STORAGE_SIGNING_SECRET=<different-32-byte-hex-secret>
SIGNED_URL_TTL_SECONDS=300

SUPPORT_EMAIL=support@yourdomain.com
```

### Generate an `scrypt` Admin Password Hash (Recommended)

Instead of storing plaintext `ADMIN_PASSWORD` in production `.env`, generate an `scrypt:<salt>:<hex>` hash locally:

```bash
node -e '
const crypto = require("crypto");
const pw = process.argv[1];
const salt = crypto.randomBytes(16).toString("hex");
const hash = crypto.scryptSync(pw, salt, 64).toString("hex");
console.log(`scrypt:${salt}:${hash}`);
' "YOUR_STRONG_ADMIN_PASSWORD"
```

Set in `.env`:

```env
ADMIN_HOST=admin.yourdomain.com
ADMIN_PATH_PREFIX=ops-<random-slug>
ADMIN_EMAILS=founder@yourdomain.com
ADMIN_USERNAME=founder
ADMIN_PASSWORD=scrypt:<salt>:<hex>
```

> Direct requests to `/admin` return **404**. With `ADMIN_PATH_PREFIX`, your admin URL becomes `https://admin.yourdomain.com/ops-<random-slug>`.

---

## 2. Oracle Cloud Infrastructure (OCI) Setup

### A. Compute VM & OS Hardening
1. Create an **OCI Compute Instance** in a public subnet with a reserved **Public IPv4**:
   - **Image:** Ubuntu 24.04 LTS
   - **Shape:** `VM.Standard.A1.Flex` (2 OCPU / 12 GB RAM Arm) or `VM.Standard.E4.Flex` (1–2 OCPU / 4–8 GB RAM)
2. SSH in and install Docker, firewall tools, and `fail2ban`:
   ```bash
   sudo apt-get update && sudo apt-get upgrade -y
   sudo apt-get install -y ca-certificates curl gnupg git fail2ban iptables-persistent
   curl -fsSL https://get.docker.com | sudo sh
   sudo usermod -aG docker $USER
   newgrp docker
   ```
3. Disable SSH password login in `/etc/ssh/sshd_config` (`PasswordAuthentication no`) and restart `ssh`.

### B. OCI VCN Security List + Ubuntu Host Firewall
Both OCI's cloud Security List and Ubuntu's host `iptables` must allow ports `80` and `443`:

1. **OCI Console → Networking → Virtual Cloud Networks → Security List → Ingress Rules:**
   - `0.0.0.0/0` (or Cloudflare IP ranges only — recommended) → TCP `80`, TCP `443`, UDP `443`
   - `<YOUR_HOME_OR_VPN_IP>/32` → TCP `22` (SSH only)
2. **On the Ubuntu VM (required on OCI Ubuntu images):**
   ```bash
   sudo iptables -I INPUT 6 -m state --state NEW -p tcp --dport 80 -j ACCEPT
   sudo iptables -I INPUT 6 -m state --state NEW -p tcp --dport 443 -j ACCEPT
   sudo iptables -I INPUT 6 -m state --state NEW -p udp --dport 443 -j ACCEPT
   sudo netfilter-persistent save
   ```

*(Do **not** open port `5432` or `3000`; `docker-compose.yml` binds Postgres to `127.0.0.1` only.)*

### C. OCI Object Storage (Private & Public Buckets)
1. **OCI Console → Storage → Buckets → Create Bucket:**
   - **Private Bucket (`citruslabs-wallpapers-private`):** Visibility = **Private** (stores full-resolution downloads; served only via 5-minute presigned URLs).
   - **Public Bucket (`citruslabs-wallpapers-public`):** Visibility = **Public** (object read allowed, bucket listing disabled; stores watermarked WebP previews & thumbnails).
   - Enable **Object Versioning** on both buckets.
2. Find your **Object Storage Namespace** under **Tenancy Details** and your region slug (e.g. `ap-mumbai-1`, `us-ashburn-1`).
3. Create **Customer Secret Keys** under **Identity / Profile → Customer Secret Keys → Generate Secret Key**.
4. Configure `.env`:
   ```env
   STORAGE_DRIVER=s3
   S3_ENDPOINT=https://<namespace>.compat.objectstorage.<region>.oraclecloud.com
   S3_REGION=<region>
   S3_ACCESS_KEY_ID=<customer_secret_access_key_id>
   S3_SECRET_ACCESS_KEY=<customer_secret_key>
   S3_PRIVATE_BUCKET=citruslabs-wallpapers-private
   S3_PUBLIC_BUCKET=citruslabs-wallpapers-public
   S3_PUBLIC_BASE_URL=https://objectstorage.<region>.oraclecloud.com/n/<namespace>/b/citruslabs-wallpapers-public/o
   S3_FORCE_PATH_STYLE=true
   ```

---

## 3. Cloudflare Setup (DNS, TLS, Geo-Pricing & Admin Protection)

Routing through Cloudflare is strongly recommended because it automatically provides **`CF-IPCountry` headers**, which CitrusLabs uses to automatically show **India (UPI / ₹ INR)** vs **International (Dodo / \$ USD)** pricing and lock checkout per region.

### A. DNS Records (Cloudflare Dashboard → DNS)
Point both records to your OCI VM's public IPv4 with **Proxy status = Proxied (Orange Cloud)**:
- `A` `@` (`yourdomain.com`) → `<OCI_PUBLIC_IP>` (Proxied)
- `A` `www` (`www.yourdomain.com`) → `<OCI_PUBLIC_IP>` (Proxied)
- `A` `admin` (`admin.yourdomain.com`) → `<OCI_PUBLIC_IP>` (Proxied — or keep on Tailscale private IP)

### B. SSL/TLS Settings
- Go to **SSL/TLS → Overview** and set encryption mode to **Full (strict)**.
- Enable **Always Use HTTPS** and **Automatic HTTPS Rewrites** under **SSL/TLS → Edge Certificates**.
- Configure `Caddyfile` (and append the admin block from `Caddyfile.admin.example`) so Caddy automatically provisions TLS certificates and forwards `CF-IPCountry`, `X-Forwarded-Host`, and `X-Real-IP` to Next.js.

### C. Caching & Security Rules
- **Never cache dynamic/authenticated pages or APIs:** Ensure Cloudflare **Cache Rules** bypass cache for:
  - `/api/*` (especially `/api/webhooks/*`, `/api/checkout`, `/api/auth/*`, `/api/downloads/*`)
  - `/vault`, `/account`, `/checkout*`, `/login`, `/admin*`
- **Admin Subdomain Hardening (Choose one):**
  - **Cloudflare Zero Trust Access:** Create a Self-Hosted Application for `admin.yourdomain.com` requiring OTP/Google SSO before traffic even hits Caddy, **OR**
  - **Caddy IP Allowlist:** Set `ADMIN_ALLOWED_IPS` in `.env` and uncomment the `remote_ip` block in `Caddyfile.admin.example`.

---

## 4. Dodo Payments Setup (International USD)

1. In the **Dodo Payments Dashboard**, switch from Test Mode to **Live Mode** (complete business/KYC verification first).
2. Create two one-time digital products matching your `tier_prices` DB amounts:
   - **CitrusLabs Starter** — `$9.00 USD` (`900` minor units)
   - **CitrusLabs Pro Vault** — `$24.00 USD` (`2400` minor units)
3. Under **Developer → API Keys**, generate a live API key (`DODO_API_KEY`).
4. Under **Developer → Webhooks → Add Endpoint**:
   - **URL:** `https://yourdomain.com/api/webhooks/dodo`
   - **Events to enable:** `payment.succeeded`, `payment.failed`, `refund.succeeded`, `dispute.opened`
   - Copy the signing secret (`whsec_...`) → `DODO_WEBHOOK_SECRET`.
5. Set in `.env`:
   ```env
   REFUND_POLICY=revoke
   DODO_MODE=live
   DODO_API_KEY=<live-api-key>
   DODO_WEBHOOK_SECRET=whsec_<secret>
   DODO_STARTER_PRODUCT_ID=pdt_<starter>
   DODO_PRO_PRODUCT_ID=pdt_<pro>
   PAYMENT_RAZORPAY_ENABLED=false
   ```

---

## 5. YouPI-PG Setup (India UPI / INR)

1. Deploy or configure your self-hosted **YouPI-PG** instance (e.g., `https://pay.yourdomain.in`) and verify your UPI VPA / merchant settings.
2. Register your webhook receiver URL in YouPI-PG:
   - **Webhook URL:** `https://yourdomain.com/api/webhooks/youpi`
   - Copy the webhook HMAC secret → `YOUPI_WEBHOOK_SECRET`.
3. Verify your INR tier amounts match `tier_prices` (`49900` = ₹499 Starter, `149900` = ₹1,499 Pro).
4. Set in `.env`:
   ```env
   YOUPI_API_URL=https://pay.yourdomain.in
   YOUPI_MERCHANT_ID=<merchant-id>
   YOUPI_API_KEY=<api-key>
   YOUPI_WEBHOOK_SECRET=<webhook-secret>
   YOUPI_ALLOW_OBSERVED_SUCCESS=false
   ```
   > Keep `YOUPI_ALLOW_OBSERVED_SUCCESS=false` in production so memberships unlock **strictly** on bank-reconciled `RECONCILED` settlement webhooks.

---

## 6. Google OAuth Setup (User Sign-In)

1. Open [Google Cloud Console → APIs & Services → OAuth consent screen](https://console.cloud.google.com/apis/credentials):
   - User Type: **External**
   - App name: **CitrusLabs**
   - Support email & Developer contact: your domain email
   - Authorized domains: `yourdomain.com`
   - App home page: `https://yourdomain.com`
   - Privacy Policy link: `https://yourdomain.com/privacy`
   - Terms of Service link: `https://yourdomain.com/terms`
   - Scopes: `openid`, `.../auth/userinfo.email`, `.../auth/userinfo.profile`
   - Publish App (move out of Testing mode so any user can sign in).
2. Open **Credentials → Create Credentials → OAuth Client ID → Web application**:
   - **Authorized JavaScript origins:**
     - `https://yourdomain.com`
   - **Authorized redirect URIs:**
     - `https://yourdomain.com/api/auth/google/callback`
3. Copy **Client ID** and **Client Secret** into `.env`:
   ```env
   GOOGLE_CLIENT_ID=<client-id>.apps.googleusercontent.com
   GOOGLE_CLIENT_SECRET=<client-secret>
   ```

---

## 7. Email Setup (Transactional Receipts & Promotional Campaigns)

> Oracle Cloud blocks outbound TCP port `25` by default. Always use HTTPS API (`RESEND_API_KEY`) or authenticated TLS ports `587` / `465`.

### A. Transactional Emails (Order Confirmations & Receipts)
Recommended: **Resend** (`EMAIL_PROVIDER=resend`):
1. In Resend → **Domains → Add Domain** (`yourdomain.com`, or `tx.yourdomain.com`).
2. Add the **DKIM (`TXT`)** and **SPF (`TXT`/`MX`)** DNS records Resend provides inside **Cloudflare DNS** (set DNS-only / grey cloud for `CNAME`/`MX`/`TXT`).
3. Add a **DMARC** record in Cloudflare DNS:
   - Type `TXT`, Name `_dmarc`, Value `v=DMARC1; p=quarantine; rua=mailto:dmarc@yourdomain.com`
4. Generate a Resend API Key and set in `.env`:
   ```env
   EMAIL_PROVIDER=resend
   EMAIL_FROM="CitrusLabs <no-reply@yourdomain.com>"
   RESEND_API_KEY=re_<live_key>
   ```
   *(If using Zoho Mail, Amazon SES, or Postmark SMTP instead, set `EMAIL_PROVIDER=smtp`, `SMTP_PORT=587` or `465`, `SMTP_USER`, `SMTP_PASS`.)*

### B. Promotional Emails & New Wallpaper Drop Broadcasts
Keep promotional marketing emails **separate from transactional receipts** so newsletter unsubscribes/spam complaints never hurt payment receipt deliverability:
1. Use a dedicated sending subdomain in your email tool (e.g., `drops@mail.yourdomain.com` via **Resend Broadcasts / Audiences**, **Loops**, **Brevo**, or **Amazon SES**).
2. Add separate SPF + DKIM records in Cloudflare DNS for `mail.yourdomain.com`.
3. Only email contacts who explicitly consented/signed up (exported from PostgreSQL `email_signups` / paid `users` who opted in).
4. Always include a one-click **Unsubscribe** link (`List-Unsubscribe` header) and your business mailing address in promotional campaigns to comply with CAN-SPAM / GDPR / DPDP Act rules.

---

## 8. Deploy, Seed Production Baselines & Upload Artworks

On your OCI VM inside the project directory:

```bash
# 1. Build and start PostgreSQL, Next.js App, and Caddy
docker compose up --build -d

# 2. Run database migrations
docker compose exec app npx prisma migrate deploy

# 3. Seed categories, tags, USD/INR tier_prices, and default site_settings (no fake wallpapers)
docker compose exec app npx tsx prisma/seed.ts

# 4. Upload your real artwork collection (or upload directly via /admin/library UI)
npm run upload:wallpapers -- --dir /path/to/artworks --csv /path/to/metadata.csv
```

### Automated Daily PostgreSQL Backups
Add to `crontab -e` on the OCI VM:

```cron
15 3 * * * cd /home/ubuntu/citruslabs && /home/ubuntu/citruslabs/scripts/backup-db.sh >> /var/log/citruslabs-backup.log 2>&1
30 3 * * * oci os object sync --bucket-name citruslabs-db-backups --src-dir /home/ubuntu/citruslabs/.storage/backups
```

---

## 9. Final Verification & Go-Live Checklist

1. **Admin First-Run & TOTP Setup:**
   - Open `https://admin.yourdomain.com/<ADMIN_PATH_PREFIX>`
   - Sign in with your `ADMIN_USERNAME` + strong password
   - Scan the TOTP QR code in your authenticator app and store your **8 recovery codes** offline
   - Confirm `https://yourdomain.com/admin` returns **404 Not Found**
2. **Health & Maintenance Check:**
   - Check `https://yourdomain.com/api/health` returns `{"status":"ok","database":"connected","storageDriver":"s3","maintenanceMode":false,...}`
   - Test **Admin Settings → Maintenance Mode** briefly on/off and confirm it toggles cleanly without affecting `/admin` or `/api/webhooks/*`
3. **End-to-End Smoke Tests:**
   - Verify geo-pricing: India traffic (`CF-IPCountry: IN`) sees `₹` / **YouPI-PG**; international traffic sees `\$` / **Dodo Payments**
   - Verify **Google Sign-In** + **Email Registration** on `/login`
   - Complete one real low-value or test-reconciled purchase on both **Dodo** and **YouPI-PG** and confirm confirmation email delivery + signed 5-minute full-resolution direct downloads in `/vault`
4. **Policies & Support Inbox:**
   - Confirm `SUPPORT_EMAIL` inbox receives mail and review `/terms`, `/privacy`, `/refund-policy`, `/licence`, and `/contact` under your business legal details.
