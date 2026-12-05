# Bericht: Import-Wege und Editor

Bericht zu `ARBEITSANWEISUNG-IMPORT-UND-EDITOR.md`. Je Paket ein Abschnitt.

## Paket 1

Teile A, B und C sind umgesetzt; Teil D (Editor, Paket 2) ist nicht angefasst.

### Commits

| Commit | Titel | `SW_VERSION` |
|---|---|---|
| `9091693` | Kopfdaten: MP4-Boxen lesen statt MP3 zu raten (Teil C) | v577 → v578 |
| `103f51a` | Import: +-Menü mit drei Einträgen, „Dateien auswählen“ sortiert selbst (Teil A) | v578 → v579 |
| `40d2b53` | Aufnahmen importieren: m4a, fremde Mitschnitte, Komprimieren (Teil B) | v579 → v580 |

Dazu dieser Bericht in einem eigenen Commit, ohne Shell-Datei und deshalb
ohne neue `SW_VERSION`.

### Umgesetzt

**Teil C: MP4-Kopfdaten** (`inspectNormalizationMetadata()` und Helfer in `app.js`)

- Bei `ftyp` wird nicht mehr nach einem MP3-Frame-Sync gesucht, sondern es
  werden die MP4-Boxen gelesen (`inspectMp4Metadata()`). Die Top-Level-Boxen
  laufen über `blob.slice()` ab, je Box nur der Kopf mit 8 bzw. 16 Byte; `moov`
  wird vorn und hinten gefunden. `moov` wird bis 8 MB gelesen, dann `trak` mit
  `hdlr` = `soun` → `stsd` → der erste Sample-Entry (Version 0/1/2,
  QuickTime-`wave` eingeschlossen). Bei `mp4a` kommen die Werte aus `esds` →
  AudioSpecificConfig: Objekttyp, Frequenzindex oder explizite Rate,
  Kanalkonfiguration. Bei SBR wird die Erweiterungsrate genommen, ohne sie
  die Rate verdoppelt; PS ergibt 2 Kanäle. Bei `alac` kommen die Werte aus
  der `alac`-Box.
- Rückgabe `{ sampleRate, channelCount, codec }`. `codec` kommt **nicht** in
  den Track: `normalizationTrackMetadata()` filtert vor `rememberDuration()`
  aus, als bewusste Entscheidung. Den Codec braucht nur der REC-Import.
- Defekte Boxen geben `null` zurück und werfen nie. Größe 0 bzw. 1 wird
  richtig behandelt, Mindestgrößen werden geprüft, die Iterationen sind
  begrenzt (512 Kind-, 1024 Top-Level-Boxen). Ein Codec-Box-Kopf ohne Inhalt
  ergibt `null`.
- Andere Container lesen ihre eigenen Felder und fallen nie auf die MP3-Suche
  zurück: WAV (`readWavLayout()`/`parseWavFmt()`, Chunk-Lauf über
  `blob.slice()`, EXTENSIBLE aufgelöst), FLAC (STREAMINFO), Ogg (Vorbis/Opus),
  ADTS. EBML/WebM ergibt `null`.
- Selbsttests (`runAsyncSelfTests()`) mit synthetischen Bytes: AAC-LC mit
  `moov` vorn bzw. hinten, HE-AAC, HE-AAC v2, HE ohne explizite
  Erweiterung, ALAC, QuickTime-`wave`, 64-Bit-`mdat`-Größe, MP3-artige
  Bytes im `mdat` ohne `moov` (der alte Fehltreffer, jetzt `null`), reines
  Video, abgeschnittene `esds`/`moov`-Köpfe/`mdat`, Boxgröße 4 und 0, FLAC,
  Ogg/Opus, WebM, ADTS, WAV sowie `normalizationTrackMetadata()` ohne `codec`.

**Teil A: Import-Wege**

- Das +-Menü hat genau drei Einträge: „Platzhalter hinzufügen“,
  „Aufnahmen importieren“ (`recordings`) und „Songs importieren“
  (→ `#import`, mit dem Badge `.dropbox-sync-count`), in de/en/pl wie
  vorgegeben. „Aus Paket“ und „Dropbox abgleichen“ sind samt der nicht
  mehr genutzten Strings entfernt.
- `#rec-import-input` liegt auf oberster Ebene. „Song importieren“
  (`#btn-song-import`) ist aus den Einstellungen entfernt;
  `importSongPackage()` bleibt und läuft jetzt über die Import-Seite.
- Auf der Import-Seite heißt der Knopf jetzt „Dateien auswählen“
  (`#import-files-input`, Mehrfachauswahl). `classifyImportFiles()` sortiert
  nach Endung, ohne Endung nach MIME-Typ. Genau eine ZIP läuft wie bisher als
  ZIP-Import, jede `.json` über `importSongPackage()`, Audiodateien über
  `startLooseAudioImport()`. Bei ZIP zusammen mit anderen Dateien oder bei
  mehreren ZIPs kommt eine Meldung, und nichts wird importiert. Unbekannte
  Dateien werden im Banner genannt. `import.intro` ist angepasst. Den
  Hauptknopf in `renderDropboxSyncUi()` bekommt „Dateien auswählen“, wenn
  kein Abgleich-Server eingetragen ist, sonst „Mit Dropbox abgleichen“.
