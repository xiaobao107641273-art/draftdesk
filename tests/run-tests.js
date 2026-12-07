/**
 * DraftDesk test suite — plain Node, no dependencies.
 * Run: node tests/run-tests.js
 * The engine and analysis modules are environment-agnostic, so the tests
 * exercise the exact files the browser ships.
 */
"use strict";
const fs = require("fs");
const path = require("path");
const assert = require("assert");

const root = path.join(__dirname, "..");
global.window = globalThis;
require(path.join(root, "app/js/champion-snapshot.js"));
require(path.join(root, "app/js/scouting-sample.js"));
const E = require(path.join(root, "app/js/draft-engine.js"));
const A = require(path.join(root, "app/js/analysis.js"));
const D = require(path.join(root, "app/js/data-provider.js"));

const snap = globalThis.DRAGONDRAFT_CHAMPION_SNAPSHOT;
const byId = {};
snap.champions.forEach((c) => { byId[c.id] = c; });
const allIds = snap.champions.map((c) => c.id);

let passed = 0;
function test(name, fn) { fn(); passed++; console.log("  ok -", name); }

console.log("Draft engine");
test("sequence is 20 steps: 10 bans + 10 picks, blue bans first", () => {
  assert.strictEqual(E.SEQUENCE.length, 20);
  assert.strictEqual(E.SEQUENCE.filter((s) => s.type === "ban").length, 10);
  assert.strictEqual(E.SEQUENCE.filter((s) => s.type === "pick").length, 10);
  assert.deepStrictEqual(E.SEQUENCE[0], { type: "ban", team: "blue" });
});
test("a full draft completes with 5 picks per team", () => {
  const g = E.createGame([]);
  allIds.slice(0, 20).forEach((id) => E.applyAction(g, id));
  assert.strictEqual(g.finished, true);
  assert.strictEqual(E.picksOf(g, "blue").length, 5);
  assert.strictEqual(E.picksOf(g, "red").length, 5);
  assert.strictEqual(E.bansOf(g, "blue").length, 5);
});
test("duplicate champion is rejected (pick after ban, pick after pick)", () => {
  const g = E.createGame([]);
  E.applyAction(g, "Ahri"); // blue ban
  assert.strictEqual(E.validateAction(g, "Ahri").ok, false);
  for (let i = 0; i < 6; i++) E.applyAction(g, allIds[10 + i]); // finish ban phase 1
  E.applyAction(g, "Sejuani"); // blue pick 1
  assert.strictEqual(E.validateAction(g, "Sejuani").ok, false);
});
test("undo restores the previous step", () => {
  const g = E.createGame([]);
  E.applyAction(g, "Ahri");
  E.undo(g);
  assert.strictEqual(g.stepIndex, 0);
  assert.strictEqual(E.validateAction(g, "Ahri").ok, true);
});
test("Fearless: next game locks all 10 picked champions for both teams", () => {
  const s = E.createSeries(5);
  const g = s.games[0];
  allIds.slice(0, 20).forEach((id) => E.applyAction(g, id));
  const picked = E.picksOf(g, "blue").concat(E.picksOf(g, "red"));
  const g2 = E.nextGame(s);
  assert.strictEqual(g2.fearlessLocked.length, 10);
  picked.forEach((id) => {
    const v = E.validateAction(g2, id);
    assert.strictEqual(v.ok, false);
    assert.match(v.reason, /Fearless/);
  });
  const pool = E.availablePool(g2, allIds);
  assert.strictEqual(pool.length, allIds.length - 10);
});
test("nextGame refuses to advance an unfinished draft", () => {
  const s = E.createSeries(3);
  assert.throws(() => E.nextGame(s), /Finish the current game/);
});

