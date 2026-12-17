#!/bin/sh
set -eu

: "${POSTGRES_USER:?POSTGRES_USER is required}"
: "${POSTGRES_DB:?POSTGRES_DB is required}"
: "${POSTGRES_PASSWORD:?POSTGRES_PASSWORD is required}"

PGHOST="${PGHOST:-postgres}"
PGPORT="${PGPORT:-5432}"
BACKUP_DIR="${BACKUP_DIR:-/backups}"
RETENTION_DAYS="${BACKUP_RETENTION_DAYS:-14}"

mkdir -p "$BACKUP_DIR"
timestamp="$(date -u +%Y%m%dT%H%M%SZ)"
target="$BACKUP_DIR/workdesk-$timestamp.sql.gz"
raw="$BACKUP_DIR/.workdesk-$timestamp.sql.tmp"

export PGPASSWORD="$POSTGRES_PASSWORD"
pg_dump \
	--host="$PGHOST" \
	--port="$PGPORT" \
	--username="$POSTGRES_USER" \
	--dbname="$POSTGRES_DB" \
	--no-owner \
	--no-privileges \
	--file="$raw"

gzip -9 -c "$raw" > "$target"
rm -f "$raw"

find "$BACKUP_DIR" -type f -name 'workdesk-*.sql.gz' -mtime +"$RETENTION_DAYS" -delete
echo "WorkDesk backup written: $target"
