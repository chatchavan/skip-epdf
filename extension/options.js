const { DEFAULT_SETTINGS, learnRule, describeRule } = globalThis.DirectPDF;
const $ = (id) => document.getElementById(id);
let customRules = [];

function element(tag, props = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
}

function ruleView(rule) {
  const { viewer, pdf } = describeRule(rule);
  return element("div", { className: "rule" },
    element("span", { textContent: "Reader" }), element("code", { textContent: viewer }),
    element("span", { textContent: "PDF" }), element("code", { textContent: pdf }));
}

function learnFromForm() {
  const viewer = $("viewer").value.trim();
  const direct = $("direct").value.trim();
  if (!viewer || !direct) return null;
  const result = learnRule(viewer, direct);
  if (result.rule && customRules.some((r) => JSON.stringify(r) === JSON.stringify(result.rule))) {
    return { error: "You already have this rule." };
  }
  return result;
}

function updatePreview() {
  const result = learnFromForm();
  $("save").disabled = !result?.rule;
  $("preview").replaceChildren();
  if (result?.error) $("preview").append(element("div", { className: "error", textContent: result.error }));
  if (result?.rule) {
    $("preview").append(ruleView(result.rule),
      ...result.warnings.map((textContent) => element("p", { className: "warn", textContent })));
  }
}

function renderRules() {
  $("no-rules").hidden = customRules.length > 0;
  $("rules").replaceChildren(...customRules.map((rule, index) => {
    const remove = element("button", { type: "button", textContent: "Remove" });
    remove.setAttribute("aria-label", `Remove the rule for ${rule.host}`);
    remove.addEventListener("click", () => saveRules(customRules.filter((_, i) => i !== index)));
    return element("li", {}, ruleView(rule), remove);
  }));
}

async function saveRules(rules) {
  await browser.storage.local.set({ customRules: rules });
  customRules = rules;
  renderRules();
  updatePreview();
}

for (const key of ["epdf", "pdf"]) {
  $(key).addEventListener("change", () => browser.storage.local.set({ [key]: $(key).checked }));
}
$("viewer").addEventListener("input", updatePreview);
$("direct").addEventListener("input", updatePreview);
$("add").addEventListener("submit", async (event) => {
  event.preventDefault();
  const result = learnFromForm();
  if (!result?.rule) return;
  $("add").reset();
  await saveRules([...customRules, result.rule]);
});

browser.storage.local.get(DEFAULT_SETTINGS).then((stored) => {
  $("epdf").checked = stored.epdf;
  $("pdf").checked = stored.pdf;
  customRules = stored.customRules;
  renderRules();
});
