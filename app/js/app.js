/**
 * DraftDesk — UI wiring. All game rules live in draft-engine.js and all
 * numbers come from analysis.js; this file only renders state and forwards
 * clicks, so the tested logic is the shipped logic.
 */
(function () {
  "use strict";
  var E = window.DraftEngine, A = window.DraftAnalysis, D = window.DraftData;

  var state = {
    series: E.createSeries(5),
    roles: {}, // gameIndex -> { blue: {champId: role}, red: {champId: role} }
    teamNames: { blue: "Cloud9", red: "NOVA" },
    winHistory: {}, // gameIndex -> [blue win % by draft stepIndex]
    tagFilter: "All",
    search: ""
  };
  var report = null; // scouting tendency report

  function $(id) { return document.getElementById(id); }
  function game() { return state.series.games[state.series.currentGame]; }
  function rolesFor(gi, team) {
    state.roles[gi] = state.roles[gi] || { blue: {}, red: {} };
    return state.roles[gi][team];
  }
  function champ(id) { return D.ChampionProvider.byId[id]; }
  function champName(id) { var c = champ(id); return c ? c.name : id; }

  var ROLE_HINTS = {
    Marksman: ["ADC"], Support: ["Support"], Mage: ["Mid", "Support"],
    Assassin: ["Mid", "Jungle"], Tank: ["Top", "Support", "Jungle"], Fighter: ["Top", "Jungle", "Mid"]
  };
  function suggestRole(championId, team) {
    var c = champ(championId); if (!c) return E.ROLES[0];
    var used = {}; Object.keys(rolesFor(state.series.currentGame, team)).forEach(function (k) { used[rolesFor(state.series.currentGame, team)[k]] = true; });
    var hints = [];
    c.tags.forEach(function (t) { (ROLE_HINTS[t] || []).forEach(function (r) { if (hints.indexOf(r) < 0) hints.push(r); }); });
    for (var i = 0; i < hints.length; i++) if (!used[hints[i]]) return hints[i];
    for (var j = 0; j < E.ROLES.length; j++) if (!used[E.ROLES[j]]) return E.ROLES[j];
    return E.ROLES[0];
  }

  // ---------- team columns ----------
  function teamColumn(team) {
    var g = game();
    var picks = E.picksOf(g, team), bans = E.bansOf(g, team);
    var html = '<h2><input class="team-name" data-team="' + team + '" value="' + state.teamNames[team] + '"> <span class="sub">' + team + '</span></h2>';
    html += '<div class="slot-label">Bans</div><div class="banrow">';
    for (var i = 0; i < 5; i++) {
      var b = bans[i];
      html += '<div class="ban-slot' + (b ? " filled" : "") + '" title="' + (b ? champName(b) : "empty ban") + '">' +
        (b ? '<img src="' + D.ChampionProvider.imageUrl(champ(b)) + '" alt="">' : "") + "</div>";
    }
    html += '</div><div class="slot-label">Picks (assign roles for comp analysis)</div>';
    var step = E.currentStep(g);
    for (var s = 0; s < 5; s++) {
      var p = picks[s];
      if (!p) {
        var isNext = step && step.type === "pick" && step.team === team && picks.length === s;
        html += '<div class="pick-slot empty' + (isNext ? " next" : "") + '">— pick ' + (s + 1) + " —</div>"; continue;
      }
      var role = rolesFor(state.series.currentGame, team)[p] || suggestRole(p, team);
      rolesFor(state.series.currentGame, team)[p] = role;
      var opts = E.ROLES.map(function (r) { return '<option' + (r === role ? " selected" : "") + ">" + r + "</option>"; }).join("");
      html += '<div class="pick-slot"><img src="' + D.ChampionProvider.imageUrl(champ(p)) + '" alt="">' +
        '<div class="who"><b>' + champName(p) + '</b><span>' + (champ(p) ? champ(p).tags.join(" · ") : "") + '</span></div>' +
        '<select data-role-for="' + team + ":" + p + '">' + opts + "</select></div>";
    }
    return html;
  }

  function phaseOf(stepIndex) {
    if (stepIndex < 6) return "BAN PHASE 1";
    if (stepIndex < 12) return "PICK PHASE 1";
    if (stepIndex < 16) return "BAN PHASE 2";
    return "PICK PHASE 2";
  }

  // ---------- champion grid ----------
  function renderGrid() {
    var g = game();
    var used = E.unavailableIds(g);
    var step = E.currentStep(g);
    var q = state.search.trim().toLowerCase();
    var html = "";
    D.ChampionProvider.champions.forEach(function (c) {
      if (state.tagFilter !== "All" && c.tags.indexOf(state.tagFilter) < 0) return;
      if (q && c.name.toLowerCase().indexOf(q) < 0) return;
      var st = used[c.id];
      var tag = st === "fearless" ? '<span class="tag fear">FEARLESS</span>'
        : st === "ban" ? '<span class="tag ban">BANNED</span>'
        : st === "pick" ? '<span class="tag pick">PICKED</span>' : "";
      html += '<div class="tile' + (st ? " off" : "") + '" data-champ="' + c.id + '">' + tag +
        '<img src="' + D.ChampionProvider.imageUrl(c) + '" alt="" loading="lazy"><span class="nm">' + c.name + "</span></div>";
    });
    $("champGrid").innerHTML = html || '<p class="sub">No champions match the current filter.</p>';
    Array.prototype.forEach.call(document.querySelectorAll(".tile:not(.off)"), function (el) {
      el.addEventListener("click", function () { doAction(el.getAttribute("data-champ")); });
    });
    if (step) {
      $("stepBanner").innerHTML = '<span class="live-dot"></span><span class="phase-chip">' + phaseOf(g.stepIndex) + "</span> " +
        "Game " + (state.series.currentGame + 1) + " — <b class=\"" + step.team + "\">" +
        state.teamNames[step.team] + "</b> to <b>" + step.type + "</b> · step " + (g.stepIndex + 1) + " of 20" +
        (g.fearlessLocked.length ? '<span class="fearless-note">' + g.fearlessLocked.length + " champions are Fearless-locked from earlier games in this series.</span>" : "");
    } else {
      $("stepBanner").innerHTML = '<span class="phase-chip done">DRAFT COMPLETE</span> ' +
        "Game " + (state.series.currentGame + 1) + " draft complete — review the read below, then start the next game.";
    }
    $("nextGameBtn").disabled = !g.finished || state.series.games.length >= state.series.bestOf;
    $("undoBtn").disabled = !g.actions.length;
  }

  function doAction(championId) {
    var g = game();
    var step = E.currentStep(g);
    var v = E.validateAction(g, championId);
    if (!v.ok) { $("stepBanner").innerHTML = "⚠ " + v.reason; return; }
    E.applyAction(g, championId);
    if (step.type === "pick") rolesFor(state.series.currentGame, step.team)[championId] = suggestRole(championId, step.team);
    renderAll();
  }

  // ---------- analysis ----------
  function picksWithRoles(team) {
    var g = game();
    return E.picksOf(g, team).map(function (id) {
      return { championId: id, role: rolesFor(state.series.currentGame, team)[id] || suggestRole(id, team) };
    });
  }
  var FEATURE_MAX = { frontline: 45, engage: 22, utility: 35, scaling: 52, earlyPower: 40 };
  var FEATURE_LABEL = { frontline: "Frontline", engage: "Engage", utility: "Utility / CC", scaling: "Scaling", earlyPower: "Early power" };

  function recordWinProb(wp) {
    var gi = state.series.currentGame;
    var h = state.winHistory[gi] = state.winHistory[gi] || [];
    var step = game().stepIndex;
    h[step] = wp.blue;
    h.length = step + 1; // an undo truncates the now-invalid future points
  }

  function renderCurve() {
    var gi = state.series.currentGame;
    var h = state.winHistory[gi] || [];
    var pts = [];
    for (var s = 0; s < h.length; s++) if (typeof h[s] === "number") pts.push([s, h[s]]);
    if (pts.length < 2) {
      $("winCurve").innerHTML = '<p class="sub curve-empty">Win-probability curve builds as the draft progresses — one point per step.</p>';
      return;
    }
    var X = function (st) { return 10 + (st / 20) * 620; };
    var Y = function (p) { return 10 + (1 - p / 100) * 100; };
    var line = pts.map(function (pt) { return X(pt[0]).toFixed(1) + "," + Y(pt[1]).toFixed(1); }).join(" ");
    var dots = pts.map(function (pt) { return '<circle cx="' + X(pt[0]).toFixed(1) + '" cy="' + Y(pt[1]).toFixed(1) + '" r="2.4"/>'; }).join("");
    var last = pts[pts.length - 1];
    var ticks = [0, 6, 12, 16, 20].map(function (st) {
      var anchor = st === 0 ? "start" : st === 20 ? "end" : "middle";
      return '<text x="' + X(st) + '" y="130" class="curve-tick" text-anchor="' + anchor + '">step ' + st + "</text>";
    }).join("");
    $("winCurve").innerHTML =
      '<div class="curve-head"><span>Win probability by draft step</span><span class="sub">' + state.teamNames.blue + " win % after each step</span></div>" +
      '<svg viewBox="0 0 640 134" class="curve" role="img" aria-label="Win probability by draft step">' +
      '<line x1="10" y1="' + Y(50) + '" x2="630" y2="' + Y(50) + '" class="curve-mid"/>' +
      '<text x="12" y="' + (Y(50) - 4) + '" class="curve-lab">50%</text>' +
      '<polyline points="' + line + '" class="curve-line"/>' +
      '<g class="curve-dots">' + dots + "</g>" +
      '<circle cx="' + X(last[0]) + '" cy="' + Y(last[1]) + '" r="4" class="curve-last"/>' +
      '<text x="' + Math.min(598, X(last[0]) + 8) + '" y="' + (Y(last[1]) - 8) + '" class="curve-val">' + last[1] + "%</text>" +
      ticks + "</svg>";
  }

  function renderAnalysis() {
    var bp = picksWithRoles("blue"), rp = picksWithRoles("red");
    var comfort = { blue: 0, red: 0 };
    if (report) {
      if (state.teamNames.blue.toLowerCase() === report.subject.toLowerCase()) comfort.blue = A.comfortShare(bp.map(function (p) { return p.championId; }), report);
      if (state.teamNames.red.toLowerCase() === report.subject.toLowerCase()) comfort.red = A.comfortShare(rp.map(function (p) { return p.championId; }), report);
    }
    var priors = D.ScoutingProvider.dataset ? A.championPriors(D.ScoutingProvider.dataset) : null;
    var wp = A.winProbability(bp, rp, D.ChampionProvider.byId, comfort, priors);
    recordWinProb(wp);
    renderCurve();
    $("winBarBlue").style.width = wp.blue + "%";
    $("winBarRed").style.width = wp.red + "%";
    $("winLabelBlue").textContent = state.teamNames.blue + " " + wp.blue + "%";
    $("winLabelRed").textContent = wp.red + "% " + state.teamNames.red;
    $("featureBars").innerHTML = Object.keys(FEATURE_MAX).map(function (k) {
      var b = wp.blueFeatures[k], r = wp.redFeatures[k], m = FEATURE_MAX[k];
      return '<div class="fbar"><span>' + FEATURE_LABEL[k] + '</span>' +
        '<div class="track l"><div class="fill b" style="width:' + Math.min(100, b / m * 100) + '%"></div></div><span class="val">' + b.toFixed(0) + "</span>" +
        '<div class="track"><div class="fill r" style="width:' + Math.min(100, r / m * 100) + '%"></div></div><span class="val">' + r.toFixed(0) + "</span></div>";
    }).join("");
    $("driverList").innerHTML = wp.drivers.map(function (d) {
      return "<li><b class=\"" + d.edge + "\">" + (d.edge === "blue" ? state.teamNames.blue : state.teamNames.red) + "</b> — " + d.label + ": " + d.detail + "</li>";
    }).join("") || '<li>No decisive feature edge yet — keep drafting.</li>';
    $("winNote").textContent = wp.note + " Damage mix — Blue AD " + Math.round(wp.blueFeatures.adShare * 100) + "% / Red AD " + Math.round(wp.redFeatures.adShare * 100) + "%.";
  }

  function renderStrategies() {
    if (!report) { $("strategyList").innerHTML = '<p class="sub">No scouting dataset loaded.</p>'; return; }
    var g = game();
    var banned = E.bansOf(g, "blue").concat(E.bansOf(g, "red"));
    var picked = E.picksOf(g, "blue").concat(E.picksOf(g, "red"));
    var list = A.counterStrategies(report, { gameNumber: state.series.currentGame + 1, bannedIds: banned, pickedIds: picked, lockedIds: g.fearlessLocked });
    $("strategyList").innerHTML = list.length ? list.map(function (s) {
      return '<div class="strategy"><span class="ev">' + s.type + " · evidence: " + s.evidence + "</span><b>" + s.title + "</b><p>" + s.detail + "</p></div>";
    }).join("") : '<p class="sub">No high-confidence counter-strategy triggered by the current draft state.</p>';
  }

  // ---------- scouting ----------
  function barRows(rows) {
    if (!rows.length) return '<p class="sub">No data.</p>';
    var max = rows[0].count || 1;
    return rows.map(function (r) {
      return '<div class="trow"><span>' + champName(r.championId) + '</span><span class="bar"><i style="width:' + (r.count / max * 100) + '%"></i></span><span class="n">' + r.count + " · " + r.pct + "%</span></div>";
    }).join("");
  }
  function renderScouting() {
    if (!D.ScoutingProvider.dataset) return;
    report = A.tendencyReport(D.ScoutingProvider.dataset);
    $("scoutSummary").textContent = "— " + report.subject + ", " + report.gamesAnalyzed + " games scouted · source: " + D.ScoutingProvider.source;
    var m = report.macro;
    var cards = [
      [report.winRate + "%", "win rate"], [m.firstDragonRate + "%", "first dragon"], [m.firstHeraldRate + "%", "first Herald"],
      [m.firstTowerRate + "%", "first tower"], [(m.avgGoldDiffAt15 > 0 ? "+" : "") + m.avgGoldDiffAt15, "avg gold @15"], [m.avgDurationMin + "m", "avg game time"]
    ];
    $("macroCards").innerHTML = cards.map(function (c) { return '<div class="macro-card"><b>' + c[0] + "</b><span>" + c[1] + "</span></div>"; }).join("");
    $("gameOneList").innerHTML = barRows(report.gameOnePriorities);
    $("topPicksList").innerHTML = barRows(report.topPicks);
    $("bannedAgainstList").innerHTML = barRows(report.mostBannedAgainst);
    $("ownBansList").innerHTML = barRows(report.ownTopBans);
    $("poolByRole").innerHTML = E.ROLES.map(function (role) {
      var rows = report.topPicksByRole[role] || [];
      return '<p class="mini-head">' + role + "</p>" + barRows(rows);
    }).join("");
    if (report.fearlessDepth.length) {
      var head = "<tr><th>Game #</th>" + E.ROLES.map(function (r) { return "<th>" + r + "</th>"; }).join("") + "</tr>";
      var body = report.fearlessDepth.map(function (d) {
        return "<tr><td>" + d.gameNumber + "</td>" + E.ROLES.map(function (r) { return "<td>" + (d.distinctByRole[r] || 0) + "</td>"; }).join("") + "</tr>";
      }).join("");
      $("fearlessDepth").innerHTML = '<table class="depth">' + head + body + "</table>";
    } else {
      $("fearlessDepth").innerHTML = '<p class="sub">No Fearless series in this dataset.</p>';
    }
  }

  // ---------- chrome: tabs, log, controls ----------
  function renderChrome() {
    $("gameTabs").innerHTML = state.series.games.map(function (g, i) {
      return '<button class="game-tab' + (i === state.series.currentGame ? " active" : "") + (g.finished ? " done" : "") + '" data-game="' + i + '">Game ' + (i + 1) + (g.finished ? " ✓" : "") + "</button>";
    }).join("");
    Array.prototype.forEach.call(document.querySelectorAll(".game-tab"), function (el) {
      el.addEventListener("click", function () { state.series.currentGame = Number(el.getAttribute("data-game")); renderAll(); });
    });
    $("blueCol").innerHTML = teamColumn("blue");
    $("redCol").innerHTML = teamColumn("red");
    Array.prototype.forEach.call(document.querySelectorAll(".team-name"), function (input) {
      input.addEventListener("change", function () { state.teamNames[input.getAttribute("data-team")] = input.value || input.getAttribute("data-team"); renderAll(); });
    });
    Array.prototype.forEach.call(document.querySelectorAll("[data-role-for]"), function (sel) {
      sel.addEventListener("change", function () {
        var parts = sel.getAttribute("data-role-for").split(":");
        rolesFor(state.series.currentGame, parts[0])[parts[1]] = sel.value;
        renderAnalysis();
      });
    });
    var g = game();
    $("draftLog").innerHTML = g.actions.map(function (a, i) {
      return "<li><b class=\"" + a.team + "\">" + state.teamNames[a.team] + "</b> " + a.type + "s <b>" + champName(a.championId) + "</b></li>";
    }).join("") || '<li>No actions yet in this game.</li>';
  }

  function renderAll() { renderChrome(); renderGrid(); renderAnalysis(); renderStrategies(); }

  // ---------- init & events ----------
  var TAGS = ["All", "Tank", "Fighter", "Mage", "Assassin", "Marksman", "Support"];
  $("tagChips").innerHTML = TAGS.map(function (t) { return '<button class="chip' + (t === "All" ? " active" : "") + '" data-tag="' + t + '">' + t + "</button>"; }).join("");
  Array.prototype.forEach.call(document.querySelectorAll(".chip"), function (el) {
    el.addEventListener("click", function () {
      state.tagFilter = el.getAttribute("data-tag");
      Array.prototype.forEach.call(document.querySelectorAll(".chip"), function (c) { c.classList.toggle("active", c === el); });
      renderGrid();
    });
  });
  $("champSearch").addEventListener("input", function (e) { state.search = e.target.value; renderGrid(); });
  $("undoBtn").addEventListener("click", function () { E.undo(game()); renderAll(); });
  $("resetBtn").addEventListener("click", function () {
    state.series = E.createSeries(Number($("seriesFormat").value));
    state.roles = {}; state.winHistory = {}; renderAll();
  });
  $("seriesFormat").addEventListener("change", function (e) {
    state.series = E.createSeries(Number(e.target.value)); state.roles = {}; state.winHistory = {}; renderAll();
  });
  $("nextGameBtn").addEventListener("click", function () {
    try { E.nextGame(state.series); renderAll(); }
    catch (err) { $("stepBanner").textContent = "⚠ " + err.message; }
  });
  $("exportBtn").addEventListener("click", function () {
    var payload = E.serializeSeries(state.series, state.teamNames, state.roles);
    var blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    var a = document.createElement("a");
    a.href = URL.createObjectURL(blob); a.download = "draftdesk-series.json"; a.click();
    URL.revokeObjectURL(a.href);
  });
  $("importDraftInput").addEventListener("change", function (e) {
    var file = e.target.files[0]; if (!file) return;
    file.text().then(function (text) {
      try {
        var restored = E.deserializeSeries(JSON.parse(text), D.ChampionProvider.byId);
        state.series = restored.series;
        state.teamNames = {
          blue: restored.teamNames.blue || "Blue",
          red: restored.teamNames.red || "Red"
        };
        state.roles = restored.roles;
        state.winHistory = {};
        $("seriesFormat").value = String(state.series.bestOf);
        renderAll();
      } catch (err) { alert("Could not import draft: " + err.message); }
      e.target.value = "";
    });
  });
  $("importScoutInput").addEventListener("change", function (e) {
    var file = e.target.files[0]; if (!file) return;
    file.text().then(function (text) {
      try {
        D.ScoutingProvider.loadGridExport(JSON.parse(text));
        $("scoutSourceBadge").textContent = "scouting: " + D.ScoutingProvider.source;
        $("scoutSourceBadge").classList.remove("warn");
        renderScouting(); renderStrategies(); renderAnalysis();
      } catch (err) { alert("Could not load scouting export: " + err.message); }
    });
  });

  // Demo mode (?demo=1): play a complete, legal Game 1 draft so judges —
  // and screenshot tooling — land on a fully populated desk in one click.
  var DEMO_ACTIONS = ["Rumble", "Zeri", "Leblanc", "Varus", "Azir", "Milio",
    "Sejuani", "Kalista", "Rell", "KSante", "Kaisa", "Gnar",
    "Renekton", "XinZhao", "Camille", "Ahri", "Taliyah", "Orianna", "Leona", "Vi"];
  function playDemoDraft() {
    state.teamNames = { blue: "Cloud9", red: "NOVA" };
    DEMO_ACTIONS.forEach(function (id) { doAction(id); });
    state.roles[state.series.currentGame] = {
      blue: { Sejuani: "Jungle", KSante: "Top", Kaisa: "ADC", Orianna: "Mid", Leona: "Support" },
      red: { Kalista: "ADC", Rell: "Support", Gnar: "Top", Taliyah: "Mid", Vi: "Jungle" }
    };
    renderAll();
  }

  D.ScoutingProvider.loadSample();
  $("scoutSourceBadge").textContent = "scouting: sample data";
  renderScouting();
  D.ChampionProvider.load().then(function () {
    $("patchBadge").textContent = "patch " + D.ChampionProvider.version;
    $("champSourceBadge").textContent = "champions: " + D.ChampionProvider.source;
    renderAll();
    if (/[?&]demo=1/.test(location.search)) playDemoDraft();
    if (/[?&]demo=2/.test(location.search)) {
      // Game 2 of the Fearless series: Game 1 played out, its picks locked.
      playDemoDraft();
      try { E.nextGame(state.series); } catch (err) { /* demo only */ }
      renderAll();
    }
  });
})();
