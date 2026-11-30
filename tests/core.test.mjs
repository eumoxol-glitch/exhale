// Unit tests for the data layer and step-down rules (the <script id="exhale-core"> block in index.html).
// Run: npm test   (or: TZ=Europe/Berlin node --test tests/)
process.env.TZ = 'Europe/Berlin';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { loadCore } from './load-core.mjs';

const C = loadCore();
const fixture = n => readFileSync(new URL('fixtures/' + n, import.meta.url), 'utf8');
const D = (y, m, d, h = 12) => new Date(y, m - 1, d, h).getTime();
const json = o => JSON.stringify(o);
// values from the VM have other prototypes: compare plain copies
const deq = (a, b, m) => assert.deepEqual(a === undefined ? a : JSON.parse(JSON.stringify(a)), b, m);
const QUIT = D(2026, 11, 28, 0);

// A fresh state on the owner defaults, with the clock at `now`.
function state(now = D(2026, 11, 28)) { return C.fresh(now); }
// Check-ins for the 7 days before `now` (about each day), with per-day overrides.
function checkins(st, now, o = {}, days = 7) {
  for (let i = days; i >= 1; i--) {
    const day = C.dk(C.addDays(now, -i));
    C.logCheckin(st, C.addDays(now, -i + 1) - 3600e3 * 4, Object.assign({ day, urge: 1, stress: false, close: false, cigs: 0 }, typeof o === 'function' ? o(i) : o));
  }
}
// Sessions: `puffs` per day on one pod, for days [from, to).
function sessions(st, pod, from, to, puffs) {
  for (let t = C.dayStart(from); t < C.dayStart(to); t = C.addDays(t, 1)) {
    const p = typeof puffs === 'function' ? puffs(t) : puffs;
    C.add(st, 's', { id: 's' + pod + t, t: t + 10 * 3600e3, e: t + 10 * 3600e3 + 6e5, p, d: 0, prod: '', pod, mg: 20, tag: '', trigger: '' });
  }
}
function refills(st, pod, from, to, mlPerDay, liquid = 'liq-citrus') {
  for (let t = C.dayStart(from); t < C.dayStart(to); t = C.addDays(t, 1))
    C.add(st, 'r', { id: 'r' + pod + t, t: t + 9 * 3600e3, ml: mlPerDay, mg: 20, pod, liquid });
}

test('fresh state: schema 2, settle first, first step due 20 Feb 2027', () => {
  const st = state();
  assert.equal(st.core.v, 2);
  assert.equal(C.current(st).step.id, 'settle');
  assert.equal(C.current(st).step.minDays, 84);
  assert.equal(C.dk(C.dueAt(st)), '2027-02-20');
  deq(C.defaultSteps().map(s => s.mg), [20, 10, 6, 3, 0, 0]);
  deq(C.defaultSteps()[1].options, [10, 12]);
  assert.equal(C.defaultSteps()[3].skippable, true);
  assert.equal(C.items(st, 'p').length, 2, 'both pods have a fitted event');
});

test('migration is idempotent on fresh, main and android v1 data', () => {
  const now = D(2026, 11, 29);
  for (const raw of [json(state()), fixture('main-backup.json'), fixture('android-v1-backup.json')]) {
    const once = C.migrate(JSON.parse(raw), now);
    const twice = C.migrate(JSON.parse(json(once)), now + 5 * 864e5);
    assert.equal(json(twice), json(once));
    assert.equal(json(C.migrate(once, now)), json(once));
  }
});

test('migrate main web app backup (v1)', () => {
  const raw = JSON.parse(fixture('main-backup.json'));
  const before = json(raw);
  const st = C.migrate(raw, D(2026, 11, 29));
  assert.equal(json(raw), before, 'input not mutated');
  assert.equal(st.core.v, 2);
  assert.ok(!('theme' in st.core.set), 'no look setting any more');
  assert.equal(st.core.set.motion, 'auto', 'motion setting defaults to the phone');
  assert.equal(st.core.set.poison, 'bonn', 'poison centre defaults to Bonn');
  assert.equal(st.core.set.quit, raw.core.set.quit);
  assert.ok(st.core.legacy.plan.phases.length === 5, 'old plan kept for reference');
  assert.equal(st.core.plan.history.length, 1);
  assert.equal(C.current(st).step.id, 'settle');
  assert.equal(C.current(st).entry.postpones.length, 0, 'old postpone counts dropped');
  const [s] = C.items(st, 's');
  assert.equal(s.tag, 'Boredom', 'old tag kept verbatim');
  assert.equal(s.trigger, 'Phone/bored');
  assert.ok(s.pod, 'session got the pod of its liquid');
  assert.equal(C.prod(st, s.pod).kind, 'pod');
  assert.equal(s.mg, 20);
  const [x] = C.items(st, 'x');
  assert.equal(x.trigger, 'With smokers');
  assert.equal(x.hadVape, 'empty');
  assert.equal(x.note, 'test note');
  const [c] = C.items(st, 'c');
  assert.equal(c.outcome, 'passed');
  for (const p of C.pods(st)) { assert.ok(C.podFitted(st, p.id) > 0); assert.equal(p.fitted, undefined); assert.ok(p.ohm === 0.6 || p.ohm === 0.8); }
  for (const l of C.liquids(st)) assert.ok(C.prod(st, l.podId), 'liquid linked to its pod');
  // the pod refitted in the old app has two events: quit date and the refit
  assert.equal(C.items(st, 'p').length, 2);
});

test('an old saved theme (Dark, Candy or Aero) is dropped harmlessly, also on a v2 store', () => {
  const st = C.migrate(JSON.parse(fixture('android-v1-backup.json')), D(2026, 11, 29));
  assert.ok(!('theme' in st.core.set));
  for (const t of ['main', 'candy', 'aero', 42]) {
    const v2 = JSON.parse(json(st)); v2.core.set.theme = t;
    const m = C.migrate(v2, D(2026, 11, 29));
    assert.ok(!('theme' in m.core.set), String(t));
    assert.equal(json(C.migrate(m, D(2026, 11, 29))), json(m), 'idempotent');
  }
});

