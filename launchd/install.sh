#!/bin/bash
# Installs the daily certificate check as a LaunchAgent. Run again after moving the project folder.
label=com.local.skip-epdf.renew
here=$(cd "$(dirname "$0")" && pwd)
plist="$HOME/Library/LaunchAgents/$label.plist"
logs="$HOME/Library/Logs/SkipEPDF"
mkdir -p "$logs" "$HOME/Library/LaunchAgents"
rm -f "$plist"
plutil -create xml1 "$plist"
plutil -insert Label -string "$label" "$plist"
plutil -insert ProgramArguments -json '["/bin/bash"]' "$plist"
plutil -insert ProgramArguments.1 -string "$here/renew.sh" "$plist"
plutil -insert RunAtLoad -bool true "$plist"
plutil -insert StartCalendarInterval -json '{"Hour": 12, "Minute": 30}' "$plist"
plutil -insert StandardOutPath -string "$logs/renew.log" "$plist"
plutil -insert StandardErrorPath -string "$logs/renew.log" "$plist"
plutil -lint "$plist" || exit 1
launchctl bootout "gui/$(id -u)/$label" 2>/dev/null
launchctl bootstrap "gui/$(id -u)" "$plist" && echo "Installed. Log: $logs/renew.log"
