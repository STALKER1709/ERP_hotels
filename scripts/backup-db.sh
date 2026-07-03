#!/usr/bin/env bash
# Sauvegarde la base Postgres de l'ERP en un fichier compresse horodate.
#
# Usage:
#   DATABASE_URL="postgresql://user:pass@host:5432/db" ./scripts/backup-db.sh
#
# Variables d'environnement:
#   DATABASE_URL   (obligatoire) chaine de connexion Postgres
#   BACKUP_DIR     (optionnel, defaut: ./backups) dossier de sortie
#   RETENTION_DAYS (optionnel, defaut: 30) purge des sauvegardes plus anciennes
#
# Recommandation production: executer ce script via une tache planifiee
# (cron / systemd timer) au moins une fois par jour, et copier les archives
# generees vers un stockage distant (S3-compatible, autre serveur) - un
# backup qui ne quitte jamais la machine de l'hotel ne protege pas contre
# une panne materielle ou un vol.

set -euo pipefail

if [ -z "${DATABASE_URL:-}" ]; then
  echo "Erreur: DATABASE_URL n'est pas defini." >&2
  exit 1
fi

BACKUP_DIR="${BACKUP_DIR:-./backups}"
RETENTION_DAYS="${RETENTION_DAYS:-30}"
TIMESTAMP="$(date -u +%Y%m%dT%H%M%SZ)"
OUTPUT_FILE="${BACKUP_DIR}/erp-hotels-${TIMESTAMP}.sql.gz"

mkdir -p "${BACKUP_DIR}"

echo "Sauvegarde de la base vers ${OUTPUT_FILE}..."
pg_dump "${DATABASE_URL}" --format=plain --no-owner --no-privileges | gzip > "${OUTPUT_FILE}"
echo "Sauvegarde terminee ($(du -h "${OUTPUT_FILE}" | cut -f1))."

echo "Purge des sauvegardes de plus de ${RETENTION_DAYS} jours..."
find "${BACKUP_DIR}" -name 'erp-hotels-*.sql.gz' -type f -mtime "+${RETENTION_DAYS}" -delete

echo "OK."
