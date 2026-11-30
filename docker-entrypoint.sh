#!/bin/sh
set -e

if [ "${AUTO_MIGRATE:-true}" = "true" ]; then
  echo "[Entrypoint] Menjalankan migrasi database..."
  npx sequelize-cli db:migrate
fi

if [ "${AUTO_SEED:-false}" = "true" ]; then
  echo "[Entrypoint] Menjalankan seed database..."
  npx sequelize-cli db:seed:all
fi

exec "$@"