test('migrate maps an old mid-plan phase onto the new steps', () => {
  const now = D(2027, 2, 1); // second old phase (12 mg) runs 12 Jan to 23 Feb
  const start = D(2026, 12, 1, 0);
  const old = { app: 'exhale', v: 1, core: { set: { quit: start }, plan: { start, phases: [
    { id: 'a', name: 'Settle in', mg: 20, weeks: 6, target: 16, adj: 0, post: 0 },
    { id: 'b', name: 'First', mg: 12, weeks: 6, target: 12, adj: 0, post: 2 },
    { id: 'c', name: 'Low', mg: 5, weeks: 6, target: 9, adj: 0, post: 0 },
    { id: 'd', name: 'Vape-free', mg: 0, weeks: 0, target: 0, adj: 0, post: 0 }] }, prods: [] }, months: {} };
  const st = C.migrate(old, now);
  const cur = C.current(st);
  assert.equal(cur.step.id, 'step1');
  assert.equal(cur.entry.mg, 12);
  assert.equal(cur.entry.start, start + 42 * 864e5);
  // in the old 5 mg phase: nearest new strength is 6 mg
  assert.equal(C.current(C.migrate(old, D(2027, 3, 1))).step.id, 'step2');
  // past the whole old plan: open-ended last phase maps to "stop"
  assert.equal(C.current(C.migrate(old, D(2028, 1, 1))).step.id, 'stop');
});

test('migrate refuses newer schema and junk, fills gaps in partial data', () => {
  assert.throws(() => C.migrate({ core: { v: 3, set: {} }, months: {} }, 0), /newer/);
  assert.throws(() => C.migrate({ foo: 1 }, 0), /no-core/);
  assert.throws(() => C.migrate([], 0), /not-object/);
  const st = C.migrate({ core: { set: { quit: 'x', cpd: -4 } }, months: { 'junk': 1, '2026-12': { s: [{ t: 'bad' }, { t: 5, p: '3' }, null] } } }, 1000);
  assert.equal(st.core.set.quit, 1000);
  assert.equal(st.core.set.cpd, 1);
  assert.equal(st.months.junk, undefined);
  assert.equal(st.months['2026-12'].s.length, 1);
  assert.equal(st.months['2026-12'].s[0].p, 3);
  assert.ok(st.months['2026-12'].s[0].id);
});

test('checkBackup: bad pastes are rejected with a message and change nothing', () => {
  for (const t of ['', 'hello', '{"app":"exhale"', '{"app":"other","core":{"set":{}}}', '[1,2]', '{"app":"exhale","core":{"v":9,"set":{}}}', 'null']) {
    const r = C.checkBackup(t, 0);
    assert.equal(r.ok, false, t);
    assert.ok(r.message && !/—/.test(r.message), 'has a message without em dash');
  }
  assert.match(C.checkBackup('{"app":"exhale","core":{"v":9,"set":{}}}', 0).message, /newer/);
});

test('checkBackup: accepts current, main and mail-wrapped backups', () => {
  const now = D(2026, 12, 2);
  const cur = json(C.backup(state(), now));
  assert.equal(C.checkBackup(cur, now).ok, true);
  const m = C.checkBackup(fixture('main-backup.json'), now);
  assert.equal(m.ok, true);
  assert.equal(m.info.from, 1);
  assert.equal(m.info.counts.s, 1);
  const wrapped = 'Exhale backup\n\n' + fixture('main-backup.json') + '\n\nSent from my phone';
  assert.equal(C.checkBackup(wrapped, now).ok, true);
  assert.equal(C.checkBackup('﻿' + cur, now).ok, true);
});

test('backup round trip is lossless', () => {
  const now = D(2026, 12, 5);
  const st = state(now);
  C.logSlip(st, now, { trigger: 'Alcohol', hadVape: 'no', next: 'leave early' });
  C.logCheckin(st, now, { urge: 2, stress: true, close: false, alcohol: true, conf: 8 });
  C.logRefill(st, now, { pod: 'pod-06' });
  C.addPlan(st, now, { trigger: 'Coffee', text: 'If coffee, then walk first' });
  const back = C.checkBackup(json(C.backup(st, now)), now);
  assert.equal(json(back.data), json(st));
});

test('mix helper and strength', () => {
  assert.equal(C.mixMg({ a: 6, b: 0, ra: 1, rb: 1 }), 3);
  assert.equal(C.mixMg({ a: 20, b: 0, ra: 1, rb: 3 }), 5);
  assert.equal(C.mixMg({ a: 6, b: 0, ra: 0, rb: 0 }), null);
  assert.equal(C.liquidMg({ mg: 20, mix: { a: 12, b: 6, ra: 1, rb: 1 } }), 9);
  assert.equal(C.liquidMg({ mg: 20, mix: null }), 20);
  assert.equal(C.inBetweenMg(20, 10), 12);
  assert.equal(C.inBetweenMg(10, 6), 8);
  deq(C.STRENGTH_PRESETS, [20, 12, 10, 6, 3, 0]);
});

test('check-in: one per day, editable; confidence keeps its time', () => {
  const now = D(2026, 12, 6);
  const st = state(now);
  C.logCheckin(st, now, { urge: 2 });
  C.logCheckin(st, now + 6e5, { urge: 4, conf: 7 });
  const ks = C.items(st, 'k');
  assert.equal(ks.length, 1);
  assert.equal(ks[0].day, '2026-12-05');
  assert.equal(ks[0].urge, 4);
  deq(C.latestConfidence(st), { value: 7, t: now + 6e5 });
  assert.equal(C.URGE_LABELS[3], 'strong');
});

