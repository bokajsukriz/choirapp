// Aufruf: node pruefen.mjs [App-Ordner]. Startet die App headless, wertet Selbsttests und Startfehler aus.
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { createRequire } from 'node:module'; import { execSync } from 'node:child_process';
const req = createRequire(import.meta.url); let pw; try { pw = req('playwright'); } catch { pw = req(execSync('npm root -g').toString().trim() + '/playwright'); }
const root = path.resolve(process.argv[2] || '.'), t0 = Date.now(), sec = () => ((Date.now() - t0) / 1000).toFixed(1) + ' s';
const mime = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.woff2': 'font/woff2', '.mp3': 'audio/mpeg' };
const srv = http.createServer((q, r) => { let p = decodeURIComponent(new URL(q.url, 'http://x').pathname); if (p.endsWith('/')) p += 'index.html'; fs.readFile(path.join(root, path.normalize(p)), (e, b) => { r.writeHead(e ? 404 : 200, { 'content-type': mime[path.extname(p)] || 'application/octet-stream' }); r.end(e ? '' : b); }); });
await new Promise((ok) => srv.listen(0, '127.0.0.1', ok)); const base = `http://127.0.0.1:${srv.address().port}/`;
const browser = await pw.chromium.launch(), fehler = [];
const erwartet = /\[notiz\] Error: Testfehler/;
try {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } }); const log = [];
  page.on('pageerror', (e) => fehler.push('Ausnahme: ' + e.message));
  page.on('console', (m) => { const x = m.text(); log.push(x); if (/Content Security Policy|✗|fehlgeschlagen:|abgebrochen/.test(x) && !erwartet.test(x)) fehler.push(x.slice(0, 300)); });
  await page.goto(base); await page.waitForFunction(() => window.__chorBooted === true, null, { timeout: 20000 }).catch(() => fehler.push('App ist nach 20 s nicht gestartet'));
  console.log('Start', sec());
  if (!fehler.length) {
    // Die automatischen Läufe beim Start abwarten (letzter: Normalisierungs-Worker)
    for (let i = 0; i < 240 && !log.some((x) => x.includes('[Selbsttest Normalisierungs-Worker]')); i++) await page.waitForTimeout(500);
    console.log('Selbsttests', sec()); for (const x of log.filter((x) => /Selbsttest/.test(x))) console.log('  ' + x.slice(0, 120));
    if (!log.some((x) => x.includes('[Selbsttest Normalisierungs-Worker]'))) fehler.push('Selbsttests nicht fertig geworden');
  }
  // Offline-Neustart: findet jede Datei, die in der Liste in sw.js fehlt.
  if (!fehler.length) {
    await page.evaluate(() => navigator.serviceWorker.ready); await page.waitForTimeout(500);
    await page.context().setOffline(true); await page.reload();
    await page.waitForFunction(() => window.__chorBooted === true, null, { timeout: 10000 }).catch(() => fehler.push('App startet offline nicht (Datei in sw.js vergessen?)'));
    await page.context().setOffline(false); console.log('Offline-Neustart', sec());
  }
  await page.close();
  for (const [f, api] of [['uebe-lab.html', ''], ['metronom.html', ''], ['piano.html', 'piano'], ['einsingen.html', 'einsingen'], ['licks.html', 'licks']]) {
    const p = await browser.newPage(); p.on('pageerror', (e) => fehler.push(`${f}: ${e.message}`)); await p.goto(base + f); await p.waitForTimeout(300);
    if (api && process.env.TOOLS) { const r = await p.evaluate((a) => window[a].selfCheck(), api).catch((e) => 'FEHLER ' + e.message); console.log(`  ${f}`, JSON.stringify(r)?.slice(0, 120)); }
    await p.close();
  }
  console.log('Tool-Seiten', sec());
} finally { await browser.close(); srv.close(); }
if (fehler.length) { console.error(`${fehler.length} Fehler:`); fehler.slice(0, 20).forEach((f) => console.error(' - ' + f)); process.exit(1); }
console.log('Alles in Ordnung', sec());
