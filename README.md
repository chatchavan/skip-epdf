# Direct PDF Download

A Safari extension that skips publishers' ePDF readers and saves the PDF straight to your download folder.

- Clicking a `/doi/epdf/…` or `/doi/pdf/…` link on a publisher's page downloads the PDF. You stay on the page.
- Opening a `/doi/epdf/…` page from elsewhere (Google Scholar, email) downloads it too.
- If the download fails, the publisher's normal page opens with a short notice.
- Files get the publisher's filename, or the DOI if there is none.

## Install

Needs Xcode with an Apple ID (a free one is enough) and an Apple Development certificate: Xcode › Settings › Apple Accounts › Manage Certificates › + › Apple Development.

1. Double-click `Ω build Direct PDF Download.command`. It installs the app into `~/Applications` and opens it.
2. In Safari › Settings › Extensions, turn on **Direct PDF Download** and allow it on every website.
3. In Safari › Settings › Websites › Downloads, set "When visiting other websites" to **Allow**. Otherwise Safari may ask once per site.

The certificate lasts one year. After that, create a new one and build again.

## Settings

Click the toolbar button. You can turn each link type off, and add a site the extension missed by giving the reader address and the PDF address of the same article.

## Limits

- `/doi/pdf/` links clicked on *other* sites (e.g. Google Scholar) open in Safari's preview as usual.
- ⌘-click and other modified clicks aren't intercepted.
- Added sites must serve the reader and the PDF from the same host.
