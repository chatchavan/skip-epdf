#!/usr/bin/env bash
# Runs the extension in WebKit's extension engine against a fake publisher. No window is shown.
cd "$(dirname "$0")" || exit 1
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
work=$(mktemp -d); mkdir "$work/out"
swiftc -swift-version 5 main.swift -o "$work/harness" 2>"$work/swiftc.log" || { cat "$work/swiftc.log"; exit 1; }
node server.mjs "$work/port" & server=$!
trap 'kill "$server"' EXIT
for _ in $(seq 50); do [ -s "$work/port" ] && break; sleep 0.1; done
perl -e 'alarm shift; exec @ARGV' 90 "$work/harness" "$(cd ../../extension && pwd)" "http://127.0.0.1:$(cat "$work/port")" "$work/out"
status=$?
echo "Files: $work/out"
exit $status