test('smoke-free days: a slip costs one day; away days pause until answered', () => {
  const st = state();
  assert.equal(C.smokeFreeDays(st, D(2026, 11, 28)).days, 1);
  assert.equal(C.smokeFreeDays(st, D(2026, 12, 7)).days, 10);
  C.logSlip(st, D(2026, 12, 3), {});
  assert.equal(C.smokeFreeDays(st, D(2026, 12, 7)).days, 9);
  // last open 7 Dec, next open 12 Dec: 8 to 11 Dec unconfirmed
  st.core.set.lastOpen = D(2026, 12, 7);
  const a = C.markAway(st, D(2026, 12, 12));
  deq([a.from, a.to], ['2026-12-08', '2026-12-11']);
  deq(C.smokeFreeDays(st, D(2026, 12, 12)), { days: 10, paused: 4, total: 15 });
  C.confirmAway(st, D(2026, 12, 12), { '2026-12-09': 2 });
  assert.equal(st.core.away.length, 0);
  assert.equal(C.smokeFreeDays(st, D(2026, 12, 12)).days, 13);
  assert.ok(C.items(st, 'x').filter(x => x.unknownTime).length === 2);
  // a 2-day gap is not "away"
  st.core.set.lastOpen = D(2026, 12, 12);
  assert.equal(C.markAway(st, D(2026, 12, 15)), null);
});

test('smoke-free summary for the headline', () => {
  const st = state();
  C.logSlip(st, D(2026, 12, 3, 21), {});
  st.core.away.push({ from: '2026-12-05', to: '2026-12-06', t: 0 });
  const f = C.smokeFreeSummary(st, D(2026, 12, 10));
  deq([f.days, f.paused, f.total, f.sinceQuit, f.lastCigaretteDaysAgo], [10, 2, 13, 12, 7]);
  deq(f.away, ['2026-12-05', '2026-12-06']);
  assert.equal(C.smokeFreeSummary(state(), D(2026, 12, 10)).lastCigaretteDaysAgo, null);
});

test('milestones: the 8 NHS lines, verbatim, no 15-year item, no prefixes; pulse item only off nicotine', () => {
  // on nicotine (Settle, 20 mg): the 20-minute pulse item is left out, the other 7 show
  const onNic = C.milestones(state(), QUIT + 9 * 864e5);
  deq(onNic.map(m => m.label), ['After 8 hours', 'After 48 hours', 'After 72 hours', 'After 2 to 12 weeks', 'After 3 to 9 months', 'After 1 year', 'After 10 years']);
  // at a 0 mg step all 8 show
  const zero = state();
  Object.assign(zero.core.plan.history[0], { step: 'step3', mg: 3 });
  C.applyStepDown(zero, QUIT + 864e5);
  assert.equal(C.current(zero).entry.mg, 0);
  const ms = C.milestones(zero, QUIT + 9 * 864e5);
  deq(ms.map(m => m.label), ['After 20 minutes', 'After 8 hours', 'After 48 hours', 'After 72 hours', 'After 2 to 12 weeks', 'After 3 to 9 months', 'After 1 year', 'After 10 years']);
  assert.equal(ms[0].line, 'Check your pulse rate, it will already be starting to return to normal.');
  assert.equal(ms[1].line, 'Your oxygen levels are recovering, and the harmful carbon monoxide level in your blood will have reduced by half.');
  assert.equal(ms[2].line, 'Your carbon monoxide levels have dropped to that of a non-smoker. Your lungs are clearing out mucus and your senses of taste and smell are improving.');
  assert.equal(ms[3].line, "If you notice that breathing feels easier, it's because your bronchial tubes have started to relax. Also your energy will be increasing.");
  assert.equal(ms[4].line, 'Blood will be pumping through to your heart and muscles much better because your circulation will have improved.');
  assert.equal(ms[5].line, 'Any coughs, wheezing or breathing problems will be improving as your lung function increases by up to 10%.');
  assert.equal(ms[6].line, "Your risk of heart attack will have halved compared with a smoker's.");
  assert.equal(ms[7].line, "Your risk of death from lung cancer will have halved compared with a smoker's.");
  assert.ok(ms.every(m => !/great news|!|15 years/i.test(m.label + m.line)));
  deq(ms.map(m => m.done), [true, true, true, true, false, false, false, false]);
  assert.equal(C.dk(ms[5].at), '2027-02-28');
  assert.equal(C.dk(ms[7].at), '2036-11-28');
  // vape stopped: shown; back on a nicotine step: hidden again
  C.applyStepDown(zero, QUIT + 2 * 864e5);
  assert.equal(C.current(zero).step.id, 'stop');
  assert.equal(C.milestones(zero, QUIT).length, 8);
  C.applyStepBack(zero, QUIT + 3 * 864e5);
  C.applyStepBack(zero, QUIT + 3 * 864e5);
  assert.equal(C.current(zero).entry.mg, 3);
  assert.equal(C.milestones(zero, QUIT).length, 7);
});

test('savings are net of kit and liquid spend', () => {
  const st = state();
  C.add(st, 'b', { id: 'b1', t: D(2026, 11, 29), pid: 'liq-citrus', name: 'Citrus', price: 5, qty: 1 });
  C.logSlip(st, D(2026, 11, 30), {});
  const s = C.savings(st, QUIT + 10 * 864e5);
  assert.equal(s.notSmoked, 199);
  assert.equal(s.notSpent, 99.5);
  assert.equal(s.net, 94.5);
});

