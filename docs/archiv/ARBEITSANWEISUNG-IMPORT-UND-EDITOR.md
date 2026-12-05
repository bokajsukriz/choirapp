# Arbeitsanweisung: Import neu ordnen, Aufnahmen-Import (m4a, Komprimierung), Vollbild-Editor mit Formatierung

Diese Anweisung hat zwei Pakete, die nacheinander umgesetzt werden:

- **Paket 1** — Teile A, B, C (Import-Menü, Aufnahmen importieren, MP4-Kopfdaten)
- **Paket 2** — Teil D (Vollbild-Editor mit Fett/Kursiv/Unterstrichen/Listen für
  eigene Liedtexte und Notizen, Speicherformat Markdown)

Alle Entscheidungen unten sind mit dem Auftraggeber abgestimmt. Wo etwas
offen gelassen ist („nach eigenem Ermessen"), entscheide selbst und
dokumentiere es im Bericht.

## Allgemeine Regeln (gelten für beide Pakete)

- `CLAUDE.md` lesen und einhalten. Besonders: **`SW_VERSION` in `sw.js` in
  jedem Commit erhöhen**, der eine Shell-Datei anfasst (`index.html`,
  `app.js`, `strings.js`, `sw.js` …; maßgeblich `SHELL_REQUIRED`/
  `SHELL_OPTIONAL` in `sw.js`). Vor jedem Commit `git diff --cached --stat`
  prüfen.
- Keine neuen Abhängigkeiten, kein Bundler. `lame.min.js` (MP3-Encoder) ist
  schon da und wird über `ensureLameLoaded()` nachgeladen.
- Alle neuen Oberflächentexte in `strings.js` in **de, en und pl**
  (`data-i18n*`-Attribute bzw. `t('…')`). Keine hartcodierten deutschen
  Texte in `app.js`.
- Beide Designs bedenken (Standard und `:root[data-design="serious"]` in
  `index.html`).
- Nutzerinhalte nie per `innerHTML` einsetzen — nur `textContent`/`el()`/
  `createElement`.
- Einstellungen/Daten in IndexedDB (`DB.metaGet/metaPut` usw.), nicht in
  `localStorage`.
- README an den betroffenen Stellen aktualisieren (Import, Dropbox-Abgleich
  „Einstiege", Aufnahmen, Liedtext/Notizen, Export).
- Selbsttests: reine Funktionen in `runSelfTests()` (bzw.
  `runAsyncSelfTests()`) in `app.js` abdecken. Die App im Browser über das
  Skill `.claude/skills/run-choirapp/SKILL.md` (Playwright, headless) starten
  und die Abläufe wirklich durchklicken. Die Konsole muss frei von neuen
  Fehlern sein; `[notiz] Error: Testfehler` ist ein absichtlicher Test und
  erwartet.
- Testdateien (m4a, wav …) mit `ffmpeg` (vorhanden) im Scratchpad erzeugen,
  **nicht** ins Repo committen.
- **Committen ja, pushen nein**, keinen PR anlegen. Branch:
  `ch/gracious-mayer-ig7eqc` (bereits ausgecheckt). Commit-Nachrichten auf
  Deutsch im Stil der bisherigen History (z. B. „Import: …"), jede endet mit
  genau diesen zwei Zeilen:

  ```
  Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
  Claude-Session: https://claude.ai/code/session_011iW19PAS4WTVz24CnDHShA
  ```

  Keine Modellbezeichnungen sonst in Commits, Code oder Kommentaren.
- Am Ende des Pakets einen Abschnitt an `BERICHT-IMPORT-UND-EDITOR.md`
  (Hauptverzeichnis; anlegen, falls nicht vorhanden) anhängen: was umgesetzt
  wurde, eigene Entscheidungen, was getestet wurde (wie), bekannte Grenzen,
  offene Punkte. Diese Anweisung und den Bericht **nicht** nach
  `docs/archiv/` verschieben — das passiert nach der Abnahme.

---

# Paket 1

## Teil A — Import-Wege neu ordnen

### Ist-Zustand

- +-Menü der Songs (`#songs-fab-menu` in `index.html`, Verdrahtung
  `wireFabMenu('#btn-songs-import-fab', …)` in `app.js` ≈ Z. 911) hat fünf
  Einträge: Platzhalter hinzufügen (`placeholder`), Aus Recordings
  (`recordings`), Aus Paket (`package`), Aus der Dropbox (`dropbox` →
  `#import`), Dropbox abgleichen (`dropbox-sync`, mit Zähler-Badge
  `.dropbox-sync-count`).
- Import-Seite `#import-view`: „Dropbox öffnen", „Mit Dropbox abgleichen"
  (`#btn-dropbox-sync`), „ZIP-Datei auswählen" (`#btn-zip`/`#zip-input`),
  „Ordner wählen" (nur Desktop, `#folder-import`).
- Einstellungen → Daten: „Song importieren" (`#btn-song-import`, öffnet
  `#song-import-input` → `importSongPackage`).
- `#rec-import-input` liegt in der Einstellungen-Ansicht; die Menü-Aktion
  `recordings` navigiert deshalb erst nach `#settings` und klickt dann das
  Feld.

### Soll

1. **+-Menü: genau drei Einträge**, Reihenfolge von oben nach unten
   (der häufigste Weg unten, am Daumen):
   1. „Platzhalter hinzufügen" (unverändert)
   2. „Aufnahmen importieren" (Aktion `recordings`, siehe Teil B)
   3. „Songs importieren" (navigiert nach `#import`; trägt jetzt das
      Zähler-Badge `.dropbox-sync-count` des Abgleichs)

   en: „Add placeholder", „Import recordings", „Import songs";
   pl: „Dodaj element zastępczy", „Importuj nagrania", „Importuj utwory".
   Die Einträge „Aus Paket" und „Dropbox abgleichen" entfallen (Strings, die
   danach nirgends mehr genutzt werden, entfernen).
2. **`#rec-import-input` auf oberste Ebene** verschieben (wie
   `#song-import-input`), damit „Aufnahmen importieren" nicht mehr in die
   Einstellungen springt.
3. **Einstellungen: „Song importieren" entfernen** (`#btn-song-import` samt
   ungenutzten Strings). Song-Pakete laufen künftig über die Import-Seite.
