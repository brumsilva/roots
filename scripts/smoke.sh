#!/usr/bin/env bash
# Spec §10.4 manual checks, against a running server: npm run dev, then scripts/smoke.sh
set -euo pipefail
BASE="${BASE:-http://localhost:3000}"
STAFF_EMAIL="${STAFF_EMAIL:-owner@roots.local}"
STAFF_PASSWORD="${STAFF_PASSWORD:-local-owner-password}"
jar_c=$(mktemp); jar_s=$(mktemp); trap 'rm -f "$jar_c" "$jar_s"' EXIT
id=$(date +%s%N | tail -c 9)
fail() { echo "FAIL: $*" >&2; exit 1; }

echo "→ health";  curl -fsS "$BASE/api/health" | grep -q '"ok"' || fail health

echo "→ register customer"
code=$(curl -fsS -c "$jar_c" -H 'content-type: application/json' "$BASE/api/customer/auth/register" \
  -d "{\"firstName\":\"Smoke\",\"lastName\":\"Test\",\"email\":\"smoke-$id@example.ie\",\"phone\":\"08${id:0:8}\",\"password\":\"smoke-pass-1\"}" \
  | sed -E 's/.*"code":"([^"]+)".*/\1/')
[ -n "$code" ] || fail register

echo "→ staff sign-in"
curl -fsS -c "$jar_s" -H 'content-type: application/json' "$BASE/api/auth/login" \
  -d "{\"email\":\"$STAFF_EMAIL\",\"password\":\"$STAFF_PASSWORD\"}" >/dev/null || fail "staff login"

echo "→ same purchase twice with one key"
for _ in 1 2; do
  curl -fsS -b "$jar_s" -H 'content-type: application/json' -H "Idempotency-Key: smoke-$id" \
    "$BASE/api/staff/purchase" -d "{\"code\":\"$code\",\"items\":{\"coffee\":6,\"bowl\":3}}" >/dev/null
done

echo "→ /api/customer/me"
me=$(curl -fsS -b "$jar_c" "$BASE/api/customer/me")
node -e '
const m = JSON.parse(process.argv[1]).member;
const b = Object.fromEntries(m.programs.map(p => [p.id, p.balance]));
if (m.programs.length !== 3) throw new Error("expected 3 programs");
if (b.coffee !== 6 || b.bowl !== 3 || b.sandwich !== 0 || m.balance !== 6) throw new Error("balances " + JSON.stringify(b));
' "$me" || fail "balances counted twice or missing programs"

echo "OK"
