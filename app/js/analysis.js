/**
 * DraftDesk — analysis (pure logic, no DOM).
 *
 * Three jobs:
 *  1. Composition analysis: turn 5 champions into interpretable features
 *     (damage profile, frontline, engage/utility proxies, scaling, waveclear
 *     proxies) derived from Riot Data Dragon champion info + tags.
 *  2. Live win-probability estimate: a transparent logistic heuristic over
 *     the feature differential plus a scouting "comfort pick" prior, blended
 *     with empirical-Bayes champion win-rate priors computed from the loaded
 *     scouting dataset (small samples shrunk toward 50%). It is a baseline
 *     for coaches to reason against — NOT a trained model. The methodology
 *     write-up says exactly this, and the provider layer is where a
 *     GRID-trained model would replace the heuristic.
 *  3. Scouting: tendency reports and rule-based counter-strategies over a
 *     scouting dataset (see data-provider.js for the dataset schema).
 *
 * Works in the browser (window.DraftAnalysis) and in Node (module.exports).
 */
(function (global) {
  "use strict";

  // ---------- composition features ----------

  function champFeatures(champ) {
    var tags = champ.tags || [];
    var info = champ.info || { attack: 0, defense: 0, magic: 0, difficulty: 0 };
    return {
      phys: info.attack,                       // 0..10 physical damage tendency
      mag: info.magic,                         // 0..10 magic damage tendency
      frontline: (tags.indexOf("Tank") >= 0 ? 5 : tags.indexOf("Fighter") >= 0 ? 2.5 : 0) + info.defense * 0.4,
      engage: (tags.indexOf("Tank") >= 0 ? 3 : 0) + (tags.indexOf("Fighter") >= 0 ? 1.5 : 0) + (tags.indexOf("Support") >= 0 ? 1.5 : 0),
      utility: (tags.indexOf("Support") >= 0 ? 4 : 0) + (tags.indexOf("Tank") >= 0 ? 1.5 : 0) + info.magic * 0.15,
      scaling: (tags.indexOf("Marksman") >= 0 ? 4 : 0) + (tags.indexOf("Mage") >= 0 ? 2.5 : 0) + info.attack * 0.2 + info.magic * 0.2,
      earlyPower: (tags.indexOf("Assassin") >= 0 ? 3.5 : 0) + (tags.indexOf("Fighter") >= 0 ? 2 : 0) + info.attack * 0.25
    };
  }

  /**
   * picks: [{championId, role}] — returns aggregate features for one team.
   */
  function analyzeComp(picks, championById) {
    var totals = { phys: 0, mag: 0, frontline: 0, engage: 0, utility: 0, scaling: 0, earlyPower: 0 };
    var roles = {};
    picks.forEach(function (p) {
      var champ = championById[p.championId];
      if (!champ) return;
      var f = champFeatures(champ);
      Object.keys(totals).forEach(function (k) { totals[k] += f[k]; });
      if (p.role) roles[p.role] = true;
    });
    var dmgTotal = totals.phys + totals.mag || 1;
    totals.adShare = totals.phys / dmgTotal;   // 0..1
    totals.damageBalance = 1 - Math.abs(totals.adShare - 0.5) * 2; // 1 = perfectly mixed
    totals.roleCoverage = Object.keys(roles).length; // 0..5
    totals.pickCount = picks.length;
    return totals;
  }

  // ---------- live win probability (transparent heuristic) ----------

  var WEIGHTS = { frontline: 0.055, engage: 0.05, utility: 0.045, scaling: 0.04, earlyPower: 0.035, damageBalance: 2.2, roleCoverage: 0.28 };

  function logit(p) { p = Math.min(0.97, Math.max(0.03, p)); return Math.log(p / (1 - p)); }

  /**
   * comfort: {blue: 0..1, red: 0..1} — share of each team's picks that are
   * known comfort picks of the team being scouted (0 when unknown).
   * priors (optional): championId -> {games, wins, winRate, prior} from
   * championPriors(). When provided, each picked champion contributes its
   * shrunk dataset win-rate (as a logit) to the estimate, so the live read
   * reflects what champions have actually been winning in the dataset —
   * not just how the comps look on paper.
   */
  function winProbability(bluePicks, redPicks, championById, comfort, priors) {
    var b = analyzeComp(bluePicks, championById);
    var r = analyzeComp(redPicks, championById);
    comfort = comfort || { blue: 0, red: 0 };
    var drivers = [];
    var z = 0;
    ["frontline", "engage", "utility", "scaling", "earlyPower"].forEach(function (k) {
      var diff = b[k] - r[k];
      z += diff * WEIGHTS[k];
      if (Math.abs(diff) >= 2) {
        drivers.push({
          label: labelFor(k),
          edge: diff > 0 ? "blue" : "red",
          detail: "Blue " + b[k].toFixed(1) + " vs Red " + r[k].toFixed(1)
        });
      }
    });
    var balDiff = b.damageBalance - r.damageBalance;
    z += balDiff * WEIGHTS.damageBalance * 0.1 * Math.min(b.pickCount, r.pickCount, 5);
    if (Math.abs(balDiff) > 0.25 && b.pickCount >= 3 && r.pickCount >= 3) {
      drivers.push({ label: "Damage-profile balance", edge: balDiff > 0 ? "blue" : "red", detail: "more mixed AD/AP threat profile" });
    }
    var covDiff = b.roleCoverage - r.roleCoverage;
    z += covDiff * WEIGHTS.roleCoverage * 0.1 * Math.min(b.pickCount, r.pickCount, 5);
    var comfortDiff = (comfort.blue || 0) - (comfort.red || 0);
    z += comfortDiff * 0.9;
    if (Math.abs(comfortDiff) >= 0.2) {
      drivers.push({ label: "Comfort picks (scouting prior)", edge: comfortDiff > 0 ? "blue" : "red", detail: "more of this team's proven comfort champions are locked in" });
    }
    var priorInfo = null;
    if (priors) {
      var sums = { blue: 0, red: 0 }, priorGames = 0;
      [["blue", bluePicks], ["red", redPicks]].forEach(function (pair) {
        pair[1].forEach(function (p) {
          var pr = priors[p.championId];
          if (!pr) return;
          sums[pair[0]] += logit(pr.prior);
          priorGames += pr.games;
        });
      });
      // Normalised to a full 5-pick comp so the term stays comparable to the
      // feature differential no matter how much of the draft is complete.
      var priorTerm = 2.2 * (sums.blue - sums.red) / 5;
      z += priorTerm;
      if (Math.abs(priorTerm) >= 0.12) {
        var edgeSide = priorTerm > 0 ? "blue" : "red";
        var edgePicks = edgeSide === "blue" ? bluePicks : redPicks;
        var strongest = null;
        edgePicks.forEach(function (p) {
          var pr = priors[p.championId];
          if (pr && (!strongest || Math.abs(logit(pr.prior)) > Math.abs(logit(strongest.prior)))) {
            strongest = { championId: p.championId, prior: pr.prior, games: pr.games };
          }
        });
        if (strongest) {
          var sc = championById[strongest.championId];
          drivers.push({
            label: "Dataset win-rate prior (empirical Bayes)",
            edge: edgeSide,
            detail: (sc ? sc.name : strongest.championId) + " carries a " + Math.round(strongest.prior * 100) + "% shrunk win-rate across " + strongest.games + " dataset games"
          });
        }
      }
      priorInfo = { datasetGames: priorGames, term: Math.round(priorTerm * 100) / 100 };
    }
    var pBlue = 1 / (1 + Math.exp(-z));
    // Partial drafts are less certain: shrink toward 50% by picks completed.
    var completeness = Math.min(b.pickCount, r.pickCount) / 5;
    pBlue = 0.5 + (pBlue - 0.5) * (0.35 + 0.65 * completeness);
    return {
      blue: Math.round(pBlue * 1000) / 10,
      red: Math.round((1 - pBlue) * 1000) / 10,
      blueFeatures: b,
      redFeatures: r,
      drivers: drivers.slice(0, 4),
      priorInfo: priorInfo,
      note: priors
        ? "Estimate blends composition features, the scouting comfort prior, and empirical-Bayes champion win-rate priors from the loaded dataset (small samples shrunk toward 50%). Not a trained model."
        : "Heuristic estimate from composition features + scouting comfort prior. Not a trained model."
    };
  }

  function labelFor(k) {
    return { frontline: "Frontline durability", engage: "Engage tools", utility: "Utility / CC proxies", scaling: "Late-game scaling", earlyPower: "Early-game skirmish power" }[k] || k;
  }

  /**
   * Dataset-wide champion win-rate priors with empirical-Bayes shrinkage.
   * Every game in the dataset (both teams) contributes: a champion's raw
   * win rate is pulled toward 50% by `priorStrength` pseudo-games split
   * evenly, so a 1–0 champion gets a prior of 60% (at the default k=4),
   * not 100% — small samples stay humble, big samples speak for
   * themselves. Returns championId -> {games, wins, winRate, prior},
   * where `prior` is the shrunk probability (0..1) used by winProbability.
   */
  function championPriors(dataset, priorStrength) {
    var k = priorStrength == null ? 4 : priorStrength;
    var stats = {};
    ((dataset && dataset.games) || []).forEach(function (g) {
      ["blue", "red"].forEach(function (side) {
        if (!g[side] || !Array.isArray(g[side].picks)) return;
        var won = g.winner === side;
        g[side].picks.forEach(function (p) {
          var s = stats[p.championId] = stats[p.championId] || { games: 0, wins: 0 };
          s.games += 1;
          if (won) s.wins += 1;
        });
      });
    });
    var out = {};
    Object.keys(stats).forEach(function (id) {
      var s = stats[id];
      out[id] = {
        games: s.games, wins: s.wins,
        winRate: pct(s.wins, s.games),
        prior: (s.wins + 0.5 * k) / (s.games + k)
      };
    });
    return out;
  }

  // ---------- scouting tendencies ----------

  function subjectSide(game, subjectTeam) {
    if (game.blue.team === subjectTeam) return "blue";
    if (game.red.team === subjectTeam) return "red";
    return null;
  }

  function pct(n, d) { return d ? Math.round((n / d) * 1000) / 10 : 0; }

  function tendencyReport(dataset) {
    var subject = dataset.subjectTeam;
    var games = dataset.games.filter(function (g) { return subjectSide(g, subject); });
    var total = games.length;
    var pickCount = {}, pickByRole = {}, ownBans = {}, bansAgainst = {}, gameOnePicks = {};
    var wins = 0, blueGames = 0, blueWins = 0;
    var champSubject = {}; // championId -> subject's record with / against that champion
    var fearlessSplit = { game1: { games: 0, wins: 0 }, game2plus: { games: 0, wins: 0 }, game3plus: { games: 0, wins: 0 } };
    var macro = { firstDragon: 0, firstHerald: 0, firstTower: 0, goldDiffSum: 0, durationSum: 0 };
    var poolByGameNumber = {}; // gameNumber -> {role: Set}
    var fearlessPool = {}; // role -> {championId: count} across Fearless games only

    games.forEach(function (g) {
      var side = subjectSide(g, subject);
      var mine = g[side], theirs = g[side === "blue" ? "red" : "blue"];
      if (side === "blue") blueGames += 1;
      if (g.winner === side) { wins += 1; if (side === "blue") blueWins += 1; }
      var subjectWon = g.winner === side;
      mine.picks.forEach(function (p) {
        var s = champSubject[p.championId] = champSubject[p.championId] || { picked: 0, pickedWins: 0, oppPicked: 0, winsWhenOppPicked: 0 };
        s.picked += 1; if (subjectWon) s.pickedWins += 1;
      });
      theirs.picks.forEach(function (p) {
        var s = champSubject[p.championId] = champSubject[p.championId] || { picked: 0, pickedWins: 0, oppPicked: 0, winsWhenOppPicked: 0 };
        s.oppPicked += 1; if (subjectWon) s.winsWhenOppPicked += 1;
      });
      if (g.fearless) {
        var bucket = g.gameNumber === 1 ? fearlessSplit.game1 : fearlessSplit.game2plus;
        bucket.games += 1; if (subjectWon) bucket.wins += 1;
        if (g.gameNumber >= 3) { fearlessSplit.game3plus.games += 1; if (subjectWon) fearlessSplit.game3plus.wins += 1; }
      }
      mine.picks.forEach(function (p) {
        pickCount[p.championId] = (pickCount[p.championId] || 0) + 1;
        pickByRole[p.role] = pickByRole[p.role] || {};
        pickByRole[p.role][p.championId] = (pickByRole[p.role][p.championId] || 0) + 1;
        if (g.gameNumber === 1) gameOnePicks[p.championId] = (gameOnePicks[p.championId] || 0) + 1;
        if (g.fearless) {
          poolByGameNumber[g.gameNumber] = poolByGameNumber[g.gameNumber] || {};
          var set = poolByGameNumber[g.gameNumber][p.role] = poolByGameNumber[g.gameNumber][p.role] || {};
          set[p.championId] = true;
          fearlessPool[p.role] = fearlessPool[p.role] || {};
          fearlessPool[p.role][p.championId] = (fearlessPool[p.role][p.championId] || 0) + 1;
        }
      });
      mine.bans.forEach(function (id) { ownBans[id] = (ownBans[id] || 0) + 1; });
      theirs.bans.forEach(function (id) { bansAgainst[id] = (bansAgainst[id] || 0) + 1; });
      var ms = side; // macro fields are recorded from the subject's perspective by side key
      if (g.macro) {
        if (g.macro.firstDragon === ms) macro.firstDragon += 1;
        if (g.macro.firstHerald === ms) macro.firstHerald += 1;
        if (g.macro.firstTower === ms) macro.firstTower += 1;
        macro.goldDiffSum += g.macro.goldDiffAt15Subject || 0;
        macro.durationSum += g.macro.durationMin || 0;
      }
    });

    function topList(counts, limit) {
      return Object.keys(counts).map(function (id) {
        return { championId: id, count: counts[id], pct: pct(counts[id], total) };
      }).sort(function (a, b) { return b.count - a.count; }).slice(0, limit || 8);
    }

    var fearlessDepth = Object.keys(poolByGameNumber).sort().map(function (gn) {
      var roles = {};
      Object.keys(poolByGameNumber[gn]).forEach(function (role) {
        roles[role] = Object.keys(poolByGameNumber[gn][role]).length;
      });
      return { gameNumber: Number(gn), distinctByRole: roles };
    });

    // Win-rate impact of the subject's most-picked champions: how the
    // subject actually performs WITH the champion vs WITHOUT it (banned
    // away, picked away, or simply not drafted), plus how the subject
    // fares when the OPPONENT takes it. This is what turns "they like
    // Sejuani" into "ban Sejuani → their win rate falls N points".
    var championImpact = topList(pickCount, 6).map(function (t) {
      var s = champSubject[t.championId] || { picked: 0, pickedWins: 0, oppPicked: 0, winsWhenOppPicked: 0 };
      var notPickedGames = total - s.picked, notPickedWins = wins - s.pickedWins;
      var withRate = pct(s.pickedWins, s.picked), withoutRate = pct(notPickedWins, notPickedGames);
      return {
        championId: t.championId,
        pickedGames: s.picked, pickedWins: s.pickedWins, winRateWith: withRate,
        notPickedGames: notPickedGames, notPickedWins: notPickedWins, winRateWithout: withoutRate,
        delta: Math.round((withRate - withoutRate) * 10) / 10,
        oppPickedGames: s.oppPicked,
        winRateWhenOppPicked: s.oppPicked ? pct(s.winsWhenOppPicked, s.oppPicked) : null
      };
    });

    function splitOut(b) { return { games: b.games, wins: b.wins, winRate: pct(b.wins, b.games) }; }

    return {
      subject: subject,
      gamesAnalyzed: total,
      winRate: pct(wins, total),
      blueWinRate: pct(blueWins, blueGames),
      topPicks: topList(pickCount),
      topPicksByRole: Object.keys(pickByRole).reduce(function (acc, role) {
        acc[role] = topList(pickByRole[role], 4); return acc;
      }, {}),
      gameOnePriorities: topList(gameOnePicks, 5),
      ownTopBans: topList(ownBans, 6),
      mostBannedAgainst: topList(bansAgainst, 6),
      fearlessDepth: fearlessDepth,
      championImpact: championImpact,
      fearlessSplits: {
        game1: splitOut(fearlessSplit.game1),
        game2plus: splitOut(fearlessSplit.game2plus),
        game3plus: splitOut(fearlessSplit.game3plus)
      },
      fearlessPoolByRole: Object.keys(fearlessPool).reduce(function (acc, role) {
        acc[role] = topList(fearlessPool[role], 10); return acc;
      }, {}),
      macro: {
        firstDragonRate: pct(macro.firstDragon, total),
        firstHeraldRate: pct(macro.firstHerald, total),
        firstTowerRate: pct(macro.firstTower, total),
        avgGoldDiffAt15: total ? Math.round(macro.goldDiffSum / total) : 0,
        avgDurationMin: total ? Math.round((macro.durationSum / total) * 10) / 10 : 0
      }
    };
  }

  /** Share of a team's picks that are in the subject's top-comfort list. */
  function comfortShare(pickIds, report) {
    if (!pickIds.length || !report.topPicks.length) return 0;
    var comfort = {};
    report.topPicks.slice(0, 5).forEach(function (t) { if (t.pct >= 25) comfort[t.championId] = true; });
    var hits = pickIds.filter(function (id) { return comfort[id]; }).length;
    return hits / pickIds.length;
  }

  // ---------- counter-strategies ("How to Win") ----------

  /**
   * draftContext: {gameNumber, bannedIds:[], pickedIds:[], subjectTeamIsBlue:bool|null}
   * Returns coach-readable recommendations with the evidence attached.
   */
  function counterStrategies(report, draftContext) {
    var out = [];
    var banned = {}; (draftContext.bannedIds || []).forEach(function (id) { banned[id] = true; });
    var picked = {}; (draftContext.pickedIds || []).forEach(function (id) { picked[id] = true; });
    // Fearless-locked champions are already unavailable: never advise
    // banning (or fearing) a champion that cannot be picked anyway.
    (draftContext.lockedIds || []).forEach(function (id) { picked[id] = true; });

    var impactByChamp = {};
    (report.championImpact || []).forEach(function (ci) { impactByChamp[ci.championId] = ci; });

    report.topPicks.slice(0, 3).forEach(function (t) {
      if (t.pct < 30 || banned[t.championId] || picked[t.championId]) return;
      var ci = impactByChamp[t.championId];
      var quantified = ci && ci.pickedGames >= 3 && ci.notPickedGames >= 3;
      if (quantified && ci.delta >= 8) {
        // The comfort pick is also a measured win lever: quote the swing.
        out.push({
          type: "ban-target",
          title: "Ban " + t.championId + " → " + report.subject + "'s win rate drops " + ci.delta + " points without it",
          detail: report.subject + " won " + ci.winRateWith + "% of games with " + t.championId +
            " (" + ci.pickedWins + "/" + ci.pickedGames + ") but only " + ci.winRateWithout + "% without it (" +
            ci.notPickedWins + "/" + ci.notPickedGames + "). Ban " + t.championId + " → their win rate falls by " +
            ci.delta + " points. It is still available in this draft.",
          evidence: "win-rate swing " + ci.delta + " pts · " + ci.pickedGames + " games with " + t.championId
        });
      } else if (quantified && ci.delta <= -8) {
        // A comfort pick they keep LOSING on: don't waste the ban.
        out.push({
          type: "trap-pick",
          title: "Don't spend a ban on " + t.championId + " — " + report.subject + " wins more without it",
          detail: report.subject + " picked " + t.championId + " in " + t.count + " of " + report.gamesAnalyzed +
            " scouted games, but won only " + ci.winRateWith + "% with it vs " + ci.winRateWithout +
            "% without it. Let it through, keep the ban for a real threat, and draft a comp that punishes it.",
          evidence: "win-rate swing " + ci.delta + " pts · " + ci.pickedGames + " games with " + t.championId
        });
      } else if (quantified) {
        out.push({
          type: "ban-target",
          title: "Ban " + t.championId + " — " + report.subject + "'s biggest comfort pick",
          detail: report.subject + " picked " + t.championId + " in " + t.count + " of " + report.gamesAnalyzed +
            " scouted games (" + t.pct + "%). The win-rate split is flat so far — " + ci.winRateWith + "% with it, " +
            ci.winRateWithout + "% without — so this ban denies comfort and draft flexibility, not a measured win lever.",
          evidence: t.count + "/" + report.gamesAnalyzed + " games · win-rate Δ " + ci.delta + " pts"
        });
      } else {
        out.push({
          type: "ban-target",
          title: "Ban " + t.championId + " — " + report.subject + "'s biggest comfort pick",
          detail: report.subject + " picked " + t.championId + " in " + t.count + " of " + report.gamesAnalyzed + " scouted games (" + t.pct + "%). It is still available in this draft.",
          evidence: t.count + "/" + report.gamesAnalyzed + " games"
        });
      }
    });

    if (draftContext.gameNumber >= 3 && report.fearlessPoolByRole) {
      // A role is "thin" when the subject has shown only a handful of distinct
      // champions there across all scouted Fearless games: by Game 3+, several
      // are already Fearless-locked, so one more ban can break the pool.
      var thinRoles = Object.keys(report.fearlessPoolByRole).map(function (role) {
        return { role: role, pool: report.fearlessPoolByRole[role] };
      }).filter(function (x) { return x.pool.length > 0 && x.pool.length <= 4; })
        .sort(function (a, b) { return a.pool.length - b.pool.length; }).slice(0, 2);
      thinRoles.forEach(function (x) {
        var names = x.pool.map(function (p) { return p.championId; }).join(", ");
        out.push({
          type: "fearless-pool",
          title: "Fearless squeeze: " + report.subject + "'s " + x.role + " pool is only " + x.pool.length + " champions deep",
          detail: "Across all scouted Fearless games, " + report.subject + " only ever showed " + names + " at " + x.role + ". By Game " + draftContext.gameNumber + ", earlier picks are locked out — one targeted ban or pick-away can force them onto an untested champion.",
          evidence: x.pool.length + " distinct " + x.role + " picks in Fearless games"
        });
      });
    }

    var fs = report.fearlessSplits;
    if (draftContext.gameNumber >= 2 && fs && fs.game1.games >= 2 && fs.game2plus.games >= 3 &&
        (fs.game1.winRate - fs.game2plus.winRate) >= 15) {
      var fadeDelta = Math.round((fs.game1.winRate - fs.game2plus.winRate) * 10) / 10;
      out.push({
        type: "fearless-fade",
        title: "Bank the long series — " + report.subject + " fades as Fearless drafts go deeper",
        detail: report.subject + " won " + fs.game1.winRate + "% of Fearless Game 1s (" + fs.game1.wins + "/" + fs.game1.games +
          ") but only " + fs.game2plus.winRate + "% from Game 2 onward (" + fs.game2plus.wins + "/" + fs.game2plus.games +
          ") — a " + fadeDelta + "-point drop once earlier picks are locked out. Survive Game 1, draft for pool depth, and let the lockouts compound.",
        evidence: "Fearless split Δ " + fadeDelta + " pts · G1 " + fs.game1.winRate + "% vs G2+ " + fs.game2plus.winRate + "%"
      });
    }

    if (report.macro.firstDragonRate >= 55) {
      out.push({
        type: "macro",
        title: "Contest early dragons — " + report.subject + " plays for first dragon",
        detail: report.subject + " secured first dragon in " + report.macro.firstDragonRate + "% of scouted games. Draft early bot-side skirmish power and plan a level-1 river ward.",
        evidence: report.macro.firstDragonRate + "% first-dragon rate"
      });
    }
    if (report.macro.firstHeraldRate <= 40) {
      out.push({
        type: "macro",
        title: "Herald is there to take — " + report.subject + " deprioritizes it",
        detail: report.subject + " took first Herald in only " + report.macro.firstHeraldRate + "% of scouted games. A top-side Herald setup is low-risk.",
        evidence: report.macro.firstHeraldRate + "% first-Herald rate"
      });
    }
    if (report.macro.avgGoldDiffAt15 <= -300) {
      out.push({
        type: "macro",
        title: "Punish their early game — they average " + report.macro.avgGoldDiffAt15 + " gold at 15",
        detail: report.subject + " is usually behind at 15 minutes in scouted games. Early-invade and lane-pressure drafts raise their error rate.",
        evidence: "avg GD@15 " + report.macro.avgGoldDiffAt15
      });
    }
    return out.slice(0, 5);
  }

  var api = {
    champFeatures: champFeatures,
    analyzeComp: analyzeComp,
    winProbability: winProbability,
    championPriors: championPriors,
    tendencyReport: tendencyReport,
    comfortShare: comfortShare,
    counterStrategies: counterStrategies
  };

  if (typeof module !== "undefined" && module.exports) module.exports = api;
  global.DraftAnalysis = api;
})(typeof window !== "undefined" ? window : globalThis);
