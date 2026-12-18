#!/usr/bin/env bash
set -euo pipefail
BACKUP_DIR="${BACKUP_DIR:-./backups}"
TIMESTAMP="$(date -u +%Y%m%dT%H%M%SZ)"
mkdir -p "$BACKUP_DIR"
pg_dump "${DATABASE_URL:?DATABASE_URL required}" | gzip > "${BACKUP_DIR}/louisa-${TIMESTAMP}.sql.gz"
echo "Backup written to ${BACKUP_DIR}/louisa-${TIMESTAMP}.sql.gz"
