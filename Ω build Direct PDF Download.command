#!/usr/bin/env bash
# Builds, signs and installs the extension into ~/Applications, then opens its app.
# NO_OPEN=1 skips opening the app (for automated runs).
cd "$(dirname "$0")" || exit 1
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"

name="Direct PDF Download"
built="build/Build/Products/Release/$name.app"
target="$HOME/Applications/$name.app"
lsregister=/System/Library/Frameworks/CoreServices.framework/Frameworks/LaunchServices.framework/Support/lsregister
fail() { echo; echo "Build FAILED: $1"; exit 1; }

# The team ID is the certificate's OU field, so it isn't stored in the project.
team=$(security find-certificate -c "Apple Development" -p 2>/dev/null |
  openssl x509 -noout -subject -nameopt multiline 2>/dev/null |
  sed -n 's/^ *organizationalUnitName *= *//p' | head -1)
[ -n "$team" ] || fail "no Apple Development certificate. Create one in Xcode › Settings › Apple Accounts › Manage Certificates."

mkdir -p build "$HOME/Applications"
xcodebuild -project "$name/$name.xcodeproj" -scheme "$name" -configuration Release \
  -derivedDataPath build DEVELOPMENT_TEAM="$team" -allowProvisioningUpdates build \
  > build/xcodebuild.log 2>&1 || { grep -E 'error:' build/xcodebuild.log; fail "see build/xcodebuild.log"; }
codesign --verify --deep --strict "$built" || fail "the signature is not valid."

# Move rather than copy, so Safari doesn't list the extension twice.
"$lsregister" -u "$PWD/$built" 2>/dev/null
rm -rf "$target"
mv "$built" "$target" || fail "couldn't install into ~/Applications."
"$lsregister" -f "$target"

echo; echo "Done: installed $target"
[ -n "$NO_OPEN" ] || open "$target"