- Lose Audiodateien: Der Titelvorschlag kommt aus
  `suggestSongTitleFromFiles()`/`looseAudioTitle()`. Endung und Stimmkürzel
  fallen weg (Regeln von `detectVoice()`), die Schreibweise bleibt, der
  häufigste Rest gewinnt, sonst der Dateiname. Danach fragt `promptDialog()`
  „Zu welchem Song gehören die Dateien?“, dann läuft dieselbe Kette wie beim
  Ordner-Import. `validateImportSelection()` ist als gemeinsamer Kern aus
  `validateFolderImportSelection()` herausgezogen und funktioniert auch ohne
  `webkitRelativePath`.
- „In Entwicklung“ steht als Badge (`.badge--dev`) am Knopf
  `#btn-dropbox-sync` und am Eintrag „Abgleich-Server“ in Einstellungen →
  Hilfe. Es ist Teil des zugänglichen Namens, in de/en/pl.
- README: neuer Abschnitt „Import“, dazu „Dropbox-Abgleich“ („in
  Entwicklung“, „Einstiege“) und „Song-Export/-Import“.

**Teil B: „Aufnahmen importieren“** (`importRecordingFiles()` in `app.js`)

- Angenommen werden `.mp3`, `.m4a`, `.aac` und `.wav` (Endungen und
  MIME-Typen im `accept`; `recImportExt()`) sowie weiterhin `.json`-REC-Pakete.
  Andere Formate werden im Banner genannt. Der erste Schritt prüft die
  Signatur (`looksLikeAudio()`), gelesen wird dafür nur der Dateianfang
  (`inspectRecImportFile()`).
- Eigene REC-Exporte ordnen sich wie bisher selbst zu: über die ID3-Kennung
  oder das Dateinamensschema (`parseRecExportName()`), das Abschneiden der
  Endung gilt jetzt für alle vier Formate. Fehlt der Song, wird er als
  Platzhalter angelegt.
- Fremde Mitschnitte sammelt der Durchlauf und zeigt sie danach in **einem**
  Dialog (`pickSongForRecordings()`, Overlay + `mountModal` wie
  `lrclibPickDialog()`). Der Dialog listet die Dateinamen kurz auf (bis 4,
  dann „und N weitere“) und zeigt die Songliste mit Suchfeld. Der beste
  Treffer steht oben und ist vorausgewählt (`bestSongMatchForFiles()`). Gibt
  es keinen Treffer, ist nichts gewählt und „Zuordnen“ ist gesperrt. Dazu
  kommen „Neuer Song …“ (`promptDialog` → `createPlaceholderSong`) und
  „Abbrechen“; abgebrochene Dateien zählen im Banner als „übersprungen“.
  REC-Name ist der Dateiname ohne Endung, das Datum `file.lastModified`,
  eine Stimme gibt es nicht. `mimeType` kommt aus `AUDIO_MIME`, der Blob
  wird mit diesem Typ gespeichert.
- Komprimieren (`storeImportedRecording()`): Auslöser ist eine Größe über
  10 MB **und** eine Datenrate über 200 kbit/s
  (`shouldOfferRecCompression()`, Dauer über `probeAudioDuration()`). Der
  Dialog nennt Dateiname, Größe und die geschätzte MP3-Größe
  (`estimateMp3Bytes()`). „Komprimieren“ ist der Standard und hat den Fokus,
  „Original behalten“ speichert die Datei unverändert. Das Ergebnis ist eine
  MP3 mit 128 kbit/s (`audio/mpeg`, `.mp3`); Mono bleibt Mono. Der
  Fortschritt erscheint in `showRecExportProgressDialog()` mit eigenen Texten.
  - WAV stückweise (`encodeWavToMp3()`): `fmt `/`data` werden selbst
    gelesen (`readWavLayout()`). Der data-Chunk wird in Stücken von
    1152 × 64 Frames gelesen, gewandelt (`wavSampleReader()`: 16/24 Bit
    Ganzzahl, 32 Bit Float) und blockweise in `lamejs.Mp3Encoder` gefüttert.
    Es gibt kein `decodeAudioData` und damit keine Längengrenze.
    `wavStreamable()` lässt nur MP3-Abtastraten bis 48 kHz, Mono/Stereo und
    ein passendes `blockAlign` zu.
  - Alles andere (andere WAVs wie 96 kHz, M4A/AAC, ALAC) läuft über
    `decodeToPcm()` + `encodePcmToMp3()`, aber nur innerhalb
    `REC_EXPORT_MAX_PCM_BYTES` (`recDecodeFits()`). Sonst gibt es einen
    Hinweis, und das Original wird gespeichert.
- Apple Lossless: Kann das Gerät es nicht dekodieren (`alacDecodable()`),
  kommt eine Meldung mit Tipp (Sprachmemos → Audioqualität „Komprimiert“
  oder auf dem iPhone importieren), und die Datei wird nicht importiert. Kann
  es dekodieren, kommt der Komprimier-Dialog unabhängig von der Größe, mit
  dem Zusatz, dass das Original sonst nur auf Apple-Geräten spielt.
- `audioExtForMime()` liefert die Endung beim REC-Export (Originalformat
  bei zu langen RECs), beim Wiederherstellen aus einer Sicherung und
  zusätzlich an den beiden Stellen, an denen ein Take gespeichert wird.
- Das Ergebnisbanner nennt „zugeordnet“, „übersprungen“ und „nicht als Audio
  erkannt“ (umformuliert, vorher „nicht als REC erkannt“). Eigene Banner gibt
  es für nicht unterstützte Formate, ALAC, „zu lang zum Komprimieren“,
  fehlgeschlagenes Komprimieren und Speicherfehler. `rec.importPending*`
  sind entfernt, weil nicht mehr genutzt.
