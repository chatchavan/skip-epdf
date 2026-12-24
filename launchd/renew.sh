#!/bin/bash
# Run daily by launchd: rebuilds Skip ePDF when its signing certificate needs replacing.
#   more than 30 days left    nothing to do
#   newer certificate exists  rebuild with it
#   expired                   rebuild; xcodebuild asks Apple for a new certificate
#   14 days or less left      remind the user
# --force rebuilds now, whatever the date.
# Test overrides: SKIP_EPDF_NOW (epoch), SKIP_EPDF_BUILD, SKIP_EPDF_NOTIFY (commands),
# SKIP_EPDF_NEWEST (epoch), SKIP_EPDF_APP.
export PATH="/usr/bin:/bin:/usr/sbin:/sbin" LC_ALL=C
repo=$(cd "$(dirname "$0")/.." && pwd)
app=${SKIP_EPDF_APP:-$HOME/Applications/Skip ePDF.app}
now=${SKIP_EPDF_NOW:-$(date +%s)}
work=$(mktemp -d) || exit 1
trap 'rm -rf "$work"' EXIT

log() { echo "$(date '+%Y-%m-%d %H:%M:%S') $*"; }

notify() {
  log "notify: $1"
  if [ -n "$SKIP_EPDF_NOTIFY" ]; then "$SKIP_EPDF_NOTIFY" "$1"; return; fi
  osascript -e 'on run argv' -e 'display notification (item 1 of argv) with title "Skip ePDF"' -e 'end run' "$1" >/dev/null
}

# stdin: one certificate; $1: PEM or DER. Prints its expiry as epoch seconds.
expiry() {
  local end
  end=$(openssl x509 -inform "$1" -noout -enddate 2>/dev/null) || return 1
  date -j -u -f "%b %e %T %Y %Z" "${end#notAfter=}" +%s
}

app_expiry() {
  rm -f "$work"/app*
  codesign -d --extract-certificates="$work/app" "$app" 2>/dev/null
  [ -s "$work/app0" ] && expiry DER < "$work/app0"
}

newest_in_keychain() {
  if [ -n "$SKIP_EPDF_NEWEST" ]; then echo "$SKIP_EPDF_NEWEST"; return; fi
  security find-certificate -a -c "Apple Development" -p 2>/dev/null |
    awk -v dir="$work" '/BEGIN CERT/{n++} {print > (dir "/key" n ".pem")}'
  local newest=0 e f
  for f in "$work"/key*.pem; do
    e=$(expiry PEM < "$f") && [ "$e" -gt "$newest" ] && newest=$e
  done
  echo "$newest"
}

build() {
  if [ -n "$SKIP_EPDF_BUILD" ]; then "$SKIP_EPDF_BUILD"; return; fi
  # Build the last commit, so unfinished edits in the working folder are never installed.
  mkdir "$work/src" && git -C "$repo" archive HEAD | tar -x -C "$work/src" || return 1
  NO_OPEN=1 "$work/src/Ω build Skip ePDF.command"
  local status=$?
  if [ $status -ne 0 ]; then
    cp "$work/src/build/xcodebuild.log" "$HOME/Library/Logs/SkipEPDF/xcodebuild-failed.log" 2>/dev/null
  fi
  return $status
}

help="Open Xcode › Settings › Apple Accounts and check that you're signed in. Then use Manage Certificates › + › Apple Development."

if [ ! -d "$app" ]; then log "not installed: $app"; exit 0; fi
before=$(app_expiry) || { notify "Couldn't read the app's certificate. Run “Ω build Skip ePDF.command”."; exit 1; }
days=$(( (before - now) / 86400 ))
expired=$([ "$before" -le "$now" ] && echo yes)

if [ "$1" != "--force" ] && [ -z "$expired" ]; then
  if [ "$days" -gt 30 ]; then log "ok, $days days left"; exit 0; fi
  if [ "$(newest_in_keychain)" -le "$before" ]; then
    if [ "$days" -le 14 ]; then
      notify "The signing certificate expires in $days days. A rebuild is tried after that. To renew now: $help"
    else
      log "$days days left, no newer certificate yet"
    fi
    exit 0
  fi
fi

log "rebuilding ($days days left)"
if ! build; then
  notify "Automatic rebuild failed; it will be tried again tomorrow. $help"
  exit 1
fi
after=$(app_expiry) || after=0
if [ "$1" = "--force" ] && [ "$after" -ge "$before" ]; then
  log "rebuilt, certificate valid until $(date -r "$after" +%Y-%m-%d)"
elif [ "$after" -gt "$before" ]; then
  notify "Rebuilt with a new certificate, valid until $(date -r "$after" +%Y-%m-%d). Check that it's still on in Safari › Settings › Extensions."
else
  notify "Rebuilt, but still with the old certificate. $help"
  exit 1
fi
