# Skip ePDF

A Safari extension that skips publishers' ePDF readers and saves the PDF straight to your download folder.

- Clicking a `/doi/epdf/…` or `/doi/pdf/…` link on a publisher's page downloads the PDF. You stay on the page.
- Opening a `/doi/epdf/…` page from elsewhere (Google Scholar, email) downloads it too.
- If the download fails, the publisher's normal page opens with a short notice.
- Files get the publisher's filename, or the DOI if there is none.

## Install

Needs Xcode with an Apple ID (a free one is enough) and an Apple Development certificate: Xcode › Settings › Apple Accounts › Manage Certificates › + › Apple Development.

1. Double-click `Ω build Skip ePDF.command`. It installs the app into `~/Applications` and opens it.
2. In Safari › Settings › Extensions, turn on **Skip ePDF** and allow it on every website.
3. In Safari › Settings › Websites › Downloads, set "When visiting other websites" to **Allow**. Otherwise Safari may ask once per site.

### Certificate renewal

The certificate lasts one year. `launchd/install.sh` installs a daily check (12:30 and at login) that:

- rebuilds the app when the certificate has expired, or when you've created a newer one in its last 30 days
- reminds you during the last 14 days
- notifies you if a rebuild fails, usually because Xcode is signed out of your Apple ID

Log: `~/Library/Logs/SkipEPDF/renew.log`. Run `launchd/install.sh` again if you move this folder; remove the check with `launchd/uninstall.sh`.

## Settings

Click the toolbar button. You can turn each link type off, and add a site the extension missed by giving the reader address and the PDF address of the same article.

## Limits

- `/doi/pdf/` links clicked on *other* sites (e.g. Google Scholar) open in Safari's preview as usual.
- ⌘-click and other modified clicks aren't intercepted.
- Added sites must serve the reader and the PDF from the same host.

## License

MIT, see `LICENSE`.