- Selbsttests in `runSelfTests()`: `audioExtForMime`, `recImportExt`,
  `shouldOfferRecCompression` (mit der 200-kbit/s-Grenze), `estimateMp3Bytes`,
  `recDecodeFits`, `wavStreamable`, `wavSampleReader` (24 Bit, Float mit
  Übersteuerung und NaN), `parseRecExportName` (neu und alt) und
  `bestSongMatchForFiles`. In `runAsyncSelfTests()` wandelt `encodeWavToMp3()`
  echte, synthetisch gebaute WAVs (16 Bit Stereo 44,1 kHz, 24 Bit Stereo
  48 kHz, Float Mono 22,05 kHz) in MP3 um; geprüft werden Typ, Rate,
  Kanäle, Größe und Fortschritt, und eine leere WAV wird abgelehnt.
- README: neuer Abschnitt „Aufnahmen importieren“, dazu die Abschnitte
  „Import“ und „REC-Pakete“.

### Eigene Entscheidungen und Abweichungen

- **Lose Audiodateien (A):** Die Anweisung nennt virtuelle Pfade
  `<Titel>/<Dateiname>`. Die Dateien liegen stattdessen im Wurzelverzeichnis,
  und der Titel geht als Wurzeltitel in `scanFiles(items, title)` ein, so
  wie bei einem ZIP mit losen Dateien. So kann ein „/“ im eingegebenen Titel
  keinen Sammelordner vortäuschen. Das Ergebnis ist dasselbe: ein Song mit
  diesem Titel.
- **Unbekannte Dateien (A):** Sind daneben brauchbare Dateien in der
  Auswahl, ist das Banner ein Hinweis (12 s), sonst eine Fehlermeldung.
  Song-Pakete und lose Audiodateien dürfen gemischt werden und laufen
  nacheinander; nur eine ZIP muss allein stehen.
- **Was als „eigener REC“ gilt (B):** Selbst zugeordnet werden nur Dateien
  mit ID3-Kennung oder Dateinamensschema und mit Songtitel. Bisher wurde
  auch eine fremde MP3 mit Album-Tag (`TALB`) als REC genommen, mit dem
  Albumnamen als Songtitel. Jetzt geht sie in den Songdialog, und `TALB`
  hilft nur noch bei der Vorauswahl. Ein eigener Export ohne Songtitel geht
  ebenfalls in den Dialog, statt als REC ohne Song liegen zu bleiben;
  Name, Stimme und Datum aus den Tags bleiben dabei erhalten.
- **Komprimieren ohne Dialog, wenn es nicht geht (B):** Passt eine
  Nicht-WAV-Datei nicht in `REC_EXPORT_MAX_PCM_BYTES`, wird vor dem Dialog
  geprüft. Es kommt kein Angebot, das dann scheitern würde, sondern gleich
  der Hinweis „zu lang … das Original wird gespeichert“.
- **Kleine Härtungen (B):** Escape und ein Klick neben den Komprimier-Dialog
  bedeuten „Original behalten“. Der REC-Name wird auf
  `BACKUP_MAX_TITLE_LEN` (300) gekürzt, damit Sicherungen einspielbar
  bleiben. Ein Datum aus Tag oder Dateiname wird nur im Format JJJJ-MM-TT
  übernommen; ohne Datum gilt `lastModified`, vorher war es „jetzt“. Eine
  Stimme wird nur übernommen, wenn sie in `VOICE_ORDER` steht.
- **Vorauswahl (B):** Der normalisierte Songtitel muss als ganze Wortfolge
  im Dateinamen stehen; zu kurze Titel (unter 3 Zeichen) zählen nicht. So
  greift „Augen“ nicht bei „Blaue_Augen_Probe“, und „Testlied“ nicht bei
  „Testliedchen“. Bei mehreren Treffern gewinnen die meisten Dateien, bei
  Gleichstand der längere Titel. Der gewählte Song bleibt beim Suchen oben
  sichtbar, damit „Zuordnen“ nie einen unsichtbaren Song nimmt. Der
  Anfangsfokus liegt auf der Liste, nicht im Suchfeld, damit auf dem Handy
  keine Tastatur die Liste verdeckt.
- **24 Bit und Float (B):** Beide werden ohne Dither auf 16 Bit gebracht
  (lamejs nimmt Int16). Bei Übe-Aufnahmen ist das nicht hörbar.
- **`audioExtForMime()`:** Unbekannte Typen ergeben wie bisher `webm`. Der
  Helfer steht zusätzlich an den beiden Take-Speicherstellen
  (`autoSaveTake` und normales Speichern), damit keine dritte Ableitung
  übrig bleibt.
- **Export einer behaltenen WAV-REC:** Normal wird sie wie jede REC als MP3
  kodiert. Nur über der Speichergrenze geht das Original mit `.wav` hinaus
  (vorher `.webm`).

### Wie getestet

Alle Hilfsdateien liegen im Scratchpad unter
`/tmp/claude-0/s/603815908301/scratchpad/paket1/`, nichts davon ist im Repo.
Getestet wurde mit Playwright im headless Chromium, 390 × 844, gegen
`python3 -m http.server`.

**Testdateien (ffmpeg):**

- AAC-m4a Mono 44,1 kHz: „Testlied SOP.m4a“, „Testlied ALT.m4a“, „Neue
  Aufnahme 12.m4a“, „Testlied Probe.m4a“.
- AAC-m4a Stereo 48 kHz mit bzw. ohne `+faststart`: „Stereo vorne.m4a“,
  „Stereo hinten.m4a“.
