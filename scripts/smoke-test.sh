#!/usr/bin/env bash
# CampusHub regression test against docs/openapi.yaml (Labs 3, 4, and 10 security checks).
# Prereqs (in another terminal):  npm run seed && npm run dev
#   with AUTH_DEV_LOGIN=true and JWT_SECRET set in .env (see .env-example)
# Run:                             npm run test:smoke
# Re-run `npm run seed` before each run: the tests create reservations.

BASE="${BASE:-http://localhost:3000/api/v1}"
PASS=0
FAIL=0
BODY_FILE="$(mktemp)"
trap 'rm -f "$BODY_FILE"' EXIT

TOKEN=""
req() { # method path [json]   (sends "Authorization: Bearer $TOKEN" when TOKEN is set)
  local method=$1 path=$2 data=${3:-}
  local auth=()
  [ -n "$TOKEN" ] && auth=(-H "Authorization: Bearer $TOKEN")
  if [ -n "$data" ]; then
    STATUS=$(curl -s -o "$BODY_FILE" -w '%{http_code}' -X "$method" "$BASE$path" "${auth[@]}" \
      -H 'Content-Type: application/json' --data "$data")
  else
    STATUS=$(curl -s -o "$BODY_FILE" -w '%{http_code}' -X "$method" "$BASE$path" "${auth[@]}")
  fi
  BODY=$(cat "$BODY_FILE")
}

pass() { echo "PASS  $1"; PASS=$((PASS + 1)); }
fail() { echo "FAIL  $1"; echo "      got $STATUS: $BODY"; FAIL=$((FAIL + 1)); }

# check NAME STATUS [SUBSTRING]
check() {
  local name=$1 exp=$2 needle=${3:-}
  if [ "$STATUS" = "$exp" ] && { [ -z "$needle" ] || [[ "$BODY" == *"$needle"* ]]; }; then
    pass "$name"
  else
    fail "$name (expected $exp${needle:+ containing $needle})"
  fi
}

# js EXPRESSION -> evaluates against parsed BODY as `b`
js() { node -e "const b=JSON.parse(process.argv[1]); process.stdout.write(String($1))" "$BODY" 2>/dev/null; }

# login USER [ROLE] -> sets TOKEN from POST /auth/dev-login
login() {
  local saved=$TOKEN
  TOKEN=""
  req POST /auth/dev-login "{\"userId\":\"$1\",\"role\":\"${2:-STUDENT}\"}"
  if [ "$STATUS" != "200" ]; then
    TOKEN=$saved
    echo "Could not sign in as $1 (HTTP $STATUS). Start the server with AUTH_DEV_LOGIN=true and JWT_SECRET set (see .env-example)."
    exit 1
  fi
  TOKEN=$(js "b.token")
}

# checkjs NAME STATUS JS_BOOLEAN
checkjs() {
  local name=$1 exp=$2 cond=$3
  if [ "$STATUS" = "$exp" ] && [ "$(js "$cond")" = "true" ]; then pass "$name"; else fail "$name"; fi
}

echo "Testing $BASE"
req GET /resources
if [ "$STATUS" = "000" ]; then
  echo "Server not reachable. Start MongoDB, then run: npm run seed && npm run dev"
  exit 1
fi

RID=$(js "(b.find(r => r.name === 'Robotics Lab') || {}).id")
PROJ=$(js "(b.find(r => r.name === 'Projector #3') || {}).id")
UNAVAIL=$(js "(b.find(r => r.name === 'Chemistry Lab 2') || {}).id")
if [ -z "$RID" ] || [ -z "$UNAVAIL" ] || [ -z "$PROJ" ]; then
  echo "Seed data missing. Run: npm run seed"
  exit 1
fi

H='"userId":"user-789"'

echo "--- GET /resources"
checkjs "1  list all -> 200, 5 resources" 200 "Array.isArray(b) && b.length === 5"
checkjs "1b response has exactly the spec'd fields" 200 \
  "b.every(r => Object.keys(r).sort().join() === 'id,isAvailable,location,name,type')"
req GET "/resources?type=ROOM"
checkjs "2  ?type=ROOM -> only rooms" 200 "b.length === 2 && b.every(r => r.type === 'ROOM')"
req GET "/resources?type=FOO"
checkjs "3  ?type=FOO -> 200 []" 200 "Array.isArray(b) && b.length === 0"
req GET "/resources?type="
check "4  ?type= (empty) -> 400" 400 '"code":"VALIDATION_ERROR"'
req GET "/resources?isAvailable=true"
checkjs "L1 ?isAvailable=true -> 4 available" 200 "b.length === 4 && b.every(r => r.isAvailable === true)"
req GET "/resources?isAvailable=false"
checkjs "L2 ?isAvailable=false -> only Chemistry Lab 2" 200 \
  "b.length === 1 && b[0].name === 'Chemistry Lab 2' && b[0].isAvailable === false"
