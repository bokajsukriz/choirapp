// Aufruf: node werkzeug/sicherung-test.mjs [App-Ordner]
// Sicherungs-Rundreise mit erfundenen Daten: füllen, sichern, auf ein leeres
// Gerät einspielen, vergleichen, noch einmal einspielen. Dazu beschädigte,
// abgeschnittene und unvollständige Sicherungen. Läuft im echten Browser gegen
// die echten Funktionen; app.js bekommt nur für diesen Test einen Zugang.
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { createRequire } from 'node:module'; import { execSync } from 'node:child_process';
const req = createRequire(import.meta.url); let pw; try { pw = req('playwright'); } catch { pw = req(execSync('npm root -g').toString().trim() + '/playwright'); }
const root = path.resolve(process.argv[2] || '.');
const mime = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.woff2': 'font/woff2' };
const ZUGANG = `\nwindow.__t = { buildBackupParts, readBackupFile, restoreBackup, writeAutoBackup, autoBackupRotation, fileRecord, createPlaceholderSong, newPlaylist, normalizeRoutine, playlistToText, parsePlaylistText, saveSettings, DB, get settings() { return settings; } };\n`;
const srv = http.createServer((q, r) => {
  let p = decodeURIComponent(new URL(q.url, 'http://x').pathname); if (p.endsWith('/')) p += 'index.html';
  fs.readFile(path.join(root, path.normalize(p)), (e, b) => {
    if (!e && p === '/app.js') { const s = b.toString(), at = s.lastIndexOf('\nboot()'); 
      // Ohne die Selbsttests beim Start (die laufen in pruefen.mjs): Sie legen kurz eigene Datensätze an.
      b = (s.slice(0, at) + ZUGANG + s.slice(at)).replace('if (shouldAutoRunSelfTests())', 'if (false)'); }
    r.writeHead(e ? 404 : 200, { 'content-type': mime[path.extname(p)] || 'application/octet-stream' }); r.end(e ? '' : b);
  });
});
await new Promise((ok) => srv.listen(0, '127.0.0.1', ok));
const base = `http://127.0.0.1:${srv.address().port}/`;
const browser = await pw.chromium.launch();
const fehler = []; let zahl = 0;
const pruefe = (ok, text) => { zahl++; if (!ok) fehler.push(text); };
const gleich = (a, b, text) => pruefe(JSON.stringify(a) === JSON.stringify(b), `${text}\n     ist:  ${JSON.stringify(a)?.slice(0, 400)}\n     soll: ${JSON.stringify(b)?.slice(0, 400)}`);
const ALLES = { loops: true, notes: true, lyricsNotes: true, playlists: true, settings: true, practice: true, recordings: true, songAudio: true };

