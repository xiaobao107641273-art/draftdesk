/**
 * DraftDesk — draft engine (pure logic, no DOM).
 *
 * Models a professional League of Legends pick/ban phase and a Fearless
 * Draft series (best-of-N). In Fearless Draft, every champion PICKED in an
 * earlier game of the series is unavailable to both teams for the rest of
 * the series, so the available pool shrinks as the series goes on.
 *
 * Works in the browser (window.DraftEngine) and in Node (module.exports)
 * so the exact code the UI runs is covered by the test suite.
 */
(function (global) {
  "use strict";

  // Standard professional draft order. "B" = blue team, "R" = red team.
  // Ban 1 (6) -> Pick 1 (6) -> Ban 2 (4) -> Pick 2 (4) = 20 steps.
  var SEQUENCE = [
    { type: "ban", team: "blue" }, { type: "ban", team: "red" },
    { type: "ban", team: "blue" }, { type: "ban", team: "red" },
    { type: "ban", team: "blue" }, { type: "ban", team: "red" },
    { type: "pick", team: "blue" },
    { type: "pick", team: "red" }, { type: "pick", team: "red" },
    { type: "pick", team: "blue" }, { type: "pick", team: "blue" },
    { type: "pick", team: "red" },
    { type: "ban", team: "red" }, { type: "ban", team: "blue" },
    { type: "ban", team: "red" }, { type: "ban", team: "blue" },
    { type: "pick", team: "red" },
    { type: "pick", team: "blue" }, { type: "pick", team: "blue" },
    { type: "pick", team: "red" }
  ];

  var ROLES = ["Top", "Jungle", "Mid", "ADC", "Support"];

  function createGame(fearlessLocked) {
    return {
      stepIndex: 0,
      actions: [], // {type, team, championId}
      fearlessLocked: (fearlessLocked || []).slice(),
      finished: false
    };
  }

  function createSeries(bestOf) {
    return {
      bestOf: bestOf || 5,
      games: [createGame([])],
      currentGame: 0
    };
  }

  function currentStep(game) {
    if (game.stepIndex >= SEQUENCE.length) return null;
    return SEQUENCE[game.stepIndex];
  }

  function unavailableIds(game) {
    var used = {};
    game.fearlessLocked.forEach(function (id) { used[id] = "fearless"; });
    game.actions.forEach(function (a) { used[a.championId] = a.type; });
    return used;
  }

  /** Returns {ok:true} or {ok:false, reason}. */
  function validateAction(game, championId) {
    if (game.finished) return { ok: false, reason: "Draft is already complete." };
    var step = currentStep(game);
    if (!step) return { ok: false, reason: "Draft is already complete." };
    var used = unavailableIds(game);
    if (used[championId] === "fearless") {
      return { ok: false, reason: championId + " was picked in an earlier game of this series (Fearless Draft lockout)." };
    }
    if (used[championId]) {
      return { ok: false, reason: championId + " is already " + (used[championId] === "ban" ? "banned" : "picked") + " in this game." };
    }
    return { ok: true };
  }

  function applyAction(game, championId) {
    var v = validateAction(game, championId);
    if (!v.ok) throw new Error(v.reason);
    var step = currentStep(game);
    game.actions.push({ type: step.type, team: step.team, championId: championId });
    game.stepIndex += 1;
    if (game.stepIndex >= SEQUENCE.length) game.finished = true;
    return game;
  }

  function undo(game) {
    if (!game.actions.length) return game;
    game.actions.pop();
    game.stepIndex -= 1;
    game.finished = false;
    return game;
  }

  function picksOf(game, team) {
    return game.actions.filter(function (a) { return a.type === "pick" && a.team === team; })
      .map(function (a) { return a.championId; });
  }

  function bansOf(game, team) {
    return game.actions.filter(function (a) { return a.type === "ban" && a.team === team; })
      .map(function (a) { return a.championId; });
  }

  /** Advance the series: lock this game's picks and open the next game. */
  function nextGame(series) {
    var game = series.games[series.currentGame];
    if (!game.finished) throw new Error("Finish the current game's draft before starting the next game.");
    if (series.games.length >= series.bestOf) throw new Error("Series already has " + series.bestOf + " games.");
    var locked = {};
    series.games.forEach(function (g) {
      g.actions.forEach(function (a) { if (a.type === "pick") locked[a.championId] = true; });
    });
    var next = createGame(Object.keys(locked));
    series.games.push(next);
    series.currentGame = series.games.length - 1;
    return next;
  }

  /** Champions still available in the given game, given the full champion list. */
  function availablePool(game, allChampionIds) {
    var used = unavailableIds(game);
    return allChampionIds.filter(function (id) { return !used[id]; });
  }

  /** Package a series (plus UI metadata) as a portable JSON export. */
  function serializeSeries(series, teamNames, roles) {
    return {
      app: "DraftDesk",
      version: 1,
      exportedAt: new Date().toISOString(),
      bestOf: series.bestOf,
      teamNames: teamNames || {},
      roles: roles || {},
      games: series.games
    };
  }

  /**
   * Rebuild a series from a DraftDesk export. The file is never trusted:
   * every action is replayed through applyAction, so sequence order,
   * duplicate picks/bans, and Fearless lockouts are all re-validated, and
   * each game's fearlessLocked list is recomputed from the actual picks of
   * the games before it. Throws a descriptive Error on any inconsistency.
   * championById (optional) additionally rejects unknown champion ids.
   * Returns {series, teamNames, roles} with the series open on its last game.
   */
  function deserializeSeries(payload, championById) {
    if (!payload || typeof payload !== "object") throw new Error("Series file must be a JSON object.");
    if (!Array.isArray(payload.games) || !payload.games.length) {
      throw new Error("Series file has no games array — expected a DraftDesk draft export (see the Export draft button).");
    }
    var games = [];
    var lockedSoFar = [];
    payload.games.forEach(function (gj, gi) {
      var label = "Game " + (gi + 1);
      if (!gj || !Array.isArray(gj.actions)) throw new Error(label + ": missing actions array.");
      var game = createGame(lockedSoFar);
      gj.actions.forEach(function (a, ai) {
        if (!a || (a.type !== "ban" && a.type !== "pick") || (a.team !== "blue" && a.team !== "red") || typeof a.championId !== "string") {
          throw new Error(label + ", action " + (ai + 1) + ": malformed action (expected {type: \"ban\"|\"pick\", team: \"blue\"|\"red\", championId}).");
        }
        var step = currentStep(game);
        if (!step) throw new Error(label + ": more than 20 actions — a draft has exactly 20 steps.");
        if (step.type !== a.type || step.team !== a.team) {
          throw new Error(label + ", action " + (ai + 1) + ": expected a " + step.team + " " + step.type + " at this step, but the file says " + a.team + " " + a.type + ".");
        }
        if (championById && !championById[a.championId]) {
          throw new Error(label + ": unknown champion \"" + a.championId + "\".");
        }
        applyAction(game, a.championId); // re-validates duplicates + Fearless lockouts
      });
      games.push(game);
      game.actions.forEach(function (a) { if (a.type === "pick") lockedSoFar.push(a.championId); });
    });
    var bestOf = (payload.bestOf === 3 || payload.bestOf === 5) ? payload.bestOf : (games.length <= 3 ? 3 : 5);
    if (games.length > bestOf) bestOf = games.length;
    return {
      series: { bestOf: bestOf, games: games, currentGame: games.length - 1 },
      teamNames: payload.teamNames || { blue: "Blue", red: "Red" },
      roles: payload.roles || {}
    };
  }

  var api = {
    SEQUENCE: SEQUENCE,
    ROLES: ROLES,
    createGame: createGame,
    createSeries: createSeries,
    currentStep: currentStep,
    unavailableIds: unavailableIds,
    validateAction: validateAction,
    applyAction: applyAction,
    undo: undo,
    picksOf: picksOf,
    bansOf: bansOf,
    nextGame: nextGame,
    availablePool: availablePool,
    serializeSeries: serializeSeries,
    deserializeSeries: deserializeSeries
  };

  if (typeof module !== "undefined" && module.exports) module.exports = api;
  global.DraftEngine = api;
})(typeof window !== "undefined" ? window : globalThis);
