// Fake publisher. Usage: node server.mjs <port file>
import http from "node:http"; import fs from "node:fs";
const pdf = Buffer.from("%PDF-1.4\n" + "x".repeat(5000) + "\n%%EOF"); const hits = [];
http.createServer((q, r) => {
  const u = new URL(q.url, "http://x"); hits.push(u.pathname + u.search);
  const html = (b, s = 200, h = {}) => { r.writeHead(s, { "content-type": "text/html", ...h }); r.end("<!doctype html><title>" + (h.t || "Page") + "</title><body>" + b); };
  const file = (h = {}) => { r.writeHead(200, { "content-type": "application/pdf", ...h }); r.end(pdf); };
  const p = u.pathname;
  if (p === "/hits") { r.end(JSON.stringify(hits)); return; }
  if (p === "/article") return html(`<a id=epdf href="/doi/epdf/10.1111/ok.1">e</a><a id=pdf target=_blank href="/doi/pdf/10.1111/ok.2"><b id=inner>p</b></a><a id=bad href="/doi/epdf/10.1111/bad.1">b</a><a id=other href="/doi/full/10.1111/ok.1">o</a><script>document.addEventListener("click",()=>{window.pageSaw=1})</script>`);
  if (p === "/doi/pdf/10.1111/ok.1") return file({ "content-disposition": 'attachment; filename="Smith 2025.pdf"' });
  if (p === "/doi/pdf/10.1111/ok.2") return html("viewer wrapper");
  if (p === "/doi/pdfdirect/10.1111/ok.2") return file();
  if (p === "/doi/pdf/10.1111/land.1") return file();
  if (p === "/files/123.pdf") return file();
  if (p.startsWith("/doi/epdf/") || p.startsWith("/reader/") || p.startsWith("/doi/full/")) return html("reader");
  html("no", 404);
}).listen(0, "127.0.0.1", function () { fs.writeFileSync(process.argv[2], String(this.address().port)); });