- ALAC-m4a: „Neue Aufnahme ALAC.m4a“.
- WAV 16 Bit Stereo, 150 s, 26,5 MB: „Probe gross 16bit.wav“.
- WAV 24 Bit Stereo 48 kHz: 10 s und 40 s/11,5 MB.
- WAV 32 Bit Float Mono, 70 s/12,3 MB, und WAV 16 Bit Stereo 96 kHz,
  30 s/11,5 MB.
- MP3: „Testlied FULL.mp3“ und ein REC nach Namensschema; rohes ADTS-AAC;
  Ogg Vorbis; eine Textdatei mit Endung `.mp3`; ein ZIP; ein Song-Paket
  (aus der App exportiert); ein REC-Paket.

**Selbsttests:** Bei jedem Lauf bestanden: „Alle 39482 Prüfungen der Datei-
und Titelerkennung bestanden“, „[Selbsttest async] … bestanden“
(`chorApp.selfTestAsync()` liefert `[]`, lamejs war geladen, also lief der
WAV→MP3-Test), Audiopfad und Normalisierungs-Worker. In der Konsole stand
sonst nur das erwartete `[notiz] Error: Testfehler`.

**Abnahme Paket 1:**

| Punkt | Ergebnis |
|---|---|
| Kopfdaten (Teil C), alte gegen neue Logik in Node | Vorher: „Testlied SOP.m4a“ 32000 Hz, „Stereo hinten.m4a“ 44100/1, „Testlied ALT.m4a“ 24000/2. Jetzt alle wie `ffprobe` (44100/1, 48000/2, 44100/1), auch „Stereo vorne/hinten“; ALAC → `{44100, 1, 'alac'}`. |
| m4a-Song abspielen, Track-Werte | ZIP-Import mit m4a, abgespielt: SOP 48000/2, ALT 44100/1 = `ffprobe`. Absichtlich falsch gesetzte Altwerte (32000/2) waren nach dem nächsten Laden korrigiert, und im Track steht kein `codec`. Lose „Testlied SOP/ALT.m4a“: beide 44100/1 = `ffprobe`. |
| Songs importieren (a) ZIP | ZIP-Import über „Dateien auswählen“ läuft wie bisher. |
| (b) „Testlied SOP.m4a“ + „Testlied ALT.m4a“ | Rückfrage mit Vorschlag „Testlied“, Auswahlmaske, ein Song mit 2 Spuren. Eine zusätzlich gewählte `.txt` wird im Banner genannt. |
| (c) Song-Paket-JSON (vorher aus der App exportiert) | Rückfrage „Song importieren?“ und danach „„Testlied“ importiert: 2 Spuren.“ |
| (d) gemischt | ZIP + m4a, zwei ZIPs und nur `.txt` ergeben je eine Meldung; danach sind 0 Songs angelegt. |
| +-Menü, Badge, „In Entwicklung“ | Genau 3 Einträge in der richtigen Reihenfolge; Badge „3“ an „Songs importieren“; „In Entwicklung“ am Abgleich-Knopf und am Abgleich-Server, im zugänglichen Namen; „Song importieren“ in den Einstellungen ist weg. Geprüft in beiden Designs. |
| Eigener REC-Export (MP3) | REC nach Namensschema: „1 REC zugeordnet.“ (Testlied, Alt, „Probe 2“), kein Dialog. Diesen REC über das REC-Menü exportiert (MP3 mit `ChorAppREC`-Tag), als „umbenannt.mp3“ wieder importiert: über das Tag zugeordnet, Datum aus dem Tag. Ein REC für einen unbekannten Song legt den Platzhalter an. |
| Fremde m4a | „Neue Aufnahme 12.m4a“ + „Testlied Probe.m4a“: Dialog „Zu welchem Song gehören diese Aufnahmen?“, „Testlied“ steht oben und ist gewählt, Fokus darauf → „2 RECs zugeordnet.“ (`audio/mp4`, Name = Dateiname, Datum = `lastModified`, keine Stimme). Im REC-Reiter abgespielt: `<audio>` lief (1,5 s), der Knopf zeigte „pausieren“. Ohne Treffer: keine Vorauswahl, „Zuordnen“ gesperrt. Suche „platz“ filtert; eine Suche ohne Treffer zeigt „Kein Song passt zur Suche.“ Abbrechen → „1 Datei übersprungen.“ (Hinweis, kein Fehler); ebenso mit Escape. „Neuer Song …“: Rückfrage mit Vorschlag „Neue Aufnahme 12“, der neue Platzhalter steht in der Songliste. Rohes AAC → `audio/aac`, abspielbar. |
| Große WAV → Komprimieren | Dialog: „„Probe gross 16bit.wav" ist 25 MB groß. Als MP3 (128 kbit/s) wären es etwa 2,3 MB …“, Fokus auf „Komprimieren“. Ergebnis: MP3 mit 2 400 757 Byte, 44,1 kHz Stereo, 128 kbit/s, 150,05 s (`ffprobe`). Spielt im `<audio>` (150 s) und dekodiert. Dauer im Browser etwa 6 s. |
| „Original behalten“ | WAV bleibt (`audio/wav`, 26,46 MB) und spielt. Export dieser REC ergibt `REC_Testlied_Ohne Stimme_WAV behalten.mp3` (MP3 Stereo, 150 s). Mit künstlich über die Grenze gesetzter Dauer: `….wav` und der Hinweis „Originalformat (WAV)“. |
| Weitere WAVs (eine Auswahl, ein Dialog, drei Komprimier-Dialoge) | 24 Bit Stereo 48 kHz → MP3 48 kHz Stereo, 640 512 B; Float Mono → MP3 **Mono**, 44,1 kHz, 1 120 548 B; 96 kHz (Dekodierweg) → MP3 44,1 kHz Stereo, 480 653 B. Alle laut `ffprobe` 128 kbit/s mit richtiger Dauer, alle abspielbar. |
| ALAC in Chromium | Ohne Songdialog, kein REC angelegt. Banner: „Nicht importiert (Apple Lossless — kann dieses Gerät nicht abspielen): … Tipp: …“. Chromium meldet für ALAC `canPlayType` "", `<audio>`-Fehler 4 und `EncodingError` beim Dekodieren, gleich im mitgelieferten Chromium und im Chrome-Kanal. |
| Andere Formate | `.ogg` → „Nicht importiert, weil das Format nicht unterstützt wird …“; Text als `.mp3` → „1 Datei nicht als Audio erkannt.“ |
| REC-Paket + m4a in einer Auswahl | Paket eingespielt („1 Paket importiert. 2 RECs dazu.“, Song als Platzhalter, Kette mit 2 Teilen). Danach Songdialog für die m4a → zugeordnet. |
| Englisch | Dialog und Banner auf Englisch („Which song does this recording belong to?“, „1 file skipped, 1 file not recognised as audio.“). |