test('holidays and low stock before Sundays and holidays', () => {
  deq(C.germanHolidays(2027).map(h => h.day), ['2027-01-01', '2027-03-26', '2027-03-29', '2027-05-01', '2027-05-06', '2027-05-17', '2027-10-03', '2027-12-25', '2027-12-26']);
  assert.equal(C.dk(C.easter(2026)), '2026-04-05');
  assert.equal(C.closedReason(D(2026, 12, 6)), 'Sunday');
  assert.equal(C.closedReason(D(2026, 12, 25)), '1. Weihnachtstag');
  assert.equal(C.closedReason(D(2026, 12, 23)), null);
  const st = state();
  const fri = D(2026, 12, 4);
  deq(C.lowStock(st, fri), [], 'no stock count, no warning');
  C.setStock(st, D(2026, 11, 20), 'liq-citrus', 0, 5);
  refills(st, 'pod-06', D(2026, 11, 21), fri, 1); // 1 ml a day
  // 5 ml counted, 13 ml used since: 0 left
  assert.equal(C.lowStock(st, fri)[0].reason, 'empty');
  C.setStock(st, D(2026, 12, 3, 23), 'liq-citrus', 0, 2.5);
  const l = C.lowStock(st, fri)[0];
  assert.equal(l.closedFrom, '2026-12-06');
  assert.equal(l.reopen, '2026-12-07');
  assert.equal(l.reason, 'beforeClosed', '2.5 ml, about 1 ml a day, 3 days to Monday');
  // buying a bottle fixes it
  C.add(st, 'b', { id: 'b2', t: D(2026, 12, 4, 9), pid: 'liq-citrus', name: 'Citrus', price: 5, qty: 1 });
  assert.equal(C.lowStock(st, fri)[0].low, false);
  // Christmas: 25 and 26 Dec 2026 (Fri, Sat) then Sunday 27: reopen Monday 28
  const x = C.lowStock(st, D(2026, 12, 23))[0];
  assert.equal(x.closedFrom, '2026-12-25');
  assert.equal(x.reopen, '2026-12-28');
});

test('per-pod stats never pool pods; refills give nicotine per week', () => {
  const now = D(2026, 12, 10);
  const st = state(now);
  sessions(st, 'pod-06', D(2026, 12, 4), D(2026, 12, 11), 60);
  sessions(st, 'pod-08', D(2026, 12, 4), D(2026, 12, 11), 20);
  sessions(st, '', D(2026, 12, 4), D(2026, 12, 11), 99);
  refills(st, 'pod-06', D(2026, 12, 4), D(2026, 12, 11), 2);
  const ps = C.podStats(st, now, 7);
  assert.equal(ps['pod-06'].puffsPerDay, 60);
  assert.equal(ps['pod-08'].puffsPerDay, 20);
  assert.equal(Object.keys(ps).length, 2);
  const n = C.nicotineWeek(st, now);
  assert.equal(n.week.ml, 14);
  assert.equal(n.week.mg, 280);
  assert.equal(n.prev.ml, 0);
});

test('if-then plans: at most 3', () => {
  const st = state();
  for (let i = 0; i < 5; i++) C.addPlan(st, i, { trigger: 'Coffee', text: 'Plan ' + i });
  assert.equal(st.core.plans.length, 3);
  assert.equal(C.plansFor(st, 'Coffee').length, 3);
  assert.equal(C.addPlan(st, 9, { trigger: 'Stress', text: 'x' }), null);
});

/* ---------- step-down rules ---------- */
const DAY84 = D(2027, 2, 20, 9);

test('canStepDown: ready at day 84 with good check-ins', () => {
  const st = state();
  checkins(st, DAY84, i => (i === 2 ? { conf: 8 } : {}));
  const r = C.canStepDown(st, DAY84);
  assert.equal(r.ok, true, json(r.failing));
  assert.equal(r.due, true);
  assert.equal(r.next.id, 'step1');
  deq(r.rules.map(x => x.id), ['smokeFree', 'minDays', 'noCigs', 'checkins', 'urge', 'confidence', 'stress']);
});

test('canStepDown: each rule fails with its reason', () => {
  const cases = [
    ['smokeFree', st => C.logSlip(st, D(2026, 12, 20), {}), 'red'],
    ['noCigs', st => C.logSlip(st, D(2027, 2, 12), {}), 'red'],
    ['checkins', st => { for (const k of C.items(st, 'k').slice(0, 3)) C.remove(st, 'k', k.id); }, 'amber'],
    ['urge', st => checkins(st, DAY84, i => (i <= 2 ? { urge: 3 } : {})), 'red'],
    ['confidence', st => checkins(st, DAY84, i => (i === 2 ? { conf: 6 } : {})), 'red'],
    ['stress', st => checkins(st, DAY84, i => (i <= 3 ? { stress: true } : {})), 'red'],
  ];
  for (const [id, change, status] of cases) {
    const st = state();
    checkins(st, DAY84, i => (i === 2 ? { conf: 8 } : {}));
    change(st);
    const r = C.canStepDown(st, DAY84);
    assert.equal(r.ok, false, id);
    const f = r.failing.find(x => x.id === id);
    assert.ok(f, id + ' should fail: ' + json(r.failing));
    assert.equal(f.status, status, id);
    assert.ok(f.text && !/—/.test(f.text));
  }
});

test('canStepDown: confidence older than 7 days is amber; one strong-urge day is fine', () => {
  const st = state();
  C.logCheckin(st, D(2027, 2, 10), { day: '2027-02-09', conf: 9 });
  checkins(st, DAY84, i => (i === 1 ? { urge: 5 } : {}));
  const r = C.canStepDown(st, DAY84);
  deq(r.failing.map(f => f.id + ':' + f.status), ['confidence:amber']);
  assert.match(r.failing[0].text, /No confidence answer/);
});

test('confidence failure names the day', () => {
  const st = state();
  checkins(st, DAY84, i => (i === 6 ? { conf: 6 } : {}));
  const f = C.canStepDown(st, DAY84).failing.find(x => x.id === 'confidence');
  assert.match(f.text, /^Confidence was 6 on \w+day \(needs 7\)\.$/);
});

