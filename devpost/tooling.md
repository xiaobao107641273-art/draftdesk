<!-- FINALIZE BEFORE SUBMITTING: complete the WebStorm session in
ROLAND-CHECKLIST.md (step 4), then replace the [bracketed] parts below with
what actually happened in that session and delete this comment. Do not
submit claims about JetBrains usage that did not happen. -->

# Devpost — Tooling explanation (draft)

DraftDesk is a zero-dependency static web app (HTML/CSS/vanilla JS + a
small Node dev server), which made the JetBrains toolchain the centre of
the whole workflow:

- **WebStorm** — the project IDE. The repository ships as a WebStorm
  project (`.idea/` committed, as the hackathon encourages): module layout,
  code style, and the built-in HTTP server configuration for one-click
  local preview. [Final pass: inspections/refactors performed in the
  WebStorm session — e.g. the analysis-module cleanup — to be described
  here.]
- **JetBrains Air / Junie (AI coding agent)** — used inside the IDE for
  [the agent-assisted changes made during the WebStorm session: describe
  the task given to the agent, what it produced, and what was reviewed/
  changed by hand]. The broader AI-agent build story — including how the
  bulk of the codebase was produced by an AI coding agent under human
  direction, and how the test suite kept it honest — is written up in our
  Best AI-Powered Workflow Story case study.
- **Node.js (via WebStorm run configurations)** — `server.js` for the
  local judge preview and `tests/run-tests.js` for the 14-test suite that
  covers the draft engine, Fearless lockout rules, analysis, and data
  providers.
- **DataGrip** — [optional: if used to inspect/validate the scouting
  dataset JSON during the GRID-adapter work, describe it here; otherwise
  delete this bullet.]

Other tools: Riot Data Dragon (public static data), GRID (scouting data
provider target), Git/GitHub for the public repository.