req GET "/resources?type=LAB&isAvailable=true"
checkjs "L3 ?type=LAB&isAvailable=true -> only Robotics Lab" 200 \
  "b.length === 1 && b[0].name === 'Robotics Lab'"
req GET "/resources?isAvailable=yes"
check "L4 ?isAvailable=yes -> 400" 400 '"code":"VALIDATION_ERROR"'

echo "--- POST /reservations"
login user-789
req POST /reservations "{\"resourceId\":\"$RID\",$H,\"startTime\":\"2026-12-01T10:00:00Z\",\"endTime\":\"2026-12-01T11:00:00Z\"}"
checkjs "5  valid -> 201 PENDING, spec'd fields only" 201 \
  "b.status === 'PENDING' && Object.keys(b).sort().join() === 'endTime,id,resourceId,startTime,status,userId'"
req POST /reservations "{\"resourceId\":\"$RID\",$H,\"startTime\":\"2026-12-01T10:00:00Z\",\"endTime\":\"2026-12-01T11:00:00Z\"}"
check "6  same slot -> 409 DOUBLE_BOOKING" 409 '"code":"DOUBLE_BOOKING"'
req POST /reservations "{\"resourceId\":\"$RID\",$H,\"startTime\":\"2026-12-01T10:30:00Z\",\"endTime\":\"2026-12-01T11:30:00Z\"}"
check "6b partial overlap -> 409 DOUBLE_BOOKING" 409 '"code":"DOUBLE_BOOKING"'
req POST /reservations "{\"resourceId\":\"$RID\",$H,\"startTime\":\"2026-12-01T11:00:00Z\",\"endTime\":\"2026-12-01T12:00:00Z\"}"
check "6c back-to-back slot -> 201" 201 '"status":"PENDING"'
req POST /reservations "{\"resourceId\":\"res-999\",$H,\"startTime\":\"2026-12-02T10:00:00Z\",\"endTime\":\"2026-12-02T11:00:00Z\"}"
check "7  resourceId res-999 -> 404" 404 '"code":"RESOURCE_NOT_FOUND"'
req POST /reservations "{\"resourceId\":\"000000000000000000000000\",$H,\"startTime\":\"2026-12-02T10:00:00Z\",\"endTime\":\"2026-12-02T11:00:00Z\"}"
check "7b well-formed but unknown id -> 404" 404 '"code":"RESOURCE_NOT_FOUND"'
req POST /reservations "{\"resourceId\":\"$UNAVAIL\",$H,\"startTime\":\"2026-12-02T10:00:00Z\",\"endTime\":\"2026-12-02T11:00:00Z\"}"
check "8  unavailable resource -> 409" 409 '"code":"RESOURCE_UNAVAILABLE"'
req POST /reservations "{\"resourceId\":\"$RID\",$H,\"startTime\":\"2026-12-03T11:00:00Z\",\"endTime\":\"2026-12-03T10:00:00Z\"}"
check "9  endTime before startTime -> 400" 400 '"code":"VALIDATION_ERROR"'
req POST /reservations "{\"resourceId\":\"$RID\",\"startTime\":\"2026-12-03T10:00:00Z\",\"endTime\":\"2026-12-03T11:00:00Z\"}"
check "10 missing userId -> 400" 400 '"code":"VALIDATION_ERROR"'
req POST /reservations "{\"resourceId\":\"$RID\",$H,\"startTime\":\"2026-12-03T10:00:00Z\",\"endTime\":\"2026-12-03T11:00:00Z\",\"status\":\"CONFIRMED\"}"
check "11 client sends status -> 400" 400 '"code":"VALIDATION_ERROR"'
req POST /reservations "{\"resourceId\":\"$RID\",$H,\"startTime\":\"2026-12-03T10:00:00\",\"endTime\":\"2026-12-03T11:00:00Z\"}"
check "12 startTime without timezone -> 400" 400 '"code":"VALIDATION_ERROR"'
req POST /reservations '{"resourceId": "abc", '
check "13 malformed JSON -> 400 INVALID_JSON" 400 '"code":"INVALID_JSON"'

echo "--- GET /reservations/user/{userId}"
login user-456
req GET /reservations/user/user-456
checkjs "14 user-456 -> 2 active, sorted, cancelled excluded" 200 \
  "b.length === 2 && b[0].startTime < b[1].startTime && b.every(r => r.status !== 'CANCELLED')"
login nobody
req GET /reservations/user/nobody
checkjs "15 unknown user -> 200 []" 200 "Array.isArray(b) && b.length === 0"

echo "--- PATCH /reservations/{id}/cancel and /confirm (Lab 4)"
U='"userId":"user-321"'
login user-321
SLOT='"startTime":"2026-12-05T10:00:00Z","endTime":"2026-12-05T11:00:00Z"'
req POST /reservations "{\"resourceId\":\"$PROJ\",$U,$SLOT}"
check "L5 book projector slot -> 201" 201 '"status":"PENDING"'
FIRST=$(js "b.id")
req POST /reservations "{\"resourceId\":\"$PROJ\",$U,$SLOT}"
check "L6 same slot while PENDING -> 409" 409 '"code":"DOUBLE_BOOKING"'
req PATCH "/reservations/$FIRST/cancel"
checkjs "L7 cancel -> 200 CANCELLED, spec'd fields only" 200 \
  "b.id === '$FIRST' && b.status === 'CANCELLED' && Object.keys(b).sort().join() === 'endTime,id,resourceId,startTime,status,userId'"