**Screenshots** (390 × 844):

- Teil A, beide Designs:
  - `/tmp/claude-0/s/603815908301/scratchpad/paket1/shots/a-fab-menu-konfetti.png`
  - `/tmp/claude-0/s/603815908301/scratchpad/paket1/shots/a-fab-menu-serious.png`
  - `/tmp/claude-0/s/603815908301/scratchpad/paket1/shots/a-import-view-konfetti.png`
  - `/tmp/claude-0/s/603815908301/scratchpad/paket1/shots/a-import-view-serious.png`
  - `/tmp/claude-0/s/603815908301/scratchpad/paket1/shots/a-settings-worker-konfetti.png`
  - `/tmp/claude-0/s/603815908301/scratchpad/paket1/shots/a-settings-worker-serious.png`
- Teil A, Abläufe:
  - `/tmp/claude-0/s/603815908301/scratchpad/paket1/shots/a-loose-prompt.png`
  - `/tmp/claude-0/s/603815908301/scratchpad/paket1/shots/a-loose-sheet.png`
  - `/tmp/claude-0/s/603815908301/scratchpad/paket1/shots/a-mixed-error.png`
  - `/tmp/claude-0/s/603815908301/scratchpad/paket1/shots/a-player-testlied.png`
- Teil C:
  - `/tmp/claude-0/s/603815908301/scratchpad/paket1/shots/c-player-zipsong.png`
- Teil B, Songdialog:
  - `/tmp/claude-0/s/603815908301/scratchpad/paket1/shots/b-assign-preselected-konfetti.png`
  - `/tmp/claude-0/s/603815908301/scratchpad/paket1/shots/b-assign-preselected-serious.png`
  - `/tmp/claude-0/s/603815908301/scratchpad/paket1/shots/b-assign-nomatch-konfetti.png`
  - `/tmp/claude-0/s/603815908301/scratchpad/paket1/shots/b-assign-search-empty.png`
  - `/tmp/claude-0/s/603815908301/scratchpad/paket1/shots/b-assign-newsong-prompt.png`
  - `/tmp/claude-0/s/603815908301/scratchpad/paket1/shots/b-assign-en.png`
- Teil B, Komprimieren:
  - `/tmp/claude-0/s/603815908301/scratchpad/paket1/shots/b-compress-dialog-konfetti.png`
  - `/tmp/claude-0/s/603815908301/scratchpad/paket1/shots/b-compress-dialog-serious.png`
  - `/tmp/claude-0/s/603815908301/scratchpad/paket1/shots/b-compress-progress.png`
- Teil B, REC-Reiter:
  - `/tmp/claude-0/s/603815908301/scratchpad/paket1/shots/b-rec-tab-testlied.png`
  - `/tmp/claude-0/s/603815908301/scratchpad/paket1/shots/b-rec-playing.png`
- Teil B, Meldungen:
  - `/tmp/claude-0/s/603815908301/scratchpad/paket1/shots/b-alac-message.png`
  - `/tmp/claude-0/s/603815908301/scratchpad/paket1/shots/b-unsupported-message.png`
  - `/tmp/claude-0/s/603815908301/scratchpad/paket1/shots/b-messages-serious.png`

Die Testskripte liegen daneben (`t-parta.cjs`, `t-partb.cjs`,
`t-partb2.cjs`, `t-partb3.cjs`, `t-partc*.cjs`, `t-selftests.cjs`).

### Nicht getestet und bekannte Grenzen

- **Kein Safari/iOS, kein echtes Android-Gerät.** Getestet ist nur Chromium
  headless. Den Zweig „ALAC lässt sich dekodieren“ (Komprimier-Dialog mit
  Apple-Hinweis, Umwandlung über `decodeToPcm()`) hat kein echter Browser
  durchlaufen. Er verlässt sich auf `canPlayType('audio/mp4;
  codecs="alac"')` und fällt sonst auf einen echten Dekodierversuch zurück.
  Den Speicherbedarf auf dem Handy habe ich nicht gemessen.
- Die Meldungen „zu lang, um … komprimiert zu werden“ und „Komprimieren hat
  nicht geklappt“ habe ich im Browser nicht ausgelöst. Dafür bräuchte es
  eine Nicht-WAV-Datei von über ~50 min Stereo bzw. einen Encoderfehler.
  Abgedeckt ist nur die Grenze selbst (`recDecodeFits()` im Selbsttest).