console.log("Analysis");
const sampleComp = [
  { championId: "KSante", role: "Top" }, { championId: "Sejuani", role: "Jungle" },
  { championId: "Orianna", role: "Mid" }, { championId: "Kaisa", role: "ADC" },
  { championId: "Rakan", role: "Support" }
];
test("composition analysis covers 5 roles and a sane damage split", () => {
  const f = A.analyzeComp(sampleComp, byId);
  assert.strictEqual(f.roleCoverage, 5);
  assert.ok(f.adShare > 0 && f.adShare < 1);
  assert.ok(f.frontline > 0 && f.scaling > 0);
});
test("win probability is 50/50 for an empty draft and favours a completed comp", () => {
  const empty = A.winProbability([], [], byId, { blue: 0, red: 0 });
  assert.strictEqual(empty.blue, 50);
  const oneSided = A.winProbability(sampleComp, [], byId, { blue: 0, red: 0 });
  assert.ok(oneSided.blue > 50, "expected blue > 50, got " + oneSided.blue);
  assert.ok(Math.abs(oneSided.blue + oneSided.red - 100) < 0.11);
});
test("comfort prior moves the estimate toward the scouted team", () => {
  const plain = A.winProbability(sampleComp, sampleComp, byId, { blue: 0, red: 0 });
  const comforted = A.winProbability(sampleComp, sampleComp, byId, { blue: 0.6, red: 0 });
  assert.ok(comforted.blue > plain.blue);
});

console.log("Scouting (bundled sample dataset)");
const dataset = globalThis.DRAFTDESK_SAMPLE_SCOUTING;
const report = A.tendencyReport(dataset);
test("tendency report analyses every game and finds the planted comfort picks", () => {
  assert.strictEqual(report.gamesAnalyzed, dataset.games.length);
  const top = report.topPicks[0];
  assert.ok(top.count >= 4, "top pick count " + top.count);
  assert.ok(["Sejuani", "Kalista", "Leona"].includes(top.championId));
  assert.ok(report.macro.firstDragonRate >= 0 && report.macro.firstDragonRate <= 100);
  assert.ok(report.fearlessDepth.length >= 3);
  assert.ok(Object.keys(report.fearlessPoolByRole).length >= 4);
});
test("counter-strategies fire with evidence attached", () => {
  const s1 = A.counterStrategies(report, { gameNumber: 1, bannedIds: [], pickedIds: [] });
  assert.ok(s1.length >= 2, "expected >=2 strategies, got " + s1.length);
  s1.forEach((s) => assert.ok(s.evidence && s.title && s.detail));
  const banTargets = s1.filter((s) => s.type === "ban-target");
  assert.ok(banTargets.length >= 1, "expected a ban-target strategy for a >=30% comfort pick");
  const s4 = A.counterStrategies(report, { gameNumber: 4, bannedIds: [], pickedIds: [] });
  assert.ok(s4.some((s) => s.type === "fearless-pool"), "expected a Fearless pool strategy by game 4");
});
test("banning the comfort pick removes the ban-target advice", () => {
  const topId = report.topPicks[0].championId;
  const s = A.counterStrategies(report, { gameNumber: 1, bannedIds: [topId], pickedIds: [] });
  assert.ok(!s.some((x) => x.type === "ban-target" && x.title.includes(topId)));
});

console.log("Data providers");
test("GRID export loader validates shape and rejects garbage", () => {
  D.ScoutingProvider.loadGridExport(dataset); // internal schema passes through
  assert.strictEqual(D.ScoutingProvider.dataset.subjectTeam, "NOVA");
  assert.throws(() => D.ScoutingProvider.loadGridExport({ nope: true }), /Unrecognized export shape/);
  assert.throws(() => D.ScoutingProvider.loadGridExport({ subjectTeam: "X", games: [{ blue: {}, red: {} }] }), /missing picks\/bans/);
});
test("sample dataset only uses real champion ids", () => {
  dataset.games.forEach((g) => {
    ["blue", "red"].forEach((side) => {
      g[side].picks.forEach((p) => assert.ok(byId[p.championId], "unknown pick " + p.championId));
      g[side].bans.forEach((b) => assert.ok(byId[b], "unknown ban " + b));
    });
  });
});

