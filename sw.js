/* ==========================================================================
   SERVICE WORKER — Chor-Übe-App
   Aufgabe: die App-Shell (HTML, Manifest, Icons) im Cache Storage halten,
   damit die App im Flugmodus und vom Home-Bildschirm startet.

   WICHTIG: Der Service Worker fasst IndexedDB niemals an. Beim Aktivieren
   werden ausschließlich alte *Cache-Storage*-Einträge gelöscht — die Songs,
   Loops und Playlisten des Nutzers bleiben bei jedem Update erhalten.
   ========================================================================== */

// Nicht von Hand ändern: `node werkzeug/stempel.mjs` erhöht die Nummer und
// schreibt SHELL_HASHES (unten) neu, sobald sich eine Shell-Datei geändert hat.
// Aus der Nummer leitet sich der Cache-Name ab; ein neuer Name = frischer
// Shell-Cache.
const SW_VERSION = 'v613';
const CACHE_NAME = `chor-app-shell-${SW_VERSION}`;
// Samples (echte Instrumente in „Einsatz finden“, Klavier für Übungen und
// piano.html, ./samples/*.mp3): eigener
// Cache, cache-first, bewusst NICHT im Shell-Cache und nicht an SW_VERSION
// gebunden — sonst lüde jedes App-Update ≈ 2,9 MB neu. Ändern sich die
// Dateien in samples/, diese Nummer erhöhen (activate räumt den alten weg).
const SAMPLES_CACHE = 'chor-samples-v6'; // v6: ride-bell entfernt, v5: Chor 3,1 s (Loop), v4: + Chor/Bass/Gitarre tiefer, ride/tamb/shaker; v3: Klavier = Salamander Grand Piano (samples/salamander/)
// Notausschalter: Fassungen, die im Umlauf sind und nicht starten. Normal leer.
// Stünde hier z. B. ['v600'], übernähme eine neue Fassung bei allen, die noch
// auf v600 sind, sofort und lüde offene Seiten neu — ohne Tipp auf
// „Aktualisieren". Nur im Notfall füllen: das bricht dort auch eine laufende
// Aufnahme ab. Wer eine andere Fassung hat, merkt davon nichts.
const RECALL = [];
let recalled = false;
const SAMPLES_PATH = new URL('./samples/', self.location.href).pathname;

