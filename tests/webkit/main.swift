// Loads the extension in WebKit's own extension engine, in a window that is never shown.
import AppKit
import WebKit
let base = CommandLine.arguments[2], outDir = CommandLine.arguments[3]
@MainActor final class Win: NSObject, WKWebExtensionWindow { var t: [Tab] = []
  func tabs(for c: WKWebExtensionContext) -> [any WKWebExtensionTab] { t }
  func activeTab(for c: WKWebExtensionContext) -> (any WKWebExtensionTab)? { t.first } }
@MainActor final class Tab: NSObject, WKWebExtensionTab { let v: WKWebView; let w: Win; init(_ v: WKWebView, _ w: Win) { self.v = v; self.w = w }
  func webView(for c: WKWebExtensionContext) -> WKWebView? { v }
  func window(for c: WKWebExtensionContext) -> (any WKWebExtensionWindow)? { w } }
@MainActor final class D: NSObject, WKNavigationDelegate, WKUIDelegate, WKDownloadDelegate {
  var saved: [String] = [], loaded = 0, popups = 0
  func webView(_ w: WKWebView, decidePolicyFor a: WKNavigationAction, decisionHandler h: @escaping @MainActor (WKNavigationActionPolicy) -> Void) { h(a.shouldPerformDownload ? .download : .allow) }
  func webView(_ w: WKWebView, navigationAction a: WKNavigationAction, didBecome d: WKDownload) { d.delegate = self }
  func webView(_ w: WKWebView, didFinish n: WKNavigation!) { loaded += 1 }
  func webView(_ w: WKWebView, createWebViewWith c: WKWebViewConfiguration, for a: WKNavigationAction, windowFeatures f: WKWindowFeatures) -> WKWebView? { popups += 1; return nil }
  func download(_ d: WKDownload, decideDestinationUsing r: URLResponse, suggestedFilename s: String, completionHandler h: @escaping @MainActor (URL?) -> Void) { name = s; h(URL(fileURLWithPath: outDir + "/" + s)) }
  var name = ""
  func downloadDidFinish(_ d: WKDownload) { saved.append(name) }
  func download(_ d: WKDownload, didFailWithError e: Error, resumeData: Data?) { print("download error", e) }
}
var fails = 0
@MainActor func check(_ n: String, _ ok: Bool, _ info: Any = "") { print(ok ? "PASS" : "FAIL", n, ok ? "" : "\(info)"); if !ok { fails += 1 } }
@MainActor func wait(_ s: Double = 6, _ f: () -> Bool) async -> Bool { let end = Date().addingTimeInterval(s); while Date() < end { if f() { return true }; try? await Task.sleep(nanoseconds: 50_000_000) }; return f() }
@MainActor func pause(_ s: Double) async { try? await Task.sleep(nanoseconds: UInt64(s * 1e9)) }
@MainActor func run() async throws {
  let ext = try await WKWebExtension(resourceBaseURL: URL(fileURLWithPath: CommandLine.arguments[1], isDirectory: true))
  check("manifest has no errors", ext.errors.isEmpty, ext.errors)
  let ctx = WKWebExtensionContext(for: ext)
  for p in ext.requestedPermissions { ctx.setPermissionStatus(.grantedExplicitly, for: p) }
  for p in ext.allRequestedMatchPatterns { ctx.setPermissionStatus(.grantedExplicitly, for: p) }
  ctx.hasAccessToPrivateData = true // the test web view uses a non-persistent (private) store
  let ctl = WKWebExtensionController(configuration: .nonPersistent()); try ctl.load(ctx)
  let cfg = WKWebViewConfiguration(); cfg.webExtensionController = ctl; cfg.websiteDataStore = .nonPersistent()
  let d = D(), v = WKWebView(frame: NSRect(x: 0, y: 0, width: 900, height: 700), configuration: cfg)
  v.navigationDelegate = d; v.uiDelegate = d
  let nsw = NSWindow(contentRect: v.frame, styleMask: [.borderless], backing: .buffered, defer: false); nsw.contentView = v
  let win = Win(), tab = Tab(v, win); win.t = [tab]; ctl.didOpenWindow(win); ctl.didOpenTab(tab); ctl.didFocusWindow(win)
  func go(_ p: String) async { let n = d.loaded; v.load(URLRequest(url: URL(string: base + p)!)); _ = await wait { d.loaded > n } ; await pause(0.3) }
  func js(_ s: String) async -> Any? { try? await v.evaluateJavaScript(s) }

  await go("/article")
  _ = await js("document.getElementById('epdf').click()")
  check("epdf click saves with publisher's name", await wait { d.saved == ["Smith 2025.pdf"] }, d.saved)
  check("page stayed put", v.url?.path == "/article", v.url as Any)
  let untouched = await js("window.pageSaw === undefined") as? Bool
  check("page's own click handler not run", untouched == true)
  let bytes = try? Data(contentsOf: URL(fileURLWithPath: outDir + "/Smith 2025.pdf"))
  check("saved bytes are the PDF", bytes?.count == 5015 && bytes!.starts(with: Array("%PDF-".utf8)), bytes?.count as Any)
  _ = await js("document.getElementById('inner').click()")
  check("pdf link: HTML wrapper skipped, pdfdirect used, DOI name", await wait { d.saved.last == "10.1111_ok.2.pdf" }, d.saved)
  check("no new tab", d.popups == 0)
  _ = await js("document.getElementById('other').click()"); _ = await wait { v.url?.path == "/doi/full/10.1111/ok.1" }
  check("other links work normally", v.url?.path == "/doi/full/10.1111/ok.1")

  await go("/article"); var n = d.saved.count
  _ = await js("document.getElementById('bad').click()")
  check("failure opens publisher's page", await wait { v.url?.path == "/doi/epdf/10.1111/bad.1" }, v.url as Any); await pause(0.8)
  check("failure saved nothing", d.saved.count == n, d.saved)
  check("notice shown after failure", (await js("getComputedStyle(document.documentElement.lastElementChild).position==='fixed'||[...document.body.children].some(e=>e.style.position==='fixed')")) as? Bool == true)

  await go("/doi/epdf/10.1111/land.1")
  check("landing downloads", await wait { d.saved.last == "10.1111_land.1.pdf" }, d.saved)
  check("landing stays on page", v.url?.path == "/doi/epdf/10.1111/land.1")
  n = d.saved.count; let l = d.loaded; v.reload(); _ = await wait { d.loaded > l }; await pause(1)
  check("reload does not download again", d.saved.count == n, d.saved)

  // Settings page, in the extension's own configuration
  let o = WKWebView(frame: NSRect(x: 0, y: 0, width: 760, height: 900), configuration: ctx.webViewConfiguration!)
  let od = D(); o.navigationDelegate = od; let ow = NSWindow(contentRect: o.frame, styleMask: [.borderless], backing: .buffered, defer: false); ow.contentView = o
  o.load(URLRequest(url: ctx.optionsPageURL!)); _ = await wait { od.loaded > 0 }; await pause(0.5)
  check("toggles start on", (try? await o.evaluateJavaScript("epdf.checked && pdf.checked")) as? Bool == true)
  await go("/reader/123"); await pause(0.5); check("unknown site ignored", d.saved.count == n)
  _ = try? await o.evaluateJavaScript("viewer.value='\(base)/reader/55'; direct.value='\(base)/files/55.pdf'; viewer.dispatchEvent(new Event('input')); 0")
  let img = try? await o.takeSnapshot(configuration: nil)
  if let t = img?.tiffRepresentation { try? NSBitmapImageRep(data: t)?.representation(using: .png, properties: [:])?.write(to: URL(fileURLWithPath: outDir + "/options.png")) }
  _ = try? await o.evaluateJavaScript("save.click(); 0"); await pause(0.5)
  check("rule listed", (try? await o.evaluateJavaScript("document.querySelectorAll('#rules li').length")) as? Int == 1)
  await go("/reader/123"); check("custom rule downloads", await wait { d.saved.last == "123.pdf" }, d.saved)
  _ = try? await o.evaluateJavaScript("document.getElementById('epdf').click(); 0"); await pause(0.5); n = d.saved.count
  await go("/doi/epdf/10.1111/land.1"); await pause(1); check("epdf turned off", d.saved.count == n, d.saved)
  check("no extension errors", ctx.errors.isEmpty, ctx.errors)
}
let app = NSApplication.shared; app.setActivationPolicy(.prohibited)
Task { @MainActor in do { try await run() } catch { print("FAIL", error); fails += 1 }; print(fails == 0 ? "ALL PASS" : "\(fails) FAILED"); exit(fails == 0 ? 0 : 1) }
app.run()
