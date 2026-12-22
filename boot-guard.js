'use strict';

/* ==========================================================================
   BOOT-GUARD — AP-C (ARCHITEKTUR-PLAN.md)

   Läuft als klassisches Script vor <script type="module" src="./app.js">
   und blendet #boot-error ein, falls das Modul nicht lädt (Netzwerkfehler,
   404, korrupter Cache). Ohne das bliebe nach einem gescheiterten
   app.js-Fetch nur die leere, aber vollständige Oberfläche stehen — es lief
   ja nie ein Skript, das etwas anderes anzeigen könnte.

   Absichtlich ein eigenes, winziges Script statt eines Inline-Handlers: die
   neue CSP (siehe <meta http-equiv> in <head>) lässt kein 'unsafe-inline' in
   script-src zu, ein onerror="…"-Attribut am <script>-Tag wäre also blockiert.

   Der Ladefehler eines <script>-Elements ist ein "error"-Ereignis, das NICHT
   nach oben blubbert — nur mit einem Listener in der Einfangphase (dritter
   Parameter true) auf window erreichbar.
   ========================================================================== */
/* Dunkel oder hell, bevor app.js die Einstellungen kennt: theme-start.css sagt
   es über --start-theme (dort steht, warum). app.js setzt danach den echten
   Wert; im Normalfall ist es derselbe, es springt also nichts um. Auch der
   Fehlerkasten unten hat so die richtigen Farben. */
{
  const root = document.documentElement;
  const dark = getComputedStyle(root).getPropertyValue('--start-theme').trim() === 'dark';
  root.dataset.theme = dark ? 'dark' : 'light';
  if (dark) document.querySelector('meta[name="theme-color"]')?.setAttribute('content', '#171027');
}

window.addEventListener('error', (e) => {
  const target = e.target;
  if (!(target instanceof HTMLScriptElement)) return;
  if (!/\bapp\.js(?:[?#]|$)/.test(target.src || '')) return;
  showBootError();
}, true);

function showBootError() {
  const el = document.getElementById('boot-error');
  if (el) el.hidden = false;
  selfHeal();
}
// app.js ruft das, wenn boot() selbst scheitert.
window.chorBootFailed = showBootError;

/* Selbsthilfe nach einem kaputten Update: Den Hinweis „Neue Version
   verfügbar" zeigt nur app.js — und das läuft gerade nicht. Eine korrigierte
   Fassung würde also geladen, bliebe aber ungenutzt liegen, bis die App
   einmal ganz geschlossen war. Steht der Fehlerkasten, sucht deshalb dieses
   Script selbst nach einer neuen Fassung, übernimmt sie und lädt einmal neu.
   Neu geladen wird nur, wenn wirklich eine andere Fassung übernommen hat —
   eine Endlosschleife kann so nicht entstehen. */
let healWired = false;
async function selfHeal() {
  try {
    const reg = await navigator.serviceWorker?.getRegistration();
    if (!reg) return;
    const take = (worker) => {
      navigator.serviceWorker.addEventListener('controllerchange', () => location.reload(), { once: true });
      worker.postMessage({ type: 'SKIP_WAITING' });
    };
    if (reg.waiting) { take(reg.waiting); return; }
    if (!healWired) {
      healWired = true;
      const watch = (worker) => worker?.addEventListener('statechange', () => {
        if (worker.state === 'installed') take(worker);
      });
      watch(reg.installing);
      reg.addEventListener('updatefound', () => watch(reg.installing));
      // Auf dem Handy bleibt die App meist im Hintergrund stehen: bei jeder
      // Rückkehr noch einmal nachsehen, ob die Korrektur inzwischen da ist.
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') selfHeal();
      });
    }
    await reg.update();
  } catch (err) { console.warn('[boot-guard] Selbsthilfe', err); }
}

/* Lädt app.js zwar, scheitert aber beim Verknüpfen der Module (z.B. neue
   app.js mit alter strings.js: „does not provide an export named …") oder
   wirft beim ersten Auswerten, gibt es kein Lade-"error" am <script> — nur
   ein ErrorEvent auf window. Solange boot() nicht durch ist
   (window.__chorBooted), zählt jeder solche Fehler aus einem eigenen Skript. */
window.addEventListener('error', (e) => {
  if (window.__chorBooted || !(e instanceof ErrorEvent)) return;
  const file = e.filename || '';
  if (!file.startsWith(location.origin) || !/\.js(?:[?#]|$)/.test(file)) return;
  showBootError();
});

/* Fallnetz, falls gar kein Ereignis kommt: hat das Modul nach 20 s nicht
   einmal angefangen (window.__chorStarted), steht sonst nur die leere
   Oberfläche da. */
setTimeout(() => { if (!window.__chorStarted) showBootError(); }, 20000);

/* „Offline-Kopie neu laden": entfernt Service Worker und App-Shell-Cache und
   lädt frisch aus dem Netz. Songs, Aufnahmen und Einstellungen (IndexedDB)
   bleiben unangetastet. Hier und nicht in app.js — genau dann, wenn app.js
   kaputt ist, muss dieser Weg noch funktionieren. */
async function resetOfflineCopy() {
  try {
    const regs = await navigator.serviceWorker?.getRegistrations?.() || [];
    await Promise.all(regs.map((r) => r.unregister()));
  } catch (err) { console.warn('[boot-guard] unregister', err); }
  try {
    const names = await caches.keys();
    await Promise.all(names.filter((n) => n.startsWith('chor-app-shell-')).map((n) => caches.delete(n)));
  } catch (err) { console.warn('[boot-guard] caches', err); }
  location.reload();
}
window.chorResetOfflineCopy = resetOfflineCopy;

document.addEventListener('DOMContentLoaded', () => {
  document.getElementById('boot-error-reset')?.addEventListener('click', resetOfflineCopy);
});