// Alle Pfade relativ, weil die App unter einem Unterpfad liegt
// (https://<name>.github.io/<repo>/). Absolute Pfade würden dort ins Leere zeigen.
//
// Pflichtteil: ohne eine dieser Dateien startet die App offline gar nicht
// oder verliert den HD-Modus (Befund 6 in SLOWPLAY-HD-FIX-PLAN.md — ein
// einzelner fehlgeschlagener cache.add() galt bislang trotzdem als
// erfolgreiche Installation, und activate() löschte danach den alten,
// vollständigen Cache). Fehlt eine davon, darf dieser Cache weder als fertig
// gelten noch einen älteren, funktionierenden Stand ersetzen.
//
// './' steht absichtlich nicht hier: Seitenaufrufe beantwortet der
// fetch-Handler immer mit ./index.html, der Eintrag lüde sie nur doppelt.
const SHELL_REQUIRED = [
  './index.html',
  './app.js',
  './lightshow.js',
  './strings.js',
  './zip-reader.js',
  './signalsmith-stretch.js',
];
// Kürteil: fehlt eine davon, bleibt die App trotzdem offlinefähig — der
// MP3-Export bzw. eine Icon-Variante fehlt dann einmalig, bis das nächste
// Update sie nachträgt. boot-guard.js gehört hierher, nicht in den
// Pflichtteil: fehlt es, bleibt bei einem gescheiterten app.js-Fetch nur die
// Fehlermeldung aus (siehe AP-C in ARCHITEKTUR-PLAN.md) — nicht schön, aber
// kein Totalausfall wie bei einer der Dateien oben. groove-lab.js (Easter
// Egg) gehört ebenfalls hierher: Es wird erst bei Bedarf zur Laufzeit per
// <script src> nachgeladen (siehe app.js), nie beim Boot importiert. Fehlt
// es offline, scheitert nur dieses Nachladen mit einem Banner — kein Grund,
// deswegen ein ganzes Shell-Update zu verwerfen. Dasselbe gilt für die
// Tool-Seiten uebe-lab.html (Ausbildung), licks.html (Licks & Grooves), einsingen.html und metronom.html (Einstellungen →
// Tools), die nur als iframe geöffnet werden (siehe TOOL_PAGES), und für
// harmony.js (gemeinsame Harmonik von Groove Lab und Tool-Seiten), für
// piano-samples.js (gemeinsames Klavier der Tool-Seiten) sowie für
// ueben.css (gemeinsame Designsprache der Übungsseiten) und für die Schrift
// des Designs „Serious Cartoonist“ (fonts/bricolage-grotesque-latin.woff2) —
// ohne sie fällt Serious offline auf die System-Schrift zurück.
const SHELL_OPTIONAL = [
  './boot-guard.js',
  './theme-start.css', // app.js legt hier ggf. eine angepasste Fassung ab (syncThemeStart)
  './lame.min.js',
  './harmony.js',
  './piano-samples.js',
  './ueben.css',
  './groove-lab.js',
  './uebe-lab.html',
  './metronom.html',
  './einsingen.html',
  './piano.html',
  './licks.html',
  './manifest.json',
  './icon-192.png',
  './icon-512.png',
  './fonts/bricolage-grotesque-latin.woff2',
];
const SHELL = [...SHELL_REQUIRED, ...SHELL_OPTIONAL];
// Prüfsumme je Shell-Datei (SHA-256, Anfang), geschrieben von
// werkzeug/stempel.mjs. Zwei Aufgaben beim Installieren: Unveränderte Dateien
// kommen aus dem alten Cache statt aus dem Netz, und eine Datei, die nicht zu
// dieser Fassung gehört (halb ausgeliefertes Update), wird nie gespeichert.
const SHELL_HASHES = {
  './index.html': 'd0b16d8f54979aaa',
  './app.js': 'f2e0b8420a336ea0',
  './lightshow.js': '784eed251e939a14',
  './strings.js': '6bde30b3f51fcfdf',
  './zip-reader.js': '44e4f97d27c4ac27',
  './signalsmith-stretch.js': '252cd583024331f7',
  './boot-guard.js': '878c921b0431f2dd',
  './theme-start.css': 'e8e7cbaba0e0803d',
  './lame.min.js': '121adb027f464dea',
  './harmony.js': '6f0a1fc4cdffaa16',
  './piano-samples.js': 'b00529594e50062c',
  './ueben.css': '7b96cb4a755f8ea5',
  './groove-lab.js': 'b596b3d59f5538a7',
  './uebe-lab.html': '6f857078f1b5f3b4',
  './metronom.html': 'e44974dba021f98f',
  './einsingen.html': 'b3445e1c0aa45515',
  './piano.html': '82f75832da3e5a0f',
  './licks.html': 'f786d2037fcc723c',
  './manifest.json': '35ea709e06094538',
  './icon-192.png': 'ccda2e2f1fb93219',
  './icon-512.png': '634e9186b804bd63',
  './fonts/bricolage-grotesque-latin.woff2': '854bb88e2fbf6024',
};
// Eigene Seiten, die die App als iframe öffnet — siehe fetch-Handler.
const TOOL_PAGES = ['./uebe-lab.html', './metronom.html', './einsingen.html', './piano.html', './licks.html'];

/** Gehört der Inhalt von `res` zu dieser Fassung? Liest nur eine Kopie. */
async function isStamped(path, res) {
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', await res.clone().arrayBuffer()));
  return [...digest].map((b) => b.toString(16).padStart(2, '0')).join('').slice(0, 16) === SHELL_HASHES[path];
}