req PATCH "/reservations/$FIRST/cancel"
check "L8 cancel again -> 200 (idempotent)" 200 '"status":"CANCELLED"'
req POST /reservations "{\"resourceId\":\"$PROJ\",$U,$SLOT}"
check "L9 cancelled slot is free again -> 201" 201 '"status":"PENDING"'
SECOND=$(js "b.id")
req GET /reservations/user/user-321
checkjs "L10 user list shows only the new active booking" 200 "b.length === 1 && b[0].id === '$SECOND'"
login staff-1 STAFF
req PATCH "/reservations/$SECOND/confirm"
check "L11 confirm PENDING -> 200 CONFIRMED (staff)" 200 '"status":"CONFIRMED"'
req PATCH "/reservations/$SECOND/confirm"
check "L12 confirm again -> 200 (idempotent)" 200 '"status":"CONFIRMED"'
login user-321
req POST /reservations "{\"resourceId\":\"$PROJ\",$U,\"startTime\":\"2026-12-05T10:30:00Z\",\"endTime\":\"2026-12-05T11:30:00Z\"}"
check "L13 overlap with CONFIRMED -> 409" 409 '"code":"DOUBLE_BOOKING"'
login staff-1 STAFF
req PATCH "/reservations/$FIRST/confirm"
check "L14 confirm CANCELLED -> 409" 409 '"code":"INVALID_STATUS_TRANSITION"'
login user-321
req PATCH "/reservations/$SECOND/cancel"
check "L15 cancel CONFIRMED -> 200 CANCELLED" 200 '"status":"CANCELLED"'
req PATCH /reservations/rsv-999/cancel
check "L16 cancel non-ObjectId id -> 404" 404 '"code":"RESERVATION_NOT_FOUND"'
req PATCH /reservations/000000000000000000000000/cancel
check "L17 cancel unknown id -> 404" 404 '"code":"RESERVATION_NOT_FOUND"'
login staff-1 STAFF
req PATCH /reservations/000000000000000000000000/confirm
check "L18 confirm unknown id -> 404" 404 '"code":"RESERVATION_NOT_FOUND"'

echo "--- Security (Lab 10)"
login user-321
req POST /reservations "{\"resourceId\":\"$PROJ\",$U,\"startTime\":\"2026-12-06T10:00:00Z\",\"endTime\":\"2026-12-06T11:00:00Z\"}"
check "S1 owner books a slot -> 201" 201 '"status":"PENDING"'
OWNED=$(js "b.id")
TOKEN=""
req POST /reservations "{\"resourceId\":\"$PROJ\",$U,\"startTime\":\"2026-12-07T10:00:00Z\",\"endTime\":\"2026-12-07T11:00:00Z\"}"
check "S2 no token -> 401" 401 '"code":"UNAUTHORIZED"'
TOKEN="not.a.validtoken"
req GET /reservations/user/user-321
check "S3 forged token -> 401" 401 '"code":"UNAUTHORIZED"'
login user-789
req PATCH "/reservations/$OWNED/cancel"
check "S4 another student cancels it (IDOR) -> 403" 403 '"code":"FORBIDDEN"'
req GET /reservations/user/user-321
check "S5 another student reads the list -> 403" 403 '"code":"FORBIDDEN"'
req POST /reservations "{\"resourceId\":\"$PROJ\",$U,\"startTime\":\"2026-12-08T10:00:00Z\",\"endTime\":\"2026-12-08T11:00:00Z\"}"
check "S6 book on behalf of another student -> 403" 403 '"code":"FORBIDDEN"'
login user-321
req PATCH "/reservations/$OWNED/confirm"
check "S7 student confirms own booking -> 403 (staff only)" 403 '"code":"FORBIDDEN"'
req POST /reservations "{\"resourceId\":\"$PROJ\",\"userId\":{\"\$ne\":null},\"startTime\":\"2026-12-09T10:00:00Z\",\"endTime\":\"2026-12-09T11:00:00Z\"}"
check "S8 NoSQL operator in userId -> 400" 400 '"code":"VALIDATION_ERROR"'
TOKEN=""

echo "--- Routes outside the contract"
req GET /does-not-exist
check "16 unknown route -> 404 NOT_FOUND" 404 '"code":"NOT_FOUND"'
req GET /reservations
check "17 GET /reservations (not in spec) -> 404" 404 '"code":"NOT_FOUND"'

echo
echo "Result: $PASS passed, $FAIL failed"
[ "$FAIL" -eq 0 ]
