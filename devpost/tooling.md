# Devpost — Tooling explanation

DraftDesk is a zero-dependency static web app (HTML/CSS/vanilla JS + a
small Node dev server), which made the JetBrains toolchain the centre of
the whole workflow:

- **WebStorm (2026.3)** — the project IDE. The repository ships as a
  WebStorm project (`.idea/` committed, as the hackathon encourages):
  module layout, code style, and the built-in HTTP server configuration
  for one-click local preview. In the hands-on WebStorm session on
  2026-12-09 (JetBrains account signed in inside the IDE), a full-project
  **Inspect Code** run with the Project Default profile reported 39,353
  findings across CSS, HTML, JavaScript/TypeScript, XML and other
  categories — most of them spell-checking and data-file noise, which the
  IDE's grouping by category and file made easy to triage. One real fix
  was applied straight from the inspection results: the CSS
  "Non-integer length (px)" inspection flagged 14 fractional pixel
  values in `app/css/styles.css` (which can render inconsistently across
  browsers), and the IDE's "round to integer" quick fix corrected all of
  them. That fix, together with the session's `.idea/vcs.xml`, shipped
  as commit `5a81ddf` on 2026-12-09.
- **JetBrains Air / Junie (AI coding agent)** — in the same session, the
  IDE's AI agent panel was used to explore the codebase: the agent read
  the project structure (`app/index.html`, `app/js`, `app/css`) and
  drafted a small enhancement, whose proposed diff was reviewed
  line-by-line in the IDE's code-review view before any of it could
  touch the working tree. The broader AI-agent build story — including
  how the bulk of the codebase was produced by an AI coding agent under
  human direction, and how the test suite kept it honest — is written up
  in our Best AI-Powered Workflow Story case study.
- **Node.js (via WebStorm run configurations)** — `server.js` for the
  local judge preview and `tests/run-tests.js` for the 34-test suite
  that covers the draft engine, Fearless lockout rules, analysis, and
  data providers.

Other tools: Riot Data Dragon (public static data), GRID (scouting data
provider target), Git/GitHub for the public repository.
