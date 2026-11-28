// Loads the <script id="exhale-core"> block from index.html into a fresh VM context and returns ExhaleCore.
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
export function loadCore(tz) {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const m = html.match(/<script id="exhale-core">([\s\S]*?)<\/script>/);
  if (!m) throw new Error('exhale-core script block not found in index.html');
  const ctx = vm.createContext({});
  vm.runInContext(m[1] + '\n;globalThis.ExhaleCore=ExhaleCore;', ctx, { filename: 'index.html#exhale-core' });
  return ctx.ExhaleCore;
}
