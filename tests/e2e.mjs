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
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.png': 'image/png', '.woff2': 'font/woff2', '.css': 'text/css', '.svg': 'image/svg+xml', '.txt': 'text/plain' };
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
async function restore(p, text) {
  await p.click('[data-act=backup]');
  await p.fill('#rs', text);
  await p.click('[data-act=restore]');
}

await check('first run: no errors, schema v2 stored, every tab renders', async () => {
  const p = await page();
  const S = await store(p);
  assert.equal(S.core.v, 2);
  for (const t of ['today', 'progress', 'plan', 'kit']) {
    await p.click('nav button[data-tab=' + t + ']');
    assert.equal(await p.getAttribute('main section', 'data-screen'), t);
  }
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
  await p.click('nav button[data-tab=today]');
  await p.click('[data-act=slipAsk]');
  await p.click('[data-act=slipGo]');
  await p.click('[data-act=slipNext][data-n="2"]');
  await p.click('#slipTags button:has-text("Stress")');
  await p.click('[data-act=slipTagsSave]');
  await p.click('[data-act=slipVape][data-v=empty]');
  await p.click('[data-act=slipDone][data-save="1"]');
  await p.click('nav button[data-tab=plan]');
  await p.click('[data-act=postpone]');
  await p.click('[data-act=advance]');
  assert.match(await p.textContent('#sheet'), /Not ready yet/);
  assert.equal(await p.getAttribute('#readyNow', 'class'), 'btns', 'secondary while any check is not ready');
  await p.click('[data-act=advanceGo]');
  await p.click('nav button[data-tab=kit]');
  await p.click('[data-act=fitted] >> nth=0');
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
  await p.click('[data-act=backup]');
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
  for (const t of ['today', 'progress', 'plan', 'kit']) await p.click('nav button[data-tab=' + t + ']');
  assert.deepEqual(p.errs, []);
  await p.context().close();
});

