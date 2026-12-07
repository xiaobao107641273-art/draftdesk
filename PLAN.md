# PLAN — Cloud9 × JetBrains "Sky's The Limit" Hackathon 2026 entry

## Event facts (verified from the official Devpost pages, 2026-12-06)

- Prize pool $25,000. Category 2 winner: $6,000 + perks; runner-up $2,000.
  Bonus: $1,000 for Best AI-Powered Workflow Story.
- Deadline: Jan 12, 2027, 11:00 AM PT = **Jan 13, 03:00 Asia/Shanghai**.
- Judging criteria: Technological Implementation, Design, Potential Impact,
  Quality of the Idea, Presentation.
- Required: ≥1 JetBrains tool used to build; public repo with open-source
  license at root; working project (live link or judge-accessible build);
  text description incl. tooling explanation; methodology write-up; public
  YouTube demo video ≤ 3 min.

## Category choice: Category 2 (LoL) — and why

The brief defaults to Category 2 unless the official page argues otherwise.
It doesn't — it confirms it:

1. Category 2's Submission Specifics name two featured blueprints —
   *Automated Macro Scouting Tool* and *Modular Draft Organizer supporting
   Fearless Draft rules* — and explicitly allow building your own innovation.
   **DraftDesk combines both blueprints in one tool**, which maps 1:1 onto
   the judges' stated questions ("What pick/ban tendencies repeat most often
   for this opponent?" / "How does the opponent's draft strategy shift in a
   Fearless Draft Game 3, 4 or 5?").
2. The "take it to the next level" items — data-backed "How to Win"
   counter-strategies and a **live draft win-rate readout** — are both
   implemented, so the entry speaks directly to the rubric's upside criteria.
3. Category 1 (VALORANT) leans on GRID telemetry specifics (ability landing
   inference) that can't be validated without the registrant data drop;
   Category 3 is a game build with a Rider/Unity-shaped toolchain. Category 2
   is the one where a web app + public static data (Data Dragon) produces a
   fully working, judge-runnable product today, with GRID as a drop-in
   upgrade rather than a prerequisite (the rules state GRID is optional for
   every category).

## Product: DraftDesk

A single-page web app (zero build step, zero dependencies) with three
cooperating parts:

1. **Fearless Draft Organizer** — full 20-step professional pick/ban state
   machine (Bo3/Bo5 series), role assignment per pick, undo, draft log,
   JSON export. Fearless rules are enforced by the engine: champions picked
   in earlier games are locked for both teams for the rest of the series,
   with the shrinking pool visualized in the champion grid.
2. **Live draft read** — as the draft progresses: a win-probability estimate
   (transparent logistic heuristic over composition features + a scouting
   comfort-pick prior, labelled as a heuristic, not a trained model),
   side-by-side composition feature bars (frontline, engage, utility/CC
   proxies, scaling, early power, AD/AP mix), and the top drivers of the
   estimate in coach language.
3. **Opponent scouting + "How to Win"** — tendency report over a scouting
   dataset (pick/ban rates overall and by role, Game-1 priorities, ban
   pressure for/against, macro tendencies: first dragon/Herald/tower rates,
   avg gold @15, game time; Fearless pool depth by role and game number),
   plus rule-based counter-strategies that react to the live draft state
   (ban targets while the comfort pick is still up, Fearless pool squeezes
   from Game 3, macro counters) — every recommendation carries its evidence.
   Ban targets are quantified with with/without win-rate splits ("ban X →
   their win rate falls N points"), losing comfort picks earn a don't-ban
   warning, and a Fearless Game-1 vs Game-2+ split flags opponents who
   fade as the pool shrinks. The live win-probability blends composition
   features with empirical-Bayes champion win-rate priors from the dataset
   and is plotted step by step across the draft.

## Data strategy

- Champions: Riot **Data Dragon** public static CDN at runtime (no account,
  no key), with a bundled trimmed snapshot (patch 16.23.1, 173 champions)
  as an offline fallback. The header badge always shows which source is live.
- Scouting: ships with a clearly-labelled **fictional sample dataset**
  (team "NOVA", 12 games incl. two Fearless series) so every feature works
  end-to-end today. All data access goes through `ScoutingProvider`;
  importing a real GRID export is a file-picker away (validated loader,
  `docs/GRID-ADAPTER.md` documents the field mapping). No fake data is ever
  presented as real: the UI badge and footer say "sample data" until a GRID
  export is imported.

## Architecture

```
app/
  index.html            single page, tab-less coach workflow
  css/styles.css        dark broadcast-style theme
  js/draft-engine.js    pure draft/series state machine (browser + Node)
  js/analysis.js        pure comp features, win-probability, tendencies, strategies
  js/data-provider.js   Data Dragon + scouting providers (the swap layer)
  js/app.js             DOM wiring only — no rules, no numbers
  js/champion-snapshot.js   offline champion fallback (generated)
  js/scouting-sample.js     fictional sample dataset (generated)
  data/scouting-sample.json same dataset as JSON (GRID-adapter reference)
server.js               zero-dependency static server for local judging
tests/run-tests.js      34 Node tests over the exact shipped logic files
```

Engine and analysis are environment-agnostic modules, so the test suite
covers the same code the browser runs — no re-implementation drift.

## JetBrains tooling plan (requirement: ≥1 JetBrains tool)

- The repo ships a WebStorm-compatible project skeleton (`.idea/`), which
  the rules encourage committing as evidence.
- Before submission, the project is opened in **WebStorm** (trial code from
  hackathon registration), the final review/refactor pass and the AI
  workflow session (JetBrains Air / Junie) are done there, and the updated
  `.idea/` is committed. `devpost/tooling.md` is drafted honestly around
  this and must be finalized after that session — see ROLAND-CHECKLIST.md.

## Risks / open items

- JetBrains-tool evidence is the one requirement that cannot be completed
  in this local build phase; it needs Roland's registration + a WebStorm
  session (checklist item, ~30 min).
- GRID data would materially strengthen the scouting story; the converter
  is implemented and tested against a constructed GRID-format sample
  (real GRID exports convert automatically in the UI), but downloading
  the official GRID data requires Roland's registration.
- Win-probability is a heuristic baseline by design (composition features
  + comfort prior + empirical-Bayes dataset priors); the methodology
  write-up is explicit about this and about the GRID-trained upgrade path.
- Demo video (≤3 min, public YouTube) must be recorded by Roland; a full
  shot-by-shot script is provided in `devpost/demo-video-script.md`.
