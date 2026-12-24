(() => {
  const { DEFAULT_SETTINGS, matchUrl, chooseFilename } = globalThis.DirectPDF;
  const FAILED_KEY = "direct-pdf-failed"; // set before opening the publisher's page after a failure
  const CHALLENGE_KEY = "direct-pdf-challenge"; // set while a Cloudflare check is on screen

  let settings = DEFAULT_SETTINGS;
  const settingsReady = browser.storage.local
    .get(DEFAULT_SETTINGS)
    .then((stored) => { settings = stored; })
    .catch(() => {});
  browser.storage.onChanged.addListener((changes, area) => {
    if (area !== "local") return;
    settings = { ...settings };
    for (const [key, { newValue }] of Object.entries(changes)) settings[key] = newValue ?? DEFAULT_SETTINGS[key];
  });

  // sessionStorage can throw when a site's storage is blocked.
  const session = {
    take(key) {
      try {
        const value = sessionStorage.getItem(key);
        sessionStorage.removeItem(key);
        return value;
      } catch { return null; }
    },
    set(key, value) {
      try { sessionStorage.setItem(key, value); } catch {}
    },
  };

  // ---- Notice in the corner of the page ----
  let notice;
  function showNotice(text, seconds) {
    if (!notice) {
      const host = document.createElement("div");
      host.style.cssText = "all:initial;position:fixed;right:20px;bottom:20px;z-index:2147483647";
      const root = host.attachShadow({ mode: "closed" });
      root.innerHTML = `<style>
        div { font: 13px/1.4 -apple-system, sans-serif; max-width: 340px; padding: 10px 14px; border-radius: 8px;
              color: #fff; background: #1d1d1fee; box-shadow: 0 4px 16px #0005; overflow-wrap: anywhere; }
      </style><div role="status"></div>`;
      notice = { host, box: root.querySelector("div") };
    }
    clearTimeout(notice.timer);
    notice.box.textContent = text;
    if (!notice.host.isConnected) (document.body || document.documentElement).append(notice.host);
    if (seconds) notice.timer = setTimeout(() => notice.host.remove(), seconds * 1000);
  }

  // ---- Fetch and save ----
  // Returns { blob, filename } or { challenge: boolean }.
  async function fetchPdf({ candidates, id }) {
    let challenge = false;
    for (const url of candidates) {
      try {
        const response = await fetch(url, { credentials: "include" });
        if (response.headers.get("cf-mitigated") === "challenge") challenge = true;
        if (!response.ok || /^text\/html/i.test(response.headers.get("content-type") || "")) {
          response.body?.cancel().catch(() => {});
          continue;
        }
        const blob = await response.blob();
        // Some servers send junk before the header; PDF readers accept it within the first 1024 bytes.
        if (!(await blob.slice(0, 1024).text()).includes("%PDF-")) continue;
        return { blob, filename: chooseFilename(response.headers.get("content-disposition"), id) };
      } catch {
        // Network error or a redirect to another site (login): try the next one.
      }
    }
    return { challenge };
  }

  function save(blob, filename) {
    // A generic type keeps Safari from showing the PDF instead of saving it.
    const url = URL.createObjectURL(new Blob([blob], { type: "application/octet-stream" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.click(); // never added to the page, so the page's own click handlers can't interfere
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  }

  const running = new Set();
  async function download(match) {
    const key = match.candidates[0];
    if (running.has(key)) return { duplicate: true };
    running.add(key);
    try {
      showNotice("Downloading PDF…");
      const result = await fetchPdf(match);
      if (result.blob) {
        save(result.blob, result.filename);
        showNotice(`PDF sent to Downloads: ${result.filename}`, 4);
      }
      return result;
    } finally {
      running.delete(key);
    }
  }

  // ---- Clicked links ----
  addEventListener("click", async (event) => {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const link = event.composedPath().find((el) => el instanceof HTMLAnchorElement && el.href);
    // Another site's PDF can't be read from here. Its reader page downloads once it opens.
    if (!link || new URL(link.href, location.href).origin !== location.origin) return;
    const match = matchUrl(link.href, settings);
    if (!match) return;

    event.preventDefault();
    event.stopImmediatePropagation();
    const result = await download(match);
    if (result.blob || result.duplicate) return;
    session.set(FAILED_KEY, String(Date.now()));
    showNotice("Couldn't download the PDF. Opening the publisher's page…");
    location.assign(link.href);
  }, true);

  // ---- Landing on a reader page ----
  const isChallengePage = () => /^just a moment/i.test(document.title);

  async function onLanding() {
    await settingsReady;
    const failedAt = Number(session.take(FAILED_KEY));
    if (failedAt && Date.now() - failedAt < 60_000) {
      showNotice("The PDF couldn't be downloaded automatically. You may need to sign in, or have no access.", 10);
      return;
    }
    const match = matchUrl(location.href, settings);
    if (!match || match.kind === "pdf") return;

    // Don't download again on reload or Back, except right after a Cloudflare check.
    const afterChallenge = session.take(CHALLENGE_KEY);
    const type = performance.getEntriesByType("navigation")[0]?.type;
    if (isChallengePage()) {
      session.set(CHALLENGE_KEY, "1");
      return;
    }
    if (type && type !== "navigate" && !afterChallenge) return;

    const result = await download(match);
    if (!result.blob && !result.duplicate) {
      showNotice(result.challenge
        ? "The publisher's bot check blocked the download. Use the page's own download button."
        : "The PDF couldn't be downloaded automatically. You may need to sign in, or have no access.", 10);
    }
  }

  if (document.readyState === "loading") addEventListener("DOMContentLoaded", onLanding, { once: true });
  else onLanding();
})();
