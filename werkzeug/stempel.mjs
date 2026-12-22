// Aufruf: node werkzeug/stempel.mjs [Basis]  → Prüfsummen und SW_VERSION in sw.js nachziehen.
//         node werkzeug/stempel.mjs --pruefen → nur prüfen (rot, wenn etwas nicht passt).
// Die Nummer steigt einmal gegenüber der Basis (sonst origin/main), nicht bei jedem Lauf.
import fs from 'node:fs'; import path from 'node:path'; import { createHash } from 'node:crypto'; import { execFileSync } from 'node:child_process';
const wurzel = path.resolve(import.meta.dirname, '..'), arg = process.argv[2], nurPruefen = arg === '--pruefen';
const datei = path.join(wurzel, 'sw.js'); let sw = fs.readFileSync(datei, 'utf8');
const listen = sw.slice(sw.indexOf('SHELL_REQUIRED = ['), sw.indexOf('const SHELL = ['));
const pfade = [...listen.matchAll(/^\s*'(\.\/[^']+)'/gm)].map((m) => m[1]);
const summe = (p) => createHash('sha256').update(fs.readFileSync(path.join(wurzel, p))).digest('hex').slice(0, 16);
const block = `const SHELL_HASHES = {\n${pfade.map((p) => `  '${p}': '${summe(p)}',`).join('\n')}\n};`;
const alt = /const SHELL_HASHES = \{[^}]*\};/.exec(sw)?.[0];
if (!alt || !pfade.length) { console.error('SHELL_HASHES oder die Dateiliste in sw.js nicht gefunden.'); process.exit(1); }
if (nurPruefen) {
  if (alt !== block) { console.error('Prüfsummen in sw.js passen nicht zu den Dateien. Bitte „node werkzeug/stempel.mjs“ ausführen und sw.js mit einreichen.'); process.exit(1); }
  console.log(`Prüfsummen passen (${pfade.length} Dateien)`); process.exit(0);
}
sw = sw.replace(alt, block);
const nr = (s) => Number(/SW_VERSION = 'v(\d+)'/.exec(s)?.[1] || 0);
let basis = ''; try { basis = execFileSync('git', ['show', `${arg || 'origin/main'}:sw.js`], { cwd: wurzel, encoding: 'utf8', maxBuffer: 1e8 }); } catch { console.warn('Basis nicht gefunden, zähle ab dem jetzigen Stand.'); basis = alt === block ? '' : fs.readFileSync(datei, 'utf8'); }
if (sw !== basis && nr(sw) <= nr(basis)) sw = sw.replace(/SW_VERSION = 'v\d+'/, `SW_VERSION = 'v${nr(basis) + 1}'`);
fs.writeFileSync(datei, sw); console.log(`sw.js: v${nr(sw)}, ${pfade.length} Dateien`);
