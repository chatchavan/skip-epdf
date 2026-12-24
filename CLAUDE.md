# Skip ePDF (Safari web extension)

User-facing description, install steps and limits: `README.md`. Design decisions: `docs-dev/decisions.md`.

## Commands
- `node --test tests/*.test.mjs`: URL rules, learned rules, filenames
- `tests/webkit/run.sh`: the extension in WebKit's extension engine (`WKWebExtension`) against a fake publisher; no visible window
- `Ω build Skip ePDF.command`: build, sign, install to `~/Applications`, open the app (`NO_OPEN=1` skips opening, which would take focus)

## Layout
- `extension/`: the extension source. `rules.js` is pure logic shared by `content.js` and `options.js`.
- `Skip ePDF/`: Xcode project made by `safari-web-extension-packager`. It references each file in `extension/` individually, so a **new file must also be added to `project.xcproj`** (next to the `../../extension/…` entries).

## Gotchas
- Safari has no `browser.downloads`. The content script fetches the PDF and clicks an `<a download>` with a blob URL. Keep that link out of the DOM, or the page's click handlers see it.
- A PDF is accepted only if `%PDF-` is in its first 1024 bytes; `/doi/pdf/` can return an HTML viewer.
- The app's bundle id must be a case-exact prefix of the extension's.
- The signing team is read from the certificate at build time; don't commit it.
- In the test harness, pass the extension path as absolute, and set `hasAccessToPrivateData` because the web view uses a non-persistent store. Without it, content scripts silently don't run.
- curl gets a Cloudflare 403 from Wiley, so real publishers can only be checked in the user's Safari.
- The bundle id is still `io.github.chatchavan.direct-pdf-download` (the original name). Changing it would make Safari treat the extension as new and drop its settings.