- WAVs mit 8/11,025/12 kHz laufen stückweise; lamejs begrenzt diese Raten
  (MPEG 2.5) auf 64 kbit/s. Das betrifft nur so kleine Raten und ist ein
  Formatlimit.
- Wer dieselbe Datei zweimal importiert, bekommt zwei RECs, wie bisher.
- Der Fortschrittsbalken ist bei kleinen Prozentwerten kaum sichtbar. Das
  ist die bestehende Optik von `showRecExportProgressDialog()`, hier nicht
  geändert.
- Komprimierte RECs tragen keine ID3-Tags. Die gehören zum Export, nicht zur
  Ablage.

### Offene Punkte

- Zu lange RECs gibt der Export im Originalformat weiter, bei
  App-Aufnahmen oft `.webm` (Chrome/Android) oder `.ogg`. Solche Dateien
  nimmt „Aufnahmen importieren“ nicht an, weil die Anweisung nur
  MP3/M4A/AAC/WAV nennt. Wenn eigene Exporte immer wieder einspielbar sein
  sollen, müsste `.webm` dazukommen; das ist zu entscheiden.
- Abnahme auf einem iPhone (ALAC über Safari, Sprachmemo-Import) und auf
  einem Android-Gerät (große WAV, Speicher) steht noch aus.

## Paket 2

Teil D ist umgesetzt. Die Teile A bis C sind nicht angefasst.

### Commits

| Commit | Titel | `SW_VERSION` |
|---|---|---|
| `3262beb` | Liedtext und Notizen: Vollbild-Editor mit Formatierung, Markdown als Format | v580 → v581 |

Dazu dieser Bericht in einem eigenen Commit. Er enthält keine Shell-Datei
und deshalb keine neue `SW_VERSION`.

### Umgesetzt

- **Format** (`app.js`, Abschnitt „LIEDTEXT-/NOTIZFORMAT“): reine
  Funktionen `parseMdInline()`/`parseMarkdown()`, `renderMarkdown()` (nur
  `createElement`/Textknoten, je Zeile ein `<div>`, leere Zeile mit `<br>`,
  `<ol start>`), `serializeMdEditor()` (Editor-DOM → Text),
  `escapeMarkdown()`, `canonicalMarkdown()`. Die Regeln entsprechen der
  Anweisung. Es gibt keine Migration und keinen Wechsel von
  `DATA_VERSION`.
- **Editor** `#md-editor` (`openMarkdownEditor()`): eine Komponente für
  beide Arten. Die Leiste hat eine Zeile und nur Symbole: links B, I, U,
  nummerierte Liste und Aufzählung, rechts ✕ und ✓. Jeder Knopf hat
  `aria-label`/`title` in de/en/pl und `aria-pressed` über
  `queryCommandState`; `pointerdown`/`mousedown` rufen `preventDefault` auf.
  Die Formatierung läuft über `contenteditable` und `execCommand`
  (`styleWithCSS` aus). Einfügen und Ablegen gehen nur als reiner Text. Die
  Höhe folgt `dvh` und `visualViewport`, die Schriftgröße
  `settings.lyricsFontSize`. ✕, Escape und die Zurück-Geste (eigener
  Verlaufseintrag `mdEditor`, Zweig im `popstate`) fragen bei Änderungen
  nach. ✓ mit leerem Text löscht den Datensatz. Schreibfehler halten den
  Editor offen.
- **Entwurf** in `editorDraft` (ohne `type`): entprellt nach 1 s, sofort bei
  `visibilitychange`→hidden und `pagehide`. Speichern und Verwerfen löschen
  ihn. Beim Öffnen fragt die App „Ungespeicherte Änderungen
  wiederherstellen?“. Sicherung, Song-Paket und Export sammeln über
  `metaByType()`, deshalb ist der Entwurf dort nicht dabei (im Export
  geprüft).
- Die alten Textareas, die Autospeicher- und Flush-Logik
  (`save*`/`flush*`, Timer, Aufrufe beim Reiter-/Songwechsel, Schließen,
  `pagehide`, Löschen aller Daten) und das CSS für `.note-box` sind
  entfernt. Es schreiben nur noch `commitLyricsNoteText()`/`commitNoteText()`
  über `lyricsNoteWrite`/`noteWrite`, auch für einen Song, der nicht mehr
  offen ist.
- **Einbindung:** Lesesicht, Vorlesemodus und Druck zeigen formatiert.
  „Bearbeiten“ steht auch beim offiziellen Text und öffnet dort eine Kopie.
  Der Notizen-Reiter hat eine Lesesicht mit derselben Pille, der Hinweis
  „automatisch gespeichert“ ist weg. LRCLIB-Treffer öffnen maskiert im
  Editor. `TXT_RE` nimmt `.txt|.md` an. Export als `.md`, Import liest neu,
  fremd und alt, `accept` ist erweitert. README hat den neuen Abschnitt
  „Liedtext und Notizen“, der LRCLIB-Satz und „Daten und Speicherorte“ sind
  angepasst.

### Eigene Entscheidungen und Abweichungen

- **Kursiv neben Fett wird als `_…_` geschrieben** (`**_fett-kursiv_**`,
  `**a**_b_`), sonst als `*…*`. Mit Sternchen allein entstanden mehrdeutige
  Folgen wie `***`/`****`. Ein Zufallstest mit 1 Mio. Zeilen hat das
  nachgewiesen: `**a*b***_c_` las sich falsch. Lesend gilt dazu die
  CommonMark-„Dreierregel“. `_` kennt keine Wortinnen-Sperre, sonst ginge
  `_` neben Buchstaben nicht. Folge: Ein fremdes `.md` mit `snake_case_wort`
  wird kursiv. Eigener und LRCLIB-Text wird maskiert und ist davon nicht
  betroffen.