console.log("GRID converter (constructed format sample)");
const gridSample = JSON.parse(fs.readFileSync(path.join(root, "app/data/grid-export-sample.json"), "utf8"));
test("GRID sample is labelled a constructed format sample, not real data", () => {
  assert.match(gridSample._notice, /FORMAT SAMPLE/);
  assert.match(gridSample._notice, /NOT real match data/);
});
test("converter maps a GRID series export into the internal schema", () => {
  const converted = D.convertGridExport(gridSample, byId);
  assert.strictEqual(converted.subjectTeam, "NOVA");
  assert.strictEqual(converted.games.length, 3);
  const g1 = converted.games[0];
  assert.strictEqual(g1.fearless, true); // from the series format flag
  assert.strictEqual(g1.winner, "blue"); // from won: true
  assert.deepStrictEqual(g1.blue.picks.map((p) => p.championId), ["KSante", "Sejuani", "Orianna", "Kaisa", "Leona"]);
  assert.strictEqual(g1.date, "2026-11-27"); // from startedAt
});
test("converter resolves GRID display names and role aliases to Data Dragon ids", () => {
  const converted = D.convertGridExport(gridSample, byId);
  const g1red = converted.games[0].red;
  assert.strictEqual(g1red.picks[1].championId, "MonkeyKing"); // GRID says "Wukong"
  assert.strictEqual(g1red.picks[3].role, "ADC"); // GRID says "bot"
  assert.strictEqual(converted.games[1].blue.picks[4].championId, "Renata"); // "Renata Glasc"
  assert.strictEqual(converted.games[1].blue.picks[1].championId, "XinZhao"); // "Xin Zhao"
  converted.games.forEach((g) => {
    g.blue.bans.concat(g.red.bans).forEach((b) => assert.ok(byId[b], "unresolved ban " + b));
    ["blue", "red"].forEach((side) => g[side].picks.forEach((p) => assert.ok(byId[p.championId], "unresolved pick " + p.championId)));
  });
});
test("converter derives macro fields with subject-perspective gold", () => {
  const converted = D.convertGridExport(gridSample, byId);
  assert.strictEqual(converted.games[0].macro.firstDragon, "blue"); // given as team name "NOVA"
  assert.strictEqual(converted.games[0].macro.firstHerald, "red");
  assert.strictEqual(converted.games[0].macro.goldDiffAt15Subject, 700); // blue game: 24800 - 24100
  assert.strictEqual(converted.games[1].macro.goldDiffAt15Subject, -1200); // red game: 23900 - 25100
  assert.strictEqual(converted.games[0].macro.durationMin, 35.6); // 2134 seconds
});
test("converted GRID sample feeds the full scouting pipeline", () => {
  const converted = D.convertGridExport(gridSample, byId);
  const r = A.tendencyReport(converted);
  assert.strictEqual(r.gamesAnalyzed, 3);
  assert.strictEqual(r.winRate, 66.7);
});
test("converter refuses exports that hide the scouted team or use unknown champions", () => {
  const noSubject = JSON.parse(JSON.stringify(gridSample));
  delete noSubject.subjectTeam;
  assert.throws(() => D.convertGridExport(noSubject, byId), /does not name the scouted team/);
  const badChamp = JSON.parse(JSON.stringify(gridSample));
  badChamp.games[0].teams[0].players[0].champion = { name: "Not A Champion" };
  assert.throws(() => D.convertGridExport(badChamp, byId), /Not A Champion/);
});
test("loadGridExport converts GRID-shaped files end-to-end", () => {
  D.ScoutingProvider.loadGridExport(JSON.parse(JSON.stringify(gridSample)));
  assert.match(D.ScoutingProvider.source, /converted/);
  assert.strictEqual(D.ScoutingProvider.dataset.games.length, 3);
  D.ScoutingProvider.loadSample(); // restore the sample dataset
});
test("converter accepts a draft-action stream when team pick/ban lists are absent", () => {
  const roles = ["Top", "Jungle", "Mid", "ADC", "Support"];
  const mkPicks = (names, side) => names.map((n, i) => ({ type: "pick", side: side, champion: n, role: roles[i] }));
  const mkBans = (names, side) => names.map((n) => ({ type: "ban", side: side, champion: n }));
  const g = {
    sequenceNumber: 1, fearless: true,
    teams: [{ name: "NOVA", side: "blue", won: true }, { name: "AURORA", side: "red", won: false }],
    draftActions: [].concat(
      mkBans(["Rumble", "Zeri", "Leblanc", "Varus", "Azir"], "blue"),
      mkBans(["Milio", "Skarner", "Anivia", "Camille", "Gwen"], "red"),
      mkPicks(["KSante", "Sejuani", "Orianna", "Kaisa", "Leona"], "blue"),
      mkPicks(["Gnar", "Vi", "Taliyah", "Kalista", "Rell"], "red"))
  };
  const converted = D.convertGridExport({ subjectTeam: "NOVA", series: { id: "S-X" }, games: [g] }, byId);
  assert.strictEqual(converted.games[0].blue.picks.length, 5);
  assert.strictEqual(converted.games[0].red.bans.length, 5);
  assert.strictEqual(converted.games[0].winner, "blue");
  assert.strictEqual(converted.games[0].fearless, true);
});

