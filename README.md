# DraftDesk — Macro Scouting & Fearless Draft Organizer

A coaching platform for competitive League of Legends that replaces the
pre-match spreadsheet pile with one screen: a **Fearless-Draft-ready draft
organizer**, a **live draft read** (win-probability estimate + composition
comparison), and an **opponent scouting report** that turns pick/ban history
into concrete, evidence-backed counter-strategies.

Built for the **Cloud9 × JetBrains "Sky's The Limit" Hackathon 2026,
Category 2 (LoL): Macro Scouting & Draft Management System** — it combines
both featured blueprints (Automated Macro Scouting Tool + Modular Draft
Organizer with Fearless Draft support) and implements both "next level"
ideas from the category brief: data-backed *How to Win* insights and a live
win-rate impact readout as the draft unfolds.

## Run it

No build step, no dependencies.

```bash
node server.js          # → http://localhost:8077
```

…or open `app/index.html` in a browser, or deploy `app/` to any static host
(GitHub Pages, Netlify, …). Requires Node ≥ 18 only for the optional dev
server.

## What it does

**Draft organizer (Fearless-ready)**
- Full professional 20-step pick/ban sequence for Bo3/Bo5 series, with
  per-pick role assignment, undo, a draft log, and JSON export/import of the
  whole series.
- Fearless Draft rules enforced by the engine: every champion picked in an
  earlier game is locked for both teams for the rest of the series; the
  champion grid shows banned / picked / Fearless-locked states at a glance.

**Live draft read**
- Win-probability estimate that updates after every pick and ban, driven by
  composition features (frontline, engage, utility/CC proxies, scaling,
  early power, AD/AP balance, role coverage), a scouting comfort-pick
  prior, and **empirical-Bayes champion win-rate priors** from the loaded
  dataset (observed win rates shrunk toward 50% for small samples) — with
  the top drivers listed in plain coach language, and a step-by-step
  win-probability curve so you watch the read form. It is a transparent
  heuristic baseline, not a trained model (see Methodology).
- Side-by-side composition feature bars for both teams.

**Opponent scouting & "How to Win"**
- Tendency report: most-picked champions overall and by role, Game-1
  priority picks, ban pressure (most banned against them / their own bans),
  macro tendencies (first dragon / Herald / tower rates, average gold
  diff @15, average game time), and Fearless pool depth per role by game
  number.
- Counter-strategies that react to the live draft, **quantified**: every
  comfort pick gets a with/without win-rate split, so a ban target reads
  "Ban Sejuani → their win rate falls by 37.5 points (75% with her, 37.5%
  without)" — and a comfort pick the opponent keeps losing on earns a
  "don't spend a ban" warning instead. Plus Fearless pool squeezes from
  Game 3, a Fearless fade split (Game 1 vs Game 2+ win rate), and macro
  counters — each with its supporting evidence (sample size, rate).

## Screenshots

Captured from the running app (demo draft pre-played via `?demo=1` /
`?demo=2`); ready-made copies for the Devpost gallery live in
[`devpost/gallery/`](devpost/gallery/).

![DraftDesk — completed Game 1 draft with live read](devpost/gallery/01-draft-desk-live.png)
![Live draft read — win-probability curve and How to Win](devpost/gallery/02-live-read-and-how-to-win.png)
![Fearless Draft, Game 2 — earlier picks locked](devpost/gallery/03-fearless-game-2.png)
![How to Win — quantified counter-strategies](devpost/gallery/05-how-to-win-quantified.png)
![Opponent scouting report](devpost/gallery/04-scouting-report.png)

## Data

- **Champions:** Riot's public Data Dragon static CDN at runtime (no
  account or API key), with a bundled snapshot (patch 16.23.1) as an
  offline fallback. The header badge always shows which source is active.
- **Scouting:** ships with a clearly labelled **fictional sample dataset**
  (team "NOVA") so the full workflow runs today. To scout a real opponent,
  download series data from **GRID** and use *Import GRID scouting export* —
  a built-in converter turns a GRID series export into DraftDesk's schema
  automatically (champion display names resolved to Data Dragon ids, roles
  normalized, objectives/gold/duration derived), then validates the result
  and swaps the dataset without code changes. Field mapping and the
  accepted export shapes: [`docs/GRID-ADAPTER.md`](docs/GRID-ADAPTER.md);
  a constructed format sample lives at `app/data/grid-export-sample.json`.

## Tests

```bash
node tests/run-tests.js   # 34 tests: draft engine, Fearless lockout,
                          # series export/import round-trip, analysis,
                          # win-rate quantification, empirical-Bayes
                          # priors, GRID converter, provider validation
```

The engine and analysis modules are environment-agnostic, so the tests
exercise the exact files the browser ships.

## Layout

```
app/            the web app (static, zero dependencies)
server.js       zero-dependency local server
tests/          Node test suite
docs/           GRID adapter field mapping
devpost/        submission texts (description, methodology, tooling, AI story)
```

## License

MIT — see [LICENSE](LICENSE). Champion data and images are © Riot Games,
served from Riot's public Data Dragon CDN; this is a fan/coaching tool and
is not affiliated with or endorsed by Riot Games or Cloud9.