test('unanswered away days in the last 14 make the cigarette rule amber', () => {
  const st = state();
  checkins(st, DAY84, i => (i === 2 ? { conf: 8 } : {}));
  st.core.away.push({ from: '2027-02-10', to: '2027-02-12', t: 0 });
  const f = C.canStepDown(st, DAY84).failing;
  deq(f.map(x => x.id + ':' + x.status), ['noCigs:amber']);
});

test('auto postpone: due and not ready moves the step a week, once', () => {
  const st = state();
  checkins(st, DAY84, i => (i === 2 ? { conf: 5 } : {}));
  const p = C.autoPostpone(st, DAY84);
  assert.ok(p);
  deq(p.reasons, ['confidence']);
  assert.equal(C.dk(p.until), '2027-02-27');
  assert.equal(C.autoPostpone(st, DAY84 + 3600e3), null, 'not again within the week');
  assert.equal(C.dk(C.dueAt(st)), '2027-02-27');
  assert.equal(C.canStepDown(st, DAY84).due, false);
  // not due yet: nothing happens
  const st2 = state();
  assert.equal(C.autoPostpone(st2, D(2027, 1, 10)), null);
  // manual postpone adds a week to the due date
  const st3 = state();
  C.applyPostpone(st3, D(2027, 1, 10));
  assert.equal(C.dk(C.dueAt(st3)), '2027-02-27');
});

test('a cigarette in Settle pushes the first step to 84 days after it', () => {
  const st = state();
  C.logSlip(st, D(2027, 1, 5, 20), {});
  assert.equal(C.dk(C.dueAt(st)), '2027-03-30');
});

// Step down on 20 Feb 2027 using the 0.6 pod; 14 days before at 60 puffs/day and 2 ml/day.
function stepped(after) {
  const st = state();
  sessions(st, 'pod-06', D(2027, 2, 6), DAY84, 60);
  refills(st, 'pod-06', D(2027, 2, 6), DAY84, 2);
  checkins(st, DAY84, i => (i === 2 ? { conf: 8 } : {}));
  C.applyStepDown(st, DAY84, { mg: 10 });
  if (after) after(st);
  return st;
}

test('step down records history with pod and mg', () => {
  const st = stepped();
  const cur = C.current(st);
  assert.equal(cur.step.id, 'step1');
  assert.equal(cur.entry.mg, 10);
  assert.equal(cur.entry.pod, 'pod-06', 'most used pod in the last 14 days');
  assert.equal(cur.entry.by, 'down');
  assert.equal(st.core.plan.history[0].end, DAY84);
  assert.equal(C.dk(C.dueAt(st)), '2027-03-13');
});

test('compensation: pending before day 8, then 1.3x on puffs or ml', () => {
  const day = n => C.addDays(DAY84, n - 1);
  const pend = stepped(st => sessions(st, 'pod-06', DAY84, day(8), 90));
  assert.equal(C.compensation(pend, day(7)).pending, true);
  // within range: 70 puffs, 2 ml
  const ok = stepped(st => { sessions(st, 'pod-06', DAY84, day(8), 70); refills(st, 'pod-06', DAY84, day(8), 2); });
  const c1 = C.compensation(ok, day(8));
  assert.equal(c1.known, true);
  assert.equal(c1.over, false);
  assert.equal(Math.round(c1.puffs.ratio * 100), 117);
  // puffs over: 85 a day is 1.42x
  const hi = stepped(st => { sessions(st, 'pod-06', DAY84, day(8), 85); refills(st, 'pod-06', DAY84, day(8), 2); });
  const c2 = C.compensation(hi, day(8));
  assert.equal(c2.over, true);
  assert.equal(c2.puffs.over, true);
  assert.equal(c2.ml.over, false);
  const rule = C.readiness(hi, day(8)).find(r => r.id === 'compensation');
  assert.equal(rule.status, 'red');
  assert.match(rule.text, /42% more/);
  // ml over alone also counts
  const ml = stepped(st => { sessions(st, 'pod-06', DAY84, day(8), 60); refills(st, 'pod-06', DAY84, day(8), 3); });
  assert.equal(C.compensation(ml, day(8)).over, true);
  assert.equal(C.compensation(ml, day(8)).puffs.over, false);
});

test('compensation: ml needs 2+ refills in each window, else puffs decide alone', () => {
  const day = n => C.addDays(DAY84, n - 1);
  // one big refill after the drop: ml looks high, but a single refill is not enough to tell
  const one = stepped(st => { sessions(st, 'pod-06', DAY84, day(8), 60); C.add(st, 'r', { id: 'big', t: day(3), ml: 40, mg: 10, pod: 'pod-06', liquid: 'liq-citrus' }); });
  const c = C.compensation(one, day(8));
  assert.equal(c.ml.known, false);
  assert.equal(c.ml.over, false);
  assert.equal(c.puffs.known, true);
  assert.equal(c.over, false);
  // two refills after the drop: ml counts again
  const two = stepped(st => { sessions(st, 'pod-06', DAY84, day(8), 60); for (const d of [3, 5]) C.add(st, 'r', { id: 'r' + d, t: day(d), ml: 20, mg: 10, pod: 'pod-06', liquid: 'liq-citrus' }); });
  assert.equal(C.compensation(two, day(8)).ml.over, true);
  // no refills before the drop: ml unknown
  const st = state();
  sessions(st, 'pod-06', D(2027, 2, 6), DAY84, 60);
  C.applyStepDown(st, DAY84, { mg: 10 });
  refills(st, 'pod-06', DAY84, day(8), 5);
  assert.equal(C.compensation(st, day(8)).ml.known, false);
});

