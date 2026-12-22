# Chor-Übe-App — Hinweise für Claude Code

Static PWA, kein Build-Schritt, kein Bundler, kein `package.json`. Details,
Architektur und Datenflüsse: siehe `README.md`. Kurzüberblick der Dateien
dort unter „Dateiübersicht".

## Öffentliches Repo: keine internen Informationen

Dieses Repo ist öffentlich, samt Commits, Branches, PRs und Kommentaren. Was
einmal gepusht ist, lässt sich kaum zurückholen (GitHub behält PR-Stände auch
nach dem Löschen des Branches). Hinein gehört nur, was die App oder ihre Pflege
braucht.

**Nie ins Repo, in Commit-Nachrichten oder in PR-Texte:**

- Arbeitsanweisungen, Pläne, Prompts, Berichte, Reviews, Fortschrittsdateien,
  Entwürfe und Mockups samt Screenshots. Dafür Scratchpad, Chat oder ein
  privates Artefakt nutzen.
- Angaben über den Chor und seine Mitglieder: Zielgruppe, Alter, Orte,
  Probentermine, Namen, Rückmeldungen einzelner Personen — auch nicht
  umschrieben („Wunsch von …“).
- Persönliches über den Betreiber: Klarname, private E-Mail-Adresse, eigene
  Geräte. Commits nur mit einer noreply-Adresse; vor dem ersten Commit einer
  Sitzung `git config user.email` prüfen.
- Dropbox-Links, Worker-Adressen, Zugangsdaten, Diagnose-Logs, echte Aufnahmen,
  Noten und Liedtexte. Beispiele und Testdaten immer erfinden.
- Noch nicht behobene Sicherheitslücken. Nur im Chat melden; der Commit zur
  Behebung beschreibt die Änderung, nicht den Angriff.

**PR-Texte und Commit-Nachrichten** kurz und sachlich: was sich in der App ändert
und wie es geprüft wurde. Keine Vorgeschichte, keine Zitate aus dem Auftrag.

**Vor jedem Push** `git diff --stat` und die Commit-Nachrichten gegen diese Liste
prüfen. `.gitignore` fängt die üblichen Dateinamen ab; nicht mit `git add -f`
umgehen. Verlangt ein Auftrag ausdrücklich, so etwas abzulegen, vorher
nachfragen und auf die Öffentlichkeit des Repos hinweisen.

## Vor jedem Commit: `node werkzeug/stempel.mjs`

Der Service Worker speichert die App unter einem Namen aus `SW_VERSION` und
nimmt nur Dateien an, deren Prüfsumme in `sw.js` steht (`SHELL_HASHES`). Beides
schreibt `werkzeug/stempel.mjs`: nach jeder Änderung an einer Datei aus
`SHELL_REQUIRED`/`SHELL_OPTIONAL` in `sw.js` oder an `sw.js` selbst einmal
ausführen und `sw.js` mit einchecken. Von Hand nichts davon ändern.

Vergisst man es, bekommt niemand das Update: Bei falscher Prüfsumme verwirft
der Service Worker die neue Fassung, die alte läuft weiter. Die Prüfung im Pull
Request meldet das.

Neue Datei, die die App offline braucht: in `sw.js` in eine der beiden Listen
eintragen, dann stempeln.

## Sonst

- Keine neuen Abhängigkeiten, kein Bundler, keine Build-Pipeline einführen —
  bewusste Design-Entscheidung (siehe README).
- Selbsttests laufen im Browser über `runSelfTests()` in `app.js`. Vor jedem
  Push `node werkzeug/pruefen.mjs` und `node werkzeug/version.mjs origin/main`
  ausführen, bei Änderungen an der Sicherung auch
  `node werkzeug/sicherung-test.mjs` — dieselben Schritte laufen bei jedem Pull
  Request (`.github/workflows/pruefung.yml`). Reine Funktionen wie `lightshowFrame()`
  lassen sich aber per `node --input-type=module -e "import ... from
  './lightshow.js'"` isoliert und schnell prüfen, ohne den Browser zu
  starten — bei `lightshow.js`-Änderungen zuerst so gegenprüfen (Determinismus,
  gültiges `#rrggbb`, WCAG-2.3.1-Blitzgrenze: max. 3 steigende
  Helligkeits-Übergänge über 0,5 je 1000-ms-Fenster, gezählt mit Hysterese
  0,45/0,55 — siehe Test 5 in `runSelfTests()`), bevor die App im Browser
  läuft.
- `uebeLab.selfCheck()` (Konsole von `uebe-lab.html`) prüft die Melodie-Generatoren
  nur mit einer Stichprobe (≈ 20 s gesamt), solange ihr Fingerabdruck
  `MELODY_VERIFIED` entspricht. Ändert sich die Melodielogik, läuft automatisch
  die volle Prüfung (≈ 2 min) und die Konsole nennt den neuen Wert: ist sie
  grün, `MELODY_VERIFIED` in derselben Änderung auf diesen Wert setzen.
  `uebeLab.selfCheck({ full: true })` prüft immer voll.
- `lightshow.js` ist bewusst ein reines Blatt (kein DOM, kein `Date.now()`,
  kein `Math.random`, keine Imports zurück nach `app.js`) — jede Show ist
  `Farbe = f(Zeit, Stimme, Seed)`. Neuer Zufall gehört als deterministischer
  Hash rein (`lightshowHash`), nicht als `Math.random`.
- Ändert sich `lightshowFrame()`s Verhalten, auch die Vorschau-Kacheln in
  `app.js` (`LIGHTSHOW_PREVIEW_POINTS`/`paintLightshowPreviews`) mitziehen —
  die rufen dieselbe Funktion separat auf und laufen sonst auseinander.
- Ändert sich die Bedeutung gespeicherter Felder so, dass alte Datensätze
  angepasst werden müssen: `DATA_VERSION` in `app.js` erhöhen und unter
  `DATA_MIGRATIONS[neue Version]` eine idempotente Umstellung eintragen
  (unbekannte Felder erhalten). Nur dann erscheint nach dem Update der
  Kompatibilitätshinweis — reine Code-Änderungen brauchen das nicht.
- Einstellungen (`settings`) liegen in IndexedDB (`DB.metaGet`/`metaPut`),
  nicht `localStorage` — der ist nur für Fehler-/Diagnose-Log reserviert.
- Kommentare im Code verweisen teils auf Planungsdokumente und Berichte
  (`*-PLAN.md`, `ARBEITSANWEISUNG-*.md`, `BERICHT-*.md`, `docs/…`). Diese liegen
  nicht in diesem Repo — nicht danach suchen. Neue Verweise dieser Art nicht
  anlegen: Was zum Verständnis nötig ist, gehört in den Kommentar selbst oder
  in die `README.md`.
- Tool-Seiten (`uebe-lab.html`, `licks.html`, `einsingen.html`, `piano.html`,
  `metronom.html`) haben je eine eigene Content-Security-Policy im `<head>`
  (ein iframe erbt die von `index.html` nicht). Lädt eine davon etwas Neues
  (Worker, Worklet, `blob:`, eine weitere Herkunft), die CSP dort erweitern —
  sonst blockiert der Browser es still.