console.log("Win-rate quantification");
test("tendency report quantifies comfort-pick impact with with/without splits", () => {
  const impact = report.championImpact;
  assert.ok(Array.isArray(impact) && impact.length >= 3);
  const sej = impact.find((x) => x.championId === "Sejuani");
  assert.ok(sej, "Sejuani impact present");
  assert.strictEqual(sej.pickedGames, 4);
  assert.strictEqual(sej.winRateWith, 75);
  assert.strictEqual(sej.winRateWithout, 37.5);
  assert.strictEqual(sej.delta, 37.5);
  impact.forEach((x) => assert.ok(Math.abs(x.winRateWith - x.winRateWithout - x.delta) < 0.11));
});
test("tendency report splits Fearless results by game number", () => {
  const fs = report.fearlessSplits;
  assert.strictEqual(fs.game1.games, 2);
  assert.strictEqual(fs.game2plus.games, 5);
  assert.strictEqual(fs.game3plus.games, 3);
  assert.ok(fs.game1.winRate > fs.game2plus.winRate);
});
test("ban-target advice quotes the win-rate swing in causal form", () => {
  const s = A.counterStrategies(report, { gameNumber: 1, bannedIds: [], pickedIds: [] });
  const sej = s.find((x) => x.type === "ban-target" && x.title.includes("Sejuani"));
  assert.ok(sej, "expected a quantified Sejuani ban-target");
  assert.match(sej.title, /win rate drops 37.5 points/);
  assert.match(sej.detail, /Ban Sejuani → their win rate falls by 37.5 points/);
  assert.match(sej.evidence, /win-rate swing/);
});
test("Fearless fade strategy fires from Game 2 when the split is steep", () => {
  const s2 = A.counterStrategies(report, { gameNumber: 2, bannedIds: [], pickedIds: [] });
  assert.ok(s2.some((x) => x.type === "fearless-fade"), "expected a fearless-fade strategy in game 2");
  const s1 = A.counterStrategies(report, { gameNumber: 1, bannedIds: [], pickedIds: [] });
  assert.ok(!s1.some((x) => x.type === "fearless-fade"), "fade advice should wait until Game 2");
});
test("a Fearless-locked comfort pick is never offered as a ban target", () => {
  const topId = report.topPicks[0].championId;
  const s = A.counterStrategies(report, { gameNumber: 2, bannedIds: [], pickedIds: [], lockedIds: [topId] });
  assert.ok(!s.some((x) => x.title.includes(topId)), "locked champion should not appear in strategy titles");
});
test("a losing comfort pick produces a don't-ban warning instead of a ban target", () => {
  const fake = {
    subject: "TEST", gamesAnalyzed: 10,
    topPicks: [{ championId: "Teemo", count: 5, pct: 50 }],
    championImpact: [{ championId: "Teemo", pickedGames: 5, pickedWins: 1, winRateWith: 20, notPickedGames: 5, notPickedWins: 4, winRateWithout: 80, delta: -60, oppPickedGames: 0, winRateWhenOppPicked: null }],
    fearlessPoolByRole: {}, fearlessSplits: null,
    macro: { firstDragonRate: 50, firstHeraldRate: 50, avgGoldDiffAt15: 0 }
  };
  const s = A.counterStrategies(fake, { gameNumber: 1, bannedIds: [], pickedIds: [] });
  assert.ok(s.some((x) => x.type === "trap-pick"), "expected a trap-pick warning");
  assert.ok(!s.some((x) => x.type === "ban-target"), "should not recommend banning a losing comfort pick");
});

