#!/usr/bin/env bash
# Prueba las migraciones y políticas RLS en un PostgreSQL local desechable.
# Uso: scripts/test-db.sh   (requiere binarios de PostgreSQL 16+ en PATH o en PG_BIN)
set -euo pipefail
RAIZ="$(cd "$(dirname "$0")/.." && pwd)"
PG_BIN="${PG_BIN:-$(ls -d /usr/lib/postgresql/*/bin 2>/dev/null | sort -V | tail -1)}"
export PATH="$PG_BIN:$PATH"
DATOS="$(mktemp -d)"
PUERTO="${PUERTO:-54329}"

USUARIO_SO="$(id -un)"
if [ "$USUARIO_SO" = "root" ]; then
  chown -R postgres "$DATOS"
  EJECUTAR="runuser -u postgres --"
else
  EJECUTAR=""
fi

detener() {
  local estado=$?
  [ $estado -ne 0 ] && tail -20 "$DATOS/log" 2>/dev/null || true
  $EJECUTAR pg_ctl -D "$DATOS" -m immediate stop >/dev/null 2>&1 || true
  rm -rf "$DATOS"
}
trap detener EXIT

$EJECUTAR initdb -D "$DATOS" -U postgres -A trust >/dev/null
$EJECUTAR pg_ctl -D "$DATOS" -o "-p $PUERTO -k /tmp -c listen_addresses=''" -l "$DATOS/log" -w start >/dev/null

PSQL=(psql -h /tmp -p "$PUERTO" -U postgres -d postgres -v ON_ERROR_STOP=1 -q -X)

"${PSQL[@]}" -f "$RAIZ/supabase/tests/auth_stub.sql"
for f in "$RAIZ"/supabase/migrations/*.sql; do
  echo "Migración: $(basename "$f")"
  "${PSQL[@]}" -f "$f"
done
for f in "$RAIZ"/supabase/tests/*.test.sql; do
  echo "Prueba: $(basename "$f")"
  "${PSQL[@]}" -o /dev/null -f "$f" 2>&1 | sed -n 's/.*NOTICE:  \(ok: .*\)/  \1/p; /ERROR\|FALLÓ/p'
  [ "${PIPESTATUS[0]}" -eq 0 ] || exit 1
done
echo "Todo OK"
