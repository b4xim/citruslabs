# CitrusLabs — Oracle Cloud (OCI) Production Deployment Guide

Complete step-by-step runbook to self-host **CitrusLabs** on an OCI Ubuntu VM with Docker Compose, Caddy automatic HTTPS, OCI Object Storage (S3-compatible API), and automated backups.

---

## 1. OCI Ubuntu VM Setup

1. Launch a Compute Instance in OCI:
   - **Image:** Ubuntu 24.04 LTS (or 22.04 LTS).
   - **Shape:** `VM.Standard.A1.Flex` (Arm Ampere, e.g. 2 OCPU / 12 GB RAM) or `VM.Standard.E4.Flex` (x86_64, 1–2 OCPU / 4–8 GB RAM).
   - **Network:** Attach a Public IPv4 address inside a VCN public subnet.
2. SSH into the VM and harden SSH:
   ```bash
   sudo apt-get update && sudo apt-get upgrade -y
   sudo apt-get install -y ca-certificates curl gnupg git ufw fail2ban
   ```
   Optionally disable password auth in `/etc/ssh/sshd_config` (`PasswordAuthentication no`).

---

## 2. OCI VCN Security List & Ubuntu Firewall Rules

**Both** OCI's cloud firewall (VCN Security List / NSG) AND Ubuntu's host `iptables` must allow HTTP/HTTPS!

### A. OCI Console → VCN → Subnet → Security List (Ingress Rules)
| Source CIDR | Protocol | Destination Port | Purpose |
| :--- | :--- | :--- | :--- |
| `0.0.0.0/0` | TCP | `80` | HTTP → HTTPS redirect & ACME HTTP-01 |
| `0.0.0.0/0` | TCP | `443` | HTTPS (TLS) |
| `0.0.0.0/0` | UDP | `443` | HTTP/3 (Caddy QUIC) |
| `<YOUR_HOME_OR_VPN_IP>/32` | TCP | `22` | SSH administration (never `0.0.0.0/0` in prod) |

### B. Ubuntu Host Firewall (Crucial on OCI Ubuntu Images)
OCI Ubuntu images ship with restrictive default `iptables` rules that drop ports 80/443 even if the VCN Security List allows them. Open 80/443 cleanly:

```bash
sudo iptables -I INPUT 6 -m state --state NEW -p tcp --dport 80 -j ACCEPT
sudo iptables -I INPUT 6 -m state --state NEW -p tcp --dport 443 -j ACCEPT
sudo iptables -I INPUT 6 -m state --state NEW -p udp --dport 443 -j ACCEPT
sudo apt-get install -y iptables-persistent
sudo netfilter-persistent save
```

*(Never expose PostgreSQL port `5432` or Next.js port `3000` publicly; `docker-compose.yml` binds Postgres to `127.0.0.1:5432` only.)*

---

## 3. Install Docker & Docker Compose

```bash
curl -fsSL https://get.docker.com | sudo sh
sudo usermod -aG docker $USER
newgrp docker

docker --version
docker compose version
```

---

## 4. Configure OCI Object Storage (S3-Compatible API)

1. In OCI Console → **Storage → Object Storage & Archive Storage**:
   - Create **Private bucket**: `citruslabs-wallpapers-private` (Visibility: **Private**). Stores full-resolution device variants.
   - Create **Public bucket**: `citruslabs-wallpapers-public` (Visibility: **Public**, Read access enabled for objects only, no listing). Stores watermarked previews & thumbnails.
2. Note your **Object Storage Namespace** (Tenancy details) and **Region** (e.g. `us-ashburn-1` or `ap-mumbai-1`).
3. Create **Customer Secret Keys** under your OCI service user (`Profile → User Settings → Customer Secret Keys → Generate Secret Key`).
4. Set in `.env`:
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

## 5. DNS, Caddy Automatic HTTPS & Admin Subdomain