console.log("Champion priors (empirical Bayes)");
test("champion priors shrink small samples toward 50%", () => {
  const tiny = { subjectTeam: "X", games: [
    { blue: { team: "X", picks: [{ championId: "Sejuani", role: "Jungle" }], bans: [] },
      red: { team: "Y", picks: [{ championId: "Vi", role: "Jungle" }], bans: [] }, winner: "blue" }
  ]};
  const pr = A.championPriors(tiny);
  assert.strictEqual(pr.Sejuani.games, 1);
  assert.ok(Math.abs(pr.Sejuani.prior - 0.6) < 1e-9, "a 1-0 champion should shrink to 60%, got " + pr.Sejuani.prior);
  assert.ok(Math.abs(pr.Vi.prior - 0.4) < 1e-9);
  assert.strictEqual(pr.Sejuani.winRate, 100); // the raw rate stays visible alongside the prior
});
test("priors from the sample dataset stay bounded away from certainty", () => {
  const pr = A.championPriors(dataset);
  assert.ok(Object.keys(pr).length > 20);
  Object.keys(pr).forEach((id) => assert.ok(pr[id].prior > 0.25 && pr[id].prior < 0.75, id + " prior out of bounds: " + pr[id].prior));
});
test("win probability blends dataset priors toward the proven champions", () => {
  const blueComp = [{ championId: "Sejuani", role: "Jungle" }];
  const redComp = [{ championId: "Vi", role: "Jungle" }];
  const noPrior = A.winProbability(blueComp, redComp, byId, { blue: 0, red: 0 });
  const withPrior = A.winProbability(blueComp, redComp, byId, { blue: 0, red: 0 },
    { Sejuani: { games: 10, wins: 8, winRate: 80, prior: 0.75 }, Vi: { games: 10, wins: 2, winRate: 20, prior: 0.25 } });
  assert.ok(withPrior.blue > noPrior.blue + 3, "prior should move the read: " + noPrior.blue + " -> " + withPrior.blue);
  assert.ok(withPrior.priorInfo && withPrior.priorInfo.datasetGames === 20);
  assert.ok(withPrior.drivers.some((d) => /empirical Bayes/.test(d.label)));
  const noPriorCall = A.winProbability(blueComp, redComp, byId, { blue: 0, red: 0 });
  assert.strictEqual(noPriorCall.priorInfo, null); // priors stay optional: old call sites unchanged
});

console.log("Series export / import");
test("series export -> import round-trips a two-game Fearless series", () => {
  const s = E.createSeries(5);
  allIds.slice(0, 20).forEach((id) => E.applyAction(s.games[0], id));
  const g2 = E.nextGame(s);
  allIds.slice(30, 42).forEach((id) => E.applyAction(g2, id)); // 12 steps into game 2
  const payload = E.serializeSeries(s, { blue: "Cloud9", red: "NOVA" }, {});
  const restored = E.deserializeSeries(JSON.parse(JSON.stringify(payload)), byId);
  assert.strictEqual(restored.series.games.length, 2);
  assert.deepStrictEqual(restored.series.games[0].actions, s.games[0].actions);
  assert.deepStrictEqual(restored.series.games[1].actions, s.games[1].actions);
  assert.deepStrictEqual(restored.series.games[1].fearlessLocked, s.games[1].fearlessLocked);
  assert.strictEqual(restored.series.games[1].stepIndex, 12);
  assert.strictEqual(restored.series.currentGame, 1);
  assert.strictEqual(restored.teamNames.red, "NOVA");
});
test("series import rejects tampered or malformed files", () => {
  const s = E.createSeries(3);
  allIds.slice(0, 20).forEach((id) => E.applyAction(s.games[0], id));
  const payload = E.serializeSeries(s, { blue: "A", red: "B" }, {});
  const dup = JSON.parse(JSON.stringify(payload));
  dup.games[0].actions[7].championId = dup.games[0].actions[6].championId; // repeat a pick
  assert.throws(() => E.deserializeSeries(dup, byId), /already/);
  const wrongTeam = JSON.parse(JSON.stringify(payload));
  wrongTeam.games[0].actions[0].team = "red"; // the first step must be a blue ban
  assert.throws(() => E.deserializeSeries(wrongTeam, byId), /expected a blue ban/);
  const unknown = JSON.parse(JSON.stringify(payload));
  unknown.games[0].actions[0].championId = "NotAChamp";
  assert.throws(() => E.deserializeSeries(unknown, byId), /unknown champion/);
  assert.throws(() => E.deserializeSeries({ hello: 1 }, byId), /no games array/);
  assert.throws(() => E.deserializeSeries(null, byId), /must be a JSON object/);
});
test("series import rejects a Fearless-locked champion appearing in game 2", () => {
  const s = E.createSeries(5);
  allIds.slice(0, 20).forEach((id) => E.applyAction(s.games[0], id));
  E.nextGame(s);
  const payload = E.serializeSeries(s, { blue: "A", red: "B" }, {});
  const lockedPick = s.games[0].actions.find((a) => a.type === "pick").championId;
  payload.games[1].actions = [{ type: "ban", team: "blue", championId: lockedPick }];
  assert.throws(() => E.deserializeSeries(JSON.parse(JSON.stringify(payload)), byId), /Fearless/);
});

console.log("\nAll " + passed + " tests passed.");
