// Browser checks on index.html: no JS errors, every tab renders, the main flows write schema v2 data,
// backup round trip, old-format restore, bad pastes change nothing, migration on load is idempotent.
// Run: npm run e2e
//   PLAYWRIGHT_CORE  path to a playwright-core (or playwright) install, if it isn't resolvable from here
//   CHROME_PATH      a Chromium or headless shell binary, if the one playwright expects isn't installed
import { createRequire } from 'node:module';
import { readFileSync, existsSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';

const require = createRequire(import.meta.url);
let pw;
for (const m of [process.env.PLAYWRIGHT_CORE, 'playwright-core', 'playwright'].filter(Boolean)) { try { pw = require(m); break; } catch (e) {} }
if (!pw) { console.log('SKIPPED: playwright-core not found. Set PLAYWRIGHT_CORE.'); process.exit(0); }

// Serve the repo over HTTP like the real app (fonts need it: file:// blocks font loads).
const root = fileURLToPath(new URL('..', import.meta.url));
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.png': 'image/png', '.woff2': 'font/woff2', '.css': 'text/css', '.svg': 'image/svg+xml', '.txt': 'text/plain', '.webp': 'image/webp' };
const server = createServer((req, res) => {
  const f = path.join(root, decodeURIComponent(new URL(req.url, 'http://x').pathname));
  if (!f.startsWith(root) || !existsSync(f) || !statSync(f).isFile()) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' });
  res.end(readFileSync(f));
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const origin = 'http://127.0.0.1:' + server.address().port;
const url = origin + '/index.html';
const fixture = n => readFileSync(new URL('fixtures/' + n, import.meta.url), 'utf8');
const exe = process.env.CHROME_PATH;
const browser = await pw.chromium.launch(exe ? { executablePath: exe } : {});
let failed = 0, passed = 0;

async function page(init) {
  const ctx = await browser.newContext({ serviceWorkers: 'block' });
  // Google Fonts are not needed for the checks and would make the run depend on the network.
  await ctx.route(/fonts\.(googleapis|gstatic)\.com/, r => r.abort());
  const p = await ctx.newPage();
  p.errs = [];
  p.on('pageerror', e => p.errs.push(e.message));
  p.on('console', m => { if (m.type() === 'error' && !/ERR_FAILED|net::/.test(m.text())) p.errs.push(m.text()); });
  // the daily check-in card is answered "Not now" unless a test is about it
  if (!(init && init.checkin)) await p.addInitScript(() => { const d = new Date(), k = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); localStorage.setItem('exhale.ckLater', k); });
  if (init && init.fn) await p.addInitScript(init.fn, init.arg);
  await p.goto(url);
  return p;
}
const store = p => p.evaluate(() => JSON.parse(localStorage.getItem('exhale.v1')));
const list = (S, t) => Object.values(S.months).flatMap(m => m[t] || []);
async function check(name, fn) {
  try { await fn(); passed++; console.log('ok   ' + name); }
  catch (e) { failed++; console.log('FAIL ' + name + '\n     ' + (e && e.stack || e).toString().split('\n').slice(0, 12).join('\n     ')); }
}
// the menu (top right) opens Help, My vape, Backup and Settings
async function menu(p, t) {
  await p.click('.hdr [data-act=menu]');
  await p.click(t === 'backup' ? '#sheet [data-act=backup]' : '#sheet [data-act=page][data-t=' + t + ']');
}
// "I smoked one" without the slide: the plain button screen readers use
const logSlip = async p => { await p.click('[data-act=logSheet]'); await p.dispatchEvent('#sheet [data-act=slipGo]', 'click'); };
async function restore(p, text) {
  await menu(p, 'backup');
  await p.fill('#rs', text);
  await p.click('[data-act=restore]');
}

await check('first run: no errors, schema v2 stored, every tab renders', async () => {
  const p = await page();
  const S = await store(p);
  assert.equal(S.core.v, 2);
  assert.equal(await p.locator('nav button[data-tab]').count(), 3);
  for (const t of ['today', 'stats', 'plan']) {
    await p.click('nav button[data-tab=' + t + ']');
    assert.equal(await p.getAttribute('main section', 'data-screen'), t);
  }
  for (const t of ['help', 'vape', 'settings']) {
    await menu(p, t);
    assert.equal(await p.getAttribute('main section', 'data-screen'), t);
    assert.ok(await p.isVisible('.hdr [data-act=back]'));
  }
  await p.click('[data-act=tab][data-t=items]').catch(() => {});
  await p.click('nav button[data-tab=stats]');
  await p.click('[data-act=tab][data-t=more]');
  assert.equal(await p.getAttribute('main section', 'data-screen'), 'more');
  assert.deepEqual(p.errs, []);
  await p.context().close();
});

await check('session, SOS, slip, postpone, step down, kit flows write v2 records', async () => {
  const p = await page();
  await p.click('nav button[data-tab=today]');
  await p.click('[data-act=start]');
  for (let i = 0; i < 3; i++) await p.click('#pad');
  await p.click('[data-act=endSession]');
  await p.click('[data-act=tagSession][data-tag="Phone/bored"]');
  await p.click('[data-act=sos]');
  await p.click('#sos [data-act=sosClose]');
  await p.click('[data-act=sos]');
  await p.click('#sos [data-act=sosEnd][data-ok="1"]');
  await p.click('#sheet [data-act=closeSheet]');
  await p.click('nav button[data-tab=today]');
  await logSlip(p);
  await p.click('[data-act=slipNext][data-n="2"]');
  await p.click('#slipTags button:has-text("Stress")');
  await p.click('[data-act=slipTagsSave]');
  await p.click('[data-act=slipVape][data-v=empty]');
  await p.click('[data-act=slipDone][data-save="1"]');
  await p.click('nav button[data-tab=plan]');
  await p.click('[data-act=nextSheet]');
  await p.click('#sheet [data-act=postpone]');
  await p.click('[data-act=nextSheet]');
  assert.equal(await p.getAttribute('#readyNow', 'class'), 'btns', 'secondary while any check is not ready');
  await p.click('#readyNow');
  assert.match(await p.textContent('#sheet'), /Not ready yet/);
  await p.click('[data-act=advanceGo]');
  await menu(p, 'vape');
  await p.click('[data-act=vapeNewPod] >> nth=0');
  const S = await store(p);
  const [s] = list(S, 's');
  assert.equal(s.p, 3);
  assert.equal(s.pod, 'pod-06');
  assert.equal(s.mg, 20);
  assert.equal(s.trigger, 'Phone/bored');
  assert.deepEqual(list(S, 'c').map(c => c.outcome).sort(), ['closed', 'passed']);
  const [x] = list(S, 'x');
  assert.equal(x.hadVape, 'empty');
  assert.equal(x.trigger, 'Stress');
  assert.equal(S.core.plan.history.length, 2);
  assert.equal(S.core.plan.history[0].postpones.length, 1);
  assert.equal(S.core.plan.history[1].step, 'step1');
  assert.equal(list(S, 'p').length, 3);
  await p.click('nav button[data-tab=plan]');
  assert.match(await p.textContent('main'), /Step 1/);
  assert.deepEqual(p.errs, []);
  await p.context().close();
});

await check('backup round trip restores the same data', async () => {
  const p = await page();
  await p.click('[data-act=start]');
  await p.click('#pad');
  await p.click('[data-act=endSession]');
  await p.click('[data-act=closeSheet] >> nth=0');
  await menu(p, 'backup');
  const text = await p.inputValue('#bk');
  const bk = JSON.parse(text);
  assert.equal(bk.app, 'exhale');
  assert.equal(bk.v, 2);
  await p.click('[data-act=closeSheet] >> nth=-1');
  await p.evaluate(() => { localStorage.clear(); });
  await p.reload();
  assert.equal(list(await store(p), 's').length, 0);
  await restore(p, text);
  await p.click('[data-act=restoreGo]');
  const S = await store(p);
  assert.deepEqual(list(S, 's'), list(bk, 's'));
  assert.deepEqual(S.core.plan, bk.core.plan);
  assert.deepEqual(S.core.prods, bk.core.prods);
  assert.deepEqual(p.errs, []);
  await p.context().close();
});

await check('bad pastes show a message and change nothing', async () => {
  const p = await page();
  await p.click('[data-act=start]');
  await p.click('#pad');
  await p.click('[data-act=endSession]');
  await p.click('[data-act=closeSheet] >> nth=0');
  const before = JSON.stringify(await store(p));
  for (const t of ['garbage', '{"app":"exhale"', '{"app":"other","core":{"set":{}}}', '']) {
    await restore(p, t);
    assert.match(await p.textContent('#toast'), /doesn't look like|different app|couldn't be read/);
    assert.equal(await p.locator('[data-act=restoreGo]').count(), 0, 'no confirm for a bad paste');
    await p.click('[data-act=closeSheet] >> nth=-1');
  }
  assert.equal(JSON.stringify(await store(p)), before);
  assert.deepEqual(p.errs, []);
  await p.context().close();
});

await check('restore a backup from the original web app (main)', async () => {
  const p = await page();
  const raw = fixture('main-backup.json');
  await restore(p, 'Here is my backup:\n' + raw);
  await p.click('[data-act=restoreGo]');
  const S = await store(p);
  const old = JSON.parse(raw);
  assert.equal(S.core.v, 2);
  assert.equal(S.core.set.quit, old.core.set.quit);
  assert.equal(list(S, 's').length, 1);
  assert.equal(list(S, 's')[0].tag, 'Boredom');
  assert.equal(S.core.legacy.plan.phases.length, 5);
  for (const t of ['today', 'stats', 'plan']) await p.click('nav button[data-tab=' + t + ']');
  assert.deepEqual(p.errs, []);
  await p.context().close();
});

await check('migration on load: v1 storage upgraded once, copy kept, reload changes nothing', async () => {
  const raw = JSON.parse(fixture('android-v1-backup.json'));
  const v1 = JSON.stringify({ core: raw.core, months: raw.months });
  const p = await page({ fn: v => { if (!sessionStorage.getItem('seeded')) { localStorage.setItem('exhale.v1', v); sessionStorage.setItem('seeded', '1'); } }, arg: v1 });
  const a = await store(p);
  assert.equal(a.core.v, 2);
  assert.ok(!('theme' in a.core.set), 'old look setting dropped');
  assert.equal(await p.evaluate(() => document.documentElement.dataset.theme), 'aero');
  assert.equal(await p.evaluate(() => localStorage.getItem('exhale.v1.pre2')), v1);
  await p.reload();
  const b = await store(p);
  const strip = S => { const c = JSON.parse(JSON.stringify(S)); delete c.core.u; delete c.core.set.lastOpen; for (const m of Object.values(c.months)) delete m.u; return c; };
  assert.deepEqual(strip(b), strip(a));
  assert.deepEqual(p.errs, []);
  await p.context().close();
});

await check('unreadable storage is kept aside, app starts fresh', async () => {
  const p = await page({ fn: () => { if (!sessionStorage.getItem('seeded')) { localStorage.setItem('exhale.v1', '{"core":'); sessionStorage.setItem('seeded', '1'); } } });
  assert.equal(await p.evaluate(() => localStorage.getItem('exhale.broken')), '{"core":');
  assert.equal((await store(p)).core.v, 2);
  assert.deepEqual(p.errs, []);
  await p.context().close();
});

await check('undo: ending a session reopens it; slip, delete and step down undo', async () => {
  const p = await page();
  await p.click('[data-act=start]');
  for (let i = 0; i < 2; i++) await p.click('#pad');
  await p.click('[data-act=endSession]');
  assert.match(await p.textContent('#toast'), /Session logged\. 2 puffs\./);
  await p.click('#toast [data-act=undo]');
  assert.equal(list(await store(p), 's').length, 0);
  assert.equal(await p.getAttribute('#pad', 'data-puffs'), '2', 'session back as it was');
  await p.click('#pad');
  await p.click('[data-act=endSession]');
  await p.click('[data-act=closeSheet] >> nth=0');
  assert.equal(list(await store(p), 's')[0].p, 3);
  await p.click('nav button[data-tab=stats]');
  await p.click('[data-act=tab][data-t=more]');
  await p.click('[data-act=listSessions]');
  await p.click('[data-act=delSession]');
  assert.equal(list(await store(p), 's').length, 0);
  await p.click('#toast [data-act=undo]');
  assert.equal(list(await store(p), 's').length, 1);
  await p.click('#sheet [data-act=closeSheet]');
  await p.click('nav button[data-tab=today]');
  await logSlip(p);
  await p.click('#sheet [data-act=closeSheet]');
  assert.equal(list(await store(p), 'x').length, 1);
  await p.click('#toast [data-act=undo]');
  assert.equal(list(await store(p), 'x').length, 0);
  await p.click('nav button[data-tab=plan]');
  await p.click('[data-act=nextSheet]');
  await p.click('#readyNow');
  await p.click('[data-act=advanceGo]');
  assert.equal((await store(p)).core.plan.history.length, 2);
  await p.click('#toast [data-act=undo]');
  assert.equal((await store(p)).core.plan.history.length, 1);
  // the undo button goes away after 6 s
  await p.click('[data-act=nextSheet]');
  await p.click('#sheet [data-act=postpone]');
  await p.waitForTimeout(6300);
  assert.equal(await p.locator('#toast.show').count(), 0);
  assert.deepEqual(p.errs, []);
  await p.context().close();
});

await check('return after days away: question first, then those days count', async () => {
  const p = await page({ fn: () => {
    if (sessionStorage.getItem('seeded')) return; sessionStorage.setItem('seeded', '1');
    // a stored state whose last open was 6 days ago
    localStorage.setItem('exhale.v1', JSON.stringify({ core: { v: 2, set: { quit: Date.now() - 20 * 864e5, lastOpen: Date.now() - 6 * 864e5 } }, months: {} }));
  } });
  assert.match(await p.textContent('#sheet'), /Welcome back\.[\s\S]*paused, not at zero: 5 days/);
  await p.click('[data-act=awayLater]');
  // "Not now" holds for the rest of the day: not asked again on reload, Today's prompt row stays
  await p.reload();
  assert.equal(await p.locator('#sheetbg.open').count(), 0);
  assert.equal(await p.locator('.prompt [data-act=away]').count(), 1);
  // a new day asks again
  await p.evaluate(() => localStorage.setItem('exhale.awayLater', '2000-01-01'));
  await p.reload();
  assert.equal(await p.locator('#sheetbg.open').count(), 1);
  await p.click('[data-act=awayLater]');
  assert.equal(await p.textContent('#days'), '16');
  await p.click('[data-act=away]');
  await p.click('[data-act=awayYes]');
  await p.fill('#sheet input[data-day] >> nth=1', '2');
  await p.click('[data-act=awaySave]');
  const S = await store(p);
  assert.equal(S.core.away.length, 0);
  assert.equal(list(S, 'x').length, 2);
  assert.ok(list(S, 'x').every(x => x.unknownTime));
  assert.equal(await p.textContent('#days'), '20');
  await p.click('#toast [data-act=undo]');
  assert.equal((await store(p)).core.away.length, 1);
  assert.equal(list(await store(p), 'x').length, 0);
  await p.click('[data-act=away]');
  await p.click('[data-act=awayNo]');
  assert.equal(await p.textContent('#days'), '21');
  assert.equal(await p.locator('.prompt [data-act=away]').count(), 0);
  assert.deepEqual(p.errs, []);
  await p.context().close();
});

await check('fonts come from the bundle, not the network', async () => {
  const ctx = await browser.newContext({ serviceWorkers: 'block' });
  const remote = [];
  ctx.on('request', r => { if (!r.url().startsWith(origin)) remote.push(r.url()); });
  const p = await ctx.newPage();
  await p.goto(url);
  await p.evaluate(() => document.fonts.ready);
  const loaded = await p.evaluate(() => [...document.fonts].filter(f => f.status === 'loaded').map(f => f.family + ' ' + f.unicodeRange.slice(0, 6)));
  assert.ok(loaded.some(f => /Hind/.test(f)), 'Hind loaded: ' + loaded);
  assert.deepEqual(remote, []);
  await ctx.close();
});

await check('shortcuts: ?go=sos opens SOS, ?go=start starts a session', async () => {
  const p = await page();
  await p.goto(url + '?go=sos');
  assert.equal(await p.locator('#sos.open').count(), 1);
  assert.equal(await p.evaluate(() => location.search), '', 'query removed');
  await p.goto(url + '?go=start');
  assert.ok(await p.evaluate(() => JSON.parse(localStorage.getItem('exhale.active'))));
  assert.equal(await p.locator('#pad').count(), 1);
  assert.deepEqual(p.errs, []);
  await p.context().close();
});

await check('Android bridge: queued puffs, undo and end from the notification', async () => {
  const p = await page({ fn: () => {
    window.__q = [];
    window.ExhaleNative = { session: j => { window.__last = JSON.parse(j); }, takeQueue: () => { const q = JSON.stringify(window.__q); window.__q = []; return q; },
      insets: () => '{"t":0,"r":0,"b":0,"l":0}', barIcons: () => {}, theme: () => {}, canOverlay: () => true, version: () => 'test', saveFile: () => true };
  } });
  await p.click('[data-act=start]');
  const t0 = Date.now();
  await p.evaluate(t => { window.__q = [{ op: 'puff', t: t + 1000, d: 0 }, { op: 'puff', t: t + 2000, d: 900 }, { op: 'puff', t: t + 3000, d: 0 }, { op: 'undo', t: t + 3500 }]; window.exhaleNativeSync(); }, t0);
  assert.equal(await p.getAttribute('#pad', 'data-puffs'), '2');
  await p.evaluate(t => { window.__q = [{ op: 'end', t: t + 60000 }]; window.exhaleNativeSync(); }, t0);
  const S = await store(p);
  const [s] = list(S, 's');
  assert.equal(s.p, 2);
  assert.equal(s.d, 900);
  assert.equal(s.e, t0 + 60000, 'ended at the time End was tapped');
  assert.equal(await p.evaluate(() => window.__last.on), false, 'app told the session is off');
  assert.deepEqual(p.errs, []);
  await p.context().close();
});

await check('look: Aero only, before the first paint, whatever look was saved; no look picker', async () => {
  const p = await page({ fn: () => {
    const s = JSON.parse(localStorage.getItem('exhale.v1') || 'null');
    if (s && !sessionStorage.getItem('seeded')) { sessionStorage.setItem('seeded', '1'); s.core.set.theme = 'candy'; localStorage.setItem('exhale.v1', JSON.stringify(s)); }
    document.addEventListener('DOMContentLoaded', () => {
      const l = document.querySelector('link[href="themes/aero/theme.css"]');
      window.__first = { theme: document.documentElement.dataset.theme, sheet: !!(l && l.sheet), bg: getComputedStyle(document.documentElement).backgroundColor,
        js: !!(window.ExhaleThemes && window.ExhaleThemes.aero) };
    });
  } });
  await p.reload();
  const f = await p.evaluate(() => window.__first);
  assert.ok(['rgb(33, 140, 213)', 'rgb(6, 12, 34)'].includes(f.bg), 'day or night sky: ' + f.bg); delete f.bg;
  assert.deepEqual(f, { theme: 'aero', sheet: true, js: true });
  assert.ok(!('theme' in (await store(p)).core.set), 'saved candy dropped');
  await p.waitForSelector('#scene .photo img', { state: 'attached' });
  await p.waitForSelector('main .skin svg', { state: 'attached' });
  assert.equal(await p.locator('script[src*="candy"], link[href*="candy"]').count(), 0);
  await menu(p, 'settings');
  assert.equal(await p.locator('[data-act=theme], #sTh').count(), 0, 'no look picker');
  assert.ok(await p.isVisible('[data-act=motionFlip]'), 'Less motion stays');
  assert.deepEqual(p.errs, []);
  await p.context().close();
});

await check('motion: phone setting, Android animations off and the app setting all reduce motion', async () => {
  const p = await page();
  assert.equal(await p.evaluate(() => document.documentElement.dataset.motion), 'full');
  await p.emulateMedia({ reducedMotion: 'reduce' });
  await p.waitForFunction(() => document.documentElement.dataset.motion === 'reduce');
  await p.emulateMedia({ reducedMotion: 'no-preference' });
  await p.waitForFunction(() => document.documentElement.dataset.motion === 'full');
  await menu(p, 'settings');
  assert.equal(await p.getAttribute('[data-act=motionFlip]', 'aria-checked'), 'false');
  await p.click('[data-act=motionFlip]');
  assert.equal(await p.getAttribute('[data-act=motionFlip]', 'aria-checked'), 'true');
  assert.equal(await p.evaluate(() => document.documentElement.dataset.motion), 'reduce');
  await p.reload();
  assert.equal(await p.evaluate(() => document.documentElement.dataset.motion), 'reduce', 'kept, and set before first paint');
  assert.equal((await store(p)).core.set.motion, 'reduce');
  await p.context().close();
  const q = await page({ fn: () => { window.ExhaleNative = { insets: () => '{"t":0,"r":0,"b":0,"l":0}', barIcons: () => {}, theme: j => { window.__pal = JSON.parse(j); },
    canOverlay: () => true, version: () => 'test', saveFile: () => true, session: () => {}, takeQueue: () => '[]', reducedMotion: () => true }; } });
  assert.equal(await q.evaluate(() => document.documentElement.dataset.motion), 'reduce');
  await q.waitForFunction(() => !!window.__pal);
  assert.equal(await q.evaluate(() => window.__pal.theme), 'aero');
  assert.equal(await q.evaluate(() => window.__pal.colors.bg), await q.evaluate(() => document.documentElement.dataset.scheme === 'dark' ? '#FF060C22' : '#FF218CD5'), 'bubble gets the Aero colours');
  assert.ok(await q.evaluate(() => [...document.querySelectorAll('#scene .aurora, .slide6 .win')].every(e => getComputedStyle(e).animationName === 'none')), 'nothing moves under reduced motion');
  assert.deepEqual(q.errs, []);
  await q.context().close();
});

await check('appearance: Auto by sunrise and sunset at the time zone\'s city before the first paint; Light/Dark win; place; bubble told', async () => {
  const first = () => window.__first;
  const init = () => document.addEventListener('DOMContentLoaded', () => { window.__first = document.documentElement.dataset.scheme; });
  // Berlin, 21 Dec 2026: sunrise about 08:15, sunset about 15:54 local time
  const at = async (iso, tz = 'Europe/Berlin') => {
    const ctx = await browser.newContext({ serviceWorkers: 'block', timezoneId: tz });
    const p = await ctx.newPage(); p.errs = []; p.on('pageerror', e => p.errs.push(e.message));
    await p.clock.install({ time: new Date(iso) }); await p.addInitScript(init); await p.goto(url);
    return p;
  };
  let p = await at('2026-12-21T12:00:00+01:00');
  assert.equal(await p.evaluate(first), 'light', 'noon in Berlin');
  await p.context().close();
  p = await at('2026-12-21T17:00:00+01:00');
  assert.equal(await p.evaluate(first), 'dark', 'after sunset in Berlin');
  // the timer switches at sunrise
  await p.clock.setFixedTime(new Date('2026-12-22T08:20:00+01:00'));
  await p.evaluate(() => window.exhaleScheme());
  assert.equal(await p.evaluate(() => document.documentElement.dataset.scheme), 'light');
  // Settings: the switch times for today and the place
  await menu(p, 'settings');
  assert.match(await p.textContent('#sunLine'), /Auto: light from 08:1\d, dark from 15:5\d today in Berlin\./);
  assert.match(await p.textContent('[data-act=placeSheet]'), /Berlin \(time zone\)/, 'the default reads as a guess');
  // a fixed choice wins over the sun, kept before the first paint
  await p.click('[data-act=scheme][data-v=dark]');
  assert.equal(await p.evaluate(() => document.documentElement.dataset.scheme), 'dark');
  await p.reload();
  assert.equal(await p.evaluate(first), 'dark');
  assert.equal((await store(p)).core.set.scheme, 'dark');
  // another place
  await menu(p, 'settings');
  await p.click('[data-act=scheme][data-v=auto]');
  await p.click('[data-act=placeSheet]');
  await p.fill('#plQ', 'köln');
  assert.deepEqual(await p.$$eval('#plList .gr', bs => bs.map(b => b.textContent)), ['Köln']);
  await p.click('#plList [data-act=placePick]');
  assert.deepEqual((await store(p)).core.set.place, { name: 'Köln', lat: 50.94, lon: 6.96 });
  assert.match(await p.textContent('[data-act=placeSheet]'), /Köln/);
  assert.doesNotMatch(await p.textContent('[data-act=placeSheet]'), /time zone/);
  await p.click('[data-act=placeSheet]');
  await p.click('#sheet [data-act=placeZone]');
  assert.equal((await store(p)).core.set.place, null);
  assert.deepEqual(p.errs, []);
  await p.context().close();
  // London's own zone, at 16:30 in December: after sunset (15:53)
  p = await at('2026-12-21T16:30:00Z', 'Europe/London');
  assert.equal(await p.evaluate(first), 'dark');
  await p.context().close();
  // Android: the bubble is told the scheme, and "Use my location" answers through exhaleLocation (coarse, rounded)
  const q = await page({ fn: () => { window.ExhaleNative = { insets: () => '{"t":0,"r":0,"b":0,"l":0}', barIcons: () => {}, theme: j => { window.__pal = JSON.parse(j); },
    canOverlay: () => true, version: () => 'test', saveFile: () => true, session: () => {}, takeQueue: () => '[]', requestLocation: () => { setTimeout(() => window.exhaleLocation(50.7374, 7.0982), 10); } }; } });
  await q.waitForFunction(() => !!window.__pal);
  assert.equal(await q.evaluate(() => window.__pal.scheme), await q.evaluate(() => document.documentElement.dataset.scheme));
  await menu(q, 'settings');
  await q.click('[data-act=scheme][data-v=dark]');
  await q.waitForFunction(() => window.__pal.scheme === 'dark');
  await q.click('[data-act=placeSheet]');
  await q.click('#sheet [data-act=placeLoc]');
  await q.waitForFunction(() => JSON.parse(localStorage.getItem('exhale.v1')).core.set.place);
  assert.deepEqual((await store(q)).core.set.place, { name: 'My location', lat: 50.7, lon: 7.1 });
  assert.deepEqual(q.errs, []);
  await q.context().close();
});

await check('about: image credits and licences', async () => {
  const p = await page();
  await menu(p, 'settings');
  await p.click('[data-act=aboutSheet]');
  assert.match(await p.textContent('#sheet'), /Poly Haven[\s\S]*CC0[\s\S]*Hind[\s\S]*Open Font License/);
  assert.deepEqual(p.errs, []);
  await p.context().close();
});

await check('help: urgent numbers first, 112, 116 117 and the chosen poison centre as tel: links; back returns', async () => {
  const p = await page();
  await menu(p, 'help');
  assert.equal(await p.textContent('#htitle'), 'Help');
  const hrefs = () => p.$$eval('main a[href^="tel:"]', as => as.map(a => a.getAttribute('href')));
  assert.deepEqual([...new Set(await hrefs())], ['tel:022819240', 'tel:112', 'tel:116117', 'tel:08008313131']);
  assert.match(await p.textContent('main .callrow >> nth=0'), /Swallowed e-liquid\?[\s\S]*Bonn[\s\S]*24 h[\s\S]*0228 19240/);
  assert.equal((await p.textContent('main')).match(/0228 19240/g).length, 1, 'poison number once');
  await p.click('[data-act=urgentSheet]');
  assert.match(await p.textContent('#sheet'), /If a pet swallows it, call a vet now/);
  await p.click('#sheet [data-act=closeSheet]');
  await p.click('[data-act=poisonSheet]');
  await p.selectOption('#sGI', 'muenchen');
  await p.click('[data-act=poisonSave]');
  assert.ok((await hrefs()).includes('tel:08919240'));
  assert.doesNotMatch(await p.textContent('main .callrow >> nth=0'), /24 h/, 'only for confirmed centres');
  assert.equal((await store(p)).core.set.poison, 'muenchen');
  await p.click('[data-act=back]');
  assert.equal(await p.getAttribute('main section', 'data-screen'), 'today');
  // the menu: Help first, then My vape, Backup, Settings
  await p.click('.hdr [data-act=menu]');
  assert.deepEqual(await p.$$eval('#sheet .mrow b', bs => bs.map(b => b.textContent)), ['Help and urgent numbers', 'My vape', 'Backup', 'Settings']);
  assert.match(await p.textContent('#sheet .mrow >> nth=1'), /Pods and liquid/);
  assert.deepEqual(p.errs, []);
  await p.context().close();
});

await check('today: 4 things, pod chip, Log something sheet (slide, hold, said no with a reason, refill); old tab names map', async () => {
  const p = await page({ fn: () => { if (!sessionStorage.getItem('seeded')) { localStorage.setItem('exhale.tab', 'free'); sessionStorage.setItem('seeded', '1'); } } });
  assert.equal(await p.getAttribute('main section', 'data-screen'), 'stats', 'saved "free" opens Stats');
  await p.click('nav button[data-tab=today]');
  assert.match(await p.textContent('.hero'), /smoke-free/);
  assert.match(await p.textContent('.hero .saved'), /saved/);
  assert.equal(await p.locator('main [data-act=saidNo], main [data-act=help], .hdr [data-act=settings], #bkChip').count(), 0, 'no log buttons, no help/settings icons, no backup chip');
  assert.match(await p.textContent('.podchip'), /Citrus\s*0\.6/);
  await p.click('.podchip');
  assert.equal((await store(p)).core.set.cur, 'liq-tobacco');
  assert.match(await p.textContent('.podchip'), /Red tobacco/);
  await p.click('.podchip');
  // Log something: nothing logged until the slide
  await p.click('[data-act=logSheet]');
  assert.match(await p.textContent('#sheet'), /Can't slide\? Tap and hold\./);
  await p.click('#sheet [data-act=saidNo]');
  assert.equal(list(await store(p), 'n').length, 1);
  assert.match(await p.textContent('#sheet'), /Said no\. What was it\?/);
  await p.click('#sheet [data-act=reasonPick][data-tag=Stress]');
  assert.equal(list(await store(p), 'n')[0].trigger, 'Stress');
  await p.click('[data-act=logSheet]');
  await p.click('#sheet [data-act=refillSheet]');
  await p.click('[data-act=refillSave]');
  const [r] = list(await store(p), 'r');
  assert.ok(r && r.ml > 0 && r.liquid, 'refill logged');
  await p.click('[data-act=logSheet]');
  assert.equal(list(await store(p), 'x').length, 0, 'nothing logged before the confirm');
  await p.click('#sheet [data-act=closeSheet] >> nth=-1');
  assert.equal(list(await store(p), 'x').length, 0, 'close logs nothing');
  // the slide: drag the knob to the end
  await p.click('[data-act=logSheet]');
  const k = await p.locator('#cslide .knob').boundingBox(), t = await p.locator('#cslide').boundingBox();
  await p.mouse.move(k.x + 20, k.y + 20); await p.mouse.down();
  await p.mouse.move(t.x + t.width - 10, k.y + 20, { steps: 8 }); await p.mouse.up();
  assert.equal(list(await store(p), 'x').length, 1, 'slide logs it');
  await p.click('#sheet [data-act=closeSheet]');
  // tap and hold the knob for a second
  await p.click('[data-act=logSheet]');
  const k2 = await p.locator('#cslide .knob').boundingBox();
  await p.mouse.move(k2.x + 20, k2.y + 20); await p.mouse.down(); await p.waitForTimeout(400); await p.mouse.up();
  assert.equal(list(await store(p), 'x').length, 1, 'a short press does nothing');
  await p.mouse.down(); await p.waitForTimeout(1200); await p.mouse.up();
  assert.equal(list(await store(p), 'x').length, 2, 'hold logs it');
  await p.click('#sheet [data-act=closeSheet]');
  // a plain button for screen readers
  await p.click('[data-act=logSheet]');
  assert.equal(await p.textContent('#sheet .sr[data-act=slipGo]'), 'I smoked one: log a cigarette');
  await p.click('#sheet [data-act=closeSheet] >> nth=-1');
  // no coloured status dots anywhere on Today
  assert.equal(await p.locator('main .dot, header .dot').count(), 0);
  // narrow phones: Start session stays on one line; the chip keeps the resistance, the name stays in aria-label
  await p.setViewportSize({ width: 360, height: 760 });
  assert.equal(await p.isVisible('.podchip .pn'), false);
  assert.match(await p.getAttribute('.podchip', 'aria-label'), /Citrus/);
  assert.ok(await p.evaluate(() => { const t = document.querySelector('.start .t'), r = document.createRange(); r.selectNodeContents(t); return new Set([...r.getClientRects()].map(q => Math.round(q.top))).size === 1; }), 'one line');
  assert.equal(await p.isVisible('.logrow small'), true);
  await p.setViewportSize({ width: 320, height: 700 });
  assert.equal(await p.isVisible('.logrow small'), false);
  assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= 320), 'no horizontal overflow');
  assert.deepEqual(p.errs, []);
  await p.context().close();
});

await check('round 3 sheets: slip count and steps, plan after a session, SOS kind and move, refill sheet', async () => {
  const p = await page();
  await p.evaluate(() => { const s = JSON.parse(localStorage.getItem('exhale.v1')); s.core.plans = [{ id: 'pl1', trigger: 'Coffee', text: 'Water first, then outside.', t: Date.now() }]; localStorage.setItem('exhale.v1', JSON.stringify(s)); });
  await p.reload();
  await p.click('[data-act=start]');
  assert.equal(await p.evaluate(() => getComputedStyle(document.getElementById('undoP')).visibility), 'hidden', 'no Undo puff before the first puff');
  await p.click('#pad');
  assert.equal(await p.evaluate(() => getComputedStyle(document.getElementById('undoP')).visibility), 'visible');
  await p.click('[data-act=endSession]');
  await p.click('[data-act=tagSession][data-tag=Coffee]');
  assert.match(await p.textContent('#sheet .plancard'), /Water first/);
  await p.click('#sheet [data-act=closeSheet]');
  assert.equal(list(await store(p), 's')[0].trigger, 'Coffee');
  // slip: two cigarettes, earlier, a trigger, vape with me, next time
  await logSlip(p);
  await p.click('[data-act=slipCount][data-v="1"]');
  await p.click('[data-act=slipWhen][data-v=earlier]');
  await p.click('[data-act=slipNext][data-n="2"]');
  await p.click('#slipTags button:has-text("Alcohol")');
  await p.click('[data-act=slipTagsSave]');
  await p.click('[data-act=slipVape][data-v=yes]');
  await p.click('#sheet [data-act=slipPlan]');
  await p.click('[data-act=slipDone][data-save="1"]');
  const xs = list(await store(p), 'x');
  assert.equal(xs.length, 2);
  for (const x of xs) { assert.equal(x.trigger, 'Alcohol'); assert.equal(x.hadVape, 'yes'); assert.equal(x.unknownTime, true); }
  assert.ok(xs.some(x => x.next === 'Water first, then outside.'));
  // SOS: no smoke/vape question; after It passed, an optional reason (with its plan); Urgent help opens Help
  await p.click('[data-act=sos]');
  assert.equal(await p.locator('#sos [data-act=sosKind], #sos [data-act=sosMove]').count(), 0);
  assert.match(await p.textContent('#sosLeft'), /^3:00 left$/);
  await p.click('#sos [data-act=sosEnd][data-ok="1"]');
  await p.click('#sheet [data-act=reasonPick][data-tag=Coffee]');
  assert.match(await p.textContent('#sheet .plancard'), /Water first/);
  await p.click('#sheet [data-act=closeSheet]');
  const [c] = list(await store(p), 'c');
  assert.equal(c.outcome, 'passed'); assert.equal(c.trigger, 'Coffee'); assert.equal(c.kind, null);
  // "Have a session instead" starts the session at once, no reason sheet (the session's end asks); Undo removes both
  await p.click('[data-act=sos]');
  await p.click('#sos [data-act=sosEnd][data-ok="0"]');
  assert.equal(await p.locator('#pad').count(), 1, 'session started');
  assert.equal(await p.locator('#sheetbg.open').count(), 0, 'no reason sheet');
  assert.match(await p.textContent('#toast'), /Session started\. Put it away after\./);
  assert.equal(list(await store(p), 'c')[1].outcome, 'session');
  await p.click('#toast [data-act=undo]');
  assert.equal(list(await store(p), 'c').length, 1, 'SOS record removed');
  assert.equal(await p.locator('#pad').count(), 0, 'session removed');
  assert.equal(await p.evaluate(() => localStorage.getItem('exhale.active')), null);
  await p.click('[data-act=sos]');
  await p.click('#sos [data-act=sosHelp]');
  assert.equal(await p.getAttribute('main section', 'data-screen'), 'help');
  assert.equal(list(await store(p), 'c').at(-1).outcome, 'closed');
  // refill sheet with an amount
  await p.evaluate(() => { const b = document.createElement('button'); b.dataset.act = 'refillSheet'; b.id = 'rfTest'; document.body.appendChild(b); });
  await p.click('#rfTest');
  await p.click('#rfMl [data-v="1.5"]');
  await p.click('[data-act=refillSave]');
  assert.equal(list(await store(p), 'r')[0].ml, 1.5);
  assert.deepEqual(p.errs, []);
  await p.context().close();
});

await check('plan: short screen, checks in a sheet, ladder notes, if-then plans with undo, step back after a step down', async () => {
  const p = await page();
  await p.click('nav button[data-tab=plan]');
  assert.match(await p.textContent('main .next'), /Next step: not before \w{3} \d+ \w{3}[\s\S]*checks? to go/);
  assert.equal(await p.locator('main .rule').count(), 0, 'no checks list on the screen');
  assert.equal(await p.locator('main .ladder tr').count(), 6);
  await p.click('main .ladder tr.cur .lmg button');
  assert.match(await p.textContent('#sheet'), /Settle/);
  await p.click('#sheet [data-act=closeSheet]');
  await p.click('[data-act=planEdit]');
  await p.click('#sheet [data-act=planAdd]');
  await p.click('#plTrig button:has-text("Stress")');
  await p.fill('#plText', 'go for a short walk first');
  await p.click('[data-act=planSave]');
  assert.deepEqual((await store(p)).core.plans.map(x => [x.trigger, x.text]), [['Stress', 'go for a short walk first']]);
  assert.match(await p.textContent('#sheet .plan-if'), /stress, then go for a short walk first/i);
  await p.click('#sheet [data-act=closeSheet]');
  assert.match(await p.textContent('main'), /1 of 3/);
  await p.click('[data-act=nextSheet]');
  assert.match(await p.textContent('#sheet'), /Ready to step down\?/);
  await p.click('#readyNow');
  await p.click('#sheet [data-act=advanceGo]');
  assert.equal((await store(p)).core.plan.history.length, 2);
  await p.click('[data-act=nextSheet]');
  await p.click('#sheet [data-act=stepBack]');
  await p.click('#sheet [data-act=stepBackGo]');
  const h = (await store(p)).core.plan.history;
  assert.equal(h[h.length - 1].step, h[0].step, 'back on the first step');
  await p.click('[data-act=nightsOut]');
  assert.match(await p.textContent('#sheet'), /Leaving early is fine/);
  assert.deepEqual(p.errs, []);
  await p.context().close();
});

await check('stats: reasons per kind with Smoked badge, bands and busiest day, tiles, all time, More numbers', async () => {
  const p = await page({ fn: () => {
    if (sessionStorage.getItem('seeded')) return; const s = JSON.parse(localStorage.getItem('exhale.v1') || 'null'); if (!s) return; sessionStorage.setItem('seeded', '1');
    const now = new Date(), at = (dd, h) => { const d = new Date(now); d.setDate(d.getDate() - dd); d.setHours(h, 0, 0, 0); return d.getTime(); };
    const mk = t => { const d = new Date(t); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0'); };
    const put = (l, it) => { const m = s.months[mk(it.t)] = s.months[mk(it.t)] || { u: 0, del: [], s: [], x: [], c: [], b: [], k: [], r: [], n: [], p: [] }; m[l].push(it); };
    s.core.set.quit = at(30, 0);
    const ago = m => Date.now() - m * 6e4;
    for (const [i, tr] of ['Coffee', 'Coffee', 'Stress', ''].entries()) put('s', { id: 's' + i, t: ago(40 - i * 5), e: ago(39 - i * 5), p: 4, d: 0, prod: '', pod: '', mg: 20, tag: tr, trigger: tr });
    put('x', { id: 'x1', t: ago(10), tag: 'Alcohol, With smokers', trigger: 'Alcohol', note: '', hadVape: 'empty', next: '' });
    put('n', { id: 'n1', t: ago(8), trigger: 'Stress' });
    for (const m of Object.values(s.months)) for (const l of ['s', 'x', 'n']) m[l].sort((a, b) => a.t - b.t);
    localStorage.setItem('exhale.v1', JSON.stringify(s));
  } });
  await p.reload();
  await p.click('nav button[data-tab=stats]');
  assert.equal(await p.getAttribute('[data-act=statsK][data-v=s]', 'aria-pressed'), 'true', 'opens on Vaped');
  const rows = () => p.$$eval('main .grp:nth-of-type(1) .bars .l', ls => ls.map(l => l.textContent));
  assert.deepEqual(await rows(), ['Coffee', 'Stress']);
  assert.match(await p.textContent('main'), /1 session had no reason/);
  assert.match(await p.textContent('[data-act=statsK][data-v=x]'), /Smoked\s*1/, 'badge with the count');
  await p.click('[data-act=statsK][data-v=x]');
  assert.deepEqual(await rows(), ['Alcohol', 'With smokers']);
  assert.match(await p.textContent('main'), /1 of 1 when the vape was empty or not with you/);
  assert.doesNotMatch(await p.textContent('main'), /Busiest day/, 'not for a single item');
  await p.click('[data-act=statsK][data-v=n]');
  assert.deepEqual(await rows(), ['Stress']);
  await p.click('[data-act=statsK][data-v=s]');
  assert.match(await p.textContent('main'), /Morning\s*4 to 11[\s\S]*Night\s*23 to 4/);
  assert.match(await p.textContent('main .tiles'), /Smoke-free[\s\S]*Cigarettes: 1 this week/);
  assert.equal(await p.locator('main .wk i').count(), 7);
  await p.click('[data-act=statsP][data-v=all]');
  assert.equal(await p.locator('main .wk i').count(), 28);
  await p.click('[data-act=tab][data-t=more]');
  assert.match(await p.textContent('main'), /Puffs per session[\s\S]*Nicotine this week[\s\S]*Milestones/);
  await p.click('[data-act=back]');
  assert.equal(await p.getAttribute('main section', 'data-screen'), 'stats');
  assert.deepEqual(p.errs, []);
  await p.context().close();
});

await check('my vape: a card per liquid, new pod with undo, count stock, refilled; refill log in More numbers', async () => {
  const p = await page();
  await menu(p, 'vape');
  assert.equal(await p.locator('.vcard').count(), 2);
  assert.match(await p.textContent('.vcard.inuse'), /Citrus[\s\S]*In use[\s\S]*Pod[\s\S]*fitted/);
  const pods = list(await store(p), 'p').length;
  await p.click('.vcard >> nth=1 >> [data-act=vapeNewPod]');
  assert.equal(list(await store(p), 'p').length, pods + 1);
  assert.match(await p.textContent('#toast'), /Fresh coil noted/);
  await p.click('#toast [data-act=undo]');
  assert.equal(list(await store(p), 'p').length, pods);
  await p.click('.vcard >> nth=0 >> [data-act=stockSheet]');
  await p.fill('#stB', '3');
  await p.click('[data-act=stockSave]');
  assert.match(await p.textContent('.vcard >> nth=0'), /about 30 ml/);
  await p.click('.vcard >> nth=1 >> [data-act=vapeRefill]');
  await p.click('[data-act=refillSave]');
  assert.equal(list(await store(p), 'r').length, 1);
  assert.equal(list(await store(p), 'r')[0].pod, 'pod-08', 'refill for that card\'s pod');
  assert.match(await p.textContent('main .vsafe'), /out of reach of children/);
  await p.click('[data-act=tab][data-t=items]');
  assert.equal(await p.textContent('#htitle'), 'Liquids and pods');
  await p.click('nav button[data-tab=stats]');
  await p.click('[data-act=tab][data-t=more]');
  await p.click('[data-act=listRefills]');
  await p.click('#sheet [data-act=delRefill]');
  assert.equal(list(await store(p), 'r').length, 0);
  await p.click('#toast [data-act=undo]');
  assert.equal(list(await store(p), 'r').length, 1);
  assert.deepEqual(p.errs, []);
  await p.context().close();
});

await check('check-in: a prompt row on Today, the questions in a sheet, cigarettes become slips, × holds for the day', async () => {
  const p = await page({ checkin: true });
  assert.equal(await p.locator('.prompt [data-act=ckSheet]').count(), 1);
  assert.match(await p.textContent('.prompt'), /How was yesterday\?\s*about 10 seconds/);
  await p.click('.prompt [data-act=ckSheet]');
  assert.equal(await p.locator('#sheet .ckUrge [aria-pressed=true]').count(), 0, 'no urge default');
  await p.click('#sheet [data-act=ckCig][data-v="1"]');
  await p.click('#sheet .ckflag[data-f=stress]');
  assert.equal(await p.getAttribute('#sheet .ckflag[data-f=stress]', 'aria-pressed'), 'true');
  await p.click('#sheet [data-act=ckSave]');
  const S = await store(p), k = list(S, 'k')[0];
  assert.equal(k.cigs, 1); assert.equal(k.urge, null, 'empty urge saves as not answered'); assert.equal(k.stress, true); assert.equal(k.close, false);
  assert.equal(list(S, 'x').length, 1);
  assert.ok(list(S, 'x')[0].unknownTime);
  assert.equal(await p.locator('.prompt [data-act=ckSheet]').count(), 0);
  await p.click('#toast [data-act=undo]');
  assert.equal(list(await store(p), 'k').length, 0);
  assert.equal(list(await store(p), 'x').length, 0);
  await p.click('.prompt [data-act=ckLater]');
  await p.reload();
  assert.equal(await p.locator('.prompt [data-act=ckSheet]').count(), 0, 'Not now holds for the day');
  assert.deepEqual(p.errs, []);
  await p.context().close();
});

await check('session: the bubble takes over Today, SOS and Log hidden, liquid level drops, short screen still fits', async () => {
  const p = await page();
  await p.click('[data-act=start]');
  assert.equal(await p.locator('main [data-act=sos], main [data-act=logSheet]').count(), 0);
  assert.equal(await p.getAttribute('#bubSkin', 'data-level'), '1.000');
  await p.click('#pad'); await p.click('#pad'); await p.click('#pad');
  assert.equal(await p.getAttribute('#bubSkin', 'data-level'), '0.750');
  assert.match(await p.textContent('#of'), /9 left of about 12/);
  // the number changes in place: one text node, nothing sliding; the glass pops instead (full motion only)
  assert.equal(await p.textContent('#cntBox'), '9');
  assert.equal(await p.locator('#cntBox > *').count(), 0, 'no moving number elements');
  await p.click('#pad');
  assert.ok(await p.evaluate(() => document.getElementById('pad').classList.contains('pop')), 'the bubble pops');
  assert.equal(await p.textContent('#cntBox'), '8');
  await p.click('[data-act=undoPuff]');
  assert.match(await p.textContent('#undoP'), /back to 10/);
  await p.setViewportSize({ width: 360, height: 600 });
  await p.waitForTimeout(300);
  const r = await p.evaluate(() => { const n = document.getElementById('nav').getBoundingClientRect().top, u = document.getElementById('undoP').getBoundingClientRect(), b = document.getElementById('pad').getBoundingClientRect(); return { u: u.bottom <= n, b: b.top > 60 && b.width >= 110 }; });
  assert.deepEqual(r, { u: true, b: true });
  await p.click('[data-act=endSession]');
  await p.click('#sheet [data-act=closeSheet]');
  assert.equal(await p.locator('main [data-act=sos]').count(), 1);
  assert.deepEqual(p.errs, []);
  await p.context().close();
});

await browser.close();
server.close();
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
