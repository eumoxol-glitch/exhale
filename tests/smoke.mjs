// Quick load check: open index.html headless, collect JS errors, switch theme.
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const pw = require(process.env.PLAYWRIGHT_CORE || 'playwright-core');
const url = new URL('../index.html', import.meta.url).href;
const exe = process.env.CHROME_PATH;
const b = await pw.chromium.launch(exe ? { executablePath: exe } : {});
const p = await b.newPage();
const errs = [];
p.on('pageerror', e => errs.push(e.message));
p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
await p.goto(url);
await p.click('[data-act=settings]');
await p.click('[data-act=theme][data-v=aero]');
console.log('theme', await p.evaluate(() => document.documentElement.dataset.theme), await p.evaluate(() => getComputedStyle(document.body).backgroundColor));
await p.reload();
console.log('after reload', await p.evaluate(() => document.documentElement.dataset.theme));
console.log('errors', errs);
await b.close();
