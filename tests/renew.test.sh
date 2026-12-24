#!/bin/bash
# Checks renew.sh's decisions with a pretend date; nothing is built and no notification is shown.
# Needs Skip ePDF to be installed, because the expiry is read from the app.
cd "$(dirname "$0")" || exit 1
t=$(mktemp -d); trap 'rm -rf "$t"' EXIT
printf '#!/bin/bash\necho built >> "%s/calls"\nexit ${STUB_STATUS:-0}\n' "$t" > "$t/build"
printf '#!/bin/bash\necho "note: $1" >> "%s/calls"\n' "$t" > "$t/notify"
chmod +x "$t/build" "$t/notify"
app="$HOME/Applications/Skip ePDF.app"
codesign -d --extract-certificates="$t/c" "$app" 2>/dev/null
end=$(/usr/bin/openssl x509 -inform DER -in "$t/c0" -noout -enddate); end=$(LC_ALL=C date -j -u -f "%b %e %T %Y %Z" "${end#notAfter=}" +%s) || exit 1
fails=0
check() { # name, days left, newest certificate (offset in days from the app's), expected calls (regex), args
  : > "$t/calls"
  SKIP_EPDF_NOW=$((end - $2 * 86400 - 60)) SKIP_EPDF_NEWEST=$((end + $3 * 86400)) \
    SKIP_EPDF_BUILD="$t/build" SKIP_EPDF_NOTIFY="$t/notify" ../launchd/renew.sh $5 > "$t/out" 2>&1
  calls=$(tr '\n' '|' < "$t/calls")
  if [[ "$calls" =~ ^$4$ ]]; then echo "PASS $1"; else echo "FAIL $1: $calls"; cat "$t/out"; fails=$((fails + 1)); fi
}
check "far from expiry: nothing" 200 0 ''
check "far from expiry, newer certificate: nothing" 200 100 ''
check "20 days, no newer certificate: silent" 20 0 ''
check "10 days, no newer certificate: reminder" 10 0 'note: .*expires in 10 days.*'
check "20 days, newer certificate: rebuild" 20 300 'built\|note: .*'
check "expired: rebuild, old certificate reported" -2 0 'built\|note: Rebuilt, but still.*'
STUB_STATUS=1 check "expired, build fails: told" -2 0 'built\|note: Automatic rebuild failed.*'
check "forced: rebuild" 200 0 'built\|' --force
[ $fails -eq 0 ] && echo "ALL PASS"; exit $fails
