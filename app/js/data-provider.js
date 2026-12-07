/**
 * DraftDesk — data providers (the swap layer).
 *
 * Everything the app knows about the world comes through here, so replacing
 * demo data with official data is a one-file change:
 *
 *  - ChampionProvider: champion static data from Riot's public Data Dragon
 *    CDN (no account or API key needed). Falls back to the bundled snapshot
 *    in champion-snapshot.js when offline.
 *
 *  - ScoutingProvider: opponent match history. TODAY it serves the bundled
 *    fictional sample dataset. TO USE OFFICIAL GRID DATA: export the series
 *    data from GRID, pass it to ScoutingProvider.loadGridExport(json) — it
 *    accepts DraftDesk's internal schema directly, and converts real GRID
 *    series exports (teams[] with players/bans, champion display names,
 *    objective/gold fields) into the internal schema via convertGridExport.
 *    See docs/GRID-ADAPTER.md for the field mapping.
 *
 * Internal scouting dataset schema:
 * {
 *   datasetName: string,
 *   subjectTeam: string,               // the team being scouted
 *   games: [{
 *     gameId, seriesId, gameNumber, fearless: bool, patch, date,
 *     blue: { team, picks: [{championId, role}], bans: [championId] },
 *     red:  { team, picks: [{championId, role}], bans: [championId] },
 *     winner: "blue" | "red",
 *     macro: { firstDragon, firstHerald, firstTower,   // side keys or null
 *              goldDiffAt15Subject, durationMin }
 *   }]
 * }
 */
