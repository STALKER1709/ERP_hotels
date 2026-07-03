#!/usr/bin/env bash
# Restaure une sauvegarde generee par backup-db.sh.
#
# Usage:
#   DATABASE_URL="postgresql://user:pass@host:5432/db" ./scripts/restore-db.sh ./backups/erp-hotels-XXXXX.sql.gz
#
# ATTENTION: ecrase les donnees existantes de la base cible. A executer
# uniquement contre une base vide/de restauration, jamais directement sur la
# production sans confirmation explicite.

set -euo pipefail

if [ -z "${DATABASE_URL:-}" ]; then
  echo "Erreur: DATABASE_URL n'est pas defini." >&2
  exit 1
fi

BACKUP_FILE="${1:-}"
if [ -z "${BACKUP_FILE}" ] || [ ! -f "${BACKUP_FILE}" ]; then
  echo "Usage: $0 <chemin-vers-sauvegarde.sql.gz>" >&2
  exit 1
fi

echo "Cette operation va ECRASER les donnees de la base cible (${DATABASE_URL})."
read -r -p "Confirmer la restauration ? Tapez 'oui' pour continuer: " CONFIRMATION
if [ "${CONFIRMATION}" != "oui" ]; then
  echo "Annule."
  exit 1
fi

echo "Restauration depuis ${BACKUP_FILE}..."
gunzip -c "${BACKUP_FILE}" | psql "${DATABASE_URL}"
echo "Restauration terminee."