async function geraet() {
  const ctx = await browser.newContext({ serviceWorkers: 'block', locale: 'de-DE' }); const page = await ctx.newPage();
  page.on('pageerror', (e) => fehler.push('Ausnahme: ' + e.message));
  await page.goto(base); await page.waitForFunction(() => window.__chorBooted === true && window.__t);
  // Rückfragen beim Einspielen bestätigen
  await page.evaluate(() => setInterval(() => { const ok = document.querySelector('#dlg-ok'); if (ok?.offsetParent) ok.click(); }, 30));
  await page.evaluate(() => {
    const T = window.__t;
    window.ton = (n, sek = 0.1) => { // kurze, je `n` verschiedene WAV-Datei
      const len = Math.round(8000 * sek), v = new DataView(new ArrayBuffer(44 + len)); const w = (o, s) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
      w(0, 'RIFF'); v.setUint32(4, 36 + len, true); w(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, 8000, true); v.setUint32(28, 8000, true); v.setUint16(32, 1, true); v.setUint16(34, 8, true); w(36, 'data'); v.setUint32(40, len, true);
      for (let i = 0; i < len; i++) v.setUint8(44 + i, 128 + Math.round(90 * Math.sin(i * n / 9))); return new Blob([v], { type: 'audio/wav' });
    };
    window.pdf = (text) => new Blob([`%PDF-1.4\n${text}\n%%EOF`], { type: 'application/pdf' });
    let nr = 0;
    window.ablegen = async (blob, name) => { const key = `t${Date.now()}${nr++}`; await T.DB.filePut(await T.fileRecord(key, blob, name)); return key; };
    window.sichern = async (opts) => { const { parts, counts } = await T.buildBackupParts(opts, () => {}); return { text: await new Blob(parts).text(), fehlt: counts.missing }; };
    window.einspielen = async (text) => { const { data, truncated, ...audio } = await T.readBackupFile(new File([text], 'x.json')); await T.restoreBackup(data, audio, { truncated }); return truncated; };
    // Bestand ohne Kennungen, Dateien als Prüfsumme — so vergleichbar zwischen Geräten
    window.bestand = async () => {
      const list = (type) => T.DB.metaByType(type);
      const sha = async (key) => { const f = await T.DB.fileGet(key); if (!f) return 'FEHLT'; return [...new Uint8Array(await crypto.subtle.digest('SHA-256', f.data))].slice(0, 6).join('.'); };
      const songs = await list('song'), titel = (r) => songs.find((s) => s.id === r.songId)?.title || `(ohne Song) ${r.songTitle}`, recs = await list('recording'), out = {};
      out.songs = []; for (const s of songs) out.songs.push([s.title, s.artist || null, s.lyrics || null, (await Promise.all(s.tracks.map(async (x) => [x.voice, x.fileName, await sha(x.fileKey)].join()))).sort(), (await Promise.all(s.scores.map(async (x) => [x.fileName, !!x.own, await sha(x.fileKey)].join()))).sort()]);
      out.recs = []; for (const r of recs) out.recs.push([titel(r), r.name, r.voice, r.createdAt, r.trimStart ?? null, r.trimEnd ?? null, r.anchor || null, await sha(r.fileKey)]);
      out.pakete = (await list('recChain')).map((c) => [c.name, c.recIds.map((id) => recs.find((r) => r.id === id)?.createdAt || '?')]);
      out.loops = (await list('loop')).map((l) => [titel(l), l.name, l.start, l.end]);
      out.texte = [...await list('note'), ...await list('lyricsNote')].map((n) => [n.type, titel(n), n.text]);
      out.setlisten = (await list('playlist')).map((p) => [p.name, p.songTitles, p.note, p.favorite]);
      out.programme = (await list('routine')).map((r) => [r.scope, r.steps]);
      for (const k of Object.keys(out)) out[k].sort((a, b) => JSON.stringify(a) < JSON.stringify(b) ? -1 : 1); return out;
    };
  });
  return page;
}
const laeufe = {
  async rundreise() {
    const alt = await geraet();
    const { text, soll } = await alt.evaluate(async (ALLES) => {
      const T = window.__t, DB = T.DB, tag = (n) => new Date(Date.UTC(2026, 0, n, 18)).toISOString();
      const lied = async (title, stimmen) => { const s = await T.createPlaceholderSong(title); s.artist = 'Volkslied "alt" \\'; s.lyrics = 'Zeile „eins"\n\nZeile zwei 🎵'; let n = title.length; for (const v of stimmen) { const b = ton(n++); s.tracks.push({ voice: v, label: v, fileName: `${title}-${v}.wav`, fileKey: await ablegen(b, v), size: b.size, durationSec: null }); } await DB.metaPut(s); return s; };
      const a = await lied('Der Mond ist aufgegangen', ['SOP', 'ALT', 'OTHER', 'OTHER']); a.tracks[3].fileName = 'zweite.wav';
      for (const [name, own] of [['Noten.pdf', false], ['Meine.pdf', true]]) { const b = pdf(name); a.scores.push({ fileName: name, fileKey: await ablegen(b, name), size: b.size, ...(own ? { own } : {}) }); } await DB.metaPut(a);
      const b = await lied('1. Advent', ['FULL']);
      const rec = async (song, name, n, extra) => { const x = ton(n, 1); const id = 'r' + n; await DB.metaPut({ key: `recording:${id}`, type: 'recording', id, songId: song?.id || null, songTitle: song?.title || 'Fehlendes Lied', name, voice: 'ALT', fileKey: await ablegen(x, name), mimeType: 'audio/wav', duration: 1, size: x.size, createdAt: tag(n), ...extra }); return id; };
      // zwei RECs mit gleichem Namen im selben Song — beide müssen ankommen
      const r = [await rec(a, 'REC 2', 2, { trimStart: 0.2, trimEnd: 0.8, anchor: { voice: 'SOP', pos: 12.5, rate: 0.85, lat: 0.1 } }), await rec(a, 'REC 2', 3), await rec(null, 'Waise', 4)];
      await DB.metaPut({ key: 'recChain:k', type: 'recChain', id: 'k', songId: a.id, songTitle: a.title, name: 'Ganz', recIds: r.slice(0, 2), createdAt: tag(5) });
      let n = 0; for (const [song, name, start, end] of [[a, 'Abschnitt 2', 1, 2], [a, 'Abschnitt 2', 5, 6.25], [b, 'Schluss', 0.5, 9]]) await DB.metaPut({ key: `loop:l${n}`, type: 'loop', id: `l${n++}`, songId: song.id, songTitle: song.title, name, start, end, createdAt: tag(1) });
      for (const type of ['note', 'lyricsNote']) await DB.metaPut({ key: `${type}:x`, type, id: 'x', songId: a.id, songTitle: a.title, text: `**${type}** "audioBase64":"Falle" \\`, updatedAt: tag(6) });
      // Feste Kennungen: Die Reihenfolge entscheidet, welche der beiden „(2)“ bekommt.
      await DB.metaPut({ ...T.newPlaylist('Auftritt', [a.title, b.title]), key: 'playlist:t1', id: 't1', note: 'schwarz', favorite: true });
      await DB.metaPut({ ...T.newPlaylist('auftritt', [b.title]), key: 'playlist:t2', id: 't2' });
      await DB.metaPutMany([T.normalizeRoutine({ scope: 'loops', targetId: a.id, steps: [{ reps: 4, rate: 0.7, voice: 'ALT' }] })]);
      await T.saveSettings({ myVoices: ['ALT'], lyricsFontSize: 23, language: 'en' });
      const s = await sichern(ALLES); return { text: s.text, soll: await bestand() };
    }, ALLES);
    // „auftritt" heißt nach dem Einspielen „auftritt (2)": gleicher Name, andere Lieder
    soll.setlisten = soll.setlisten.map((p) => (p[0] === 'auftritt' ? ['auftritt (2)', ...p.slice(1)] : p)).sort((x, y) => (JSON.stringify(x) < JSON.stringify(y) ? -1 : 1));
    const neu = await geraet();
    await neu.evaluate((t) => einspielen(t), text);
    const eins = await neu.evaluate(() => bestand());
    for (const k of Object.keys(soll)) gleich(eins[k], soll[k], `Rundreise: ${k} weicht ab`);
    gleich(await neu.evaluate(() => [__t.settings.lyricsFontSize, __t.settings.language, __t.settings.myVoices]), [23, 'en', ['ALT']], 'Rundreise: Einstellungen');
    // Zweites Einspielen legt nichts doppelt an und überschreibt eigene Einstellungen nicht
    await neu.evaluate((t) => __t.saveSettings({ lyricsFontSize: 15 }).then(() => einspielen(t)), text);
    gleich(await neu.evaluate(() => bestand()), eins, 'Zweites Einspielen verändert den Bestand');
    gleich(await neu.evaluate(() => __t.settings.lyricsFontSize), 15, 'Zweites Einspielen überschreibt eine geänderte Einstellung');
    // Fehlende Stimme wird ergänzt, vorhandene bleiben
    await neu.evaluate(async () => { const s = (await __t.DB.metaByType('song')).find((x) => x.tracks.length === 4); s.tracks = s.tracks.filter((x) => x.voice !== 'ALT'); await __t.DB.metaPut(s); });
    await neu.evaluate((t) => einspielen(t), text);
    gleich((await neu.evaluate(() => bestand())).songs, eins.songs, 'Fehlende Stimme nicht ergänzt');
    // Abgeschnitten: was lesbar ist, kommt an
    const rest = await geraet();
    const kurz = await rest.evaluate((t) => einspielen(t), text.slice(0, Math.floor(text.length * 0.6))); const teil = await rest.evaluate(() => bestand());
    pruefe(kurz === true, 'Abgeschnittene Sicherung nicht als unvollständig erkannt');
    gleich([teil.loops, teil.texte, teil.setlisten], [soll.loops, soll.texte, soll.setlisten], 'Abgeschnittene Sicherung: Texte und Loops fehlen');
  },
  async beschaedigt() {
    const p = await geraet();
    const r = await p.evaluate(async () => {
      const b64 = (b) => new Promise((ok) => { const f = new FileReader(); f.onload = () => ok(f.result.split(',')[1]); f.readAsDataURL(b); });
      const gut = await b64(ton(5)), rec = (name, audioBase64, x = {}) => ({ name, songTitle: 'Shenandoah', audioBase64, mimeType: 'audio/wav', duration: 1, createdAt: '2026-01-02T10:00:00.000Z', ...x });
      await einspielen(JSON.stringify({ format: 'chor-app-backup', version: 1,
        loops: [null, 5, { songTitle: 7, name: 'x', start: 0, end: 1 }, { songTitle: 'Shenandoah', name: 'gut', start: 1, end: 2 }], notes: [null], lyricsNotes: ['x'], playlists: [null, { name: 'Liste', songTitles: ['Shenandoah', 4] }], routines: [null],
        recordings: [null, rec('kaputt', '!!!kein Base64!!!'), rec('falsch', btoa('kein Ton, nur Text')), rec('gut', gut, { trimStart: 0.2, trimEnd: 1.04 })], recChains: [null],
        songAudio: [null, { title: 'x'.repeat(400), tracks: [{ voice: 'SOP', audioBase64: gut }] }, { title: 'Kaputt', tracks: { a: 1 }, scores: 'nein' }, { title: 'Shenandoah', tracks: [null, { voice: 'SOP', audioBase64: '%%%' }, { voice: 'ALT', audioBase64: gut }] }] }));
      return bestand();
    });
    gleich([r.loops.length, r.recs.map((x) => x[1]), r.recs[0]?.[5], r.songs.map((s) => [s[0], s[3].length]), r.setlisten.map((x) => x[1])], [1, ['gut'], 1, [['Shenandoah', 1]], [['Shenandoah']]], 'Beschädigte Einträge: Gutes nicht vollständig übernommen');
    // Eine fehlende Datei verhindert die Sicherung nicht, wird aber genannt
    const f = await p.evaluate(async (ALLES) => { const s = await __t.createPlaceholderSong('Fehlt'); s.tracks.push({ voice: 'BASS', fileName: 'weg.wav', fileKey: 'gibtsnicht', size: 9 }); await __t.DB.metaPut(s); const b = await sichern(ALLES); return [b.fehlt.length, JSON.parse(b.text).recordings.length]; }, ALLES);
    gleich(f, [1, 1], 'Fehlende Datei: Sicherung bricht ab oder verschweigt sie');
  },
  async setlisteAlsText() {
    const p = await geraet();
    const r = await p.evaluate(() => { const T = __t, hin = ['1. Advent', '#1 Hit', '99 Luftballons', '- Strich', '(2) Klammer', '3 - 2 - 1']; return [T.parsePlaylistText(T.playlistToText({ name: 'L', songTitles: hin }), null).titles, T.parsePlaylistText('# L\n1. A\n2) B\n- C\nD', null).titles]; });
    gleich(r, [['1. Advent', '#1 Hit', '99 Luftballons', '- Strich', '(2) Klammer', '3 - 2 - 1'], ['A', 'B', 'C', 'D']], 'Setliste als Text');
  },
  async grosseDatei() {
    // Über der Stückgröße beim Kodieren: Inhalt muss Byte für Byte stimmen.
    const p = await geraet();
    gleich(await p.evaluate(async () => {
      const kopf = new Uint8Array(await ton(3).arrayBuffer()), roh = new Uint8Array(30 * 1024 * 1024 + 1); for (let i = 0; i < roh.length; i += 65536) crypto.getRandomValues(roh.subarray(i, Math.min(roh.length, i + 65536))); roh.set(kopf);
      const b = new Blob([roh], { type: 'audio/wav' }); await __t.DB.metaPut({ key: 'recording:g', type: 'recording', id: 'g', songId: null, songTitle: 'G', name: 'G', fileKey: await ablegen(b, 'g'), mimeType: 'audio/wav', duration: 60, size: b.size, createdAt: '2026-01-01T00:00:00.000Z' });
      const vorher = (await bestand()).recs[0].at(-1), { text } = await sichern({ recordings: true }); await __t.DB.metaDelete('recording:g'); await einspielen(text); return (await bestand()).recs[0]?.at(-1) === vorher;
    }), true, 'Große Datei kommt verändert zurück');
  },
  // Sicherung von früher: Stimmen mit Zusatz in Klammern stehen dort falsch.
  async alteStimmen() {
    const p = await geraet();
    gleich(await p.evaluate(async () => {
      const b64 = async (n) => { const b = new Uint8Array(await ton(n).arrayBuffer()); let s = ''; for (const x of b) s += String.fromCharCode(x); return btoa(s); };
      const [a, b, c] = await Promise.all([b64(3), b64(4), b64(5)]);
      const text = JSON.stringify({ format: 'chor-app-backup', version: 1, songs: [{ title: 'Kanon', voices: ['FULL', 'OTHER'] }],
        songAudio: [{ title: 'Kanon', tracks: [{ voice: 'FULL', fileName: 'Kanon ALT (mit Zusatz).wav', mimeType: 'audio/wav', audioBase64: a }, { voice: 'OTHER', fileName: 'Kanon BASS (mit Zusatz).wav', mimeType: 'audio/wav', audioBase64: b }] }],
        recordings: [{ name: 'R', songTitle: 'Kanon', audioBase64: c, mimeType: 'audio/wav', duration: 1, createdAt: '2026-01-02T10:00:00.000Z', anchor: { voice: 'FULL', pos: 0, rate: 1 } }] });
      await einspielen(text); await einspielen(text);
      return [(await __t.DB.metaByType('song'))[0].tracks.map((x) => x.voice).sort(), (await __t.DB.metaByType('recording')).map((x) => x.anchor?.voice)];
    }), [['ALT', 'BASS'], ['ALT']], 'Alte Stimmen aus einer Sicherung');
  },
  // Eigene Sounds des Groove Labs: gleiche Kennung, gleicher Ton, nichts doppelt.
  async eigeneSounds() {
    const [p, q] = await Promise.all([geraet(), geraet()]);
    const sounds = (seite) => seite.evaluate(async () => Promise.all((await __t.DB.metaByType('labSample')).sort((a, b) => a.key.localeCompare(b.key)).map(async (r) => { const f = await __t.DB.fileGet(r.key); return [r.key, r.data, f.mime, [...new Uint8Array(await crypto.subtle.digest('SHA-256', f.data))].join()]; })));
    const sig = await p.evaluate(async () => {
      for (const n of [1, 2]) { const b = ton(n + 2), key = `labSample:s${n}`; await __t.DB.putFileAndMeta({ ...(await __t.fileRecord(key, b, 'x')), mime: 'audio/wav' }, { key, type: 'labSample', data: { id: `s${n}`, name: `Klatsch ${n}`, kind: 'hit', trim: [0, 1] }, updatedAt: 5 }); }
      return sichern({ recordings: true });
    });
    const vorher = await sounds(p);
    await q.evaluate((text) => einspielen(text), sig.text); await q.evaluate((text) => einspielen(text), sig.text);
    gleich([vorher.length, await sounds(q)], [2, vorher], 'Eigene Sounds kommen nicht unverändert zurück');
    const kaputt = JSON.stringify({ format: 'chor-app-backup', version: 1, labSounds: [null, { data: { id: '../x' }, audioBase64: 'AAAA' }, { data: { id: 's9' }, audioBase64: btoa('kein Ton') }, { data: 5 }] });
    await q.evaluate((text) => einspielen(text), kaputt);
    gleich((await sounds(q)).length, 2, 'Beschädigte Sounds werden übernommen');
  },
  // Das Handy ist voll: Dateien lassen sich vorübergehend nicht lesen.
  async nichtLesbar() {
    const p = await geraet(), alt = await p.evaluate(async () => {
      for (const n of [1, 2, 3, 4, 5, 6]) {
        const s = await __t.createPlaceholderSong(`Lied ${n}`), blob = ton(n + 1);
        await __t.DB.metaPut({ ...s, tracks: [{ fileKey: await ablegen(blob, 'a'), fileName: 'Alt.wav', voice: 'ALT', label: 'Alt', size: blob.size }] });
      }
      return sichern({ songAudio: true });
    });
    // `kaputt(n)`: scheitert der n-te Leseversuch?
    const lauf = async (seite, kaputt) => seite.evaluate(async ([text, quelle]) => {
      const kaputt = new Function('n', `return ${quelle}`); let n = 0;
      const { data, truncated, ...audio } = await __t.readBackupFile(new File([text], 'x.json')); const lesen = audio.resolveAudioBlob;
      audio.resolveAudioBlob = (...a) => (kaputt(++n) ? Promise.reject(new DOMException('x', 'NotReadableError')) : lesen(...a));
      document.querySelectorAll('.banner').forEach((x) => x.remove());
      const abbruch = await __t.restoreBackup(data, audio, { truncated }).then(() => false, () => true);
      return [abbruch, (await bestand()).songs.filter((s) => s[3].length).length, document.querySelector('#banners').innerText.replace(/\s+/g, ' ')];
    }, [alt.text, kaputt]);
    const [a, b, c] = await Promise.all([geraet(), geraet(), geraet()]);
    await Promise.all([
      (async () => { const [ab, n, text] = await lauf(a, 'n === 2'); gleich([ab, n, /Gerade nicht lesbar|verworfen/.test(text)], [false, 6, false], `Einzelner Lesefehler wird wiederholt (${text})`); })(),
      (async () => { const [ab, n, text] = await lauf(b, 'n === 2 || n === 3'); gleich([ab, n, /Gerade nicht lesbar: 1 Datei\./.test(text), /beschädigt/.test(text)], [false, 5, true, false], `Eine Datei nicht lesbar (${text})`); })(),
      (async () => {
        const [ab, n] = await lauf(c, 'n > 2'); gleich([ab, n], [true, 2], 'Dauerhaft nicht lesbar: Abbruch, Gelesenes bleibt');
        const [ab2, n2] = await lauf(c, 'false'); gleich([ab2, n2, await c.evaluate(() => bestand())], [false, 6, await p.evaluate(() => bestand())], 'Danach noch einmal einspielen: vollständig, nichts doppelt');
      })(),
    ]);
  },
};
const t0 = Date.now();
await Promise.all(Object.entries(laeufe).map(([name, f]) => f().catch((e) => fehler.push(`${name}: ${e.message.slice(0, 400)}`))));
await browser.close(); srv.close();
if (fehler.length) { console.error(`${fehler.length} Fehler:`); fehler.forEach((f) => console.error(' - ' + f)); process.exit(1); }
console.log(`Sicherung: ${zahl} Vergleiche in Ordnung, ${((Date.now() - t0) / 1000).toFixed(1)} s`);
