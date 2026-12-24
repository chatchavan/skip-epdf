// URL logic only: no DOM and no browser APIs, so Node can test it.
// Loaded as a classic script by the content script and the settings page.
(() => {
  const DEFAULT_SETTINGS = { epdf: true, pdf: true, customRules: [] };

  // /doi/epdf/10.1111/dom.16275 -> prefix "/doi", kind "epdf", doi "10.1111/dom.16275"
  const DOI_PATH = /^(.*\/doi)\/(epdf|pdf|pdfdirect|pdfplus)\/(10\.[^/]+\/.+)$/i;

  // On these hosts /doi/pdf/ may be a viewer page and /doi/pdfdirect/ is the file.
  const PDFDIRECT_FIRST = /(^|\.)(wiley\.com|literatumonline\.com|embopress\.org)$/i;

  function parse(url) {
    try {
      const u = new URL(url);
      return /^https?:$/.test(u.protocol) ? u : null;
    } catch {
      return null;
    }
  }

  function safeDecode(text) {
    try {
      return decodeURIComponent(text);
    } catch {
      return text;
    }
  }

  // Returns null if the URL isn't handled, otherwise
  // { kind: "epdf" | "pdf" | "custom", candidates: [URLs to try in order], id }.
  function matchUrl(url, settings = DEFAULT_SETTINGS) {
    const u = parse(url);
    if (!u) return null;

    for (const rule of settings.customRules || []) {
      const pdf = applyRule(rule, u);
      if (pdf) return { kind: "custom", candidates: [pdf], id: idFromPath(new URL(pdf).pathname) };
    }

    const m = DOI_PATH.exec(u.pathname);
    if (!m) return null;
    const [, prefix, form, doi] = m;
    const kind = form.toLowerCase() === "epdf" ? "epdf" : "pdf";
    if (!settings[kind]) return null;

    const paths = PDFDIRECT_FIRST.test(u.hostname) ? ["pdfdirect", "pdf"] : ["pdf", "pdfdirect"];
    const candidates = paths.map((p) => `${u.origin}${prefix}/${p}/${doi}?download=true`);
    if (kind === "pdf") candidates.push(u.origin + u.pathname + u.search);
    return { kind, candidates: [...new Set(candidates)], id: safeDecode(doi) };
  }

  function idFromPath(pathname) {
    const segments = pathname.split("/").filter(Boolean).map(safeDecode);
    return segments.findLast(hasDigit) || segments.pop() || "document";
  }

  // ---- Custom rules, learned from one viewer URL and its PDF URL ----
  // A rule is plain data:
  //   host
  //   viewerPath:  [{ lit } | { id: n } | { any: true }]   one entry per path segment
  //   viewerQuery: [{ name, id: n }]
  //   pdfPath:     [[string | n, ...]]                     parts of each path segment
  //   pdfQuery:    [[name, [string | n, ...]]]

  const segmentsOf = (u) => u.pathname.split("/").map(safeDecode);
  const hasDigit = (s) => /\d/.test(s);
  const stem = (s) => s.replace(/\.(html?|xhtml|pdf|php|aspx?)$/i, "");

  // Position of id in text, only where it isn't part of a longer word or number.
  function findToken(text, id) {
    for (let i = text.indexOf(id); i !== -1; i = text.indexOf(id, i + 1)) {
      const before = text[i - 1] || "";
      const after = text[i + id.length] || "";
      if (!/[a-z0-9]/i.test(before) && !/[a-z0-9]/i.test(after)) return i;
    }
    return -1;
  }

  // Splits text into literal strings and id numbers; longer ids win.
  function templatize(text, ids) {
    const order = ids.map((_, n) => n).sort((a, b) => ids[b].length - ids[a].length);
    for (const n of order) {
      const i = findToken(text, ids[n]);
      if (i === -1) continue;
      return [
        ...templatize(text.slice(0, i), ids),
        n,
        ...templatize(text.slice(i + ids[n].length), ids),
      ];
    }
    return text ? [text] : [];
  }

  // Returns { rule, warnings } or { error }.
  function learnRule(viewerUrl, pdfUrl) {
    const viewer = parse(viewerUrl.trim());
    const pdf = parse(pdfUrl.trim());
    if (!viewer) return { error: "The viewer URL isn't a valid http(s) address." };
    if (!pdf) return { error: "The PDF URL isn't a valid http(s) address." };
    if (viewer.origin !== pdf.origin) {
      return { error: `Both URLs must be on the same site. These are on ${viewer.host} and ${pdf.host}, and Safari doesn't let the page read a PDF from another site.` };
    }
    if (viewer.pathname === pdf.pathname && viewer.search === pdf.search) {
      return { error: "The two URLs are the same." };
    }

    const pdfTexts = [...segmentsOf(pdf), ...[...pdf.searchParams.values()]];
    const inPdf = (id) => pdfTexts.some((t) => findToken(t, id) !== -1);
    const ids = [];
    const idNumber = (value) => {
      const known = ids.indexOf(value);
      return known !== -1 ? known : ids.push(value) - 1;
    };

    const viewerPath = segmentsOf(viewer).map((segment) => {
      if (!hasDigit(segment)) return { lit: segment };
      if (inPdf(segment)) return { id: idNumber(segment) };
      const base = stem(segment);
      if (base !== segment && inPdf(base)) return { id: idNumber(base), suffix: segment.slice(base.length) };
      return { any: true };
    });
    const viewerQuery = [];
    for (const [name, value] of viewer.searchParams) {
      if (hasDigit(value) && inPdf(value)) viewerQuery.push({ name, id: idNumber(value) });
    }
    if (!ids.length) {
      return { error: "I couldn't find an article number or DOI that appears in both URLs, so there is no rule to learn." };
    }

    const pdfPath = segmentsOf(pdf).map((s) => templatize(s, ids));
    const pdfQuery = [...pdf.searchParams].map(([name, value]) => [name, templatize(value, ids)]);

    const warnings = [];
    const fixed = [...pdfPath, ...pdfQuery.map(([, parts]) => parts)]
      .flat()
      .filter((part) => typeof part === "string" && /\d{4,}|[0-9a-f]{12,}/i.test(part));
    if (fixed.length) {
      warnings.push(`The PDF URL contains “${fixed[0]}”, which isn't in the viewer URL. If it differs for each article, the rule only works for this one.`);
    }
    return { rule: { host: viewer.host, viewerPath, viewerQuery, pdfPath, pdfQuery }, warnings };
  }

  function applyRule(rule, u) {
    if (u.host !== rule.host) return null;
    const segments = segmentsOf(u);
    if (segments.length !== rule.viewerPath.length) return null;

    const values = [];
    // The same id may appear twice in the viewer URL; both must then agree.
    const capture = (n, value) => {
      if (!value || (values[n] !== undefined && values[n] !== value)) return false;
      values[n] = value;
      return true;
    };
    for (let i = 0; i < segments.length; i++) {
      const want = rule.viewerPath[i];
      const got = segments[i];
      if (want.any) {
        if (!got) return null;
      } else if (want.lit !== undefined) {
        if (want.lit !== got) return null;
      } else {
        const suffix = want.suffix || "";
        if (!got.endsWith(suffix)) return null;
        if (!capture(want.id, got.slice(0, got.length - suffix.length))) return null;
      }
    }
    for (const { name, id } of rule.viewerQuery) {
      if (!capture(id, u.searchParams.get(name))) return null;
    }

    const fill = (parts) => parts.map((p) => (typeof p === "number" ? values[p] : p)).join("");
    const out = new URL(u.origin);
    out.pathname = rule.pdfPath.map((parts) => encodeURIComponent(fill(parts))).join("/");
    for (const [name, parts] of rule.pdfQuery) out.searchParams.append(name, fill(parts));
    return out.href === u.href ? null : out.href;
  }

  // Readable form of a rule for the settings page.
  function describeRule(rule) {
    const label = (n) => `{id${n + 1}}`;
    const parts = (list) => list.map((p) => (typeof p === "number" ? label(p) : p)).join("");
    const viewerPath = rule.viewerPath
      .map((s) => (s.any ? "*" : s.lit !== undefined ? s.lit : label(s.id) + (s.suffix || "")))
      .join("/");
    const viewerQuery = rule.viewerQuery.map((q) => `${q.name}=${label(q.id)}`).join("&");
    const pdfQuery = rule.pdfQuery.map(([name, p]) => `${name}=${parts(p)}`).join("&");
    return {
      viewer: rule.host + viewerPath + (viewerQuery && `?${viewerQuery}`),
      pdf: rule.host + rule.pdfPath.map(parts).join("/") + (pdfQuery && `?${pdfQuery}`),
    };
  }

  // ---- Filenames ----

  function filenameFromDisposition(header) {
    if (!header) return null;
    const extended = /filename\*\s*=\s*[\w-]+'[^']*'([^;]+)/i.exec(header);
    if (extended) return safeDecode(extended[1].trim());
    const plain = /filename\s*=\s*(?:"([^"]*)"|([^;]+))/i.exec(header);
    return plain ? safeDecode((plain[1] ?? plain[2]).trim()) || null : null;
  }

  // The publisher's filename, or the DOI if there is none.
  function chooseFilename(disposition, id) {
    const name = (filenameFromDisposition(disposition) || id)
      .replace(/[\/\\:*?"<>|\u0000-\u001f]+/g, "_")
      .replace(/^[.\s]+/, "")
      .slice(0, 180);
    return /\.pdf$/i.test(name) ? name : `${name || "document"}.pdf`;
  }

  globalThis.DirectPDF = { DEFAULT_SETTINGS, matchUrl, learnRule, applyRule, describeRule, chooseFilename };
})();
