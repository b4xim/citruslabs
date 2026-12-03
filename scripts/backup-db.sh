#!/usr/bin/env bash
set -euo pipefail

# CitrusLabs PostgreSQL Backup Script (run via cron on OCI VM)
# Writes compressed pg_dump + updates backups/latest.json for Admin System Health.

BACKUP_DIR="${BACKUP_DIR:-./.storage/backups}"
STATUS_FILE="${BACKUP_STATUS_FILE:-${BACKUP_DIR}/latest.json}"
RETENTION_DAYS="${BACKUP_RETENTION_DAYS:-14}"
POSTGRES_USER="${POSTGRES_USER:-atelier}"
POSTGRES_DB="${POSTGRES_DB:-atelier_wallpapers}"
TIMESTAMP_UTC="$(date -u +%Y-%m-%dT%H:%M:%SZ)"
STAMP="$(date -u +%Y%m%d-%H%M%S)"
OUT_FILE="${BACKUP_DIR}/${POSTGRES_DB}-${STAMP}.sql.gz"

mkdir -p "${BACKUP_DIR}"

if command -v docker >/dev/null 2>&1 && docker compose ps -q db >/dev/null 2>&1; then
  docker compose exec -T db pg_dump -U "${POSTGRES_USER}" "${POSTGRES_DB}" | gzip > "${OUT_FILE}"
elif command -v pg_dump >/dev/null 2>&1 && [ -n "${DATABASE_URL:-}" ]; then
  pg_dump "${DATABASE_URL}" | gzip > "${OUT_FILE}"
else
  echo "Error: neither running docker compose db service nor pg_dump + DATABASE_URL found." >&2
  printf '{"status":"failed","timestamp":"%s"}\n' "${TIMESTAMP_UTC}" > "${STATUS_FILE}"
  exit 1
fi

SIZE_BYTES="$(wc -c < "${OUT_FILE}" | tr -d ' ')"
printf '{"status":"ok","timestamp":"%s","filename":"%s","sizeBytes":%s}\n' \
  "${TIMESTAMP_UTC}" "$(basename "${OUT_FILE}")" "${SIZE_BYTES}" > "${STATUS_FILE}"

# Prune backups older than RETENTION_DAYS
find "${BACKUP_DIR}" -name "*.sql.gz" -type f -mtime +"${RETENTION_DAYS}" -delete

echo "Backup succeeded: ${OUT_FILE} (${SIZE_BYTES} bytes)"
