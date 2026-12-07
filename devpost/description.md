# Devpost — Text description (draft)

**Project name:** DraftDesk — Macro Scouting & Fearless Draft Organizer
**Category:** 2 (LoL): Macro Scouting & Draft Management System

---

Before every series, a League of Legends coaching staff juggles the same
spreadsheet chaos: the opponent's pick/ban history in one file, champion
pools in another, Fearless Draft lockouts tracked by hand, and a gut-feel
guess at how the draft is going. DraftDesk collapses all of it into one
screen a coach can run live in the draft room.

**Draft organizer, Fearless-ready.** DraftDesk runs the full professional
20-step pick/ban sequence for a best-of-3 or best-of-5 series. Under
Fearless Draft rules, every champion picked in an earlier game is
automatically locked for both teams for the rest of the series — the
champion grid shows available / banned / picked / Fearless-locked states at
a glance, so nobody ever plans around a champion that no longer exists.
Drafts can be exported and re-imported as JSON, and every pick gets a role
assignment so composition analysis stays accurate.

**A live read on the draft.** After every pick and ban, DraftDesk updates a
win-probability estimate and a side-by-side composition comparison —
frontline, engage, utility, scaling, early-game power, and AD/AP balance —
and plots the estimate step by step, so you watch the read form, not just
its endpoint. The estimate blends composition features with two scouting
signals: a comfort-pick prior, and empirical-Bayes champion win-rate
priors from the dataset itself (a champion's observed win rate, shrunk
toward 50% for small samples) — with the top drivers listed in plain
language ("Blue's frontline edge: 18.0 vs 9.5"). A team that has locked
in its proven champions gets credit for it.

**Scouting that answers back.** The opponent report shows what actually
repeats: most-picked champions overall and by role, Game-1 priority picks,
ban pressure in both directions, macro tendencies (first dragon / Herald /
tower rates, average gold difference at 15, average game time), and
Fearless pool depth by role and game number. On top of the report, the
**"How to Win"** panel generates counter-strategies that react to the live
draft — quantified, not asserted: "Ban Sejuani → NOVA's win rate drops
37.5 points without it (75% with her, 37.5% without)" — and it warns you
off wasted bans when a comfort pick is one the opponent keeps losing on.
From Game 3 onward it flags Fearless pool squeezes ("their jungle pool is
only 4 champions deep; one more ban breaks it"), and it tracks how the
opponent's win rate holds up as a Fearless series goes long. Every
recommendation carries its evidence: sample size and rate, never a bare
assertion.

**Data.** Champion data streams from Riot's public Data Dragon CDN (with a
bundled offline snapshot). Scouting runs on a validated provider layer: the
demo ships with a clearly labelled fictional sample dataset, and a real
GRID series export can be imported from the UI — DraftDesk converts it
automatically (champion names resolved, roles normalized, macro fields
derived) and rejects malformed files with the offending fields named.

**Built with JetBrains tools and AI agents** — see the tooling write-up and
our AI workflow case study. DraftDesk is a zero-dependency static web app:
open it, and it runs.
