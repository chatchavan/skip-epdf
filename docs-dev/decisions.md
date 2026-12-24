# Decisions (2026-12-24)

| Topic | Choice |
|---|---|
| Install | Own Safari extension, signed with a free Apple ID (not a userscript manager) |
| Sites | Any site with `/doi/epdf/`; the user can add others |
| Links | `epdf` and `/doi/pdf/`, each with a setting |
| Landing on an epdf page | Download and stay; not repeated on reload or Back |
| Failure | Open the publisher's page with a notice |
| Filename | Publisher's, else the DOI |
| Bypass click | None |
| Adding a site | Reader URL and PDF URL are both required; the rule is learned and previewed |
| PDF links on other sites | Left in Safari's preview |
| Site access | All websites; the script does nothing unless a URL matches |

URL order: `/doi/pdfdirect/` first on Wiley and EMBO hosts, `/doi/pdf/` first elsewhere, each with `?download=true` and the other as fallback.