test('compensation: other pod is ignored; first 2 days after a new pod are left out', () => {
  const day = n => C.addDays(DAY84, n - 1);
  const other = stepped(st => { sessions(st, 'pod-06', DAY84, day(8), 60); sessions(st, 'pod-08', DAY84, day(8), 200); });
  assert.equal(C.compensation(other, day(8)).over, false);
  // a coil change on day 3: days 3 and 4 run hot, but they are left out
  const coil = stepped(st => {
    sessions(st, 'pod-06', DAY84, day(8), t => (t >= C.dayStart(day(3)) && t < C.dayStart(day(5)) ? 300 : 62));
    C.logNewPod(st, day(3), 'pod-06');
  });
  const c = C.compensation(coil, day(8));
  assert.equal(c.puffs.nowDays, 5);
  assert.equal(c.over, false);
});

test('compensation still high at day 21 suggests an in-between strength or a step back', () => {
  const day = n => C.addDays(DAY84, n - 1);
  const st = stepped(st => sessions(st, 'pod-06', DAY84, day(22), 90));
  const c = C.compensation(st, day(21));
  assert.equal(c.persistent, true);
  deq(c.suggest, { inBetweenMg: 12, stepBack: true });
  assert.equal(C.canStepDown(st, day(22)).failing.some(f => f.id === 'compensation'), true);
});

test('no compensation check in Settle or after a step back', () => {
  assert.equal(C.compensation(state(), DAY84).applies, false);
  const st = stepped();
  C.applyStepBack(st, C.addDays(DAY84, 3));
  assert.equal(C.compensation(st, C.addDays(DAY84, 12)).applies, false);
});

test('step back: offered after a cigarette or 2+ near misses; resets the step clock only', () => {
  const st = stepped();
  const d5 = C.addDays(DAY84, 5);
  assert.equal(C.stepBackOffer(st, d5).offer, false);
  C.logSlip(st, C.addDays(DAY84, 4), {});
  deq(C.stepBackOffer(st, d5).reasons, ['cigarette']);
  const st2 = stepped(s => { C.logCheckin(s, C.addDays(DAY84, 2), { close: true }); C.logCheckin(s, C.addDays(DAY84, 3), { close: true }); });
  deq(C.stepBackOffer(st2, C.addDays(DAY84, 4)).reasons, ['closeCalls']);
  assert.equal(C.stepBackOffer(state(), DAY84).offer, false, 'never in Settle');
  // dismissed: not offered again for the same cigarette, offered again for a new one
  deq(C.dismissStepBack(st, d5).length, 1);
  assert.equal(C.stepBackOffer(st, d5).offer, false);
  C.logSlip(st, C.addDays(DAY84, 5) - 3600e3, {});
  assert.equal(C.stepBackOffer(st, d5).cigs, 1);
  C.dismissStepBack(st, d5);
  // near misses: dismissed pair not offered again, a third one brings it back
  C.dismissStepBack(st2, C.addDays(DAY84, 4));
  assert.equal(C.stepBackOffer(st2, C.addDays(DAY84, 4)).offer, false);
  C.logCheckin(st2, C.addDays(DAY84, 4), { close: true });
  deq(C.stepBackOffer(st2, C.addDays(DAY84, 5)).reasons, ['closeCalls']);
  const before = C.smokeFreeDays(st, d5).days;
  const e = C.applyStepBack(st, d5);
  assert.equal(e.step, 'settle');
  assert.equal(e.mg, 20);
  assert.equal(e.by, 'back');
  assert.equal(C.smokeFreeDays(st, d5).days, before, 'smoke-free days unaffected');
  assert.equal(C.applyStepBack(st, d5), null, 'nothing below Settle');
});

test('skippable step and the last step', () => {
  const st = state();
  st.core.plan.history[0].step = 'step2';
  const e = C.applyStepDown(st, DAY84, { skip: true });
  assert.equal(e.step, 'step4');
  assert.equal(e.mg, 0);
  C.applyStepDown(st, DAY84 + 1);
  assert.equal(C.current(st).step.id, 'stop');
  const r = C.canStepDown(st, DAY84 + 2);
  assert.equal(r.ok, false);
  assert.equal(r.failing[0].id, 'last');
  assert.equal(C.applyStepDown(st, DAY84 + 3), null);
});

test('poison centre setting: unknown ids fall back to the default, known ones are kept', () => {
  const raw = JSON.parse(fixture('main-backup.json'));
  raw.core.set.poison = 'atlantis';
  assert.equal(C.migrate(raw, D(2026, 11, 29)).core.set.poison, C.POISON_DEFAULT);
  raw.core.set.poison = 'mainz';
  assert.equal(C.migrate(raw, D(2026, 11, 29)).core.set.poison, 'mainz');
  for (const c of C.POISON_CENTRES) assert.match(c.tel, /^0\d{2,4} \d{5,6}$/, c.id);
});

test('triggers saved with chip whitespace (Aero 1.0.8 to 1.0.18) are trimmed, and recovered from the tags', () => {
  const st = state();
  const t = D(2026, 11, 28, 12), mk = '2026-11';
  const pad = '\n   \n   \n   \n   \n    \n    \n   ';
  st.months[mk] = { s: [{ id: 's1', t, e: t + 60000, p: 3, d: 0, trigger: pad + 'Coffee' }],
    x: [{ id: 'x1', t, tag: pad + 'Alcohol,' + pad + 'Stress', trigger: pad.slice(0, 40) }],
    n: [{ id: 'n1', t, trigger: ' Stress ' }] };
  st.core.plans = [{ id: 'p1', trigger: pad + 'Coffee', text: 'Water first', t }];
  const m = C.migrate(JSON.parse(json(st)), D(2026, 11, 29));
  assert.equal(m.months[mk].s[0].trigger, 'Coffee');
  assert.equal(m.months[mk].x[0].tag, 'Alcohol, Stress');
  assert.equal(m.months[mk].x[0].trigger, 'Alcohol', 'lost trigger comes back from the tags');
  assert.equal(m.months[mk].n[0].trigger, 'Stress');
  assert.equal(m.core.plans[0].trigger, 'Coffee');
  assert.equal(json(C.migrate(m, D(2026, 11, 29))), json(m), 'idempotent');
});