/** Unveränderte Datei aus einem früheren Shell-Cache, sonst null. */
async function fromOlderShell(path, olderNames) {
  for (const name of olderNames) {
    const res = await (await caches.open(name)).match(path);
    if (res && await isStamped(path, res)) return res;
  }
  return null;
}

/** Holt eine Shell-Datei frisch aus dem Netz; wirft, wenn sie nicht zu dieser
 *  Fassung passt. */
async function fetchStamped(path) {
  const res = await fetch(new Request(path, { cache: 'reload' }));
  if (!res.ok) throw new Error(`${path}: ${res.status}`);
  if (!await isStamped(path, res)) {
    const err = new Error(`${path} gehört nicht zu ${SW_VERSION}`);
    err.wrongVersion = true;
    throw err;
  }
  return res;
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const older = (await caches.keys()).filter((n) => n.startsWith('chor-app-shell-') && n !== CACHE_NAME);
      const cache = await caches.open(CACHE_NAME);
      // Einzeln statt addAll: schlägt eine Kür-Datei fehl, soll das die
      // Installation nicht scheitern lassen.
      const results = await Promise.all(
        SHELL.map(async (path) => {
          try {
            await cache.put(path, await fromOlderShell(path, older) || await fetchStamped(path));
            return { path, ok: true };
          } catch (err) {
            console.warn('[sw] konnte nicht cachen:', path, err);
            return { path, ok: false, wrongVersion: !!err?.wrongVersion };
          }
        })
      );
      // Eine Datei der falschen Fassung verwirft das Update auch dann, wenn sie
      // nur zur Kür gehört: Der Server liefert gerade halb alt, halb neu aus.
      // Die bisherige App läuft weiter, der nächste Start versucht es erneut.
      const missing = results.filter((r) => !r.ok && (r.wrongVersion || SHELL_REQUIRED.includes(r.path)));
      if (missing.length) {
        // Diesen unvollständigen Cache verwerfen: eine fehlgeschlagene
        // install() lässt den Browser die neue Service-Worker-Version ganz
        // verwerfen, der bisherige aktive Worker (und sein vollständiger
        // Cache) bleibt unangetastet in Kontrolle.
        await caches.delete(CACHE_NAME);
        throw new Error(`Shell unvollständig oder gemischt: ${missing.map((r) => r.path).join(', ')}`);
      }
      if (older.some((n) => RECALL.includes(n.slice('chor-app-shell-'.length)))) {
        recalled = true;
        await self.skipWaiting();
      }
      // Sonst kein automatisches skipWaiting: Der Nutzer entscheidet über den
      // Banner „Neue Version verfügbar", damit kein Neuladen mitten im
      // Abspielen oder Importieren passiert.
    })()
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      // Zweite, unabhängige Prüfung vor dem Löschen: install() sollte einen
      // unvollständigen Cache nie bis hierher haben durchkommen lassen, aber
      // erst danach ausgelagerte Cache-Einträge (Speicherdruck) wären sonst
      // unbemerkt und der letzte vollständige Shell-Stand wäre weg.
      const cache = await caches.open(CACHE_NAME);
      const complete = (await Promise.all(SHELL_REQUIRED.map((path) => cache.match(path)))).every(Boolean);
      if (!complete) {
        console.warn('[sw] Shell-Cache unvollständig, alte Caches bleiben stehen');
        await self.clients.claim();
        return;
      }
      const names = await caches.keys();
      await Promise.all(
        names
          .filter((n) => (n.startsWith('chor-app-shell-') && n !== CACHE_NAME) || (n.startsWith('chor-samples-') && n !== SAMPLES_CACHE))
          .map((n) => caches.delete(n))
      );
      await self.clients.claim();
      if (recalled) {
        for (const client of await self.clients.matchAll({ type: 'window' })) client.navigate(client.url).catch(() => {});
      }
    })()
  );
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
  if (event.data && event.data.type === 'GET_VERSION') {
    // `served`: der tatsächlich ausgelieferte Shell-Cache — weicht von
    // SW_VERSION ab, wenn auf einen älteren vollständigen Stand ausgewichen
    // wird (sonst zeigte die App eine Version an, die sie gar nicht fährt).
    event.waitUntil(resolveActiveShellCacheName().then((served) => {
      event.source?.postMessage({ type: 'VERSION', version: SW_VERSION, served: served.replace('chor-app-shell-', '') });
    }));
  }
});

