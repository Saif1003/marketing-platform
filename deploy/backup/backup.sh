#!/usr/bin/env bash
set -euo pipefail
umask 077

: "${PGHOST:?Set PGHOST}"
: "${PGDATABASE:?Set PGDATABASE}"
: "${PGUSER:?Set PGUSER}"
: "${MADAR_BACKUP_RECIPIENT:?Set the age public recipient}"
: "${MADAR_BACKUP_S3:?Set the destination s3://bucket/madar/postgres}"
[[ "$MADAR_BACKUP_S3" =~ ^s3://[a-z0-9.-]+/madar/postgres/?$ ]] || { echo 'Invalid backup destination.' >&2; exit 2; }

archive=$(mktemp)
metrics_tmp=''
cleanup() {
  rm -f -- "$archive"
  if [[ -n "$metrics_tmp" ]]; then rm -f -- "$metrics_tmp"; fi
}
trap cleanup EXIT

name="madar-$(date -u +%Y%m%dT%H%M%SZ)-${archive##*.}.tar.gz.enc"
pg_dump --format=tar --no-password | gzip -c | age --encrypt --recipient "$MADAR_BACKUP_RECIPIENT" > "$archive"
aws s3 cp "$archive" "${MADAR_BACKUP_S3%/}/$name" --only-show-errors --no-progress

if [[ -n "${MADAR_BACKUP_METRICS_DIR:-}" ]]; then
  metrics_tmp=$(mktemp "$MADAR_BACKUP_METRICS_DIR/.madar-backup.XXXXXX")
  printf 'madar_backup_last_success_timestamp_seconds %s\n' "$(date -u +%s)" > "$metrics_tmp"
  chmod 0644 "$metrics_tmp"
  mv -- "$metrics_tmp" "$MADAR_BACKUP_METRICS_DIR/madar-backup.prom"
  metrics_tmp=''
fi
echo 'Encrypted PostgreSQL backup uploaded.'