- **Leerraum am Rand einer Formatierung verliert sie** (`<b> fett </b>` →
  ` **fett** `), denn Markierungen dürfen nicht an Leerraum grenzen. Das ist
  unsichtbar, nur ein unterstrichenes Leerzeichen am Rand entfällt. Die
  exakte Rundreise gilt Text → Editor → Text. In die Gegenrichtung ist sie
  bis auf diesen Punkt exakt.
- **Offizieller `.txt`-Liedtext wird beim Import maskiert** gespeichert,
  `.md` bleibt, wie es ist. Leerzeilen am Ende fallen weg, beim Import und
  beim Speichern (`mdTrimTrailingLines()`). Sonst stand in der Lesesicht
  eine leere Zeile am Ende. Schon gespeicherte `.txt`-Texte werden nicht
  umgestellt, weil die App noch nicht im Einsatz ist.
- **LRCLIB:** Die Rückfrage „Eigenen Liedtext ersetzen?“ ist entfallen.
  Ersetzt wird erst mit ✓, ✕ lässt den vorhandenen Text stehen. Die
  Strings `lyrics.lrclib.replace*`, `lyrics.lrclib.applied`,
  `lyrics.doneAria` und `notes.autosaveHint` sind entfernt;
  `lyrics.lrclib.pickText` ist angepasst.
- **„Geändert?“** vergleicht mit `canonicalMarkdown()` des Ausgangstexts.
  Ein anders geschriebener Text (`* Punkt`) gilt beim bloßen Öffnen also
  nicht als geändert. ✓ ohne Änderung an einem vorhandenen Text schreibt
  nichts.
- Es gibt **nur einen Entwurf**. Ein neuer Entwurf zu einem anderen Song
  ersetzt den alten. Gelöscht wird er nur von der Sitzung, die ihn
  geschrieben oder wiederhergestellt hat.
- **Export-Format:** Zeile 1 `<!-- chor-app-export: note|lyricsNote -->`,
  dann `# Überschrift`, das Datum und je Song `## Titel`, eine Leerzeile und
  der Text. Der Import nimmt genau eine Leerzeile nach der Überschrift weg.
  Ein Text mit eigener Leerzeile vorn bleibt deshalb erhalten. Altformat
  (`=====`): Die Texte werden mit `escapeMarkdown()` maskiert, weil sie
  reiner Text waren.
- Einem Fehler in Chrome bin ich nebenbei begegnet: Nach „alles löschen“
  nahm Chrome die Schreib-Formatierung in die nächste Sitzung mit. Der
  Editor setzt den Cursor deshalb beim Öffnen ausdrücklich neu.
- Abgelegt wird immer als Text, auch beim Verschieben innerhalb des Editors.
  Formatierter Text wird beim Ziehen also kopiert und verliert seine
  Formatierung. Das ist selten und bewusst einfach gehalten.

### Getestet

**Selbsttests** (`runSelfTests()`, alle bestanden, Chromium):

- Parser-Fälle: alle Inline-Kombinationen, `5 * 3`, Unpaariges, Escapes,
  `<b>` bleibt Text, `<U>` geht, `f***`.
- Blöcke: Leerzeilen, `-`/`*`/`•`, Startzahl 2.
- Rundreise Text → DOM → Text für 9 kanonische Texte, darunter Listen,
  Escapes, `<script>`/`<img onerror>` und Text ohne Auszeichnung.
- `renderMarkdown` erzeugt kein `script`/`img`.
- Schreibvarianten → kanonisch.
- Neun Browser-DOM-Varianten (`strong`/`em`/`span style`,
  `font-weight:normal` in `b`, `p`/`div`/`br`, `ol start`, `font`/`a`/
  `table`).
- `escapeMarkdown`.
- Zufallsrundreise mit 3000 Zeilen und festem Startwert.
- Export/Import: neu, fremdes Markdown und alt, mit Artprüfung.

Außerhalb der App lief zusätzlich ein Zufallstest in Node (je 1 Mio. bzw.
300 000 Zeilen, 0 Fehler).

**Browser** (Playwright, Chromium headless, 390 × 844), 46 Prüfungen in
`t3.cjs`, alle OK:

- ZIP mit `.txt`- und `.md`-Liedtext: maskiert bzw. unverändert gespeichert,
  formatiert angezeigt.
- Offizieller Text → Bearbeiten → Kopie; erst ✓ legt den eigenen Text an,
  danach Quelle „Eigener“.
- Leerzustand-+ öffnet leer. Wort markieren → B: `aria-pressed`, der Fokus
  bleibt, ✓ speichert `Hallo **schöne** Welt`, die Lesesicht ist fett.
- Erneut öffnen: das DOM ist identisch.
- ✕ mit Änderung fragt nach; Abbrechen lässt offen, Verwerfen ändert nichts.
  ✕ ohne Änderung schließt sofort, ebenso Escape. Die Zurück-Geste fragt
  nach, Verwerfen schließt, der Player bleibt offen.
- Aufzählung und nummerierte Liste im Liedtext (`- …`/`1. …`) und in der
  Notiz (u/i, Liste, nummeriert).
- HTML in der Zwischenablage (`<b>`, `<img onerror>`, `<script>`) landet als
  reiner Text, nichts ausgeführt.