/** Ob `name` alle SHELL_REQUIRED-Einträge enthält. */
async function isCacheComplete(name) {
  const cache = await caches.open(name);
  const hits = await Promise.all(SHELL_REQUIRED.map((path) => cache.match(path)));
  return hits.every(Boolean);
}

// Pro Worker-Instanz einmal ermittelt (siehe resolveActiveShellCacheName) —
// KEIN eigener Persistenzmechanismus nötig: Cache Storage überlebt einen
// Worker-Neustart, dieses Modul-Level-Memo nicht. Nach einem Neustart läuft
// das sw.js-Skript von vorn durch, `activeShellCachePromise` ist wieder
// `null`, und der nächste Aufruf wertet Cache Storage frisch aus — dieselbe
// Quelle, die auch vorher schon galt. Die Auswahl ist also allein durch
// Cache Storage bestimmt, nie durch etwas, das einen Neustart nicht überlebt.
let activeShellCachePromise = null;

/**
 * Liefert EINEN vollständig geprüften Shell-Cache-Namen, der für JEDE
 * Anfrage dieser Worker-Instanz gilt — nie eine pro Datei unabhängig
 * getroffene Wahl. Ein früherer Rückfall (matchAnyShellCache) prüfte jede
 * Datei einzeln gegen mehrere Caches und konnte so index.html aus einer
 * älteren, vollständigen Version mit app.js aus einer neueren, unvollständigen
 * Version mischen — genau der Versionsversatz, den die AP-C-Invariante
 * eigentlich verhindern soll (reproduziert: neuer Cache mit app.js, aber ohne
 * index.html; alter Cache vollständig → altes index.html + neues app.js).
 *
 * Ist CACHE_NAME vollständig, ist es die aktive Shell — der Normalfall.
 * Sonst wird unter den übrigen chor-app-shell-*-Caches (neueste zuerst,
 * absteigend sortiert — der Name trägt SW_VERSION) der erste vollständige
 * genommen; das ist praktisch immer genau der eine, den activate() für
 * diesen Fall bewusst stehen lässt. Existiert gar kein vollständiger Cache,
 * bleibt CACHE_NAME die einzig sinnvolle Wahl (auch unvollständig) — ohne
 * das gäbe es keinen Cache-Namen zum Lesen.
 */
function resolveActiveShellCacheName() {
  if (!activeShellCachePromise) {
    activeShellCachePromise = (async () => {
      if (await isCacheComplete(CACHE_NAME)) return CACHE_NAME;
      console.warn('[sw] Shell-Cache unvollständig, weiche auf älteren vollständigen Stand aus');
      // Numerisch nach Version, nicht lexikografisch — sonst stünde v999
      // vor v1000.
      const versionOf = (n) => Number((/-v(\d+)$/.exec(n) || [])[1]) || 0;
      const names = (await caches.keys())
        .filter((n) => n.startsWith('chor-app-shell-') && n !== CACHE_NAME)
        .sort((a, b) => versionOf(b) - versionOf(a));
      for (const name of names) {
        if (await isCacheComplete(name)) return name;
      }
      return CACHE_NAME;
    })();
  }
  return activeShellCachePromise;
}