4. **Import-Seite:** „ZIP-Datei auswählen" wird zu **„Dateien auswählen"**:
   ein Dateifeld mit Mehrfachauswahl für ZIP, Song-Pakete (`.json`) und
   Audiodateien eines Songs (Endungen aus `AUDIO_RE` plus passende MIME-Typen
   in `accept`). Die App sortiert selbst:
   - genau eine `.zip` → bisheriger ZIP-Import;
   - `.json` → `importSongPackage()` je Datei;
   - Audiodateien → neuer Weg „lose Audiodateien" (unten);
   - gemischte Auswahl (ZIP + anderes, mehrere ZIPs) → verständliche
     Fehlermeldung, nichts importieren; unbekannte Endungen → im Banner
     nennen.
   Den Einleitungstext der Karte (`import.intro`) knapp anpassen, sodass klar
   ist: ZIP aus der Dropbox, einzelne Audiodateien eines Songs oder ein
   Song-Paket. Die Hauptknopf-Logik in `renderDropboxSyncUi()` (≈ Z. 5007)
   auf den umbenannten Knopf mitziehen.
5. **Lose Audiodateien eines Songs** (ein Song je Auswahl):
   - Titelvorschlag aus den Dateinamen: Endung weg, Stimmkürzel weg (dieselbe
     Logik wie `detectVoice()`; Groß-/Kleinschreibung des Originals
     behalten), häufigster Rest; sonst der Dateiname.
   - `promptDialog()` mit dem Vorschlag vorausgefüllt („Zu welchem Song
     gehören die Dateien?"); leer/abgebrochen → nichts tun.
   - Danach dieselbe Kette wie der Ordner-Import (`startFolderImport()`,
     ≈ Z. 9237): Einträge mit virtuellem Pfad `<Titel>/<Dateiname>` und
     `blob`, dieselben Größen-/Anzahlprüfungen
     (`validateFolderImportSelection()` — prüfen, ob sie ohne
     `webkitRelativePath` funktioniert, ggf. gemeinsam herausziehen),
     `scanFiles()` → `ensureMyVoice()` → `analyzeAgainstLibrary()` →
     `openPicker()`. Gibt es den Song schon (auch als Platzhalter), greift
     die vorhandene Ergänzen/Ersetzen-Logik.
6. **Dropbox-Abgleich als „In Entwicklung" kennzeichnen:** sichtbares,
   dezentes Etikett (z. B. kleines Badge „In Entwicklung") am Knopf
   `#btn-dropbox-sync` auf der Import-Seite und am Eintrag
   „Abgleich-Server" in Einstellungen → Hilfe. Barrierefrei (Teil des
   zugänglichen Namens oder `aria-describedby`). de/en/pl.
7. README: Abschnitt „Dropbox-Abgleich" → „Einstiege" und den Import-Teil
   anpassen.

## Teil B — „Aufnahmen importieren": m4a, fremde Mitschnitte, Komprimierung

### Ist-Zustand

- `#rec-import-input` akzeptiert nur `.mp3` und `.json` (REC-Pakete).
- `importRecordingFile()` (≈ Z. 15104) nimmt nur App-eigene REC-Exporte an
  (ID3-Kennung `TXXX:${ID3_MARKER_KEY}` oder Dateiname nach
  `REC_NAME_MARKER`-Schema), entfernt nur `.mp3` aus dem Dateinamen und
  speichert immer `mimeType: 'audio/mpeg'`. Fremde Dateien (z. B.
  iPhone-Sprachmemo „Neue Aufnahme 12.m4a") scheitern mit „nicht als REC
  erkannt".
- `exportRecording()` (≈ Z. 14981) und die Sicherungs-Wiederherstellung
  (≈ Z. 20153) leiten die Dateiendung so ab:
  `mime.includes('mp4') ? 'm4a' : (mime.includes('mpeg') ? 'mp3' : 'webm')`
  — eine WAV-Aufnahme bekäme fälschlich `.webm`.

### Soll

1. **Annehmen:** `.mp3`, `.m4a`, `.aac`, `.wav` (Endungen und MIME-Typen in
   `accept`) sowie weiterhin `.json`-REC-Pakete. Andere Formate → klare
   Meldung. Signaturprüfung (`looksLikeAudio`) bleibt vor allem anderen.
2. **App-eigene REC-Exporte** wie bisher automatisch zuordnen; das
   Abschneiden der Endung auf alle erlaubten Endungen verallgemeinern.
3. **Fremde Mitschnitte:** Nach dem Durchlauf alle nicht zuordenbaren
   Dateien einer Auswahl in **einem** Dialog „Zu welchem Song gehören diese
   Aufnahmen?" sammeln (Dateinamen kurz auflisten): Songliste mit
   Suchfeld (Muster: `lrclibPickDialog()` ≈ Z. 4005 — Overlay +
   `mountModal`), bester Treffer vorausgewählt (Dateiname vs.
   `normalizeTitle` der Songtitel; ohne Treffer keine Vorauswahl), dazu
   „Neuer Song…" (`promptDialog` → `createPlaceholderSong`) und
   „Abbrechen" (Dateien werden dann nicht importiert und im Ergebnisbanner
   als übersprungen gezählt, nicht als Fehler).
   - REC-Name = Dateiname ohne Endung, Datum = `file.lastModified`,
     Stimme = keine.
   - `mimeType` aus der Endung (`AUDIO_MIME`, ≈ Z. 5305): m4a →
     `audio/mp4`, wav → `audio/wav`, aac → `audio/aac`, mp3 →
     `audio/mpeg`; Blob mit diesem Typ speichern.
4. **Größe/Datenrate prüfen und Komprimierung anbieten** (für jede
   importierte Aufnahme, eigene wie fremde):
   - Dauer über `probeAudioDuration()`; Datenrate = Größe × 8 / Dauer.
   - **Auslöser: Datei > 10 MB _und_ Datenrate > 200 kbit/s.** (Eine
     große, aber schon komprimierte Datei — AAC/MP3 — würde durchs
     Umwandeln nicht kleiner, nur schlechter.)
   - Dialog: Dateiname, aktuelle Größe, geschätzte Größe danach
     (Dauer × 128 kbit/s), Knöpfe „Komprimieren" (Standard) und „Original
     behalten".
   - Komprimieren = MP3 mit **128 kbit/s**, Mono bleibt Mono, mit
     Fortschrittsanzeige (Optik wie `showRecExportProgressDialog()`,
     ≈ Z. 14921). Ergebnis als `audio/mpeg`, Endung `.mp3`.
   - **WAV stückweise**: RIFF/`fmt `/`data` selbst lesen (PCM 16/24 Bit
     Ganzzahl und 32 Bit Float, Mono/Stereo) und blockweise in
     `lamejs.Mp3Encoder` füttern — kein `decodeAudioData`, damit keine
     Längengrenze. WAV mit Rate > 48 kHz oder exotischem Format → wie die
     anderen Formate behandeln.
   - **Andere Formate** (m4a/AAC mit hoher Rate, ALAC): über
     `decodeToPcm()` + `encodePcmToMp3()`, aber nur, wenn
     Dauer × 44100 × Kanäle × 4 ≤ `REC_EXPORT_MAX_PCM_BYTES`; sonst Hinweis
     „zu lang, um auf diesem Gerät komprimiert zu werden — Original wird
     gespeichert".
   - Dateien nacheinander verarbeiten, große Puffer nicht länger als nötig
     halten.
5. **Apple Lossless (ALAC)** in `.m4a` (iPhone-Sprachmemos mit Einstellung
   „Verlustfrei") erkennen (Codec aus Teil C):
   - Lässt es sich nicht abspielen/dekodieren (Chrome, Android): Meldung,
     dass dieses Gerät das Format nicht abspielen kann, mit Tipp
     (Sprachmemos → Einstellungen → Audioqualität „Komprimiert", oder auf
     dem iPhone importieren — dort wird umgewandelt). Nicht importieren.
   - Lässt es sich dekodieren (Safari): Komprimier-Dialog **unabhängig von
     der Größe** zeigen, mit Zusatzhinweis, dass das Original sonst nur auf
     Apple-Geräten spielt.
6. **Endungs-Helfer** (z. B. `audioExtForMime(mime)`) einführen und an
   beiden Stellen (Export, Wiederherstellung) verwenden: mp4 → m4a,
   mpeg → mp3, wav → wav, aac → aac, ogg → ogg, webm → webm.
7. Ergebnisbanner (`rec.import*`-Strings) um „übersprungen" ergänzen;
   Meldungen für nicht unterstützte Formate/ALAC.

## Teil C — MP4-Kopfdaten richtig lesen

### Ist-Zustand (im Browser nachgewiesen)

`inspectNormalizationMetadata()` (≈ Z. 6349) kennt nur WAV und sucht sonst
mit `inspectMp3Header()` nach MPEG-Frame-Sync. In einer m4a-Datei findet das
Zufallstreffer: Testdatei AAC 44,1 kHz Mono wurde als **32 kHz** gespeichert
(`track.sampleRate`/`channelCount` über `rememberDuration()`). Betrifft die
Lautstärke-Normalisierung, nicht die Wiedergabe.

### Soll

1. Bei `ftyp` an Byte 4: MP4-Boxen lesen statt MP3 zu raten.
   - Top-Level-Boxen über `blob.slice()` ablaufen (je Box nur den 8- bzw.
     16-Byte-Kopf lesen; `moov` steht bei Dateien ohne „faststart" am
     **Ende**), `moov` begrenzt einlesen (Obergrenze nach eigenem Ermessen,
     einige MB), dann `trak` mit `hdlr` = `soun` → `mdia/minf/stbl/stsd`.
   - Aus dem ersten Sample-Entry: Codec-Kennung (`mp4a`, `alac`, …),
     Kanalzahl, Abtastrate. Für `mp4a` bevorzugt aus `esds` →
     AudioSpecificConfig (Objekttyp, Frequenzindex bzw. explizite Rate,
     Kanalkonfiguration); bei SBR (Objekttyp 5) bzw. PS (29) Rate
     verdoppeln, PS → 2 Kanäle.
   - Rückgabe wie bisher `{ sampleRate, channelCount }`, zusätzlich `codec`
     (für Teil B). Achtung: `rememberDuration()` übernimmt **alle** Schlüssel
     des Rückgabeobjekts in den Track — `codec` daher nicht über diesen Weg
     in den Track schreiben (oder bewusst entscheiden und dokumentieren).
   - Defekte/abgeschnittene Boxen → `null`, nie werfen, nie endlos laufen
     (Größe 0/1 korrekt behandeln, Mindestgrößen prüfen, Iterationen
     begrenzen).
2. Bei erkannten Nicht-MP3-Containern (MP4, `OggS`, `fLaC`, EBML/WebM)
   **nie** auf `inspectMp3Header()` zurückfallen — lieber `null`.
3. Gespeicherte falsche Werte korrigieren sich beim nächsten Laden über
   `rememberDuration()` (überschreibt mit neuen Metadaten) — prüfen.
4. Selbsttests mit synthetischen Bytes: `mp4a` mit `esds` (LC, HE),
   `alac`, `moov` vorne und hinten, abgeschnittene Datei, sowie der
   bisherige Fehltreffer (MP3-artige Bytes im `mdat` dürfen nicht mehr
   zählen).

## Abnahme Paket 1 (selbst prüfen, im Bericht festhalten)

- Mit ffmpeg erzeugt: AAC-m4a Mono und Stereo (mit und ohne
  `-movflags +faststart`), ALAC-m4a (`-c:a alac`), WAV 16 Bit Stereo ≥ 2 min
  (> 10 MB), WAV 24 Bit, MP3.
- Songs importieren: Dateien auswählen mit (a) ZIP, (b) zwei m4a-Dateien
  „<Titel> SOP.m4a"/„<Titel> ALT.m4a", (c) Song-Paket-JSON (vorher aus der
  App exportieren), (d) gemischte Auswahl → Fehlermeldung.
- m4a-Song abspielen; `sampleRate`/`channelCount` im Track stimmen mit
  `ffprobe` überein.
- Aufnahmen importieren: eigener REC-Export (MP3) → automatisch zugeordnet;
  fremde m4a → Songdialog, Zuordnung, Abspielen im REC-Reiter; große WAV →
  Komprimier-Dialog → MP3, Größe plausibel, abspielbar; „Original behalten"
  → WAV bleibt, Export einer WAV-REC hat Endung `.wav` bzw. wird zu MP3;
  ALAC in Chromium → verständliche Meldung.
- +-Menü zeigt genau die drei Einträge; Badge am richtigen Eintrag;
  „In Entwicklung" am Abgleich sichtbar. Screenshots (390×844) im Bericht
  erwähnen (Dateien im Scratchpad).

---

# Paket 2

## Teil D — Vollbild-Editor mit Formatierung für eigene Liedtexte und Notizen

### Ist-Zustand

- Eigener Liedtext (`lyricsNote`) und Notiz (`note`) sind Meta-Datensätze mit
  Feld `text` (Klartext). Bearbeitet wird in Textareas
  (`#lyrics-note-text`, `#note-text`) mit automatischem Speichern beim
  Tippen (`saveLyricsNote`/`saveNote`, `flushLyricsNote`/`flushNote`).
- Liedtext-Reiter: Lese-/Bearbeiten-Umschaltung über `#btn-lyrics-note-edit`
  (`renderLyricsBlock()` ≈ Z. 15734); offizieller Text (`song.lyrics`, aus
  `.txt` im Import) ist schreibgeschützt, der Stift ist dort ausgeblendet.
- Notizen-Reiter: immer offenes Textfeld (`renderNoteBlock()` ≈ Z. 16273).
- Weitere Anzeigen: Vorlesemodus `#lyrics-present-text`
  (`openLyricsPresent()`), Druck `printItems()`, `.txt`-Export
  `printableToText()`/Import `parsePrintableText()` (≈ Z. 16520–16690),
  LRCLIB-Übernahme `applyLrclibLyrics()` (≈ Z. 4071).
- `.lyrics` hat `white-space: pre-wrap; text-align: center`.

### Speicherformat: Markdown-Teilmenge im bestehenden Feld `text`

Die App ist noch nicht im Einsatz — keine Datenmigration, kein
`DATA_VERSION`-Wechsel. Texte ohne Auszeichnung sehen exakt aus wie bisher.

- **Inline:** `**fett**`, `*kursiv*` (lesend auch `_kursiv_`),
  `<u>unterstrichen</u>` (nur genau diese beiden Tags werden erkannt; jedes
  andere `<…>` bleibt Text). Kombinationen müssen funktionieren; die
  Schreibreihenfolge beim Serialisieren festlegen (z. B. `<u>` außen, dann
  `**`, dann `*`).
- **Regeln:** Markierungen gelten nur innerhalb einer Zeile; Öffner direkt
  vor Nicht-Leerzeichen, Schließer direkt nach Nicht-Leerzeichen (`5 * 3`
  bleibt Text); unpaarige Zeichen bleiben Text.
- **Escapes:** `\*`, `\_`, `\\`, `\<` sowie am Zeilenanfang `\-`, `\#` und
  `1\.` usw. Der Serializer maskiert alles, was sonst als Auszeichnung oder
  Liste gelesen würde → **exakte Rundreise** Editor → Text → Editor.
- **Blöcke:** Zeile `- Text` (lesend auch `* Text`, `• Text`) →
  Aufzählungspunkt; `N. Text` → nummeriert. Aufeinanderfolgende Zeilen
  bilden eine Liste; nummerierte Listen behalten die **Startzahl** der
  ersten Zeile (`<ol start>`), danach fortlaufend. Keine verschachtelten
  Listen, keine Überschriften/Links/Code.
- **Zeilenumbrüche bleiben Zeilenumbrüche, Leerzeilen bleiben erhalten**
  (Strophen!) — bewusste Abweichung von CommonMark-Absätzen.
- Reine Funktionen (für Selbsttests): Parser Text → Blockstruktur,
  Escape-Funktion für Fremdtext, Renderer Struktur → DOM (nur
  `createElement`/`textContent`), Serializer Editor-DOM → Text.

### Editor (eine gemeinsame Komponente für beide Arten)

- **Vollbild-Overlay**, Muster `openModal`/`closeModal`; Escape und
  Zurück-Geste (siehe vorhandene `popstate`-Behandlung, ≈ Z. 2456) laufen
  wie „Verwerfen".
- **Eine Leiste oben, eine Zeile, nur Symbole** (je `aria-label` +
  `title`, de/en/pl): links **B**, *I*, U, nummerierte Liste,
  Aufzählungspunkte; rechts **✕ Verwerfen** und **✓ Speichern**. Kein Titel.
  Muss auf 360 px Breite in eine Zeile passen. Formatknöpfe zeigen den
  Zustand an der Cursorstelle (`aria-pressed`, über `queryCommandState` bei
  `selectionchange`) und dürfen Fokus/Auswahl nicht stehlen
  (`pointerdown`/`mousedown` → `preventDefault`, damit die iOS-Tastatur offen
  bleibt).
- **Schreibfläche:** `contenteditable` (WYSIWYG), Formatierung über
  `document.execCommand` (`bold`, `italic`, `underline`,
  `insertOrderedList`, `insertUnorderedList`; `styleWithCSS` aus). Der
  Serializer muss `b/strong`, `i/em`, `u`, `span` mit
  `font-weight`/`font-style`/`text-decoration`, `div`/`p`/`br`, `ul/ol/li`
  verstehen (Chrome, Safari, Firefox erzeugen Unterschiedliches) und alles
  andere auf seinen Text zurückführen.
- **Einfügen/Ablegen nur als reiner Text** (`paste`/`drop` abfangen,
  `insertText`) — fremdes HTML gelangt nie in den Editor.
- Schriftgröße folgt `settings.lyricsFontSize` (A−/A+). Höhe mit `dvh` bzw.
  `visualViewport`, damit Leiste und Cursor bei offener Bildschirmtastatur
  sichtbar bleiben.
- **Verwerfen:** bei Änderungen `confirmDialog`, sonst sofort schließen.
- **Speichern:** serialisieren; leer (nach `trim`) → Datensatz löschen (wie
  bisher „Fertig" mit leerem Text); sonst speichern, Ansicht neu zeichnen.
  Bestehende Schreib-Warteschlangen (`lyricsNoteWrite`/`noteWrite`)
  weiterverwenden.
- **Absturzschutz statt Autospeichern:** Während der Bearbeitung einen
  Entwurf als eigenen Meta-Datensatz (z. B. Schlüssel `editorDraft`,
  `{ kind, songId, text, baseText, updatedAt }`) entprellt (~1 s) und bei
  `visibilitychange`→hidden/`pagehide` schreiben; bei Speichern/Verwerfen
  löschen. Öffnet man den Editor für dieselbe Art + denselben Song und der
  Entwurf weicht vom gespeicherten Text ab → Rückfrage „Ungespeicherte
  Änderungen wiederherstellen?". Der Entwurf gehört **nicht** in Sicherung,
  Song-Paket oder Export (prüfen, wie diese Datensätze sammeln).
- Die alten Textareas und die Autospeicher-Logik entfernen; alle Stellen,
  die `#lyrics-note-text`/`#note-text` nutzen, anpassen (u. a.
  `applyLyricsFontSize`, `applyLrclibLyrics`, Player-Schließen/`pagehide`).

### Einbindung

- **Liedtext-Reiter:** Lesesicht rendert formatiert (eigener **und**
  offizieller Text). Der Bearbeiten-Knopf ist **auch beim offiziellen Text**
  sichtbar: ohne eigenen Text öffnet er den Editor mit einer Kopie des
  offiziellen Textes (entsteht erst beim Speichern als eigener Text, danach
  Quelle „Eigener"); mit eigenem Text wechselt er zur Quelle „Eigener" und
  öffnet diesen. Leerzustand-+ öffnet den Editor leer.
- **Notizen-Reiter:** wie Liedtext — formatierte Lesesicht + Bearbeiten-
  Knopf (gleiche Pille), Leerzustand-+ öffnet den Editor. Hinweis „Wird
  automatisch gespeichert" entfällt.
- **Vorlesemodus** und **Drucken** rendern formatiert.
- **Listen in zentriertem Text** (`.lyrics` ist zentriert) sauber gestalten
  (z. B. `list-style-position: inside`), nach eigenem Ermessen; beide
  Designs.
- **LRCLIB:** übernommenen Text mit der Escape-Funktion maskieren (z. B.
  zensierte „f***"), dann den Editor damit öffnen; gespeichert wird erst mit
  ✓ (README-Satz dazu anpassen).
- **Offizielle Liedtexte im Import** dürfen auch `.md` sein (`TXT_RE` bzw.
  die Liedtext-Erkennung in `scanFiles()`/Dropbox-Abgleich erweitern).
- **Export/Import von Notizen und eigenen Liedtexten** (Einstellungen →
  Daten): Export als **`.md`** (`text/markdown;charset=utf-8`), gültiges,
  lesbares Markdown (z. B. Kopf, je Song `## Titel`, darunter der Text),
  mit maschinenlesbarer Art-Kennung wie bisher. Der Import liest das neue
  Format **und** das alte `.txt`-Format; `accept` um `.md,text/markdown`
  erweitern. Rundreise-Selbsttest. Fachlich: Inhalte, die selbst mit `## `
  beginnen, kann der Serializer ohnehin nicht erzeugen (maskiert); beim
  Import fremder Dateien robust bleiben.

### Abnahme Paket 2 (selbst prüfen, im Bericht festhalten)

- Selbsttests: Parser/Renderer/Serializer-Rundreise für alle
  Inline-Kombinationen, Listen (Startzahl „2." bleibt 2), Leerzeilen,
  Escapes, `<script>`/`<img onerror>` im Text bleibt Text, Altbestand ohne
  Auszeichnung unverändert, Export/Import-Rundreise (neu und alt).
- Browser (Playwright): eigenen Liedtext anlegen, Wort markieren → B →
  ✓ → Lesesicht zeigt fett; erneut öffnen → Zustand identisch; ändern →
  ✕ → Rückfrage; leeren + ✓ → gelöscht; Notiz ebenso; offizieller Text →
  Bearbeiten → Kopie; Listen beider Arten; Einfügen von HTML aus der
  Zwischenablage landet als Text; Vorlesemodus formatiert; Entwurf:
  Editor offen, `visibilitychange` auslösen, Seite neu laden, Editor öffnen
  → Wiederherstellen-Frage. Screenshots 390×844 in beiden Designs.
- Echte iOS-Tastatur lässt sich hier nicht testen — im Bericht als Punkt
  „am Gerät prüfen" aufführen.
