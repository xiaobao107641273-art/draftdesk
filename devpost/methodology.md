# Devpost — Methodology write-up (draft)

## The problem we chose to solve

Category 2 asks for a tool that eliminates spreadsheet chaos and elevates
draft preparation. Watching how draft prep actually fails, three failure
modes repeat:

1. **Stale state.** In a Fearless series, the available champion pool
   changes every game. Hand-tracked lockout lists go stale mid-series, and
   a plan built on a locked champion is worse than no plan.
2. **Data without decisions.** Scouting spreadsheets list what an opponent
   *did*; coaches need what to *do* — which ban, which pick-away, which
   objective to contest — with the evidence attached.
3. **No live read.** Once the draft starts, the plan stops updating.
   Coaches get no structured signal for "are we winning this draft, and
   why?"

DraftDesk is designed against exactly these three failure modes.

## Approach

**One state machine for the draft.** The pick/ban phase and the Fearless
series are modelled as a pure, deterministic state machine
(`draft-engine.js`): the official 20-step sequence, per-team picks/bans,
and a series layer that carries picked champions forward as lockouts. All
rules — including "a Fearless-locked champion can never be selected" — are
enforced in the engine, not in the UI, and the engine is unit-tested
independently of the browser.

**Composition features a coach can argue with.** Each composition is
reduced to interpretable features derived from Data Dragon champion data
(tags + info ratings): frontline durability, engage tools, utility/CC
proxies, late-game scaling, early skirmish power, AD/AP damage mix, and
role coverage. The win-probability readout is a logistic blend of three
signals: the feature differential, a *comfort prior* from the scouting
report (the share of a team's picks that are its proven, high-frequency
champions), and an **empirical-Bayes champion win-rate prior** computed
from the loaded dataset — every champion's observed win rate across all
dataset games, shrunk toward 50% by four pseudo-games so a 1–0 champion
counts for 60%, not 100%. The blend is plotted after every step of the
draft, so a coach watches the read form rather than just its endpoint.
We are explicit about what this is: a **transparent heuristic baseline**,
not a trained model. Every driver is printed next to the number —
including the strongest dataset prior in play — so a coach can see *why*
the estimate moved and overrule it. The provider seam is where a model
trained on GRID match outcomes would replace the heuristic without
touching the UI.

**Tendencies with sample sizes.** The scouting report never shows a
percentage without its count. Pick/ban rates are computed overall, by
role, and for Game 1 specifically (priority picks); macro tendencies
(first dragon/Herald/tower, gold @15, game duration) come from the same
game records; Fearless analysis tracks both per-game pool usage and each
role's total distinct champion pool across Fearless games — the number
that decides whether a late-series ban can break a player's pool.

**Counter-strategies as rules over evidence.** "How to Win" is a small
rule engine over the tendency report and the live draft state. Its ban
targets are *quantified*, not vibes: for each of the opponent's comfort
picks, the report splits the opponent's win rate into games **with** the
champion vs **without** it, and the recommendation quotes the swing in
causal form — "Ban Sejuani → their win rate falls by 37.5 points (75%
with her, 37.5% without)". The same split protects against wasted bans:
a comfort pick the opponent keeps *losing* on produces a "don't spend a
ban" warning instead. From Game 2, a Fearless split (the opponent's win
rate in Game 1s vs from Game 2 onward) flags opponents who fade as the
pool shrinks; roles whose total Fearless pool is ≤ 4 champions become
squeeze targets from Game 3; macro extremes (e.g. ≥55% first-dragon
rate, ≤40% first-Herald rate, negative average gold @15) become objective
plans. Because the rules read the *current* draft — including Fearless
lockouts — advice expires correctly: ban or lock the comfort pick, and
the recommendation disappears.

**Data honesty.** The demo dataset is fictional and labelled as such in
the UI, the README, and this document. The scouting provider validates
imported datasets hard (exactly 5 picks/bans per side, valid roles and
winner) and converts real GRID series exports automatically — champion
display names are resolved to Data Dragon ids, roles normalized, macro
fields derived — rejecting malformed files loudly, with the offending
fields named. A coaching tool that silently scouts from half-parsed data
is worse than one that admits it has sample data.

## Answering the category's coaching questions

- *"What pick/ban tendencies repeat most often for this opponent?"* —
  Most-picked/by-role tables, Game-1 priorities, and ban-pressure panels,
  all with counts and rates.
- *"How does the opponent's draft strategy shift in a Fearless Game 3, 4
  or 5?"* — Fearless pool-depth table by game number, per-role pool
  totals, and squeeze recommendations that only activate from Game 3.
