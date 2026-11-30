// Loads the <script id="exhale-sun"> block from index.html into a fresh VM context and returns ExhaleSun.
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
export function loadSun() {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const m = html.match(/<script id="exhale-sun">([\s\S]*?)<\/script>/);
  if (!m) throw new Error('exhale-sun script block not found in index.html');
  const ctx = vm.createContext({});
  vm.runInContext(m[1] + '\n;globalThis.ExhaleSun=ExhaleSun;', ctx, { filename: 'index.html#exhale-sun' });
  return ctx.ExhaleSun;
}