/**
 * Liefert der Worker gerade eine ältere Shell aus (CACHE_NAME unvollständig,
 * z.B. nach einer Teil-Räumung durch den Browser), holt das die fehlenden
 * Pflichtdateien im Hintergrund nach. Vorher heilte dieser Zustand nie von
 * selbst, und neue Dateien, die der alte Stand nicht kennt, bekamen 504.
 * Einmal je Worker-Instanz.
 */
let shellRefillStarted = false;
async function refillShellCache() {
  if (shellRefillStarted) return;
  shellRefillStarted = true;
  try {
    const cache = await caches.open(CACHE_NAME);
    for (const path of SHELL_REQUIRED) {
      if (await cache.match(path)) continue;
      await cache.put(path, await fetchStamped(path));
    }
    if (await isCacheComplete(CACHE_NAME)) activeShellCachePromise = null;
  } catch (err) {
    console.warn('[sw] Nachladen der Shell gescheitert:', err);
    shellRefillStarted = false;
  }
}

/** Nur diese Pfade gehören in den Shell-Cache. */
const SHELL_URLS = new Map(SHELL.map((path) => [new URL(path, self.location.href).href, path]));

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return; // Fremdes (Liedtext-Abruf bei LRCLIB) geht unberührt ans Netz

  // Samples: erst der eigene Cache, dann Netz (und nachtragen). Offline ohne
  // Cache: 504 — die Übungsseite klingt dann wie mit „Einfach“ (Synthese).
  if (url.pathname.startsWith(SAMPLES_PATH) && url.pathname.endsWith('.mp3')) {
    event.respondWith(
      (async () => {
        const cache = await caches.open(SAMPLES_CACHE);
        const cached = await cache.match(req, { ignoreSearch: true });
        if (cached) return cached;
        try {
          const res = await fetch(req);
          if (res && res.ok && res.type === 'basic') {
            try { await cache.put(req, res.clone()); } catch (err) { console.warn('[sw] konnte Sample nicht cachen:', req.url, err); }
          }
          return res;
        } catch {
          return new Response('', { status: 504, statusText: 'Offline' });
        }
      })()
    );
    return;
  }

  // Tool-Seiten (Einstellungen → Tools), die die App als iframe lädt. Auch
  // das sind Navigationen — ohne diese Ausnahme käme dort die index.html
  // an. Erst Shell-Cache, dann Netz.
  const toolPage = TOOL_PAGES.find((path) => url.pathname.endsWith(path.slice(1)));
  if (req.mode === 'navigate' && toolPage) {
    event.respondWith(
      (async () => {
        const activeCacheName = await resolveActiveShellCacheName();
        const cached = await caches.match(toolPage, { cacheName: activeCacheName, ignoreSearch: true });
        if (cached) return cached;
        try { return await fetch(req); }
        catch { return new Response('', { status: 504, statusText: 'Offline' }); }
      })()
    );
    return;
  }

  // Seitenaufrufe immer aus der gecachten index.html bedienen — so startet die
  // App auch offline, egal über welchen Einstieg sie geöffnet wurde. Mit
  // cacheName statt eines globalen caches.match(): ohne das würde über ALLE
  // Caches gesucht, nicht nur die aktive Shell — bei einer einzigen Datei
  // folgenlos, aber seit app.js dazugehört (AP-C) müssen index.html und
  // app.js aus demselben Cache-Stand kommen, sonst droht Versionsversatz
  // zwischen beiden. resolveActiveShellCacheName() ist genau deshalb EIN
  // für die ganze Worker-Instanz fester Name, nicht pro Datei neu gewählt.
  if (req.mode === 'navigate') {
    event.respondWith(
      (async () => {
        const activeCacheName = await resolveActiveShellCacheName();
        const cached = await caches.match('./index.html', { cacheName: activeCacheName, ignoreSearch: true });
        if (cached) return cached;
        // Eine ausgewählte ältere Shell niemals mit Bytes der aktuellen,
        // unversionierten Deployment-URL mischen. Erst ein vollständig
        // installierter neuer Cache darf die Release-Grenze wechseln.
        if (activeCacheName !== CACHE_NAME) {
          event.waitUntil(refillShellCache());
          return new Response(
            '<!doctype html><meta charset="utf-8"><h1>App-Update erforderlich</h1>'
              + '<p>Die gespeicherte App-Version ist unvollständig. Bitte mit Internetverbindung neu laden.</p>',
            { status: 503, headers: { 'Content-Type': 'text/html; charset=utf-8' } },
          );
        }
        try {
          // Gezielt index.html holen, nicht die navigierte URL: sonst landete
          // z.B. ein Aufruf von …/README.md oder …/app.js als „Startseite"
          // im Cache und die App startete offline als Textdatei.
          const res = await fetch(new Request('./index.html', { cache: 'reload' }));
          // Erfolgreiche Online-Erholung nach einem Cache-Miss nur „repariert"
          // die aktuelle Sitzung, nicht die Offlinefähigkeit — ohne diesen
          // Nachtrag unter dem kanonischen Schlüssel fehlt index.html beim
          // nächsten Offline-Start wieder (Befund F-07). Nachgetragen wird in
          // die gerade aktive Shell (nicht immer CACHE_NAME), damit eine
          // Reparatur nie eine andere Version als die gewählte anfasst. Der
          // Schreibfehler (z.B. Kontingent voll) darf die Antwort selbst
          // nicht verhindern.
          // Eine inzwischen neuere index.html wird ausgeliefert, aber nicht
          // zu dieser Fassung gespeichert.
          if (res && res.ok && await isStamped('./index.html', res)) {
            try {
              await (await caches.open(activeCacheName)).put('./index.html', res.clone());
            } catch (err) { console.warn('[sw] konnte index.html nicht nachtragen:', err); }
          }
          return res;
        } catch {
          return new Response(
            '<!doctype html><meta charset="utf-8">' +
              '<body style="background:#0f1114;color:#f2f4f7;font-family:sans-serif;padding:24px">' +
              '<h1>Offline</h1><p>Die App ist noch nicht vollständig gespeichert. ' +
              'Bitte einmal mit Internetverbindung öffnen.</p>',
            { headers: { 'Content-Type': 'text/html; charset=utf-8' } }
          );
        }
      })()
    );
    return;
  }

  // Übrige Shell-Dateien: erst Cache, dann Netz (und Antwort nachtragen).
  // cacheName aus demselben Grund wie oben bei index.html.
  event.respondWith(
    (async () => {
      const activeCacheName = await resolveActiveShellCacheName();
      const cached = await caches.match(req, { cacheName: activeCacheName, ignoreSearch: true });
      if (cached) return cached;
      if (activeCacheName !== CACHE_NAME) {
        event.waitUntil(refillShellCache());
        return new Response('', { status: 504, statusText: 'Shell version unavailable' });
      }
      try {
        const res = await fetch(req);
        // Nur echte Shell-Dateien nachtragen — beliebige andere Antworten
        // des Origins würden sonst für immer cache-first ausgeliefert.
        const path = SHELL_URLS.get(url.origin + url.pathname);
        if (res && res.ok && res.type === 'basic' && path && await isStamped(path, res)) {
          // Nachtragen erst abwarten (F-07): ohne await darf der Worker schon
          // vor dem Commit des Caches idle werden, der Nachtrag bliebe dann
          // unzuverlässig zwischen zwei Fetches hängen. Auch hier in die
          // aktive Shell, nicht fest in CACHE_NAME (siehe oben).
          try {
            await (await caches.open(activeCacheName)).put(req, res.clone());
          } catch (err) { console.warn('[sw] konnte Antwort nicht nachtragen:', req.url, err); }
        }
        return res;
      } catch (err) {
        return new Response('', { status: 504, statusText: 'Offline' });
      }
    })()
  );
});
