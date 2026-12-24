# Skip ePDF (Safari web extension)

User-facing description, install steps and limits: `README.md`. Design decisions: `docs-dev/decisions.md`.

## Commands
- `node --test tests/*.test.mjs`: URL rules, learned rules, filenames
- `tests/webkit/run.sh`: the extension in WebKit's extension engine (`WKWebExtension`) against a fake publisher; no visible window
- `Ω build Skip ePDF.command`: build, sign, install to `~/Applications`, open the app (`NO_OPEN=1` skips opening, which would take focus)

- `tests/renew.test.sh`: decisions of the certificate renewal job, with a pretend date
- `launchd/install.sh` / `uninstall.sh`: LaunchAgent `com.local.skip-epdf.renew`, which runs `launchd/renew.sh` daily

- `swift scripts/make-icons.swift`: redraws all extension and app icons

## Layout
- `extension/`: the extension source. `rules.js` is pure logic shared by `content.js` and `options.js`.
- `Skip ePDF/`: Xcode project made by `safari-web-extension-packager`. It references each file in `extension/` individually, so a **new file must also be added to `project.xcproj`** (next to the `../../extension/…` entries).

## Gotchas
- The renewal job builds the **last commit** (`git archive HEAD`), not the working folder. Commit only working states.
- Confirmed by the user in Safari 27.3 (2026-12-24): epdf page and PDF link downloads on a real publisher site, and the extension staying on after a Safari restart.
- Not yet seen for real: xcodebuild creating a new certificate after expiry (documented for `-allowProvisioningUpdates`), and Safari keeping the extension on after a rebuild with a new certificate.
- Safari has no `browser.downloads`. The content script fetches the PDF and clicks an `<a download>` with a blob URL. Keep that link out of the DOM, or the page's click handlers see it.
- A PDF is accepted only if `%PDF-` is in its first 1024 bytes; `/doi/pdf/` can return an HTML viewer.
- The app's bundle id must be a case-exact prefix of the extension's.
- The signing team is read from the certificate at build time; don't commit it.
- In the test harness, pass the extension path as absolute, and set `hasAccessToPrivateData` because the web view uses a non-persistent store. Without it, content scripts silently don't run.
- curl gets a Cloudflare 403 from Wiley, so real publishers can only be checked in the user's Safari.
