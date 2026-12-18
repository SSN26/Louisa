#!/usr/bin/env bash
set -euo pipefail
BACKUP_FILE="${1:?Usage: restore.sh <backup.sql.gz>}"
gunzip -c "$BACKUP_FILE" | psql "${DATABASE_URL:?DATABASE_URL required}"
echo "Restored backup from $BACKUP_FILE"
