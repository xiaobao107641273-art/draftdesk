# Swapping in official GRID data

DraftDesk's scouting layer (`app/js/data-provider.js`, `ScoutingProvider`)
is the single seam between demo data and real data. Nothing else in the app
knows where the dataset came from.

## Two ways in

1. **GRID series export (converted automatically).** `loadGridExport`
   detects a GRID-shaped file and runs it through `convertGridExport`,
   which produces the internal schema below. Accepted shapes:
   - a top-level `games` array (or `series.games`) whose games carry a
     `teams` array — each team with `side` (`"blue"`/`"red"`), `name`,
     `won`, `players` (`{role, champion}`), `bans`, and optional
     `goldAt15` — or the same teams keyed as `blue`/`red` objects;
   - a game-level `draftActions` stream (`{type: "pick"|"ban", side,
     champion, role}`) when a game has no per-team pick/ban lists;
   - game `objectives` (`firstDragon` / `firstHerald` / `firstTower`,
     given as a side or a team name) or an `events` list with first-
     objective entries; `durationSec` / `durationMin`; a series `format`
     mentioning Fearless (or a per-game `fearless` flag).
   - **Champion references** may be GRID display names (`K'Sante`,
     `Wukong`, `Renata Glasc`, `Xin Zhao`), Data Dragon ids (`KSante`,
     `Leblanc`), numeric Riot keys, or `{name}` / `{champion: …}` objects.
     Names are resolved against the loaded Data Dragon index; anything
     unresolvable is rejected with the offending names listed.
   - **Roles** accept GRID spellings: `top`, `jungle`, `mid`, `bot` /
     `adc`, `support` (case-insensitive).
   - The export **must name the scouted team** — `subjectTeam` at the top
     level or inside `series`. DraftDesk refuses to guess which team a
     coach is scouting.
   - `app/data/grid-export-sample.json` is a complete worked example in
     this shape. It is a **constructed format sample** (fictional teams
     NOVA/AURORA, fictional results) — it demonstrates the format, it is
     not real match data.
2. **Internal schema directly.** A file already in the schema below is
   validated and passed through unchanged.

Either way, the result is validated hard before anything is scouted from
it: exactly 5 picks and 5 bans per side per game, a `blue`/`red` winner,
valid roles. Malformed files are rejected with a descriptive error instead
of being scouted silently.

## Internal dataset schema (what the app consumes)

```jsonc
{
  "datasetName": "string — shown in the UI",
  "subjectTeam": "string — the team being scouted",
  "games": [
    {
      "gameId": "string", "seriesId": "string",
      "gameNumber": 1,                 // game within its series (1..5)
      "fearless": true,                // was this series played under Fearless rules?
      "patch": "16.23", "date": "2026-11-27",
      "blue": { "team": "NOVA",
                "picks": [{ "championId": "Sejuani", "role": "Jungle" }],  // exactly 5
                "bans":  ["Kalista"] },                                     // exactly 5
      "red":  { "team": "OPPONENT", "picks": [ … ], "bans": [ … ] },
      "winner": "blue",                // or "red"
      "macro": {                       // optional but powers the macro cards
        "firstDragon": "blue", "firstHerald": "red", "firstTower": "blue",
        "goldDiffAt15Subject": -349,   // gold diff at 15:00 from the SUBJECT team's perspective
        "durationMin": 35.7
      }
    }
  ]
}
```

`championId` values are Data Dragon ids (`Kaisa`, `KSante`, `MonkeyKing`,
`Renata`, …), and `role` is one of `Top | Jungle | Mid | ADC | Support`.

## Mapping from a GRID series export

| Internal field | GRID source |
| --- | --- |
| `seriesId`, `gameNumber` | series id + game sequence number in the series |
| `fearless` | tournament/series format flag (Fearless Draft series) |
| `blue/red.team` | team name on each side of the game |
| `picks[].championId` | drafted champion per player, mapped from GRID champion id/name to the Data Dragon id |
| `picks[].role` | player's role for that game |
| `bans[]` | banned champions per team, in draft order |
| `winner` | game winner side |
| `macro.firstDragon/firstHerald/firstTower` | side that secured the first of each objective (from game events) |
| `macro.goldDiffAt15Subject` | team gold difference at 15:00, signed from the scouted team's perspective |
| `macro.durationMin` | game duration |

## How to use it

1. Download the opponent's recent series from GRID (the hackathon data
   drop) and, if the file doesn't already carry one, add
   `"subjectTeam": "<the team you are scouting>"`.
2. In the app, click **Import GRID scouting export (JSON)** and pick the
   file. GRID-shaped files are converted automatically; the header badge
   switches from "sample data" to the provided source, and every scouting
   view, champion prior, and counter-strategy recomputes from the real
   dataset.
3. To make a GRID export the permanent default instead of the sample,
   replace the `ScoutingProvider.loadSample()` call in `app/js/app.js`
   with `ScoutingProvider.loadGridExport(<parsed json>)`.