await check('migration on load: v1 storage upgraded once, copy kept, reload changes nothing', async () => {
  const raw = JSON.parse(fixture('android-v1-backup.json'));
  const v1 = JSON.stringify({ core: raw.core, months: raw.months });
  const p = await page({ fn: v => { if (!sessionStorage.getItem('seeded')) { localStorage.setItem('exhale.v1', v); sessionStorage.setItem('seeded', '1'); } }, arg: v1 });
  const a = await store(p);
  assert.equal(a.core.v, 2);
  assert.equal(a.core.set.theme, 'aero');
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
  await p.click('nav button[data-tab=progress]');
  await p.click('[data-act=listSessions]');
  await p.click('[data-act=delSession]');
  assert.equal(list(await store(p), 's').length, 0);
  await p.click('#toast [data-act=undo]');
  assert.equal(list(await store(p), 's').length, 1);
  await p.click('#sheet [data-act=closeSheet]');
  await p.click('nav button[data-tab=today]');
  await p.click('[data-act=slipAsk]');
  await p.click('[data-act=slipGo]');
  await p.click('#sheet [data-act=closeSheet]');
  assert.equal(list(await store(p), 'x').length, 1);
  await p.click('#toast [data-act=undo]');
  assert.equal(list(await store(p), 'x').length, 0);
  await p.click('nav button[data-tab=plan]');
  await p.click('[data-act=advance]');
  await p.click('[data-act=advanceGo]');
  assert.equal((await store(p)).core.plan.history.length, 2);
  await p.click('#toast [data-act=undo]');
  assert.equal((await store(p)).core.plan.history.length, 1);
  // the undo button goes away after 6 s
  await p.click('[data-act=postpone]');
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
  // "Not now" holds for the rest of the day: not asked again on reload, the card stays
  await p.reload();
  assert.equal(await p.locator('#sheetbg.open').count(), 0);
  await p.click('nav button[data-tab=progress]');
  assert.equal(await p.locator('[data-act=away]').count(), 1);
  // a new day asks again
  await p.evaluate(() => localStorage.setItem('exhale.awayLater', '2000-01-01'));
  await p.reload();
  assert.equal(await p.locator('#sheetbg.open').count(), 1);
  await p.click('[data-act=awayLater]');
  await p.click('nav button[data-tab=progress]');
  assert.equal(await p.textContent('#fDays'), '16');
  await p.click('[data-act=away]');
  await p.click('[data-act=awayYes]');
  await p.fill('#sheet input[data-day] >> nth=1', '2');
  await p.click('[data-act=awaySave]');
  const S = await store(p);
  assert.equal(S.core.away.length, 0);
  assert.equal(list(S, 'x').length, 2);
  assert.ok(list(S, 'x').every(x => x.unknownTime));
  assert.equal(await p.textContent('#fDays'), '20');
  assert.match(await p.textContent('main'), /Last cigarette 4 days ago/);
  await p.click('#toast [data-act=undo]');
  assert.equal((await store(p)).core.away.length, 1);
  assert.equal(list(await store(p), 'x').length, 0);
  await p.click('[data-act=away]');
  await p.click('[data-act=awayNo]');
  assert.equal(await p.textContent('#fDays'), '21');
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
  assert.ok(loaded.some(f => /Geist/.test(f)), 'Geist loaded: ' + loaded);
  assert.ok(!loaded.some(f => /Nunito|Hind/.test(f)), 'other themes\' fonts not loaded on Dark: ' + loaded);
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

await check('theme switch survives a reload', async () => {
  const p = await page();
  await p.click('[data-act=settings]');
  await p.click('[data-act=theme][data-v=aero]');
  await p.reload();
  assert.equal(await p.evaluate(() => document.documentElement.dataset.theme), 'aero');
  assert.deepEqual(p.errs, []);
  await p.context().close();
});

await check('themes: extras load only for the active theme, and leave again on switching back', async () => {
  const p = await page();
  assert.equal(await p.locator('link[data-theme-css]').count(), 0, 'dark loads no theme files');
  await p.click('[data-act=settings]');
  await p.click('[data-act=theme][data-v=candy]');
  await p.waitForFunction(() => document.documentElement.dataset.theme === 'candy');
  assert.ok(await p.evaluate(() => !!document.querySelector('link[data-theme-css=candy]').sheet), 'stylesheet in before the flip');
  await p.waitForSelector('#scene .sun', { state: 'attached' });
  await p.waitForSelector('main .card .skin svg', { state: 'attached' });
  assert.ok(await p.evaluate(() => !!window.ExhaleThemes.candy.skins.start), 'candy skins loaded');
  assert.equal(await p.evaluate(() => getComputedStyle(document.documentElement).backgroundColor), 'rgb(226, 76, 0)');
  await p.click('[data-act=theme][data-v=aero]');
  await p.waitForSelector('#scene .aur', { state: 'attached' });
  await p.waitForSelector('main .card .skin svg', { state: 'attached' });
  assert.equal(await p.locator('link[data-theme-css=candy]').count(), 0);
  await p.click('[data-act=theme][data-v=main]');
  await p.waitForFunction(() => document.documentElement.dataset.theme === 'main');
  assert.equal(await p.locator('link[data-theme-css], script[data-theme-js]').count(), 0);
  assert.equal(await p.locator('#scene > *').count(), 0);
  assert.equal(await p.locator('.skin svg').count(), 0, 'Dark has no skins');
  assert.equal(await p.locator('#theme-defs > *').count(), 0);
  assert.deepEqual(p.errs, []);
  await p.context().close();
});

await check('themes: a saved theme is on before the first paint, with its stylesheet', async () => {
  const p = await page({ fn: () => {
    document.addEventListener('DOMContentLoaded', () => {
      const l = document.querySelector('link[data-theme-css]');
      window.__first = { theme: document.documentElement.dataset.theme, sheet: !!(l && l.sheet), bg: getComputedStyle(document.documentElement).backgroundColor };
    });
  } });
  await p.click('[data-act=settings]');
  await p.click('[data-act=theme][data-v=candy]');
  await p.waitForFunction(() => document.documentElement.dataset.theme === 'candy');
  await p.reload();
  assert.deepEqual(await p.evaluate(() => window.__first), { theme: 'candy', sheet: true, bg: 'rgb(226, 76, 0)' });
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
  await p.click('[data-act=settings]');
  await p.click('[data-act=motionSheet]');
  await p.click('[data-act=motion][data-v=reduce]');
  assert.equal(await p.evaluate(() => document.documentElement.dataset.motion), 'reduce');
  await p.reload();
  assert.equal(await p.evaluate(() => document.documentElement.dataset.motion), 'reduce', 'kept, and set before first paint');
  assert.equal((await store(p)).core.set.motion, 'reduce');
  await p.context().close();
  const q = await page({ fn: () => { window.ExhaleNative = { insets: () => '{"t":0,"r":0,"b":0,"l":0}', barIcons: () => {}, theme: j => { window.__pal = JSON.parse(j); },
    canOverlay: () => true, version: () => 'test', saveFile: () => true, session: () => {}, takeQueue: () => '[]', reducedMotion: () => true }; } });
  assert.equal(await q.evaluate(() => document.documentElement.dataset.motion), 'reduce');
  await q.click('[data-act=settings]');
  await q.click('[data-act=theme][data-v=candy]');
  await q.waitForFunction(() => window.__pal && window.__pal.theme === 'candy');
  assert.equal(await q.evaluate(() => window.__pal.colors.bg), '#FFE24C00', 'bubble palette follows the theme');
  assert.deepEqual(q.errs, []);
  await q.context().close();
});

await check('help: urgent row, 112, 116 117 and the chosen poison centre as tel: links', async () => {
  const p = await page();
  await p.click('[data-act=help]');
  assert.equal(await p.textContent('#htitle'), 'Help');
  assert.ok(!(await p.isVisible('.hdr [data-act=help]')), 'no ? on Help itself');
  assert.ok(await p.isVisible('.hdr [data-act=settings]'));
  const hrefs = () => p.$$eval('main a[href^="tel:"]', as => as.map(a => a.getAttribute('href')));
  assert.deepEqual([...new Set(await hrefs())], ['tel:022819240', 'tel:08008313131', 'tel:112', 'tel:116117']);
  assert.match(await p.textContent('main .urgent-top'), /Swallowed e-liquid\?[\s\S]*Bonn[\s\S]*24 h[\s\S]*0228 19240/);
  await p.click('[data-act=urgentSheet]');
  assert.match(await p.textContent('#sheet'), /If a pet swallows it, call a vet now/);
  await p.click('#sheet [data-act=closeSheet]');
  await p.click('[data-act=poisonSheet]');
  await p.selectOption('#sGI', 'muenchen');
  await p.click('[data-act=poisonSave]');
  assert.ok((await hrefs()).includes('tel:08919240'));
  assert.doesNotMatch(await p.textContent('main .urgent-top'), /24 h/, 'only for confirmed centres');
  assert.equal((await store(p)).core.set.poison, 'muenchen');
  await p.click('[data-act=back]');
  assert.equal(await p.getAttribute('main section', 'data-screen'), 'today');
  assert.deepEqual(p.errs, []);
  await p.context().close();
});

await check('today: said no, refilled, More, slip needs a confirm; old tab names map to the new tabs', async () => {
  const p = await page({ fn: () => { if (!sessionStorage.getItem('seeded')) { localStorage.setItem('exhale.tab', 'free'); sessionStorage.setItem('seeded', '1'); } } });
  assert.equal(await p.getAttribute('main section', 'data-screen'), 'progress', 'saved "free" opens Progress');
  await p.click('nav button[data-tab=today]');
  assert.match(await p.textContent('.headline'), /smoke-free/);
  assert.match(await p.textContent('.start'), /Guide: about 12 puffs/);
  await p.click('[data-act=saidNo]');
  assert.equal(list(await store(p), 'n').length, 1);
  await p.click('#toast [data-act=undo]');
  assert.equal(list(await store(p), 'n').length, 0);
  await p.click('[data-act=refill]');
  const [r] = list(await store(p), 'r');
  assert.ok(r && r.ml > 0 && r.liquid, 'refill logged for the liquid in use');
  await p.click('[data-act=slipAsk]');
  assert.equal(list(await store(p), 'x').length, 0, 'nothing logged before the confirm');
  await p.click('#sheet [data-act=closeSheet]');
  assert.equal(list(await store(p), 'x').length, 0, 'cancel logs nothing');
  // the slide: drag the knob to the end
  await p.click('[data-act=slipAsk]');
  const k = await p.locator('#cslide .knob').boundingBox(), t = await p.locator('#cslide').boundingBox();
  await p.mouse.move(k.x + 20, k.y + 20); await p.mouse.down();
  await p.mouse.move(t.x + t.width - 10, k.y + 20, { steps: 8 }); await p.mouse.up();
  assert.equal(list(await store(p), 'x').length, 1, 'slide logs it');
  await p.click('#sheet [data-act=closeSheet]');
  // More sheet (shown when the row is folded) reaches the same actions
  await p.evaluate(() => document.querySelector('[data-act=more]').click());
  await p.click('#sheet [data-act=saidNo]');
  assert.equal(list(await store(p), 'n').length, 1);
  assert.equal(await p.locator('#sheetbg.open').count(), 0, 'More closes after the action');
  // no coloured status dots anywhere on Today
  assert.equal(await p.locator('main .dot, header .dot').count(), 0);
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
  await p.click('[data-act=slipAsk]');
  await p.click('[data-act=slipGo]');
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
  // SOS: kind is optional and recorded; moving counts as eased
  await p.click('[data-act=sos]');
  await p.click('#sos [data-act=sosKind][data-v=vape]');
  await p.click('#sos [data-act=sosMove]');
  const [c] = list(await store(p), 'c');
  assert.equal(c.outcome, 'eased'); assert.equal(c.kind, 'vape');
  // refill sheet with an amount
  await p.evaluate(() => { const b = document.createElement('button'); b.dataset.act = 'refillSheet'; b.id = 'rfTest'; document.body.appendChild(b); });
  await p.click('#rfTest');
  await p.click('#rfMl [data-v="1.5"]');
  await p.click('[data-act=refillSave]');
  assert.equal(list(await store(p), 'r')[0].ml, 1.5);
  assert.deepEqual(p.errs, []);
  await p.context().close();
});

await check('plan: if-then plans add and remove with undo, step back after a step down', async () => {
  const p = await page();
  await p.click('nav button[data-tab=plan]');
  assert.match(await p.textContent('main'), /Ready to step down\?/);
  await p.click('[data-act=planAdd]');
  await p.click('#plTrig button:has-text("Stress")');
  await p.fill('#plText', 'go for a short walk first');
  await p.click('[data-act=planSave]');
  assert.deepEqual((await store(p)).core.plans.map(x => [x.trigger, x.text]), [['Stress', 'go for a short walk first']]);
  assert.match(await p.textContent('main .plan-if'), /stress, then go for a short walk first/i);
  await p.click('#readyNow');
  await p.click('#sheet [data-act=advanceGo]');
  assert.equal((await store(p)).core.plan.history.length, 2);
  await p.click('[data-act=stepBack]');
  await p.click('#sheet [data-act=stepBackGo]');
  const h = (await store(p)).core.plan.history;
  assert.equal(h[h.length - 1].step, h[0].step, 'back on the first step');
  await p.click('[data-act=nightsOut]');
  assert.match(await p.textContent('#sheet'), /Leaving early is fine/);
  assert.deepEqual(p.errs, []);
  await p.context().close();
});

await check('kit: pod tiles, stock count, refill log with remove and undo', async () => {
  const p = await page();
  await p.click('nav button[data-tab=kit]');
  assert.equal(await p.locator('.podt').count(), 2);
  await p.click('.podt >> nth=1');
  assert.match(await p.textContent('[data-act=fitted]'), /New pod in the 0\.8/);
  await p.click('[data-act=stockSheet] >> nth=0');
  await p.fill('#stB', '3');
  await p.click('[data-act=stockSave]');
  assert.match(await p.textContent('main'), /3 bottles/);
  await p.click('.sticky [data-act=refillSheet]');
  await p.click('[data-act=refillSave]');
  assert.equal(list(await store(p), 'r').length, 1);
  await p.click('[data-act=delRefillAsk]');
  await p.click('#sheet [data-act=delRefill]');
  assert.equal(list(await store(p), 'r').length, 0);
  await p.click('#toast [data-act=undo]');
  assert.equal(list(await store(p), 'r').length, 1);
  assert.match(await p.textContent('main .foot'), /out of reach of children/);
  assert.deepEqual(p.errs, []);
  await p.context().close();
});

await check('check-in card: shown until saved, no urge preselected, cigarettes become slips, Start is a bar meanwhile', async () => {
  const p = await page({ checkin: true });
  await p.setViewportSize({ width: 411, height: 839 });
  await p.reload();
  assert.equal(await p.locator('.ckin').count(), 1);
  assert.ok(!(await p.evaluate(() => document.getElementById('app').classList.contains('ckin-row'))), 'full card fits at 411x839');
  assert.equal(await p.locator('.ckUrge [aria-pressed=true]').count(), 0, 'no urge default');
  assert.ok(await p.evaluate(() => document.getElementById('app').classList.contains('ckin-open')));
  assert.equal(await p.evaluate(() => document.querySelector('.start').getBoundingClientRect().height), 64);
  await p.click('[data-act=ckCig][data-v="1"]');
  assert.equal(await p.getAttribute('.ckin .ckflag[data-f=stress]', 'aria-label'), 'Stressful day');
  await p.click('.ckin .ckflag[data-f=stress]');
  assert.equal(await p.getAttribute('.ckin .ckflag[data-f=stress]', 'aria-pressed'), 'true');
  await p.click('[data-act=ckSave]');
  const S = await store(p), k = list(S, 'k')[0];
  assert.equal(k.cigs, 1); assert.equal(k.urge, null, 'empty urge saves as not answered'); assert.equal(k.stress, true); assert.equal(k.close, false);
  assert.equal(list(S, 'x').length, 1);
  assert.ok(list(S, 'x')[0].unknownTime);
  assert.equal(await p.locator('.ckin').count(), 0);
  await p.click('#toast [data-act=undo]');
  assert.equal(list(await store(p), 'k').length, 0);
  assert.equal(list(await store(p), 'x').length, 0);
  // a short screen: the card becomes one row that opens the same questions in a sheet
  await p.setViewportSize({ width: 412, height: 640 });
  await p.waitForFunction(() => document.getElementById('app').classList.contains('ckin-row'));
  await p.click('.ckin [data-act=ckSheet]');
  await p.click('#sheet [data-act=ckPick][data-v="2"]');
  await p.click('#sheet [data-act=ckSave]');
  assert.equal(list(await store(p), 'k')[0].urge, 2);
  await p.click('#toast [data-act=undo]');
  await p.setViewportSize({ width: 411, height: 839 });
  await p.click('.ckin .ckform [data-act=ckLater]');
  await p.reload();
  assert.equal(await p.locator('.ckin').count(), 0, 'Not now holds for the day');
  assert.deepEqual(p.errs, []);
  await p.context().close();
});

await browser.close();
server.close();
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
