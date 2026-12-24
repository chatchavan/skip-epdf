#!/bin/bash
label=com.local.skip-epdf.renew
launchctl bootout "gui/$(id -u)/$label" 2>/dev/null
rm -f "$HOME/Library/LaunchAgents/$label.plist"
echo "Removed $label."
