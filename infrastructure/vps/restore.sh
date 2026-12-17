#!/bin/sh
set -eu

: "${POSTGRES_USER:?POSTGRES_USER is required}"
: "${POSTGRES_DB:?POSTGRES_DB is required}"
: "${POSTGRES_PASSWORD:?POSTGRES_PASSWORD is required}"

if [ "$#" -lt 1 ]; then
	echo "Usage: $0 /backups/workdesk-YYYYMMDDTHHMMSSZ.sql.gz" >&2
	exit 1
fi

backup_file="$1"
if [ ! -f "$backup_file" ]; then
	echo "Backup file not found: $backup_file" >&2
	exit 1
fi

PGHOST="${PGHOST:-postgres}"
PGPORT="${PGPORT:-5432}"
export PGPASSWORD="$POSTGRES_PASSWORD"

gunzip -c "$backup_file" | psql \
	--host="$PGHOST" \
	--port="$PGPORT" \
	--username="$POSTGRES_USER" \
	--dbname="$POSTGRES_DB" \
	--set=ON_ERROR_STOP=1

echo "Restored $backup_file into database $POSTGRES_DB"