1. Point DNS `A` records to your OCI VM's public IP:
   - `yourdomain.com` (and `www.yourdomain.com`)
   - `admin.yourdomain.com` (or keep `admin.yourdomain.com` on private Tailscale DNS — see [ADMIN_SECURITY.md](ADMIN_SECURITY.md))
2. Set in `.env`:
   ```env
   APP_URL=https://yourdomain.com
   SITE_ADDRESS=yourdomain.com
   ADMIN_HOST=admin.yourdomain.com
   ADMIN_PATH_PREFIX=ops-replace-with-random-slug
   ADMIN_EMAILS=founder@yourdomain.com
   ```
3. Append the admin server block from [Caddyfile.admin.example](../Caddyfile.admin.example) to your `Caddyfile` (or keep it bound to Tailscale/IP allowlist). Caddy automatically provisions and renews Let's Encrypt TLS certificates once DNS resolves.

---

## 6. Build, Migrate, and Start Production Stack

```bash
git clone <your-repo-url> citruslabs
cd citruslabs
cp .env.example .env
# Edit .env with strong secrets: openssl rand -hex 32

docker compose up --build -d
docker compose exec app npx prisma migrate deploy
docker compose exec app npx tsx prisma/seed.ts
```

Upload your real wallpaper collection from your admin machine or VM:
```bash
npm run upload:wallpapers -- --dir /path/to/source-paintings --csv /path/to/metadata.csv
```

---

## 7. Automated Backups (Database Dump Cron + Storage)

### A. Daily PostgreSQL Backup Cron
Add to `crontab -e` on the OCI VM (runs daily at 03:15 UTC):
```cron
15 3 * * * cd /home/ubuntu/citruslabs && /home/ubuntu/citruslabs/scripts/backup-db.sh >> /var/log/citruslabs-backup.log 2>&1
```
`scripts/backup-db.sh` creates rotated `.sql.gz` dumps (`BACKUP_RETENTION_DAYS=14`) and updates `.storage/backups/latest.json`, which surfaces on `/admin/health`.

### B. Off-VM & Object Storage Backups
- Enable **Bucket Versioning** on both OCI Object Storage buckets (`citruslabs-wallpapers-private` and `citruslabs-wallpapers-public`).
- Sync `.storage/backups/*.sql.gz` off-VM to a dedicated OCI backup bucket using the OCI CLI or `rclone`:
  ```bash
  # Example cron at 03:30 UTC after pg_dump
  30 3 * * * oci os object sync --bucket-name citruslabs-db-backups --src-dir /home/ubuntu/citruslabs/.storage/backups
  ```

---

## 8. Production Go-Live Checklist

- [ ] Strong 32-byte hex secrets generated for `AUTH_SECRET`, `STORAGE_SIGNING_SECRET`, and `POSTGRES_PASSWORD`.
- [ ] `NODE_ENV=production` and `APP_URL=https://yourdomain.com`.
- [ ] OCI Object Storage private bucket verified **Private** (direct object URL returns 404/403; downloads only via 5–10 min presigned URLs).
- [ ] `SMTP_PORT` is `587` or `465` (never `25`) or `EMAIL_PROVIDER=resend` configured with SPF/DKIM/DMARC.
- [ ] `DODO_MODE=live` with live API keys, product IDs, and `whsec_` webhook secret; `YOUPI_ALLOW_OBSERVED_SUCCESS=false` (unless deliberately opted in); `PAYMENT_RAZORPAY_ENABLED=false`.
- [ ] Legal template pages (`/terms`, `/privacy`, `/refund-policy`, `/licence`, `/contact`) and EU consent wording reviewed with legal counsel.
- [ ] Public host returns `404` for `/admin` and `/api/admin/*`.
- [ ] Admin login verified with `ADMIN_USERNAME` + `ADMIN_PASSWORD` + TOTP authenticator + offline recovery codes saved.
- [ ] Automated daily `pg_dump` cron verified and backup restore tested on a staging DB.
