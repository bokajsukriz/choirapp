// Aufruf: node version.mjs <Basis> [Stand]. Rot, wenn eine Datei der App-Shell geändert wurde, SW_VERSION aber nicht gestiegen ist.
import { execFileSync } from 'node:child_process';
const [basis, stand = 'HEAD'] = process.argv.slice(2);
const git = (...a) => execFileSync('git', a, { encoding: 'utf8', maxBuffer: 1e8 });
const sw = (r) => { try { return git('show', `${r}:sw.js`); } catch { return ''; } };
const nr = (s) => Number(/SW_VERSION = 'v(\d+)'/.exec(s)?.[1] || 0);
const neu = sw(stand), listen = neu.slice(neu.indexOf('SHELL_REQUIRED = ['), neu.indexOf('const SHELL = ['));
const shell = new Set([...listen.matchAll(/^\s*'\.\/([^']+)'/gm)].map((m) => m[1]).concat('sw.js'));
const betroffen = git('diff', '--name-only', basis, stand).split('\n').filter((f) => shell.has(f));
const a = nr(sw(basis)), b = nr(neu);
if (betroffen.length && b <= a) { console.error(`SW_VERSION steht auf v${b} (Basis v${a}), geändert: ${betroffen.join(', ')}. Bitte „node werkzeug/stempel.mjs“ ausführen.`); process.exit(1); }
console.log(betroffen.length ? `v${a} -> v${b}, in Ordnung` : 'keine Shell-Datei geändert');
