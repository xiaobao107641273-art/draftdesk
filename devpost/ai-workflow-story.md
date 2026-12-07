# Best AI-Powered Workflow Story — DraftDesk case study (draft)

*How an AI coding agent built a Fearless-Draft coaching platform — and the
workflow that kept it honest.*

## The setup

DraftDesk was built primarily by an AI coding agent (Claude) working from
a written brief, with a human director setting the goals, the constraints,
and the acceptance bar — the same division of labour the hackathon's
JetBrains Air / Junie workflow is designed around: the agent writes and
iterates at machine speed; the human owns taste, truth, and the final
call. The project was then brought into **WebStorm** for the IDE pass:
inspections, review of the agent's diffs, and the agent-assisted finishing
work described in our tooling write-up. [Link the published version of
this case study in the repo and on Devpost.]

## What the agent did

- **Read the brief like a coach, not a template.** The agent worked from
  the official Category 2 specifics and designed against the judges' own
  questions — pick/ban tendencies, Fearless Game 3–5 shifts — combining
  both featured blueprints (macro scouting + Fearless draft organizer)
  instead of picking one.
- **Separated rules from rendering.** The agent's first architectural
  decision was to put the draft in a pure state machine and all numbers in
  a pure analysis module, with the UI as a thin shell. That is what made
  the rest of the workflow safe: every rule (including Fearless lockouts)
  could be tested in Node without a browser.
- **Generated its own test data — and labelled it.** With no GRID export
  available yet, the agent generated a fictional 12-game scouting dataset
  with deliberately planted tendencies (a 33% comfort jungler, an 83%
  first-dragon rate, thin late-series pools) so the analysis had something
  real to find — and wired the UI to say "SAMPLE DATA" until a real GRID
  export replaces it. AI made the fake data; the workflow made sure nobody
  could mistake it for real data.
- **Verified in a real browser.** The agent served the app, rendered it in
  headless Chrome, and inspected a full-page screenshot — which is how the
  offline-fallback path got exercised for real (the sandbox blocked the
  CDN, the bundled snapshot took over, and the header badge said so).

## Where the agent got it wrong (and the workflow caught it)

- Its first counter-strategy rule used raw per-game pool counts and fired
  five near-identical "thin pool" warnings. Reviewing the actual output
  against the dataset exposed the flaw; the rule was rewritten around
  total distinct champions per role — the number a coach actually means
  by "pool depth."
- Its sample-data generator twice exhausted the champion pool under
  Fearless lockouts (a real Fearless constraint, discovered by a script
  crash) and had to learn the same lesson the product teaches: late-series
  pools are *small*.
- A ban-target threshold set from intuition (35%) silently disabled the
  headline feature against the real generated data (top rate: 33.3%).
  Only running the full pipeline end-to-end surfaced it.

## The workflow, distilled

1. Brief in writing, constraints explicit (no fake data presented as real,
   no untested rules).
2. Pure-logic core first, UI second — so tests can guard the agent.
3. The agent generates fixtures, runs the suite, renders the product, and
   reads its own output critically.
4. A human reviews the evidence — test results, screenshots, the actual
   recommendations the tool produces — before anything ships.

The result: a complete, tested, judge-runnable product, built in a
fraction of the usual time — with the AI's mistakes caught by process,
not by luck.