// ---------- stats ----------
function statsState() {
  const st = state(QUIT);
  const S = (d, h, o) => C.add(st, 's', Object.assign({ id: 's' + d + h, t: D(2026, 12, d, h), e: D(2026, 12, d, h) + 6e5, p: 5, d: 0, prod: '', pod: '', mg: 20, tag: '', trigger: '' }, o));
  C.logSlip(st, D(2026, 12, 8, 21) + 30 * 6e4, { trigger: 'Alcohol' }).tag = 'Alcohol, With smokers';
  C.logSlip(st, D(2026, 12, 8, 22), { trigger: 'Alcohol' }).tag = 'Alcohol';
  C.logSlip(st, D(2026, 12, 2, 8) + 15 * 6e4, {});
  const u = C.logSlip(st, D(2026, 12, 5, 12), { unknownTime: true }); u.tag = 'Stress, Vape empty'; u.trigger = 'Stress'; u.hadVape = 'empty';
  C.logSlip(st, D(2026, 11, 1, 10), { trigger: 'Coffee' }).tag = 'Coffee'; // before the quit date
  S(7, 9, { p: 10, trigger: 'Coffee', tag: 'Coffee' }); S(7, 13, { p: 8, trigger: 'Coffee', tag: 'Coffee' }); S(10, 18, {});
  S(4, 7, { p: 6, tag: 'Driving' }); S(11, 9, { trigger: 'Coffee' }); // the last one is in the future
  for (const [d, h, o] of [[9, 10, { outcome: 'passed', kind: 'smoke' }], [10, 8, { outcome: 'eased', kind: 'vape' }], [10, 9, { outcome: 'session' }], [3, 9, { outcome: 'closed' }]])
    C.add(st, 'c', { id: 'c' + d + h, t: D(2026, 12, d, h), kind: o.kind || null, outcome: o.outcome, ok: false });
  for (const [d, tr] of [[9, 'Stress'], [9, ''], [1, 'Coffee']]) C.add(st, 'n', { id: 'n' + d + tr, t: D(2026, 12, d, 15), trigger: tr });
  C.logCheckin(st, D(2026, 12, 9, 8), { day: '2026-12-08', urge: 4, stress: true, close: true, cigs: 2 });
  C.logCheckin(st, D(2026, 12, 10, 8), { day: '2026-12-09', urge: 1, stress: false, close: false, cigs: 0 });
  C.add(st, 'b', { id: 'b1', t: D(2026, 12, 8, 11), pid: '', name: 'Citrus', price: 6, qty: 1 });
  st.core.away = [{ from: '2026-12-03', to: '2026-12-03', t: 0 }];
  return st;
}
const NOW = D(2026, 12, 10, 20); // Thursday

test('stats this week: reasons ranked per kind, time and weekday patterns, SOS, said no, check-ins, smoke-free, money', () => {
  const s = C.stats(statsState(), NOW, 'week');
  assert.equal(s.from, D(2026, 12, 7, 0));
  assert.equal(s.days, 4);
  deq(s.slips.reasons, [{ reason: 'Alcohol', n: 2 }, { reason: 'With smokers', n: 1 }]);
  assert.equal(s.slips.total, 2); assert.equal(s.slips.none, 0);
  assert.equal(s.slips.time.hours[21], 1); assert.equal(s.slips.time.hours[22], 1);
  deq(s.slips.time.bands, { morning: 0, midday: 0, afternoon: 0, evening: 2, night: 0 });
  deq(s.slips.time.weekday, [0, 2, 0, 0, 0, 0, 0]);
  deq(s.slips.time.weekdayDays, [1, 1, 1, 1, 0, 0, 0]);
  assert.equal(s.slips.time.peakHour, 21); assert.equal(s.slips.time.busiestDay, 1);
  deq(s.sessions.reasons, [{ reason: 'Coffee', n: 2 }], 'the future session is not counted');
  assert.equal(s.sessions.total, 3); assert.equal(s.sessions.none, 1); assert.equal(s.sessions.puffs, 23);
  deq(s.sos, { total: 3, outcomes: { passed: 1, eased: 1, session: 1, closed: 0 }, helped: 2, kinds: { smoke: 1, vape: 1, unknown: 1 } });
  deq(s.saidNo, { total: 2, given: 1, none: 1, reasons: [{ reason: 'Stress', n: 1 }] });
  deq(s.checkins, { days: 2, nearlySmoked: 1, stressful: 1, strongUrge: 1 });
  deq(s.smokeFree, { days: 4, free: 3, slipDays: 1, paused: 0 });
  deq(s.weeks, [{ start: '2026-12-07', days: 4, free: 3, slipDays: 1, paused: 0 }]);
  assert.equal(s.money.cigs, 2); assert.equal(s.money.spent, 6);
  assert.ok(Math.abs(s.money.net - ((20 * (NOW - D(2026, 12, 7, 0)) / 864e5 - 2) * 10 / 20 - 6)) < 1e-9);
});

