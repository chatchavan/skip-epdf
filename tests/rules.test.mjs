import test from "node:test";
import assert from "node:assert/strict";
import "../extension/rules.js";

const { DEFAULT_SETTINGS, matchUrl, learnRule, applyRule, describeRule, chooseFilename } = globalThis.DirectPDF;
const first = (url, settings) => matchUrl(url, settings)?.candidates[0];

test("Wiley hosts try pdfdirect first", () => {
  const base = "https://dom-pubs.pericles-prod.literatumonline.com/doi";
  assert.deepEqual(matchUrl(`${base}/epdf/10.1111/dom.16275`), {
    kind: "epdf",
    candidates: [`${base}/pdfdirect/10.1111/dom.16275?download=true`, `${base}/pdf/10.1111/dom.16275?download=true`],
    id: "10.1111/dom.16275",
  });
});

test("other hosts try pdf first and drop the old query", () => {
  assert.equal(first("https://www.tandfonline.com/doi/epdf/10.1080/123.456?needAccess=true"),
    "https://www.tandfonline.com/doi/pdf/10.1080/123.456?download=true");
  assert.equal(matchUrl("https://dl.acm.org/doi/pdf/10.1145/1.2").kind, "pdf");
  assert.equal(matchUrl("https://dl.acm.org/doi/pdf/10.1145/1.2").candidates.at(-1), "https://dl.acm.org/doi/pdf/10.1145/1.2");
});

test("encoded and multi-slash DOIs keep their encoding", () => {
  assert.equal(first("https://x.org/doi/epdf/10.1002/(SICI)1097%3C1::AID%3E3.0.CO;2-A"),
    "https://x.org/doi/pdf/10.1002/(SICI)1097%3C1::AID%3E3.0.CO;2-A?download=true");
  assert.equal(first("https://x.org/doi/epdf/10.1002/a/b"), "https://x.org/doi/pdf/10.1002/a/b?download=true");
});

test("other pages are ignored", () => {
  for (const url of ["https://x.org/doi/10.1111/a", "https://x.org/doi/full/10.1111/a", "https://x.org/doi/epdf/",
    "https://x.org/?u=/doi/epdf/10.1111/a", "javascript:void 0", "file:///doi/epdf/10.1111/a", "nonsense"]) {
    assert.equal(matchUrl(url), null, url);
  }
});

test("each link type can be turned off", () => {
  assert.equal(matchUrl("https://x.org/doi/epdf/10.1/a", { ...DEFAULT_SETTINGS, epdf: false }), null);
  assert.equal(matchUrl("https://x.org/doi/pdf/10.1/a", { ...DEFAULT_SETTINGS, pdf: false }), null);
  assert.ok(matchUrl("https://x.org/doi/epdf/10.1/a", { ...DEFAULT_SETTINGS, pdf: false }));
});

const learnAndApply = (viewer, pdf, other) => {
  const { rule, error } = learnRule(viewer, pdf);
  assert.equal(error, undefined);
  assert.equal(applyRule(rule, new URL(viewer)), pdf);
  return applyRule(JSON.parse(JSON.stringify(rule)), new URL(other));
};

test("learns rules from path, suffix, DOI and query ids", () => {
  assert.equal(learnAndApply("https://j.org/reader/123", "https://j.org/files/123.pdf", "https://j.org/reader/987"),
    "https://j.org/files/987.pdf");
  assert.equal(learnAndApply("https://j.org/a/s41-2.html", "https://j.org/pdf/s41-2.pdf", "https://j.org/a/s99-7.html"),
    "https://j.org/pdf/s99-7.pdf");
  assert.equal(learnAndApply("https://j.org/v/10.1000/ab1", "https://j.org/get?doi=10.1000%2Fab1&dl=1", "https://j.org/v/10.2000/cd2"),
    "https://j.org/get?doi=10.2000%2Fcd2&dl=1");
  assert.equal(learnAndApply("https://j.org/view?id=55&tab=x", "https://j.org/article/55/pdf", "https://j.org/view?tab=y&id=66"),
    "https://j.org/article/66/pdf");
  assert.equal(learnAndApply("https://j.org/vol/12/art/99/read", "https://j.org/dl/99", "https://j.org/vol/13/art/77/read"),
    "https://j.org/dl/77");
});

test("a learned rule ignores other pages of the site", () => {
  const { rule } = learnRule("https://j.org/reader/123", "https://j.org/files/123.pdf");
  for (const url of ["https://j.org/about/123", "https://j.org/reader", "https://j.org/reader/", "https://k.org/reader/1"]) {
    assert.equal(applyRule(rule, new URL(url)), null, url);
  }
  const settings = { ...DEFAULT_SETTINGS, epdf: false, customRules: [rule] };
  assert.deepEqual(matchUrl("https://j.org/reader/5", settings), { kind: "custom", candidates: ["https://j.org/files/5.pdf"], id: "5.pdf" });
  assert.deepEqual(describeRule(rule), { viewer: "j.org/reader/{id1}", pdf: "j.org/files/{id1}.pdf" });
});

test("explains pairs it can't learn from", () => {
  assert.match(learnRule("x", "https://j.org/1").error, /viewer URL/);
  assert.match(learnRule("https://j.org/1", "https://k.org/1.pdf").error, /same site/);
  assert.match(learnRule("https://j.org/r/1", "https://j.org/r/1").error, /the same/);
  assert.match(learnRule("https://j.org/r/123", "https://j.org/f/456.pdf").error, /no rule/);
  assert.equal(learnRule("https://j.org/r/123", "https://j.org/f/98765/123.pdf").warnings.length, 1);
});

test("filenames come from the publisher, then the DOI", () => {
  assert.equal(chooseFilename('attachment; filename="Smith 2025.pdf"', "10.1/a"), "Smith 2025.pdf");
  assert.equal(chooseFilename("attachment; filename=a.pdf; size=3", "10.1/a"), "a.pdf");
  assert.equal(chooseFilename("attachment; filename=x.pdf; filename*=UTF-8''M%C3%BCller.pdf", "10.1/a"), "Müller.pdf");
  assert.equal(chooseFilename(null, "10.1111/dom.16275"), "10.1111_dom.16275.pdf");
  assert.equal(chooseFilename("inline", "10.1/a"), "10.1_a.pdf");
  assert.equal(chooseFilename('attachment; filename="../../x"', "10.1/a"), "_.._x.pdf");
});