- Der Vorlesemodus zeigt formatiert.
- Leeren + ✓ löscht, für Liedtext und Notiz.
- LRCLIB (Antwort gestubbt): Editor mit `f***`, `1.` und `-` als Text,
  gespeichert erst mit ✓, maskiert.
- Entwurf: Editor offen, `visibilitychange` → Entwurf geschrieben, neu
  geladen, Editor geöffnet → Wiederherstellen-Frage → Text wieder da →
  ✓ → Entwurf gelöscht.
- `.md`-Export (ohne den Entwurf) und Re-Import.
- Drucken formatiert (`window.print` abgefangen).
- Import des alten `.txt`-Fixtures aus dem Skill.

Die Leiste steht bei 390, 360 und 320 px in beiden Designs in einer Zeile.
Die Konsole zeigt keine neuen Fehler. Eine Ausnahme: Bei
`navigator.clipboard.write()` mit `<img onerror>` meldet Chrome selbst
eine CSP-Verletzung. Die stammt aus dem Testaufbau (sie tritt schon ohne
Einfügen auf) und ist kein App-Fehler.

**Screenshots** (390 × 844, beide Designs):

- Standarddesign:
  - `/tmp/claude-0/s/603815908301/scratchpad/paket2/shots/konfetti-a-official.png`
  - `/tmp/claude-0/s/603815908301/scratchpad/paket2/shots/konfetti-b-editor-390.png`
  - `/tmp/claude-0/s/603815908301/scratchpad/paket2/shots/konfetti-c-editor-360.png`
  - `/tmp/claude-0/s/603815908301/scratchpad/paket2/shots/konfetti-d-own-lyrics.png`
  - `/tmp/claude-0/s/603815908301/scratchpad/paket2/shots/konfetti-e-present.png`
  - `/tmp/claude-0/s/603815908301/scratchpad/paket2/shots/konfetti-f-note-editor.png`
  - `/tmp/claude-0/s/603815908301/scratchpad/paket2/shots/konfetti-g-note-display.png`
- Design „Serious“: dieselben Dateien mit `serious-` statt `konfetti-`.
- Abläufe:
  - `/tmp/claude-0/s/603815908301/scratchpad/paket2/shots/05-editor-bold.png`
  - `/tmp/claude-0/s/603815908301/scratchpad/paket2/shots/07-discard-confirm.png`
  - `/tmp/claude-0/s/603815908301/scratchpad/paket2/shots/08-editor-lists.png`
  - `/tmp/claude-0/s/603815908301/scratchpad/paket2/shots/11-lrclib-pick.png`
  - `/tmp/claude-0/s/603815908301/scratchpad/paket2/shots/15-restore-question.png`

Die Testskripte liegen daneben (`t1.cjs` Selbsttests, `t3.cjs` Ablauf,
`t6.cjs` Designs/Breiten, `t7.cjs` Druck/Altimport, `fuzz.mjs`).

### Nicht getestet und bekannte Grenzen

- **Am Gerät prüfen:**
  - echte iOS-Tastatur: Leiste und Cursor über der Tastatur
    (`visualViewport`), die Tastatur bleibt beim Tippen auf B/I/U offen;
  - Safari- und Firefox-Eigenheiten beim Bearbeiten.

  Der Serializer ist für deren DOM-Varianten nur mit synthetischen Bäumen
  getestet. Getestet ist nur Chromium headless.
- `execCommand` ist als veraltet markiert, funktioniert aber in allen
  Engines und ist der einzige Weg ohne Abhängigkeit.
- Zwei direkt aufeinanderfolgende nummerierte Listen verschmelzen beim
  Speichern zu einer, weil der Text sie nicht trennen kann. Ein leerer
  Listenpunkt bleibt als `- ` stehen.
- Ein im Hintergrund wechselnder Song (Sperrbildschirm „nächster Titel“)
  bei offenem Editor ist durch `commit*Text(song, …)` abgedeckt. Im Browser
  habe ich das nicht ausgelöst.
- Wenn der Lyrics-Reiter einen offiziellen Text zeigt, rutscht die
  sichtbare „Bearbeiten“-Pille im Standarddesign bei 390 px in eine zweite
  Zeile der Leiste. Der Platz war vorher schon reserviert (`slot-hidden`),
  nur unsichtbar.

### Offene Punkte

- Abnahme auf iPhone (Tastatur, Safari-DOM) und Android.
- Ob `_` neben `**` als Schreibweise gefällt; die Alternative wäre ein
  anderer Trenner. Ob fremde `.md`-Liedtexte mit `snake_case` vorkommen.

## Nachträge aus der Prüfung

- **WebM bei „Aufnahmen importieren“** (auf Wunsch): `.webm`/`audio/webm`
  angenommen, damit eigene RECs, die für die MP3-Umwandlung zu lang waren und
  deshalb im Originalformat exportiert wurden, zurückkommen.
  `probeAudioDuration()` ermittelt die Dauer auch bei WebM ohne Längenangabe
  im Kopf (Sprung ans Ende, höchstens 15 s) und hängt nicht mehr ewig, wenn
  der Browser nicht antwortet. Getestet mit per Pipe erzeugten Opus-WebM ohne
  Dauer: eigener Export automatisch zugeordnet (20 s), fremde Datei über den
  Songdialog (12 s).
- **Lyrics-Leiste**: Die Bearbeiten-Pille ist im Standarddesign bis 440 px
  Breite nur ein Stift-Symbol (Beschriftung bleibt für Screenreader); die
  Leiste passt bei 390 px wieder in eine Zeile.
- Arbeitsanweisung und Bericht liegen nach Abschluss in `docs/archiv/`.