(function (global) {
  "use strict";

  var DDRAGON = "https://ddragon.leagueoflegends.com";

  function transformChampion(raw) {
    return {
      id: raw.id, key: raw.key, name: raw.name, title: raw.title,
      tags: raw.tags || [],
      info: { attack: raw.info.attack, defense: raw.info.defense, magic: raw.info.magic, difficulty: raw.info.difficulty }
    };
  }

  var ChampionProvider = {
    version: null,
    champions: [],
    byId: {},
    source: null,

    load: function () {
      var self = this;
      function useSnapshot(reason) {
        var snap = global.DRAGONDRAFT_CHAMPION_SNAPSHOT;
        self.version = snap.version;
        self.champions = snap.champions;
        self.source = "bundled snapshot (" + reason + ")";
        self._index();
        return self;
      }
      if (typeof fetch === "undefined") return Promise.resolve(useSnapshot("no fetch available"));
      return fetch(DDRAGON + "/api/versions.json")
        .then(function (r) { return r.json(); })
        .then(function (versions) {
          var v = versions[0];
          return fetch(DDRAGON + "/cdn/" + v + "/data/en_US/champion.json")
            .then(function (r) { return r.json(); })
            .then(function (payload) {
              self.version = v;
              self.champions = Object.keys(payload.data).map(function (k) { return transformChampion(payload.data[k]); });
              self.source = "Data Dragon CDN (live)";
              self._index();
              return self;
            });
        })
        .catch(function () { return useSnapshot("CDN unreachable"); });
    },

    _index: function () {
      var self = this;
      this.byId = {};
      this.champions.forEach(function (c) { self.byId[c.id] = c; });
      this.champions.sort(function (a, b) { return a.name.localeCompare(b.name); });
    },

    imageUrl: function (champ) {
      return DDRAGON + "/cdn/" + this.version + "/img/champion/" + champ.id + ".png";
    }
  };

  var ScoutingProvider = {
    dataset: null,
    source: null,

    /** Current default: the bundled fictional sample dataset. */
    loadSample: function () {
      this.dataset = global.DRAFTDESK_SAMPLE_SCOUTING;
      this.source = "bundled SAMPLE dataset (fictional) — swap in a GRID export for real scouting";
      return this.dataset;
    },

    /**
     * Load a scouting export into the provider. Accepts either:
     *  - DraftDesk's internal schema (validated pass-through), or
     *  - a GRID series export, converted by convertGridExport().
     * Throws with a descriptive message on malformed input — a coach should
     * never silently scout from half-parsed data.
     */
    loadGridExport: function (raw, championById) {
      if (!raw || typeof raw !== "object") throw new Error("GRID export must be a JSON object.");
      var games = raw.games || (raw.series && raw.series.games);
      if (Array.isArray(games) && games.length && gameLooksGrid(games[0])) {
        var byId = championById || defaultChampionById();
        var converted = convertGridExport(raw, byId);
        this.dataset = converted;
        this.source = "GRID export (provided file, converted by DraftDesk)";
        return this.dataset;
      }
      if (Array.isArray(games) && games.length && (games[0].blue || games[0].red)) {
        validateDataset(raw);
        this.dataset = raw;
        this.source = "GRID export (provided file)";
        return this.dataset;
      }
      throw new Error("Unrecognized export shape. Expected {subjectTeam, games:[...]} or a GRID series export — see docs/GRID-ADAPTER.md for the mapping from GRID series data.");
    }
  };

  /** A game is GRID-shaped when its teams arrive as a teams[] array, as
   *  player lists, or as a draft-action stream — not as internal picks. */
  function gameLooksGrid(g) {
    if (!g || typeof g !== "object") return false;
    if (Array.isArray(g.teams) || Array.isArray(g.draftActions)) return true;
    return ["blue", "red"].some(function (side) {
      return g[side] && (Array.isArray(g[side].players) || Array.isArray(g[side].draftActions));
    });
  }

  function defaultChampionById() {
    if (ChampionProvider.byId && Object.keys(ChampionProvider.byId).length) return ChampionProvider.byId;
    var snap = global.DRAGONDRAFT_CHAMPION_SNAPSHOT;
    var byId = {};
    if (snap) snap.champions.forEach(function (c) { byId[c.id] = c; });
    return byId;
  }

  var ROLES = ["Top", "Jungle", "Mid", "ADC", "Support"];
  var ROLE_ALIASES = {
    top: "Top", jungle: "Jungle", jgl: "Jungle", mid: "Mid", middle: "Mid",
    adc: "ADC", bot: "ADC", bottom: "ADC", carry: "ADC", support: "Support", sup: "Support"
  };

  function normalizeRole(raw, errors, context) {
    if (raw == null || raw === "") { errors.push("missing role (" + context + ")"); return null; }
    var role = ROLE_ALIASES[String(raw).trim().toLowerCase()] || null;
    if (!role) errors.push("unknown role \"" + raw + "\" (" + context + ")");
    return role;
  }

  // Display-name spellings whose normalized form does not match the
  // Data Dragon id (name matching handles the rest: Kai'Sa → Kaisa,
  // Dr. Mundo → DrMundo, LeBlanc → Leblanc, …).
  var CHAMPION_NAME_ALIASES = { wukong: "MonkeyKing", nunuwillump: "Nunu", renataglasc: "Renata" };

  function normName(s) { return String(s).toLowerCase().replace(/[^a-z0-9]/g, ""); }

  function championIndex(byId) {
    var idx = {};
    Object.keys(byId || {}).forEach(function (id) {
      var c = byId[id];
      idx[id.toLowerCase()] = id;
      if (c && c.name) idx[normName(c.name)] = id;
      if (c && c.key != null) idx["key:" + c.key] = id;
    });
    Object.keys(CHAMPION_NAME_ALIASES).forEach(function (k) { idx[k] = CHAMPION_NAME_ALIASES[k]; });
    return idx;
  }

  /** Resolve any GRID champion reference (display name, Data Dragon id,
   *  numeric Riot key, or {name|id|championId|champion} object) to a
   *  Data Dragon id. Unresolvable references are collected in `errors`. */
  function resolveChampion(ref, idx, errors) {
    var v = ref;
    if (v && typeof v === "object") {
      if (v.champion != null) return resolveChampion(v.champion, idx, errors);
      v = v.championId != null ? v.championId : (v.name != null ? v.name : v.id);
    }
    if (typeof v === "number") {
      var byKey = idx["key:" + v];
      if (byKey) return byKey;
      errors.push("champion key " + v);
      return null;
    }
    if (typeof v === "string" && v) {
      if (idx[v.toLowerCase()]) return idx[v.toLowerCase()];
      var n = normName(v);
      if (idx[n]) return idx[n];
      errors.push(v);
      return null;
    }
    errors.push(String(ref));
    return null;
  }

  function teamNameOf(team, seriesTeams) {
    if (!team) return null;
    if (team.name) return team.name;
    if (team.team && team.team.name) return team.team.name;
    var id = team.teamId != null ? team.teamId : team.id;
    if (id != null && seriesTeams) {
      for (var i = 0; i < seriesTeams.length; i++) {
        if (String(seriesTeams[i].id) === String(id)) return seriesTeams[i].name;
      }
    }
    return null;
  }

  function sideOfValue(v, nameToSide) {
    if (v === "blue" || v === "red") return v;
    if (typeof v === "string" && nameToSide[v]) return nameToSide[v];
    if (v && typeof v === "object") {
      if (v.side === "blue" || v.side === "red") return v.side;
      var nm = v.name || (v.team && v.team.name);
      if (nm && nameToSide[nm]) return nameToSide[nm];
    }
    return null;
  }

  /** Extract the two team records of a GRID game, keyed by side. */
  function gridTeams(g, seriesTeams) {
    var records = [];
    if (Array.isArray(g.teams)) {
      records = g.teams.slice();
    } else if (g.blue || g.red) {
      if (g.blue) { var b = Object.assign({}, g.blue); if (!b.side) b.side = "blue"; records.push(b); }
      if (g.red) { var r = Object.assign({}, g.red); if (!r.side) r.side = "red"; records.push(r); }
    }
    var bySide = {};
    records.forEach(function (t, i) {
      var side = (t.side && String(t.side).toLowerCase()) || (i === 0 ? "blue" : "red");
      if (side !== "blue" && side !== "red") side = i === 0 ? "blue" : "red";
      bySide[side] = { record: t, side: side, name: teamNameOf(t, seriesTeams) };
    });
    return bySide;
  }

  function gridPicks(team, idx, errors, context) {
    if (Array.isArray(team.players) && team.players.length) {
      return team.players.map(function (pl, i) {
        var ref = pl.champion != null ? pl.champion : (pl.championName != null ? pl.championName : (pl.championId != null ? pl.championId : pl.character));
        return {
          championId: resolveChampion(ref, idx, errors),
          role: normalizeRole(pl.role != null ? pl.role : pl.position, errors, context + " player " + (pl.name || i + 1))
        };
      });
    }
    if (Array.isArray(team.picks) && team.picks.length) {
      return team.picks.map(function (pk, i) {
        if (pk && typeof pk === "object" && (pk.champion != null || pk.championId != null)) {
          return {
            championId: resolveChampion(pk.champion != null ? pk.champion : pk.championId, idx, errors),
            role: normalizeRole(pk.role, errors, context + " pick " + (i + 1))
          };
        }
        return { championId: resolveChampion(pk, idx, errors), role: null };
      });
    }
    return null;
  }

  function gridBans(team, idx, errors) {
    if (!Array.isArray(team.bans)) return null;
    return team.bans.map(function (b) { return resolveChampion(b, idx, errors); });
  }

  /** Fallback when a GRID game carries a draft-action stream instead of
   *  per-team pick/ban lists. */
  function draftActionSide(action, nameToSide) {
    return sideOfValue(action.side || action.teamSide || action.team, nameToSide);
  }

  function convertGridGame(g, ctx) {
    var label = "Game " + (g.gameId || g.id || ctx.index + 1);
    var bySide = gridTeams(g, ctx.seriesTeams);
    if (!bySide.blue || !bySide.red) {
      throw new Error(label + ": could not identify both teams (expected a teams array with side \"blue\"/\"red\").");
    }
    var nameToSide = {};
    nameToSide[bySide.blue.name] = "blue";
    nameToSide[bySide.red.name] = "red";

    var out = { blue: null, red: null }, goldAt15 = {};
    ["blue", "red"].forEach(function (side) {
      var t = bySide[side];
      var picks = gridPicks(t.record, ctx.idx, ctx.errors, label + " " + side);
      var bans = gridBans(t.record, ctx.idx, ctx.errors);
      if (!picks && Array.isArray(g.draftActions)) {
        picks = g.draftActions.filter(function (a) {
          return String(a.type || "").toLowerCase().indexOf("pick") >= 0 && draftActionSide(a, nameToSide) === side;
        }).map(function (a, i) {
          return {
            championId: resolveChampion(a.champion != null ? a.champion : a.championId, ctx.idx, ctx.errors),
            role: a.role ? normalizeRole(a.role, ctx.errors, label + " pick " + (i + 1)) : null
          };
        });
      }
      if (!bans && Array.isArray(g.draftActions)) {
        bans = g.draftActions.filter(function (a) {
          return String(a.type || "").toLowerCase().indexOf("ban") >= 0 && draftActionSide(a, nameToSide) === side;
        }).map(function (a) { return resolveChampion(a.champion != null ? a.champion : a.championId, ctx.idx, ctx.errors); });
      }
      if (!picks) throw new Error(label + ": no players/picks found for " + side + " side (" + (t.name || "?") + ").");
      if (!bans) throw new Error(label + ": no bans found for " + side + " side (" + (t.name || "?") + ").");
      out[side] = { team: t.name, picks: picks, bans: bans };
      var gold = t.record.goldAt15 != null ? t.record.goldAt15 : (t.record.gold != null && t.record.gold.at15 != null ? t.record.gold.at15 : null);
      if (gold != null) goldAt15[side] = Number(gold);
    });

    var winner = null;
    if (g.winner === "blue" || g.winner === "red") winner = g.winner;
    else if (typeof g.winner === "string") winner = sideOfValue(g.winner, nameToSide);
    if (!winner) {
      var wonSides = ["blue", "red"].filter(function (s) { return bySide[s].record.won === true || bySide[s].record.winner === true; });
      if (wonSides.length === 1) winner = wonSides[0];
    }
    if (!winner) throw new Error(label + ": could not determine the winner (expected a team with won: true, or a winner field).");

    var subjectSide = nameToSide[ctx.subjectTeam] || null;
    var macro = { firstDragon: null, firstHerald: null, firstTower: null, goldDiffAt15Subject: null, durationMin: null };
    var obj = g.objectives || g.firstObjectives || null;
    if (obj) {
      ["firstDragon", "firstHerald", "firstTower"].forEach(function (k) {
        if (obj[k] != null) macro[k] = sideOfValue(obj[k], nameToSide);
      });
    }
    if (Array.isArray(g.events)) {
      g.events.forEach(function (ev) {
        var type = String(ev.type || "").toLowerCase().replace(/[^a-z]/g, "");
        var key = type.indexOf("dragon") >= 0 ? "firstDragon"
          : type.indexOf("herald") >= 0 ? "firstHerald"
          : (type.indexOf("tower") >= 0 || type.indexOf("turret") >= 0) ? "firstTower" : null;
        if (key && (ev.first === true || type.indexOf("first") === 0) && !macro[key]) {
          macro[key] = sideOfValue(ev.side || ev.teamSide || ev.team, nameToSide);
        }
      });
    }
    if (g.goldAt15 && typeof g.goldAt15 === "object") {
      if (g.goldAt15.blue != null) goldAt15.blue = Number(g.goldAt15.blue);
      if (g.goldAt15.red != null) goldAt15.red = Number(g.goldAt15.red);
    }
    if (subjectSide && goldAt15.blue != null && goldAt15.red != null) {
      macro.goldDiffAt15Subject = Math.round(subjectSide === "blue" ? goldAt15.blue - goldAt15.red : goldAt15.red - goldAt15.blue);
    } else if (g.macro && typeof g.macro.goldDiffAt15Subject === "number") {
      macro.goldDiffAt15Subject = g.macro.goldDiffAt15Subject;
    }
    if (g.macro) ["firstDragon", "firstHerald", "firstTower"].forEach(function (k) {
      if (macro[k] == null && (g.macro[k] === "blue" || g.macro[k] === "red")) macro[k] = g.macro[k];
    });
    if (typeof g.durationMin === "number") macro.durationMin = g.durationMin;
    else if (typeof g.durationSec === "number") macro.durationMin = Math.round((g.durationSec / 60) * 10) / 10;
    else if (typeof g.durationSeconds === "number") macro.durationMin = Math.round((g.durationSeconds / 60) * 10) / 10;
    else if (typeof g.duration === "number") macro.durationMin = g.duration > 240 ? Math.round((g.duration / 60) * 10) / 10 : g.duration;
    else if (g.macro && typeof g.macro.durationMin === "number") macro.durationMin = g.macro.durationMin;

    var gameNumber = g.gameNumber || g.sequenceNumber || g.number || (ctx.index + 1);
    return {
      gameId: g.gameId || g.id || (ctx.seriesId + "-G" + gameNumber),
      seriesId: g.seriesId || ctx.seriesId,
      gameNumber: gameNumber,
      fearless: typeof g.fearless === "boolean" ? g.fearless : ctx.fearless,
      patch: g.patch || ctx.patch || null,
      date: g.date || (g.startedAt ? String(g.startedAt).slice(0, 10) : null),
      blue: out.blue, red: out.red,
      winner: winner,
      macro: macro
    };
  }

  function detectFearless(raw, series) {
    if (typeof raw.fearless === "boolean") return raw.fearless;
    if (typeof series.fearless === "boolean") return series.fearless;
    var hay = [series.format, raw.format,
      series.tournament && series.tournament.format, series.tournament && series.tournament.name,
      raw.tournament && raw.tournament.format].filter(Boolean).join(" ").toLowerCase();
    return hay.indexOf("fearless") >= 0;
  }

  /**
   * Convert a GRID series export into DraftDesk's internal scouting schema.
   * championById: Data Dragon index used to resolve GRID champion display
   * names ("K'Sante", "Wukong", …) to Data Dragon ids (KSante, MonkeyKing).
   * The export must name the scouted team (subjectTeam / scoutTeam, at the
   * top level or inside `series`) — DraftDesk will not guess which team a
   * coach is scouting.
   */
  function convertGridExport(raw, championById) {
    if (!raw || typeof raw !== "object") throw new Error("GRID export must be a JSON object.");
    var series = raw.series || {};
    var subject = raw.subjectTeam || raw.scoutTeam || series.subjectTeam || series.scoutTeam || null;
    if (!subject) {
      throw new Error("GRID export does not name the scouted team. Add \"subjectTeam\": \"<team name>\" to the export (the team DraftDesk should scout) and import again.");
    }
    var gamesRaw = raw.games || series.games;
    if (!Array.isArray(gamesRaw) || !gamesRaw.length) throw new Error("GRID export has no games array.");
    var ctx = {
      idx: championIndex(championById || {}),
      errors: [],
      subjectTeam: subject,
      seriesId: series.id || raw.seriesId || "GRID",
      seriesTeams: series.teams || raw.teams || null,
      fearless: detectFearless(raw, series),
      patch: raw.patch || series.patch || null,
      index: 0
    };
    var games = gamesRaw.map(function (g, i) { ctx.index = i; return convertGridGame(g, ctx); });
    if (ctx.errors.length) {
      var uniq = [];
      ctx.errors.forEach(function (e) { if (uniq.indexOf(e) < 0) uniq.push(e); });
      throw new Error("Could not convert the GRID export — unresolved field(s): " + uniq.join("; ") +
        ". Champion references must be GRID display names or Data Dragon ids (see docs/GRID-ADAPTER.md).");
    }
    var ds = {
      datasetName: raw.datasetName || ("GRID export — " + (series.name || series.id || "series") + " (converted by DraftDesk)"),
      subjectTeam: subject,
      games: games
    };
    validateDataset(ds);
    return ds;
  }

  function validateDataset(ds) {
    if (!ds.subjectTeam) throw new Error("Dataset is missing subjectTeam.");
    if (!Array.isArray(ds.games) || !ds.games.length) throw new Error("Dataset has no games.");
    ds.games.forEach(function (g, i) {
      var label = "Game " + (g.gameId || i + 1);
      ["blue", "red"].forEach(function (side) {
        if (!g[side] || !Array.isArray(g[side].picks) || !Array.isArray(g[side].bans)) {
          throw new Error(label + ": missing picks/bans for " + side + " side.");
        }
        if (g[side].picks.length !== 5) throw new Error(label + ": expected exactly 5 picks for " + side + " side, got " + g[side].picks.length + ".");
        if (g[side].bans.length !== 5) throw new Error(label + ": expected exactly 5 bans for " + side + " side, got " + g[side].bans.length + ".");
        g[side].picks.forEach(function (p) {
          if (!p || typeof p.championId !== "string" || !p.championId) throw new Error(label + ": a " + side + " pick is missing its championId.");
          if (ROLES.indexOf(p.role) < 0) throw new Error(label + ": pick " + p.championId + " has invalid role \"" + p.role + "\" (expected one of " + ROLES.join(", ") + ").");
        });
        g[side].bans.forEach(function (b) {
          if (typeof b !== "string" || !b) throw new Error(label + ": a " + side + " ban is not a champion id string.");
        });
      });
      if (g.winner !== "blue" && g.winner !== "red") {
        throw new Error(label + ": winner must be \"blue\" or \"red\".");
      }
    });
  }

  var api = { ChampionProvider: ChampionProvider, ScoutingProvider: ScoutingProvider, convertGridExport: convertGridExport };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  global.DraftData = api;
})(typeof window !== "undefined" ? window : globalThis);