test('stats last 4 weeks: several reasons per cigarette, "Vape empty" is not a reason, time-unknown only by weekday, weeks from the quit week', () => {
  const s = C.stats(statsState(), NOW, '4weeks');
  assert.equal(s.from, D(2026, 11, 13, 0)); assert.equal(s.days, 28);
  assert.equal(s.slips.total, 4); assert.equal(s.slips.given, 3); assert.equal(s.slips.none, 1);
  deq(s.slips.reasons, [{ reason: 'Alcohol', n: 2 }, { reason: 'Stress', n: 1 }, { reason: 'With smokers', n: 1 }]);
  assert.equal(s.slips.time.unknownTime, 1);
  assert.equal(C.items(statsState(), 'x').length, 5);
  assert.equal(s.slips.time.weekday[5], 1, 'Saturday, time unknown');
  assert.equal(s.slips.time.hours.reduce((a, b) => a + b), 3);
  deq(s.sessions.reasons, [{ reason: 'Coffee', n: 2 }, { reason: 'Driving', n: 1 }]);
  deq(s.smokeFree, { days: 13, free: 9, slipDays: 3, paused: 1 }, 'counted from the quit day; away day paused');
  deq(s.weeks.map(w => [w.start, w.days, w.free, w.slipDays, w.paused]),
    [['2026-11-23', 2, 2, 0, 0], ['2026-11-30', 7, 4, 2, 1], ['2026-12-07', 4, 3, 1, 0]]);
  deq(s.saidNo.reasons, [{ reason: 'Coffee', n: 1 }, { reason: 'Stress', n: 1 }]);
  assert.equal(s.sos.outcomes.closed, 1);
});

test('stats all time: starts at the first thing logged, money from the quit date; empty state is all zeros', () => {
  const st = statsState();
  const s = C.stats(st, NOW, 'all');
  assert.equal(s.from, D(2026, 11, 1, 0));
  assert.equal(s.slips.total, 5);
  deq(s.slips.reasons[0], { reason: 'Alcohol', n: 2 });
  assert.ok(s.slips.reasons.some(r => r.reason === 'Coffee'));
  deq(s.smokeFree, { days: 13, free: 9, slipDays: 3, paused: 1 });
  assert.equal(s.weeks[0].start, '2026-11-23');
  deq(C.stats(st, NOW, 'all').money, JSON.parse(json(C.moneyRange(st, QUIT, NOW))));
  assert.equal(s.money.cigs, 4, 'the cigarette before the quit date is not money lost');
  const e = C.stats(state(QUIT), D(2026, 11, 29, 9), 'nonsense');
  assert.equal(e.period, 'week');
  assert.equal(e.slips.total, 0); deq(e.slips.reasons, []); assert.equal(e.slips.time.peakHour, null);
  deq(e.smokeFree, { days: 2, free: 2, slipDays: 0, paused: 0 });
});

test('stats: SOS reasons, said no plus SOS that passed, vape-with-you line, cigarettes per week, day strip', () => {
  const st = statsState();
  C.logSos(st, D(2026, 12, 10, 11), { outcome: 'passed', trigger: '  Coffee ' });
  const s = C.stats(st, D(2026, 12, 10, 20), 'week');
  assert.equal(C.items(st, 'c').at(-1).trigger, 'Coffee');
  // said no: Stress + untagged; SOS passed (smoke, no reason), eased (vape, no reason), passed Coffee
  deq(s.resisted.reasons, [{ reason: 'Coffee', n: 1 }, { reason: 'Stress', n: 1 }]);
  assert.equal(s.resisted.total, 5); assert.equal(s.resisted.none, 3); assert.equal(s.resisted.saidNo, 2); assert.equal(s.resisted.sos, 3);
  const a = C.stats(st, NOW, '4weeks');
  deq(a.slips.hadVape, { answered: 1, without: 1, no: 0, empty: 1 });
  deq(s.cigarettes, { thisWeek: 2, lastWeek: 2 });
  const strip = C.dayStrip(st, NOW, 7);
  deq(strip.map(d => [d.day.slice(8), d.slips, d.paused, d.before]),
    [['04', 0, false, false], ['05', 1, false, false], ['06', 0, false, false], ['07', 0, false, false], ['08', 2, false, false], ['09', 0, false, false], ['10', 0, false, false]]);
  assert.equal(C.dayStrip(st, D(2026, 12, 4, 9), 10)[0].before, true);
  assert.equal(C.dayStrip(st, NOW, 10)[2].paused, true, '3 Dec is an away day');
});

test('stats: the day starts at the check-in hour for weekdays; bands; a tie gives no busiest day', () => {
  const st = state(QUIT);
  const S = (d, h, m = 0) => C.add(st, 's', { id: 's' + d + h + m, t: D(2026, 12, d, h) + m * 6e4, e: D(2026, 12, d, h) + 6e5, p: 1, d: 0, prod: '', pod: '', mg: 20, tag: '', trigger: '' });
  S(12, 1); S(12, 2); // Sat 01:00 and 02:00 count for Friday
  S(12, 10); // Saturday
  let t = C.stats(st, D(2026, 12, 13, 20), 'week').sessions.time;
  assert.equal(t.weekday[4], 2); assert.equal(t.weekday[5], 1); assert.equal(t.busiestDay, 4);
  deq(t.bands, { morning: 1, midday: 0, afternoon: 0, evening: 0, night: 2 });
  S(12, 15); // now Friday 2, Saturday 2: tie
  t = C.stats(st, D(2026, 12, 13, 20), 'week').sessions.time;
  assert.equal(t.busiestDay, null);
  st.core.set.checkinHour = 0;
  t = C.stats(st, D(2026, 12, 13, 20), 'week').sessions.time;
  assert.equal(t.weekday[5], 4, 'midnight day start: all Saturday');
  deq(C.BANDS.map(b => b[0]), ['morning', 'midday', 'afternoon', 'evening', 'night']);
});

test('scheme setting: auto by default, only auto / light / dark kept', () => {
  const st = state();
  assert.equal(st.core.set.scheme, 'auto');
  for (const [v, want] of [['dark', 'dark'], ['light', 'light'], ['night', 'auto'], [null, 'auto']]) {
    const x = JSON.parse(json(st)); x.core.set.scheme = v;
    assert.equal(C.migrate(x, D(2026, 11, 30)).core.set.scheme, want);
  }
});
