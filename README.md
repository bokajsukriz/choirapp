# Chor-Übe-App

Installierbare, rein lokale Progressive-Web-App zum Üben mit den
Übe-Aufnahmen eines Chores. Kein Backend, kein Konto, keine Telemetrie —
Inhalte (Songs, Aufnahmen, Notizen, Einstellungen) verlassen nie das Gerät.
Nutzt man die optionale Liedsuche („Online suchen“ im Menü des Songs), gehen Songtitel und ggf.
Interpret an den gewählten externen Dienst — siehe
[Externe Liedsuche](#externe-liedsuche); dasselbe gilt für den optionalen
Liedtext-Abruf bei LRCLIB im Lyrics-Reiter. Der Internetzeit-Abgleich der
Lichtshow (siehe [Lichtshow](#lichtshow)) baut nach ausdrücklicher
Bestätigung eine kurze Verbindung zur Atomuhr der PTB (uhr.ptb.de) auf und
fragt darüber einige Male die Uhrzeit ab. Unabhängig davon prüft der Browser
beim Öffnen bei GitHub Pages, ob es eine neue App-Version gibt (Service-Worker-
Update) — dabei sieht GitHub wie bei jedem Seitenaufruf IP-Adresse und
Zeitpunkt, aber keine Inhalte. Der optionale Dropbox-Abgleich (siehe
[Dropbox-Abgleich](#dropbox-abgleich)) fragt nach einem einmaligen Hinweis
beim Cloudflare Worker des Chores nach der Dateiliste; dabei gehen der
Dropbox-Link und die IP-Adresse dorthin, Inhalte der App nie.

## Daten und Speicherorte

Alles bleibt auf dem Gerät:

- **IndexedDB (`chor-app`)** — Songs, Aufnahmen, Loops, Notizen, eigene
  Liedtexte, Setlisten und Einstellungen, jeweils in den Stores `files`
  (Audio-/PDF-Bytes) und `meta` (alles Übrige). Dazu im Store `meta`: der
  Entwurf eines gerade bearbeiteten Liedtexts bzw. einer Notiz
  (`editorDraft`, siehe [Liedtext und Notizen](#liedtext-und-notizen)), das
  Stimmprofil fürs Üben (`settings.voiceProfile`), die Stände der Tools
  (Typ `toolState`) und der Übe-Fortschritt (Datensatz `progress`: nur
  Tagesaggregate der letzten 180 Tage, die letzten Aufgaben je Bereich für
  Stufenvorschläge, Gewichtungen der Intervall-Übungen).
- **Groove Lab, Sampler:** eigene Aufnahmen liegen als `labSample:<id>` in
  `files` (Format des MediaRecorders, unverändert) und als meta-Typ `labSample`
  (Name, Art, Schnitt, Tonhöhe …). Details im Abschnitt „Groove Lab: Samples
  und Sampler“.
- **`localStorage`** — Fehlerprotokoll (`bvg-error-log`) und Diagnose-Log
  (`bvg-debug-log`), je bis zu einer festen Anzahl Einträge, dazu Merkhilfe und
  Startprotokoll (siehe „Datenverlust erkennen“).
- **Geschützter Speicher** (nur Chromium) — eigener Storage Bucket
  `chor-daten`; nach dem Umzug liegt `chor-app` dort statt in der
  Hauptdatenbank, siehe „Datenumzug“.
- **Schutzkopie** (nur Chromium) — eigener Storage Bucket `chor-kopie` mit der
  Datenbank `chor-app-kopie`, siehe „Schutzkopie“.
- **Cache Storage** — die App-Shell (`index.html`, alle Skripte, `manifest.json`,
  Icons; maßgeblich ist `SHELL_REQUIRED`/`SHELL_OPTIONAL` in `sw.js`), verwaltet
  vom Service Worker.
- **Sicherungsordner (optional)** — ein selbst gewählter Ordner auf dem Gerät,
  in den die [automatische Sicherung](#sicherung) schreibt. Der Zugriff darauf
  (Ordner-Handle) liegt im Store `meta` unter `autoBackupDir` (ohne `type`,
  also in keiner Sicherung).

„Alle Daten löschen“ in den Einstellungen leert beide IndexedDB-Speicher vollständig
sowie Fehler- und Diagnoseprotokoll — damit auch Stimmprofil, Tool-Stände
und Übe-Fortschritt (`progress`), ebenso die Einstellungen des
Dropbox-Abgleichs samt Merkliste gelöschter Songs und den Zugriff auf den
Sicherungsordner. Dateien in der Dropbox und im Sicherungsordner bleiben
davon unberührt — die App liest in der Dropbox nur (über ZIP-Archive oder den
Dropbox-Abgleich) und schreibt oder löscht dort nie etwas.

**Datenverlust erkennen:** Räumt der Browser die Datenbank, sähe die App aus
wie frisch installiert. In der Datenbank liegt deshalb eine Kennung
(`dataLine`), im `localStorage` eine Merkhilfe (`bvg-data-memo`: nur Anzahlen
und Zeitpunkte). Ist die Datenbank leer, die Kennung weg und die Merkhilfe
nicht, sagt `offerDataLossRestore()` beim Start, was fehlt, und bietet das
Wiederherstellen an. Ein Startprotokoll (`bvg-start-log`, 30 Starts: Zahlen,
Zusagen des Browsers, Fehlernamen) hängt am kopierten Fehler- und
Diagnoseprotokoll. „Alle Daten löschen“ entfernt auch beides.

**Datenumzug** (`askDataMove()`, `runRequestedDataMove()`): Nach Zustimmung
(beim Start oder in den Einstellungen) zieht der ganze Bestand in den dauerhaften Bucket
`chor-daten` um, den Chromium beim Aufräumen auslässt. Er läuft nach einem
Neustart, bevor etwas anderes schreibt: alles kopieren, jede Datei per
Prüfsumme vergleichen, dann den Vermerk `dataMove` im Bucket setzen. Erst
dieser Vermerk entscheidet in `openDataHome()`, dass der Bucket gilt; bis dahin
ist die Hauptdatenbank gültig und unverändert. Sie wird samt Schutzkopie erst
gelöscht, wenn die App aus dem Bucket gestartet ist. Während des Umzugs liegen
die Daten also doppelt. Lässt sich der Bucket später einmal nicht öffnen,
meldet die App das, statt mit einer leeren Hauptdatenbank weiterzumachen.
„Alle Daten löschen“ leert den Bucket, behält aber den Vermerk.
Ohne gespeicherte Dateien (neu angefangen) zieht `startInBucket()` beim Start
still um. Sonst bietet `careForStorage()` den Umzug an: nach „Später“ wieder
nach 7 Tagen, höchstens dreimal, und nur, wenn der Browser die Speicherung
zugesagt hat. Browser ohne Storage Buckets bekommen stattdessen einmal einen
Hinweis, wenn die Zusage fehlt (`hintKeepData()`).

**Schutzkopie** (`syncSafetyCopy()`): Chromium räumt bei Platzmangel auf Android
auch eine als dauerhaft zugesagte Datenbank, einen dauerhaften Storage Bucket
aber nicht. Dort liegt deshalb nachlaufend eine zweite Kopie von allem, was sich
nicht neu importieren lässt; Ton bis 500 MB (eigene Noten, dann die neuesten
RECs), Dateien über 200 MB gar nicht. Angelegt wird sie nur, wenn der Browser
dauerhaften Speicher zugesagt hat. Geschrieben wird 5 s nach einer Änderung,
nie während Aufnahme, Wiedergabe oder Import; ein Fehler hält sie bis zum
nächsten Start an und stört sonst nichts. Sie folgt nur dem Bestand mit
derselben Kennung (`dataLine`): Nach einem Verlust bleibt sie stehen und wird
beim Start, auf der Songs-Seite und in den Einstellungen zum Zurückholen
angeboten (`rescueFromSafetyCopy()`, nur ergänzend). Was ohne bewusstes Löschen
fehlt, bleibt 30 Tage. „Alle Daten löschen“ entfernt zuerst die Kopie. Service
Worker und App-Shell sind nicht geschützt: Nach einer Räumung muss die App
einmal mit Internet geöffnet werden. Gegen Geräteverlust und gelöschte
Browserdaten hilft nur eine Sicherung.

**Voller Speicher:** `isDiskFullError()` erkennt ihn für alle Schreibwege am
Fehler; der geschätzte freie Platz taugt dafür nicht.

## Sicherung

Einstellungen → Daten & Sicherung. Format überall dasselbe (`BACKUP_FORMAT`,
eine `.json`, Audio als Base64; gebaut von `buildBackupParts()`); was hinein
soll, wählt `showBackupOptionsDialog()` — Voreinstellung „Nur Nutzerdaten“:
RECs, Loops, Notizen, eigene Liedtexte, Setlisten, Einstellungen, Übungen,
aber nicht die Song-Audiodateien und Noten (liegen ohnehin in der Dropbox;
eingespielt entstehen die Songs als Platzhalter, die der nächste Import
befüllt).

- **„Sicherung“** — von Hand, als Datei zum Teilen bzw. Herunterladen.
- **„Automatisch sichern“** (`runAutoBackup()`, nur wo es
  `showDirectoryPicker` gibt: Chrome/Edge auf Android ab 132 und am Desktop;
  sonst „Auf diesem Gerät nicht möglich“). Einmal einen Ordner wählen
  (`mode: 'readwrite'`) und den Umfang, dann schreibt die App von selbst —
  aber nur, solange sie offen ist: Prüfung 15 s nach dem Start und beim
  Verlassen (`visibilitychange` → hidden), kein Takt im laufenden Betrieb,
  nicht während Aufnahme oder Wiedergabe. Geschrieben wird nur, wenn sich der Fingerabdruck geändert
  hat (`backupFingerprint()`: dieselbe Sicherung im Trockenlauf, Ton nur als
  Kennung + Größe, SHA-256), höchstens alle 5 min (große Sicherungen
  seltener, beim Verlassen kleine schon nach 1 min; `autoBackupDue()`), nach
  einem Fehlschlag erst wieder nach 15 min. Liegen die Daten im geschützten
  Speicher (`calmBackups()`), höchstens alle 7 Tage; haben sich nur
  Einstellungen oder Übe-Fortschritt geändert, erst nach 30. Die Datei wird direkt in den
  Ordner gestreamt (`sink` in `buildBackupParts()`), nie im Ganzen im Speicher.
- **Dateien im Ordner:** jede Sicherung ist eine neue Datei
  `chor-app-sicherung-JJJJ-MM-TT-hhmmss.json`; erst wenn sie vollständig
  geschrieben und ihre Größe geprüft ist, räumt `autoBackupRotation()` ältere
  ab. Es bleiben der neueste Stand, der neueste von einem früheren Tag und je
  einer aus einer früheren Woche und einem früheren Monat (über 300 MB nur die
  ersten beiden), dazu 60 Tage lang der neueste mit mehr RECs als jetzt.
  Gelöscht werden nur Dateien, die diese Installation selbst geschrieben hat
  (`settings.autoBackupFiles`) — so überschreibt nach einem Datenverlust
  keine fast leere neue Sicherung die alte. Leere eigene Dateien (abgebrochener
  Lauf) werden mit aufgeräumt. Zwei offene Tabs schreiben nicht gleichzeitig
  (Web Lock `chor-auto-backup`).
- **Erlaubnis:** ob sie einen Neustart übersteht, entscheidet der Browser
  (Chrome am Desktop: installierte App oder „Bei jedem Besuch zulassen“; auf
  Android verfällt sie bei fast jedem neuen Start). Nach dem Speichern eines
  RECs oder Texts fragt die App einmal je Sitzung danach
  (`renewAutoBackupPermission()`). Fehlt sie, wartet die Sicherung —
  nur wenn es Ungesichertes gibt — mit einem Hinweis auf der Songs-Seite
  (`#backup-reminder`, „Erlauben und sichern“) und in der Statuszeile; ebenso
  bei verschwundenem Ordner oder vollem Speicher.
- **Eingangsfrage:** Beim ersten Öffnen fragt `askChoirName()` nach dem Namen
  des Chors, bevor die Ersteinrichtung beginnt. Das zeigt, dass die App intern
  ist; ein Zugriffsschutz ist es nicht. Wer die App schon eingerichtet hat,
  wird nicht gefragt.
- **Wiederherstellen** (`startBackupRestore()`): wo möglich zuerst die Wahl
  „Ordner wählen“ (die neueste lesbare Sicherung darin, auch von Hand
  abgelegte `chor-app-sicherung.json` bzw. ältere `chor-app-backup-*.json`;
  danach Angebot, dort weiter automatisch
  zu sichern) oder „Datei wählen“. Erreichbar über Einstellungen →
  Wiederherstellen, den Leerzustand der Songliste und beim ersten Start:
  Ist die App ganz leer (keine Songs, keine RECs, Ersteinrichtung nicht
  abgeschlossen — neu installiert oder alle Daten weg), fragt
  `startFirstRun()` vor der Ersteinrichtung „Neu starten“ oder „Sicherung
  wiederherstellen“. Eingespielt wird immer zusammenführend (`restoreBackup()`).
- **Zusammenführen** heißt: Fehlendes kommt dazu, nichts wird ersetzt. Erst
  Texte, Loops, Setlisten und Einstellungen, dann eigene PDFs und RECs, zuletzt
  die Songdateien — wird der Speicher voll, fehlt nur neu Importierbares.
  Lässt sich eine Datei nicht lesen (volles Gerät), versucht die App es noch
  einmal; nach drei solchen Dateien in Folge bricht sie mit Hinweis ab.
  Doppelt ist ein REC mit gleichem Aufnahmezeitpunkt und gleicher Größe, ein
  Loop an gleicher Stelle, eine Setliste mit gleichem Namen und gleichen
  Liedern (sonst „Name (2)“). Einem Song mit Audio werden fehlende Stimmen und
  Noten ergänzt. Einstellungen gelten auf einem benutzten Gerät nur, wo noch
  die Voreinstellung steht.
- **Beschädigtes** kostet nur den einen Eintrag und wird in der Meldung
  gezählt. Lässt sich beim Sichern eine Datei nicht lesen, entsteht die
  Sicherung ohne sie und nennt ihren Namen. Eine abgeschnittene Datei wird
  eingespielt, soweit sie lesbar ist (`repairTruncatedJson()`).
- **Von Hand sichern** (Einstellungen → Sicherung erstellen, dort wo die
  automatische nicht geht: iOS, Firefox): fester Dateiname
  `chor-app-sicherung.json`, damit wiederholtes Sichern in denselben Ordner
  die alte Datei ersetzt statt Datumsdateien zu sammeln. Die Erinnerung auf
  der Songs-Seite (`backupReminderDue()`) zählt nur, was seit der letzten
  Sicherung neu ist: sofort ab einer Aufnahme oder drei Loops/Notizen/
  Liedtexten, sonst nach 7 Tagen, am Tag einer Sicherung nie; im geschützten Speicher
  immer erst nach 7 Tagen. „Jetzt sichern“
  (`quickBackup()`) sichert ohne Rückfrage alles, was sich nicht neu
  importieren lässt. Eigene Sounds des Groove Labs
  (`labSounds`) gehen mit den RECs mit und behalten ihre Kennung. Nach einem Download fragt die App, ob die Datei da ist —
  erst dann gilt sie als Sicherung.

## Externe Liedsuche

„Online suchen“ im Menü des Songs (Knopf oben rechts im Player) öffnet eine
Suche nach dem aktuellen Song bei einem selbst gewählten externen Dienst (Tidal, Spotify, Deezer, YouTube oder
Google, einstellbar in den Einstellungen). Dabei gehen Songtitel und, falls
hinterlegt, der Interpret als Suchanfrage an den gewählten Dienst — sonst
nichts. Das passiert ausschließlich bei aktivem Antippen, nie
automatisch im Hintergrund. Vor der allerersten Nutzung weist die App
einmalig aktiv darauf hin (kein sich selbst wegklickender Hinweis, sondern
ein Dialog mit echter Wahl).

Im Lyrics-Reiter öffnet die Lupe in der Leiste (`#btn-lyrics-search`) ein
Menü mit zwei Wegen:

- **„Bei Google suchen“** öffnet Google mit „<Interpret> <Titel> lyrics“ —
  immer Google, unabhängig vom Standarddienst der Liedsuche im Player. Vor dem
  ersten Mal einmaliger Hinweis (`settings.lyricsSearchNoticeShown`).
- **„Liedtext von LRCLIB laden“** fragt die freie Liedtext-Datenbank
  [LRCLIB](https://lrclib.net) direkt aus dem Browser ab
  (`loadLyricsFromLrclib()`, `GET https://lrclib.net/api/search` mit
  `track_name` und ggf. `artist_name`; ohne Treffer nach gut einer Sekunde
  Pause noch einmal nur mit dem Titel). LRCLIB erlaubt CORS für jede Herkunft
  und braucht keinen Schlüssel, deshalb geht das ohne eigenen Server. Bewusst
  ein einfacher GET ohne `Lrclib-Client`-Kopfzeile: die löste eine
  CORS-Vorabanfrage aus und verdoppelte jede Suche, und LRCLIB drosselt
  (429/503) schon bei etwa einer Anfrage pro Sekunde. Bei 429/503 versucht
  die App es bis zu zweimal selbst erneut (Wartezeit aus `Retry-After`, sonst
  2 bzw. 4 s, höchstens 10 s; `lrclibBusyDelayMs()`), ein zweites Antippen
  während einer laufenden Suche startet keine weitere. Die Antwort wird als
  fremde Daten geprüft (`lrclibCandidates()`: Instrumentals, leere Texte und
  Dubletten fallen weg, nur synchronisierte Texte verlieren ihre Zeitmarken),
  zur Auswahl stehen je acht Treffer mit Titel, Interpret und den ersten
  drei Zeilen. Passt keiner, zeigt „Weitere Treffer“ am Listenende erst die
  übrigen schon geladenen (LRCLIB liefert bis zu 20 je Suche), dann — falls
  bisher mit Interpret gesucht wurde — einmal die Suche nur nach dem Titel;
  danach wird der Knopf zu „Bei Google suchen“. Der gewählte Text wird
  maskiert (`escapeMarkdown()`, damit z. B. zensierte „f***“ nicht als
  Kursivschrift gelesen werden) und öffnet sich im
  [Editor](#liedtext-und-notizen); **eigener Liedtext** wird er erst mit ✓,
  ✕ lässt einen vorhandenen eigenen Text unberührt, die offizielle Fassung
  aus dem Import wird nie angefasst. Vor dem ersten Abruf weist ein Dialog darauf hin, was
  hinausgeht (Titel, Interpret, IP-Adresse), wer den Dienst betreibt
  (Privatperson in Vietnam, Anfragen über Cloudflare, keine
  Datenschutzerklärung) und dass Liedtexte meist geschützt sind
  (`settings.lrclibNoticeShown`).

Beide Wege laufen nur auf aktives Antippen, nie im Hintergrund.

## Liedtext und Notizen

Eigener Liedtext (meta-Typ `lyricsNote`) und Notiz (`note`) sind je ein
Datensatz pro Song mit dem Feld `text`. Beide, und auch der offizielle
Liedtext aus dem Import (`song.lyrics`), stehen in einer kleinen
**Markdown-Teilmenge** (Parser/Renderer/Serializer in `app.js`, Abschnitt
„LIEDTEXT-/NOTIZFORMAT“):

- Inline `**fett**`, `*kursiv*` (lesend auch `_kursiv_`),
  `<u>unterstrichen</u>`, `<s>durchgestrichen</s>` — nur genau diese Tags, jedes andere `<…>`
  bleibt Text. Markierungen gelten nur innerhalb einer Zeile, ein Öffner
  steht vor, ein Schließer nach einem Nicht-Leerzeichen („5 * 3“ bleibt
  Text), Unpaariges bleibt Text. Geschrieben wird mit fester Verschachtelung
  `<u>` außen, dann `**`, dann Kursiv; Kursiv direkt neben `**` wird als
  `_…_` geschrieben (`**_fett-kursiv_**`), sonst als `*…*` — so entstehen
  nie mehrdeutige Sternchenfolgen.
- Zeilen `- Text` (lesend auch `* Text`, `• Text`) bilden eine Aufzählung,
  `N. Text` eine nummerierte Liste mit der Startzahl der ersten Zeile.
  Folgen zwei nummerierte Listen ohne Zeile dazwischen aufeinander, beginnt
  die zweite mit `N. <u></u>Text`: Das leere Tag-Paar ist unsichtbar und
  trennt sie (`MD_OL_BREAK`). Die Zahl allein trennt nicht — `1.`/`1.`/`1.`
  bleibt eine Liste.
  Keine Verschachtelung, keine Überschriften/Links/Code.
- Jede Zeile bleibt eine Zeile, Leerzeilen bleiben stehen (Strophen) —
  bewusst anders als CommonMark-Absätze. Text ohne Auszeichnung sieht aus
  wie früher.
- Escapes `\*`, `\_`, `\\`, `\<`, am Zeilenanfang `\-`, `\#`, `\•`, `1\.`.
  Der Serializer maskiert alles, was sonst als Auszeichnung oder Liste
  gelesen würde (exakte Rundreise Editor → Text → Editor); `escapeMarkdown()`
  macht dasselbe für Fremdtext (LRCLIB, `.txt`-Liedtexte, alte Exporte).

Angezeigt wird überall formatiert (`renderMarkdown()`, nur
`createElement`/Textknoten): Lyrics- und Notizen-Reiter, Vorlesemodus,
Drucken. In zentriertem Liedtext stehen Listenzeichen innen
(`list-style-position: inside`), in linksbündigem Text (Notizen, Design
„Serious“) außen.

**Liedtext-Ausrichtung** (Einstellungen → Aussehen und Sprache, global für
alle Songs): `settings.lyricsAlign` = `left` | `center` | `right`, `null` =
wie das Design (Konfetti zentriert, Serious links). `applyLyricsAlign()` setzt
`data-lyrics-align` an `<html>`; die Regeln dazu stehen in `index.html` hinter
denen des Designs und gelten für den Lyrics-Reiter und den Editor eines
Liedtexts (Listenzeichen bei links außen, sonst innen). Die Textanzeige für
andere bleibt zentriert. Wer die Ausrichtung des Designs antippt, speichert
`null` — sie folgt dann einem späteren Designwechsel.

**Bearbeiten** läuft für beide Arten im Vollbild-Editor `#md-editor`
(`openMarkdownEditor()`): eine Leiste in einer Zeile mit Fett, Kursiv,
Unterstrichen, Durchgestrichen, nummerierter Liste, Aufzählung sowie ✕ Verwerfen und
✓ Speichern; darunter ein `contenteditable`, formatiert über
`document.execCommand` (`styleWithCSS` aus). Die Formatknöpfe zeigen den
Zustand an der Cursorstelle (`aria-pressed` über `queryCommandState`) und
nehmen weder Fokus noch Auswahl weg. **Einfügen** behält die Formatierung:
`clipboardHtmlToMarkdown()` liest `text/html` der Zwischenablage in einem
inerten `DOMParser`-Dokument, fasst Leerraum wie beim HTML-Anzeigen zusammen
(außer `<pre>`/`white-space: pre*`) und macht daraus über
`serializeMdEditor()` Markdown — übrig bleiben nur fett, kursiv,
unterstrichen, Listen und Zeilen; eingefügt wird das daraus mit
`renderMarkdown()` neu gebaute HTML (eine einzelne Zeile inline). Ohne HTML
oder ohne lesbaren Inhalt wie bisher reiner Text. Chrome meldet für
`on…`-Attribute im eingefügten HTML einen CSP-Verstoß in der Konsole — die
Handler laufen im inerten Dokument trotzdem nie. Ablegen (Drag & Drop) nur
als reiner Text. `serializeMdEditor()` versteht, was Chrome, Safari und Firefox beim
Bearbeiten erzeugen (`b/strong`, `i/em`, `u`, `span` mit
`font-weight`/`font-style`/`text-decoration`, `div`/`p`/`br`, `ul/ol/li`),
alles Übrige zählt nur mit seinem Text. Die Höhe folgt `dvh` bzw.
`visualViewport`. Schriftgröße wie im Lyrics-Reiter (`settings.lyricsFontSize`).

- **Speichern (✓):** leer (nach `trim`) löscht den Datensatz, sonst wird er
  über die Schreib-Warteschlangen `lyricsNoteWrite`/`noteWrite` geschrieben
  (Leerzeilen am Ende fallen weg). Schlägt das fehl, bleibt der Editor offen.
- **Verwerfen (✕, Escape, Zurück-Geste):** bei Änderungen Rückfrage, sonst
  sofort zu. Der Editor legt beim Öffnen einen eigenen Verlaufseintrag an
  (`history.state.mdEditor`), „zurück“ schließt deshalb nur ihn.
- **Kein Autospeichern, aber Absturzschutz:** während der Bearbeitung liegt
  ein Entwurf je Song und Art im Meta-Datensatz `editorDraft:<Art>:<Song>`
  (`{ kind, songId, text, baseText, updatedAt }`, ohne `type`), entprellt
  nach 1 s und sofort bei `visibilitychange`→hidden/`pagehide`; Speichern
  und Verwerfen löschen ihn. Öffnet man denselben Text desselben Songs
  wieder und der Entwurf weicht vom gespeicherten Text ab, fragt die App
  „Ungespeicherte Änderungen wiederherstellen?“. Beim Start weist die App auf
  einen liegen gebliebenen Entwurf hin (`hintEditorDrafts()`). Weil er keinen `type` hat, landet er
  weder in Sicherung noch Song-Paket noch Export (die alle über
  `metaByType()` sammeln).
- **Lyrics-Reiter:** „Bearbeiten“ gilt auch beim offiziellen Text — ohne
  eigenen Text öffnet er eine Kopie davon (eigener Text entsteht erst mit
  ✓, danach Quelle „Eigener“), mit eigenem Text wechselt er auf „Eigener“.
  Der +-Knopf im Leerzustand öffnet den Editor leer.
- **Notizen-Reiter:** formatierte Lesesicht mit derselben
  Bearbeiten-Pille, im Leerzustand der +-Knopf.

**Noten-PDFs:** importierte kommen aus dem Song-Ordner (ZIP, Ordner,
Dropbox). Eigene PDFs fügt man im Notes-Reiter hinzu (`#btn-scores-hint`
heißt ohne Noten „Noten hinzufügen“ und öffnet direkt `#scores-add-input`)
oder im Noten-Fenster mit „PDF hinzufügen“ (`addOwnScores()`: Signatur wie
beim Import geprüft, doppelte Namen werden zu „Name (2).pdf“). Sie liegen in
`song.scores` mit `own: true`: Import und Dropbox-Abgleich ersetzen sie nie
(Abgleich nur gegen Einträge ohne `own`), und nur sie haben im Noten-Fenster
einen Löschknopf (`deleteOwnScore()`). In die Sicherung kommen sie **immer**
(sie liegen nirgends sonst): ohne „Stimmen und Noten (Audio)“ als
`songAudio`-Einträge nur mit den eigenen PDFs (`songAudioEntryParts(…,
{ ownScoresOnly })`). Beim Einspielen ergänzen sie auch einen Song, der schon
Spuren hat (sonst wird ein solcher Eintrag übersprungen), ohne dieselbe PDF
zweimal anzulegen; `own` bleibt erhalten. Ob eine Sicherung „mit Song-Audio“
ist (Umfang der automatischen Sicherung, Bestätigungstext), zählt nur nach
Einträgen mit Spuren.

**Songliste:** Songs ohne importierte Spur zeigen statt der Stimm-Pills ein
einfarbiges Zeichen (`songStatusBadge()`): ein Mikrofon, wenn es eigene RECs
gibt („nur eigene Aufnahmen“), sonst die durchgestrichene Note („noch keine
Aufnahme“). Ebenso in der Songliste des leeren Players und in Setlisten.

**Offizielle Liedtexte** im Import (ZIP, Ordner, Dropbox-Abgleich) dürfen
`.txt` oder `.md` sein (`TXT_RE`). Eine `.md` wird so übernommen, eine
`.txt` gilt als reiner Text und wird beim Import maskiert.

**Export/Import** (Einstellungen → Daten → Notizen und Liedtexte):
„Als Datei exportieren“ schreibt eine `.md`-Datei
(`text/markdown;charset=utf-8`, `printableToMarkdown()`): erste Zeile die
Art-Kennung als HTML-Kommentar (`<!-- chor-app-export: note -->` bzw.
`lyricsNote`), dann `# Überschrift`, Exportdatum und je Song `## Titel` mit
dem Text darunter. Der Import (`parsePrintableText()`) liest dieses Format,
fremde Markdown-Dateien nach ihren `## `-Überschriften und weiterhin das
alte `.txt`-Format mit `=====`-Linien (dessen Texte werden maskiert).

## Import

Das +-Menü der Songs-Seite (`#songs-fab-menu`, `wireFabMenu`) hat drei
Einträge, von oben nach unten — der häufigste Weg steht unten, am Daumen:

1. **„Platzhalter hinzufügen“** — ein Song ganz ohne Aufnahme
   (`createPlaceholderSong()`).
2. **„Aufnahmen importieren“** — öffnet `#rec-import-input` (liegt auf
   oberster Ebene, nicht mehr in den Einstellungen) für eigene REC-Exporte,
   fremde Mitschnitte (alles, was das Gerät abspielt) und REC-Pakete, siehe
   [Aufnahmen importieren](#aufnahmen-importieren).
3. **„Songs importieren“** — öffnet die Import-Ansicht (`#import-view`) und
   trägt die Zahl neuer Funde des [Dropbox-Abgleichs](#dropbox-abgleich)
   (`.dropbox-sync-count`).

In der Import-Ansicht stehen „Dropbox öffnen“, „Mit Dropbox abgleichen“
(gekennzeichnet als „In Entwicklung“), **„Dateien auswählen“** und am Desktop
„Stattdessen einen Ordner wählen“. „Dateien auswählen“ (`#import-files-input`,
Mehrfachauswahl) sortiert selbst (`startFilesImport()`). Was eine Datei ist,
entscheidet für beide Importknöpfe dieselbe reine Funktion `detectFile()`:
zuerst der Dateianfang, dann MIME-Typ und Endung. `sortImportFiles()` probiert
Aufnahmen außerdem kurz aus (`probePlayable()`); was das Gerät eindeutig nicht
abspielt, wird mit Grund abgelehnt (`import.reject.*`), eine ausbleibende
Antwort zählt nicht als Fehler. In ZIP, Ordner und Dropbox läuft die Probe
beim Schreiben, je Format einmal.

- **genau eine `.zip`** → der gewohnte ZIP-Import (`startZipImport()`);
- **`.json`** → je Datei das passende Einspielen (`importPackageFile()`:
  Song-Paket, siehe [Song-Export/-Import](#song-export-import), REC-Paket oder
  Sicherung — jedes mit eigener Rückfrage);
- **Audiodateien** → ein Song aus losen Dateien
  (`startLooseAudioImport()`): Titelvorschlag aus den Dateinamen
  (`suggestSongTitleFromFiles()`: Endung und Stimmkürzel nach den Regeln von
  `detectVoice()` weg, Schreibweise des Originals bleibt, häufigster Rest,
  sonst der erste Dateiname), Rückfrage „Zu welchem Song gehören die
  Dateien?“, dann dieselbe Kette wie der Ordner-Import: Größen-/Anzahlprüfung
  (`validateImportSelection()`, gemeinsam mit `validateFolderImportSelection()`),
  `scanFiles()` (die Dateien liegen im Wurzelverzeichnis, der Titel kommt als
  Wurzeltitel), `ensureMyVoice()`, `analyzeAgainstLibrary()`, `openPicker()`.
  Gibt es den Song schon (auch als Platzhalter), ergänzt bzw. ersetzt die
  Auswahlmaske wie bei jedem Import. Eine anders benannte Aufnahme ersetzt
  keine vorhandene Stimme, sondern kommt als weitere Spur dazu
  (`keepOtherRecordings()`); die Stimme ist in der Maske je Datei wählbar;
- **ZIP zusammen mit anderen Dateien oder mehrere ZIPs** → Meldung, es wird
  nichts importiert; **alles andere** (PDF, Bild, Text …) wird im Banner mit
  dem richtigen Weg genannt und übersprungen.

Song-Pakete und lose Dateien lassen sich in einer Auswahl mischen; sie
laufen nacheinander.

**Zuordnung.** `scanFiles()` macht aus jedem Ordner einen Song. Ordner, die
nur nach Stimmen heißen („Sopran“, „Alt“), sind keine Songs, sondern geben die
Stimme an (`findVoiceFolders()`). Liegen in einer ZIP oder einem Ordner lose
Aufnahmen mehrerer Lieder, fragt die App, ob jedes ein eigener Song wird
(`looseSongTitles()`). Songs hängen an ihrem Titel: Ändert sich eine
Titelregel, gehört der frühere Titel in `formerTitles()`, damit
`findStoredSong()` den vorhandenen Song wiederfindet; gespeicherte Stimmen
gehen vor neu erkannten (`keepStoredVoices()`).

**Geändert oder nicht:** über die Größe, bei Dateien aus einer ZIP zusätzlich
über deren Prüfsumme (`crc32` an Spur und Noten). Noten und Liedtext eines
vorhandenen Songs erscheinen nur als eigene Zeile, wenn sie neu oder geändert
sind (`markExtras()`).

**Abbrechen:** ✕, Esc und Zurück fragen während des Schreibens nach und
beenden den Import nach der aktuellen Datei; was geschrieben ist, bleibt, und
der Bericht zählt nur, was in der Datenbank steht.

## Dropbox-Abgleich

Der Abgleich ist noch **in Entwicklung** und an beiden Einstiegen so
gekennzeichnet (Badge „In Entwicklung“ am Knopf in der Import-Ansicht und an
„Abgleich-Server“ in Einstellungen → Hilfe, als Teil des zugänglichen
Namens).

Statt die Dropbox als ZIP herunterzuladen, kann die App den geteilten
Ordner über einen Cloudflare Worker des Chores abgleichen. Einrichtung von
Dropbox-App, Worker und Refresh-Token: Anleitung „Chor-PWA: Dropbox-Sync über
Cloudflare Worker“. Der Worker bietet `/list?path=…` (Inhalt eines Ordners)
und `/file?path=…` (eine Datei); Zugangsschutz ist der Dropbox-Link, den die
App im Kopf `X-Chor-Link` mitschickt (`settings.dropboxUrl`, nur auf dem
Gerät).

- **Server-Adresse:** wird in der App eingetragen — Einstellungen → Hilfe →
  „Abgleich-Server“, oder beim ersten Tipp auf „Mit Dropbox abgleichen“
  (`settings.dropboxSyncWorker`, nur auf dem Gerät, nicht in der Sicherung).
  Angenommen werden nur `https://…workers.dev`-Adressen
  (`normalizeSyncWorkerUrl()`), denn nur die gibt die CSP frei
  (`connect-src … https://*.workers.dev`). Ein Worker unter eigener Domain
  bräuchte dort und in `normalizeSyncWorkerUrl()` einen weiteren Eintrag.
  Läuft die App auf localhost, darf der Server zum Testen auch dort liegen
  (CSP der Testkopie entsprechend erweitern).
- **Einstiege:** „Mit Dropbox abgleichen“ in der Import-Ansicht (erreichbar
  über „Songs importieren“ im +-Menü der Songs, das die Zahl neuer Funde
  trägt) und „Ansehen“ im Start-Banner (`startDropboxSync()`). Alle holen nur die Liste und öffnen die gewohnte
  Auswahlmaske; geladen wird erst mit „Importieren“ (`entryBlob()`, Quelle
  `kind: 'dropbox'`). Vor dem ersten Abgleich einmaliger Hinweis mit Wahl
  „Auch beim Start nachsehen“ / „Nur auf Knopfdruck“
  (`settings.dropboxSyncNoticeShown`, `dropboxCheckOnStart`).
- **Prüfung beim Start** (`dropboxQuietCheck()`): höchstens alle 6 Stunden,
  etwa 3 s nach dem Start, nur online. Meldet neue Songs, neue Spuren in den
  eigenen Stimmen oder Gesamt, ersetzte Spuren und geänderte Noten/Liedtexte
  als Banner — dieselben Funde nur einmal (`dropboxLastNoticeSig`), danach
  steht nur die Zahl am Knopf. Fehler bleiben still im Diagnose-Log; nur ein
  nicht mehr passender Link meldet sich, einmal je Link.
- **Was als geändert gilt:** über den Dropbox-Hash (`remoteVersion`, dazu
  `remotePath` an jeder Spur, `remoteVersion` an Noten, `lyricsRemoteVersion`
  am Song); ohne gespeicherten Hash (Song kam per ZIP) über die Größe.
- **Überlastung:** Antworten mit 429 oder 5xx versucht `dropboxSyncFetch()`
  nach kurzer Pause noch zweimal.
- **Nie löschen:** Was aus der Dropbox verschwindet, bleibt in der App. Von
  Hand gelöschte Songs merkt sich `settings.dropboxIgnoredSongs`; sie bleiben
  in der Auswahl wählbar, werden aber weder vorausgewählt noch gemeldet.
- **Doppelte Stimmen:** zwei Dateien, die auf dieselbe Stimme fallen
  („S1“/„S2“), ergeben für alle Importwege eine Stimme und eine Zusatzspur
  (`dupOf`) statt dass die zweite die erste still ersetzt.

## Dateiübersicht

- `index.html` — Oberfläche und Styles.
- `app.js` — die gesamte Logik und die Selbsttests, als ES-Modul geladen;
  bewusst weiterhin eine einzige Datei ohne Bundler.
- `boot-guard.js` — zeigt eine Fehlermeldung, falls `app.js` nicht lädt
  oder der Start scheitert — sonst bliebe nur die leere, aber vollständige
  Oberfläche stehen. Sucht dann selbst nach einer neuen Fassung, übernimmt sie
  und lädt einmal neu.
- `theme-start.css` — dunkel oder hell beim allerersten Bild (siehe „Dunkles
  Design“).
- `sw.js` — Service Worker (App-Shell-Cache, Offline-Betrieb).
- `fonts/bricolage-grotesque-latin.woff2` — Schrift „Bricolage Grotesque“
  (OFL 1.1, siehe `THIRD-PARTY.md`) für das Design „Serious Cartoonist“;
  liegt in `SHELL_OPTIONAL` und wird nur geladen, wenn dieses Design aktiv ist.
- `groove-lab.js` — Groove Lab (Beat/Synth), nachgeladen über den
  Tools-Reiter oder das Easter Egg (7× auf den Songtitel im Player).
  Beat-Editor (Studio und de:construct): Lupe öffnet ihn bildschirmfüllend
  mit großen Feldern (`_setBeatZoom`; hochkant zwei Zeilen je Takt, Transport
  bleibt); „Raster leeren“ und „Original“ (bei verändertem Beat) erst nach
  Rückfrage im Lab (kein Browser-Dialog — der beendet das Vollbild); die Lupe
  sperrt am Handy aufs Querformat (Vollbild + Orientation-Lock).
  Ansicht „de:construct“ (nur im Lab über die
  Ansichtswahl): Einer von festen, komplett nachbaubaren Songs läuft
  verborgen (`DC_SONGS`/`dcBuild`, je Stufe leicht/mittel/schwer 9–10 eigene Pop-
  Songs für den Popchor); nachgebaut wird mit den
  normalen Reitern. Auswahl: Stufenwahl (Segmented Control), Fortschritt
  und Songliste mit Genre · Tempo-Gefühl (`genre`, `dcTempoFeel`; nie die
  BPM), ✓/„2/4“ je Song. Bauen: Element-Leiste mit Status, Hinweis nur
  des aktiven Elements, Tempo per Tap („Meine Version“), „Prüfen“ unten.
  A/B wechselt im laufenden Takt zwischen Original und eigener Version
  (`_dcHeard` tauscht je Schritt den gehörten Stand, `dcSwitchStep`),
  „Hinhören“ hört eine Spur allein. Prüfen öffnet ein Bottom-Sheet je
  Spur (`dcCompare`: stimmt/fast/noch nicht, ohne Lösung), ab dem 3.
  Versuch mit gestufter Hilfe; „Auflösen“ zeigt Beat/Bass als Raster
  Original vs. meins, Akkorde als Kacheln. Stand (Original, eigene Version,
  Fortschritt) liegt im Feld `deconstruct` des
  Groove-Lab-Datensatzes (`sanitizeDeconstruct`), bis ein neuer Song
  beginnt.
- `harmony.js` — gemeinsame Harmonik der Musik-Tools (`window.ChorHarmony`,
  klassisches Skript ohne DOM): Modi, Akkordbau (Dur-Dominante in Moll,
  Dominantseptakkorde), Tonnamen tonartabhängig (`spell`/`noteLabel`,
  deutsch Helmholtz, englisch C4), Stimmumfänge, vierstimmiger Satz ohne
  Quint-/Oktavparallelen. Geladen vor `groove-lab.js` (siehe
  `loadGrooveLab` in `app.js`) und per `<script src>` in `uebe-lab.html`,
  `einsingen.html` und `piano.html`. Prüfungen: `chorApp.selfTestMusic()`
  und `selfCheck()` in der Konsole der Tool-iframes.
- `uebe-lab.html` — „Ausbildung“ (Rhythmus-Kurs: 26 Lektionen in sechs
  Kapiteln nach ihrer Funktion im Popsong — Puls und Backbeat, Achtel und
  Offbeat, Synkopen und Vorziehen, Sechzehntel-Grooves, Shuffle und
  Zwölfachtel, Rhythmen aus Afrika und Lateinamerika — plus ein freiwilliges
  Zusatzkapitel (Walzer, Barock, Klassik), das nicht zum Fortschritt zählt.
  Jede Lektion läuft nach Gehör: Nachklatschen → Behalten → im Zusammenhang
  bzw. nur mit Snare → zuletzt „So sieht es aus“ (Mitklatschen mit Noten,
  abschaltbar). Ab Kapitel 2 spielt ein neutraler Schlagzeug-Groove mit, der
  sich je Schritt ausdünnt (`accompFor`, `ACCOMP`); in den freien Übungen ist
  die Begleitung wählbar (Standard Klick). Hören statt Sehen: Beim
  Nachklatschen zeigt die Notenfläche einen neutralen Platzhalter, die
  Wiedergabe-Marke läuft nur beim Mitlesen (`visibleAids`) und stetig über den
  Taktstrich (`markX`). Fortschritt gespeichert;
  Klatsch-Grooves (Licks & Grooves, `?tab=rhythm&grooves=1`): geschaffte Kurs-
  Lektionen hören, auffrischen und über 4 bis 16 Takte durchhalten (zuletzt mit
  stillen Takten), Status und Wiederholen mit Abstand (Ablage `rhythm.grooves`);
  Auswertung `judgeHold` wortgleich zu `licks.html`; bei Auftakt-Lektionen
  zusätzlich die Einsätze (erste Note jeder Wiederholung, `holdEntries`);
  Zweistimmig: gelernte Rhythmen vier Takte lang gegen eine zweite Stimme halten
  – Puls, Gegenrhythmus, dichter werdende Stimme, Rollentausch, frei; die
  Notenfläche zeigt nur die eigene Stimme, nach der Runde Takt für Takt
  (`duoBarsSvg`, wie die Auflösung bei „Einsatz finden“); das Trefferfenster
  der Rhythmus-Auswertung (`evaluate`) wandert wie bei `judgeHold` bis
  ±60 ms mit einem gleichbleibenden eigenen Versatz mit;
  Zwei Hände (eigene Ansicht `views.rhythm = 'hands'`, `renderHands`): beide
  Stimmen selbst klopfen, je eine pro Hand, auf zwei großen Flächen (links L
  tief, rechts R hoch; Multitouch, Desktop F/J; hoch/quer, Vollbild, Wake
  Lock). Stufe 1–4 generiert (`nextHandsTask`: Einstiegsaufgaben
  `STARTER_TWOHANDS`, Stütze aus festen Vorlagen, Rhythmus-Stimme aus
  `makePattern`, Regeln `handsRuleErrors` über Anschläge bzw. Notenbild, jede
  4. Aufgabe in Stufe 3/4 eine Figur aus dem Kurs per ID, `HANDS_POOL`), Stufe
  5/6 Polyrhythmen 2:3 und 3:4 (`HANDS_FIGURES`, Unterstufen a–g, Tempo in
  Figuren pro Minute je Figur, `handsFigAdvance`). Ablauf Einzähler →
  Vorspielen → Mitklopfen → allein, auf Wunsch mit je einem Pausentakt
  dazwischen (`gaps`); Stufe 1–4 standardmäßig Hände einzeln aufgebaut
  (`build`, `handsStepTask`: Stütze-Hand, Rhythmus-Hand, beide; nur
  „beide“ zählt für Serie und Fortschritt); Auswertung je Hand (`judgeHands`) mit
  Mitziehen, Vertauscht und Verschliffen, Auflösung `handsBarsSvg`. Noten,
  Raster und Silben sind Hilfen zum Einschalten (`visibleAids` mit
  `mode: 'hands'`), Ablage `rhythm.hands`;
  Singen und klopfen (Singen → Mit Rhythmus, eigene Ansicht
  `views.voice = 'singtap'`): eine Fläche (Puls, Halbe, zur Melodie passender
  Gegenrhythmus `counterForMelody`) und zugleich Ton halten bzw. eine Phrase
  des Nachsing-Generators (Stufe 1–4, höchstens zwei Takte) singen; Klopfen
  und Singen getrennt beurteilt (`judgeSingTap`, gesamt der schlechtere Teil);
  ohne Kopfhörer pulsiert die Fläche statt des Klicks, mit Klick werden die
  Tonhöhen-Frames ±40 ms um jeden Klick verworfen (`dropClickFrames`),
  Ablage `sing.singTap`;
  Rhythmus-Training mit Stufen, Phrasen,
  Auftakt, Rhythmussprache, Eingabe per Tippen oder Mikrofon;
  Hören: Intervalle (Noten-Knopf neben dem Zahnrad: Merkhilfe mit bekannten
  Songanfängen je Intervall, `INTERVAL_SONGS`; je Richtung eine Zeile, der Stift oben im Blatt
  öffnet die Auswahl eines anderen oder eigenen Songs, gespeichert in `memory.intervalSongs`), Klänge, Schlüsse, Töne in der Tonart, Akkorde in der
  Tonart, Akkordfolgen, Stimmen heraushören, Intonation; Singen: Ton halten, Intervalle singen, Ton im Akkord finden (intern `findTone`; eigene Auswahl „Nur das a′“ oder „a′, dann Akkord“),
  Nachsingen, Im Takt, Blattsingen, Diktat; der Tuner – Zielton per Klaviatur,
  Kammerton, dauerhaft gemerkter Tonumfang – ist eine eigene Tools-Kachel,
  uebe-lab.html?tab=voice&mode=tuner). Die Sing-Übungen haben ein festes Gerüst:
  Stufen-Karte, Phasenleiste Hören · Du · Ergebnis, eine Bühne mit fester Höhe
  (beim Singen nur Fortschrittsbalken, Mikro-Symbol als Pegel oben rechts) und
  ein Daumen-Dock (Nochmal · Start/Stopp/Weiter · Hilfen); alle Einstellungen
  liegen im Zahnrad. Hören nutzt dasselbe Gerüst (Phasenleiste Hören · Du ·
  Lösung, Zähler oben rechts in der Bühne, Antwortfeld mit fester Höhe, Dock
  mit Nochmal · Start/Weiter · Hilfen). „Einsatz finden“ (im Rhythmus-Bereich,
  im Gerüst von Hören) blendet einen Groove ohne Einzähler an zufälliger Stelle im Takt
  ein; man findet hörend die Eins und klatscht ein Muster darüber (Tippen,
  Leertaste oder Mikrofon, Klatschfläche im Antwortfeld) – Stufen 1–6 vom
  Pop-Groove mit Klatschen auf 1 bis zu Synkopen-Grooves ohne Bassdrum auf 1
  (`DOWNBEAT_LEVELS`, Zeitplan `downbeatPlan`, Wertung `judgeDownbeat`,
  Prüfung `downbeatCheck`; Fortschrittsbereich `downbeat`). „Körper“ (ID `body`,
  ebenfalls im Rhythmus-Bereich, gleiches Gerüst): Stufen 1–3 auf der Stelle
  steppen (unbewertet) und einen gelernten Rhythmus klatschen – mit Groove, nur
  mit Fuß-Bassdrum, zuletzt nach zwei Takten ohne; Stufen 4–6 Body-Percussion in
  vier Schichten (Stampfen, Patschen, Klatschen, Schnipsen), die App spielt drei,
  man übernimmt die vierte, Rollenwechsel mit Ansage einen Takt vorher. Wertung mit
  `judgeHold` im absoluten Raster, mit Mikrofon nur Klatschen und Schnipsen;
  Probenmodus (Zahnrad) für den Chor: alle Schichten in Schleife, je Stimme eine
  Schicht groß angezeigt (`BODY_LEVELS`, `bodyPlan`, `judgeBody`, Prüfung
  `bodyCheck`; Fortschrittsbereich `body`). „Wieder einsetzen“ (ID `entries`,
  ebenfalls dort): Die Band spielt 8–16 Takte, dazwischen kommt eine kurze Phrase
  nach Pausen immer wieder – Einsätze auf „4 und“, „4 a“, auf der 2, drei Achtel
  Auftakt oder genau auf der 1 (`ENTRY_TYPES`); Vorbild mit hörbarem Atem, in
  Stufe 1–2 „Atmen“ einen Schlag vor dem Einsatz; je Einsatz zählt die erste
  Note, geschafft ab 80 % im Fenster, Rückmeldung früh/pünktlich/spät mit Tipp;
  Fehler je Einsatz steuern das Ziehen (`ENTRY_LEVELS`, `entriesPlan`,
  `judgeEntries`, Prüfung `entriesCheck`; Fortschrittsbereich `entries`). Nachsingen und Im Takt werten
  eine gesungene Melodie Ton für Ton aus (`scoreEcho`, gegen simulierte
  Sänger:innen getestet); Im Takt misst dazu die Einsätze mit einer eigenen,
  durch Singen kalibrierten Latenz. Kommen die Tipper in `uebe-lab.html` und
  `licks.html` über mehrere Läufe hinweg gleichmäßig zu spät (ca. 80–350 ms,
  typisch Touch/Bluetooth), erkennt `estimateRunDelay`/`detectDelay` das als
  Verschiebung der ganzen Phrase (normale Offset-Statistik versagt dort, weil
  alle Töne „daneben“ liegen) und schlägt einen Ausgleich vor. Er wird im
  geteilten Speicher-Datensatz `calibration` (`{v:1, tapMs, micMs}`) abgelegt
  und gilt übungsübergreifend. Das Vorspiel ist wahlweise Klavier oder eine
  künstliche Singstimme (Formant-Synthese, `singVoice`). Das Klavier
  (`engine.keys`) spielt das Salamander Grand Piano aus `samples/salamander/` (`piano-samples.js`)
  (beim Öffnen von Hören/Singen nachgeladen, je Datei auf gleichstufig
  umgestimmt, siehe `samples/LIZENZ.md`); solange sie fehlen, die Synthese.
  Gehaltene Vorgaben (Ton halten, Satz bei „Ton im Akkord finden“) klingen
  weich und ohne Abklingen (`engine.soft`). Das Mikrofon wird nur live ausgewertet, nichts wird
  aufgenommen oder gesendet, und es läuft nie im Hintergrund.
  „Töne in der Tonart“ und „Akkorde in der Tonart“ üben das Erkennen
  einzelner Töne (do re mi … bzw. 1–7, in Moll la-basiert) und Akkorde
  (I IV V vi …) innerhalb einer Tonart. Ablauf einer Aufgabe: eine Kadenz
  (I–IV–V–I bzw. i–iv–V–i) legt die Tonart fest, dann erklingt ein einzelner
  Ton bzw. Akkord, man tippt die Antwort (gewertet wird nur der erste Tipp;
  ein falscher Knopf wird rot, nach dem zweiten Fehlversuch zeigt die App die
  Lösung). Danach folgt die **Auflösung**: der Ton bzw. Akkord läuft hörbar zur
  Tonika (Töne stufenweise, Akkorde über die Dominante), und bei jedem
  erklingenden Ton leuchtet der passende Antwortknopf auf — so hört man, dass
  „re“ nach „do“ will. Im Zahnrad lassen sich Silben/Zahlen (gemeinsam mit
  „Singen“), die Tonart für 5 Aufgaben halten, die Kadenz nur bei neuer Tonart
  und die Auflösung ein- oder ausschalten.
- `einsingen.html` — Einsingen (Übungen nach Stimmlage und Belastung,
  Körperübungen, geführte und eigene Einsing-Programme).
- Stimmprofil, Fortschritt und Schnellstart liegen in `app.js`
  (`window.chorVoiceProfile`, `window.chorProgress`, `QUICK_STARTS`). Die
  Stimm-Pille auf der Tools-Seite öffnet das Popup „Einstellungen fürs
  Üben“ (`openToolPrefs`): Stimme und Belastung (beide im Stimmprofil) sowie
  die Tonbeschriftung do re mi / 1 2 3 (`settings.toolSolfa`, per
  `window.chorToolPrefs`; null = noch nicht global gewählt, dann gilt der im
  Tool gemerkte Stand; wirkt in `uebe-lab.html` und bei den Stufenangaben in
  `licks.html`). `piano.html` (feste Silben bzw. C D E) ist davon
  unabhängig. Die
  Tool-Seiten lesen und melden über diese Schnittstellen, schreiben aber nie
  selbst in den Fortschritt. Tools schließen sich auch per Zurück-Geste bzw.
  Wischen vom linken Rand.
- `piano.html` — Klavier zum Singen-Üben (Querformat zuerst, Mehrfinger und
  Gleiten, Beschriftung C D E / Do Re Mi, Pedal). Klang: Salamander Grand Piano aus
  `samples/salamander/` über `piano-samples.js` (C1–C7, alle drei Halbtöne, je Datei auf
  gleichstufig umgestimmt, beim Laden je nach Tonhöhe auf 3–10 s gekürzt), Anschlagstärke über Lautstärke
  und Helligkeit, Hall. Bis die Samples geladen sind bzw. ohne Netz die
  Web-Audio-Synthese (zwei verstimmte "Saiten", Obertöne nach dem
  Hammer-Anschlagpunkt, dunkler werdender Tiefpass, Hammergeräusch).
  Klang-Selbsttest: `await piano.selfCheckAudio()`.
- `licks.html` — „Licks & Grooves“, Synth-Licks: kurze Synthesizer-Linien nach
  Gehör lernen (hören → mitsingen → Startton finden → stückweise → ganz →
  durchhalten über 4 bis 16 Takte, zuletzt mit stillen Takten ohne Schlagzeug →
  Notenbild/Piano-Roll, abschaltbar), Bildschirmtasten mit Mehrfach-Touch oder –
  Einstellung „Singen“ – übers Mikrofon (nur während der eigenen Runde, nur live
  ausgewertet, nichts wird aufgenommen; Tonhöhe per `detectPitch` als Kopie aus
  `uebe-lab.html`, Anschläge aus stimmhaften Abschnitten ab 80 ms, `sungOnsets`;
  Vorspiel, Liegeton und Tastatur in der Lage der eigenen Stimme), fünf
  Synth-Klänge (Kopie aus `groove-lab.js`, ohne Hall) und Groove-Begleitung
  (Kopie aus `metronom.html`). Während des eigenen Spielens keine Marke, kein
  Raster, keine leuchtenden Tasten, kein Taktzähler. Status (Neu → Lerne →
  Sitzt) und Wiederholen mit Abstand („Heute wiederholen“ erscheint im Tool
  selbst, nicht auf der Tools-Seite). Ablage
  `licks` (`window.parent.chorToolStorage`), Fortschrittsbereich `licks`.
  Prüfung: `licks.selfCheck()` in der Konsole des iframes.
- Piano, Metronom und Tuner folgen der App-Sprache (`?lang=en|pl`, gesetzt in
  `openToolFrame()`); die Texte stehen je Seite in einer Tabelle `TEXTS`. Alle
  anderen Tool-Seiten sind deutsch.
- `metronom.html` — Metronom (Betonung je Schlag; Taktart, Unterteilung und
  Klang als Dropdowns in einer Zeile — der Klang umfasst die Drumloops der
  Taktart, `LOOPS`, mit echten Schlagzeug-Samples aus `samples/drums/`, Fill
  jeden 4. Takt; Tools: Tempo-Trainer, Stummtakte, Sleeptimer mit
  Ausblenden). Läuft beim Schließen weiter, solange es spielt (das iframe
  wird nur ausgeblendet); ein schwebender Knopf oben links
  (`#metronome-fab`, abschaltbar im Zahnrad oben rechts, dort auch
  Bildschirm anlassen und Vibration) öffnet es wieder oder stoppt es. Nachrichten laufen per
  postMessage (`chor-metronome` / `chor-metronome-cmd`).
- Die Tool-Seiten sind eigenständig, werden in der App über den
  Tools-Reiter als Vollbild-iframe geöffnet (`TOOL_PAGES` in `sw.js`, im Shell-Cache
  über `SHELL_OPTIONAL`) und merken sich Einstellungen über
  `window.parent.chorToolStorage` (IndexedDB, meta-Typ `toolState`).
- `lame.min.js` — vendorierter MP3-Encoder (siehe [Third-Party](#third-party)).
- `manifest.json`, `icon-192.png`, `icon-512.png` — PWA-Manifest und Icons.

## Lokal starten

Kein Build-Schritt, keine Abhängigkeiten. Ein einfacher HTTP-Server genügt —
`file://` funktioniert wegen Service Worker und Modulpfaden nicht:

```sh
python3 -m http.server
```

Danach `http://localhost:8000` im Browser öffnen.

## Groove Lab: Aufbau der Oberfläche

Drei Ansichten zeigen **denselben Stand** in verschiedenen Detailstufen; ein
Ansichtswechsel ändert nie, was klingt. Gewählt wird oben im Dropdown der Leiste
(`state.view`: `choir` · `studio` · `learn`, in Lernen dazu `state.learnArea`:
`tasks` · `course` · `dc`). Alte Stände (ohne `layout: 2`) bildet `viewOfRaw` ab:
früheres `choir` mit Aufgabe → Lernen/Aufgaben, ohne Aufgabe → Chor; `workshop` →
Lernen/Kurs; `deconstruct` → Lernen/de:construct.

**Kopfleiste** (einzeilig, alle Ansichten): ▶/⏸ · Taktpunkte + aktueller Akkord ·
Ansicht ▾ · „Audio & Leistung“ · ↶ · ☰. In de:construct kommen „Prüfen“ und A/B dazu.
Unter 400 px fällt die Statuszeile weg (wichtige Meldungen als Toast), unter 360 px
der Akkordname — nie Play, Ansicht, Menü. **Menü** (Schublade, eine kurze Liste):
Speichern & Öffnen › (Unterseite: vier Plätze, `.groove`-Datei mit dem `GL1.`-Code,
Code teilen), Meine Sounds, Zufällig (nur Studio; beachtet die Schlösser, ändert nie
Tonart, Tempo, Taktart oder Swing), Audio & Leistung, Einstellungen › (Unterseite:
Einzählen vor dem Start — Standard aus, 1 Takt, nicht in Kurs und de:construct; eine
Geräte-Einstellung in der Ablage, nicht Teil von Stand/Code), Schließen. Die
Gesamtlautstärke steht nur noch im Mixer („Master“).

**Chor** (Standard über Tools): Tonart ± (Halbtöne; Antippen öffnet Grundton/Modus)
und „Anfangstöne geben“ (Tonika-Dreiklang, dann B → T → A → S des ersten Akkords am
Klavier, Begleitung pausiert), Tempo ± mit Tap und Swing gerade · leicht · Shuffle
(nur 4/4), Stil ‹ › mit Energie (Still · Ruhig · Treibend · Voll) und Raum (Trocken ·
Probe · Saal · Kirche), dann Akkorde · Rhythmus · Bass · Klang · Melodie zum
Durchklicken (Melodie standardmäßig aus) und „Hören auf“ (Rhythmus · ausgewogen ·
Harmonie). Was Chor nicht abbilden kann, steht als „Eigene Einstellung (Studio)“ bzw.
„angepasst“ daneben, weitere Spuren mit Stumm-Schalter, „Auf Vorlage zurücksetzen“.

**Studio**: Song-Zeile Tonart · Takt · Tempo · Raum, darunter die Akkordfolge, dann
Spurkarten (Drums, Bass, Akkorde, Melodie; „+ Spur“: Liegeton, Aufnahme, 2. Akkorde-
Spur = Arp-Ebene) mit Stumm/Solo, Mini-Muster und Lautstärke. Antippen öffnet das
Blatt **Muster · Klang · Mix** (`STUDIO_TRACKS`); es hängt die vorhandenen Bedien-
felder (`data-part`) um und legt sie beim Schließen in die Reiter zurück
(`_placePart/_restoreParts`) — so bauen Kurs und de:construct weiter mit denselben
Panels (Fokus `_wsFocusEls`, `is-dc`-Klassen), ohne dass die Studio-Oberfläche dafür
Reiter braucht. Die markierte Spur ist Ziel der Spielfläche.

**Akkordfolge** (Blatt, gilt für alle Spuren): Vorlage ‹ ›, je Akkord Stufe, Länge
½ · 1 · 2 Takte (`chordLen`, sonst `chordBars`), Wechsel auf der Eins · Achtel · 16tel
früher (`chordPush`, 16tel nur mit Sechzehntel-Raster; auch über die Loop-Grenze,
der allererste Takt nie), Septakkorde (für die Folge), Bass (Umkehrung), geliehen.
`chordTimeline`/`chordAtStep` rechnen das; die Melodie nimmt die Harmonie ohne
Vorziehen, der Bass zieht mit vor (außer „Bass bleibt auf der Eins“).

**Spielflächen**: Chor — Vollbild quer (`orientation.lock`, sonst Hinweis „Zum Spielen
quer halten“) mit Piano (11 weiße Tasten ab c′, Akkordtöne als Punkte), Tonleiter und
Samples, nur zum Mitspielen. Studio — Leiste von unten, „● Aufnehmen“ dazu · ersetzen
(Länge = Loop, Anschläge rasten auf die Sechzehntel, `quantizeTapStep` minus Ausgabe-
Latenz) in Drums, Bass, Akkorde (Anschläge) oder Melodie. **Lernen**: Kacheln
Aufgaben (laufen über der Chor-Ansicht, gesetzte Werte markiert), Kurs („Im Studio
weiterbauen“) und de:construct.

Stile, Energie, Raum, „Hören auf“ sind reine Daten/Funktionen (`STYLES`,
`resolveEnergy`, `applyStyle`, `ROOMS`, `HEAR_FOCUS`, `busFactor`); ein Stil lässt
Tonart und Tempo stehen, Energie wechselt beim Spielen an der nächsten Grenze von zwei
Takten, „Voll“ ist dichter, nicht lauter (`ENERGY_TRIM`). Selbsttests:
`redesignSelfTest()` (rein) und `redesignViewTest()` (Oberfläche), beide in
`runMusicSelfTests`.

## Groove Lab: Audio & Leistung (Überlastungsanzeige, Puffer, Diagnose)

In der Transportleiste sitzt immer ein Knopf „Audio & Leistung“ (neutral, Tachosymbol). Läuft
das Gerät dem Groove Lab hinterher, wird er nach drei Aussetzern in 10 s rot mit
„!“. Erkannt wird über vier Anzeichen, die `_noteOverload(grund)` einzeln zählt:
`gap` (Scheduler-Takt reißt ab, Hauptthread hängt), `ratio` (Audiozeit läuft
langsamer als die Wanduhr), `underrun` (steigender `underrunEvents` in
`AudioContext.playbackStats`, Chrome ab 146; `playoutStats` als Altname-Rückfall)
und `load` (`renderCapacity`: Spitzenlast ≥ 95 % oder `underrunRatio` > 0).
Knacken, das erst in der Bluetooth-Strecke entsteht, sieht der Browser nicht.

Antippen öffnet das Panel (auch im neutralen Zustand): Puffer-Wahl Klein/Mittel/
Groß (`latencyHint` `interactive`/`balanced`/`playback`, gespeichert als
`latency` im Lab-Stand; Standard „Klein“, ein gespeicherter Wert bleibt; die Chips nennen
die Größe in Samples und ms), gemessene Verzögerung und ein Abschnitt „Diagnose“, der
sich einmal pro Sekunde auffrischt, solange das Panel offen ist: Rechenlast
(`renderCapacity`, sonst der Lasttest), Aussetzer und Latenz aus `playbackStats`,
Kontext, Zähler je Grund und „Werte kopieren“ (für Fehlerberichte). Der
**Lasttest** („Rechenlast messen“) rendert die aktuelle Einstellung 4 s lang in
einem `OfflineAudioContext` (derselbe Graph-Aufbau wie live:
`GrooveEngine._buildGraph`; geplant über die echten `_playStep`-Funktionen) und
zeigt Renderdauer ÷ 4 s als „% Echtzeit“ (ab 40 % gelb, ab 70 % rot). Ein
Pufferwechsel schließt den AudioContext und baut ihn neu auf; Transport und
Liegeton laufen danach weiter, der Knopf ist wieder neutral.

## Groove Lab: Samples und Sampler

Das Groove Lab (`groove-lab.js`) klingt ohne geladene Samples rein synthetisch
(offline, erster Start, Ladefehler); die Samples verbessern den Klang, sie sind
keine Voraussetzung. Zwei getrennte Dinge:

**Mitgelieferte Samples** (`samples/`, Herkunft und Lizenzen in
`samples/LIZENZ.md`): Schlagzeug (VCSL, CC0) für das Kit „Auto/Synth/Akustik/
Hybrid“, Percussion, Fills und Ride; Bass, Gitarre, Chor, Streicher, Brass
(FluidR3_GM, CC BY 3.0) und das Klavier (`piano-samples.js`, Salamander) für die
Sample-Klänge „Klavier“, „E-Gitarre“, „Chor Ooh“, „Streicher“, „Brass Stab“, den
Finger-Bass und den Chor-Klang der Akkorde. Sie werden im Hintergrund nach dem
Start des Audiokontexts geladen (`LabSamples`, `GrooveEngine.ensureInstrument`),
liegen im Samples-Cache des Service Workers (`SAMPLES_CACHE`, bei geänderten
Dateien hochzählen) und fehlen sie, übernimmt die Synthese (Ersatzklang, die
Oberfläche sagt es). Chor-Aufgaben, Workshop und de:construct sind auf den
früheren Klang gepinnt (`pinLegacySound`).

**Sampler** („Meine Sounds“ im Menü und im Studio, Pad „Eigenen Sound aufnehmen“ der
Spielfläche; nicht in Workshop und de:construct): eigene Aufnahmen als Pads. Die
Bibliothek filtert Schläge · Töne · Phrasen und zeigt, wo ein Sound verwendet wird;
nach einer neuen Aufnahme „Danach verwenden als“ Pad · im Groove · nur speichern.

- *Datenhaltung:* Audio unverändert (Format des Geräts, wie die
  REC-Aufnahmen) im IndexedDB-Store `files` unter `labSample:<id>`, Metadaten
  (`sanitizeSampleMeta`) als meta-Typ `labSample`. Der Lab-Zustand hält nur
  Verweise: `sampler` (Kits à 8 Pads, gewähltes Kit) und `sampleLanes`
  (Sample-Spuren im Raster, höchstens vier). Die App reicht dem Lab
  `options.storage.samples` (`list/get/put/remove`) und `options.mic`
  (`open/close/quality`, dieselben Aufnahme-Einstellungen wie der REC: Echo-
  Unterdrückung, Rauschfilter und Automatikpegel aus).
- *Grenzen:* höchstens 64 Samples; Schlag ≤ 2 s, Ton ≤ 4 s, Loop ≤ 2 Takte und
  ≤ 10 s.
- *Aufnehmen:* Art Schlag/Ton/Phrase, Live-Wellenform und Pegelanzeige („Pegel
  gut“ −18…−3 dBFS), Einzählen (bei Phrase Pflicht), Klick, Auto-Schnitt (−45 dB
  relativ zum Spitzenwert, 2 ms Vorlauf, 10 ms Ausblenden); Ton: Tonhöhe per
  YIN, ohne erkennbare Tonhöhe wird als Schlag gespeichert; Phrase: ab Takt-Eins,
  um `outputLatency + baseLatency` versetzt, im Editor nachjustierbar.
- *Wiedergabe:* Schlag über den Drum-Bus (mit Pumpen bei Kick-Spur), Ton über
  die Ebene `keys` — Zielton je Akkord (`sampleToneTarget`: automatisch der
  nächste Akkordton, Umstimmung auf ±7 Halbtöne begrenzt), Loop nur auf einer
  Takt-Eins und taktweise. **Loops laufen in v1 nur im Aufnahmetempo ±3 %**
  (`playbackRate`); sonst schweigt der Loop und die Oberfläche nennt das Tempo
  — nie wird die Tonhöhe verschoben. (Strecken mit `signalsmith-stretch.js`
  wäre ein größerer Umbau und steht offen, siehe `TODO.md`.)
- *Ins Raster:* „Ins Raster legen“ erzeugt eine Sample-Spur unter der Zielspur
  (Schritte werden kopiert, die Zielspur schweigt, mit „Originalklang leise
  darunter“ spielt sie mit 35 %); „Live einspielen“ rastet Anschläge auf die
  nächste Sechzehntel ein (`quantizeTapStep`, minus Ausgabe-Latenz) — im Studio
  übernimmt das die Spielfläche („● Aufnehmen“). Alles ist über „Rückgängig“
  zurücknehmbar.
- *Teilen/Löschen:* Samples reisen **nicht** in einem `GL1.`-Code und nicht im
  Backup. Fehlt ein Sample auf dem Gerät, bleibt die Spur stumm und zeigt
  „Sample fehlt auf diesem Gerät“. „Alle Daten löschen“ (`DB.wipe`) leert beide
  Stores und nimmt die Samples mit.

## Wenn ein Update kaputt ist

1. Korrigieren (oder den letzten guten Stand zurückholen), `node
   werkzeug/stempel.mjs` ausführen und veröffentlichen. Die Nummer darf nie auf
   einen alten Wert zurück.
2. Startet die App bei jemandem nicht, übernimmt `boot-guard.js` die neue
   Fassung beim nächsten Öffnen mit Internet von selbst. Die Daten in IndexedDB
   bleiben dabei unberührt.
3. Startet die App, ist aber sonst unbrauchbar, erscheint wie immer „Neue
   Version verfügbar“. Muss sie ohne Zutun ersetzt werden, die kaputte Fassung
   in `RECALL` in `sw.js` eintragen: Wer genau die hat, bekommt die neue sofort.

## Automatische Prüfung

Jeder Pull Request läuft durch `.github/workflows/pruefung.yml` (nichts davon
gehört zur ausgelieferten App). Dieselben Schritte lokal, mit Node und
Playwright:

- `node werkzeug/stempel.mjs --pruefen` — passen die Prüfsummen in `sw.js`?
- `node werkzeug/version.mjs origin/main` — wurde eine Datei der App-Shell
  geändert, ohne `SW_VERSION` zu erhöhen?
- `node werkzeug/pruefen.mjs` — startet die App, wertet alle Selbsttests aus,
  startet sie offline neu und öffnet die Tool-Seiten.
- `node werkzeug/sicherung-test.mjs` — Sicherung hin und zurück mit erfundenen
  Daten, auch beschädigt und abgeschnitten.

## Selbsttests

`runSelfTests()` (synchron) und `runAsyncSelfTests()` (asynchron, prüft die
Speicher-Warteschlange von Notizen/Liedtexten) laufen automatisch beim Start
und melden sich in der Browser-Konsole — allerdings nur unter `localhost`,
`127.0.0.1`/`[::1]` (lokale Entwicklung). Auf jeder echten Domain, auch der
installierten PWA, würden sie sonst ~150 ms auf dem kritischen Pfad vor der
ersten Ansicht kosten, ohne dass dort je jemand die Konsole liest — und ein
`?selftest=1`-URL-Opt-in zählt dort deshalb bewusst nicht mehr: die Tests
legen vorübergehend echte Datensätze an (`__Selftest …`-Songs) und greifen
in Laufzeitzustand ein (Crash-Guard-Marker der Normalisierung), ein geteilter
Link hätte das sonst in der Bibliothek echter Nutzer:innen ausgelöst. Manuell
überall auslösbar:

```js
chorApp.selfTest()
chorApp.selfTestAsync()
chorApp.selfTestAudioPath()
```

Die Tool-Seiten haben eigene Prüfungen in ihrer Konsole (`uebeLab.selfCheck()`,
`einsingen.selfCheck()`, `licks.selfCheck()`, `piano.selfCheck()`). In
`uebeLab.selfCheck()` (≈ 20 s) laufen die Melodie-Prüfungen (`popSingCheck`,
`rhythmMelodyCheck`, fester Zufalls-Startwert) als Stichprobe von 100 Melodien
je Übung, Stufe und Stimme. Ihr Fingerabdruck (erzeugte Melodien plus Quelltext
der Prüfregeln) wird mit `MELODY_VERIFIED` verglichen; weicht er ab, läuft
zusätzlich die volle Prüfung mit 1000 je Kombination (≈ 2 min), und die Konsole
nennt den neuen Wert zum Eintragen. `uebeLab.selfCheck({ full: true })` prüft
immer voll.

Geprüft wird alles, was ohne Browser-Automatisierung möglich ist (Datei- und
Titelerkennung, Speicher-Warteschlangen, Aufräumlogik). Fokusreihenfolge,
Kontrast im echten Rendering, Quota-Verhalten und Service-Worker-Updates
lassen sich nur manuell im Browser prüfen.

## Mitsingen und aufnehmen zugleich

Der Knopf „Mitsingen“ im REC-Reiter startet Song und Aufnahme zusammen
(`startSingAlong()`); beide enden mit dem Song oder mit „Stopp“.

REC (im Player unter „Loops") und die Wiedergabe laufen unabhängig
nebeneinander: Der Song kann weiterlaufen, während man sich dazu aufnimmt.
Wie gut das klingt, entscheidet allerdings das Betriebssystem, nicht die App.
Drei Punkte dazu:

- **Nur mit Kopfhörern.** Über Lautsprecher landet der Song im Mikrofon;
  das einzige Mittel dagegen wäre die Echo-Unterdrückung des Systems, und
  die bleibt bewusst ausnahmslos aus (`RECORDING_CONSTRAINTS`) — sie ist für
  Telefonate gebaut, dünnt Gesang aus und schneidet leise Stellen weg. Eine
  Aufnahme, die immer roh und unbearbeitet ist, wiegt schwerer als das
  Mitsingen ohne Kopfhörer.
- **Bluetooth-Ausweichen.** Öffnet ein Browser das Mikrofon eines
  Bluetooth-Kopfhörers, schaltet der vom Musik- ins Freisprechprofil: ab da
  laufen *beide* Richtungen mono in Telefonbandbreite (8–16 kHz). Der Song
  klingt dumpf und die Aufnahme erst recht. Gibt es ein eingebautes
  Mikrofon, nimmt die App deshalb das und öffnet das Headset gar nicht erst
  (`preferWideBandMic()`); bleibt nur das Headset, erscheint ein Hinweis
  unter dem REC-Knopf. Zuverlässig gut ist nur eine Kabelverbindung.
- **Ein AudioContext statt zwei.** Die Pegelanzeige hängt am AudioContext
  der Wiedergabe. Ein zweiter, frisch erzeugter Kontext lässt iOS die
  Audio-Hardware neu aushandeln — die laufende Wiedergabe setzt dabei
  hörbar aus.
- **Das Original leise darunter.** Beim Anhören eines REC kann der
  Originaltrack an genau der Stelle leise mitlaufen, an der aufgenommen
  wurde (Schalter unter der REC-Liste). Dass beides zusammenpasst, ist
  Rechnerei: Gesungen wurde immer zu einer *früheren* Stelle des Songs, als
  die Aufnahmezeit vermuten lässt — dazwischen liegen die Ausgabelatenz zum
  Kopfhörer (bei Bluetooth 150–300 ms) und der Weg vom Mikrofon zum
  Recorder. Was der Browser davon verrät, misst die App beim Start der
  Aufnahme und legt es zum Anker (`anchor.lat`); den Rest stellt der
  Versatz-Regler nach Gehör ein. Er gilt geräteweit, weil die Latenz am
  Gerät und am Kopfhörer hängt, nicht am Lied.

Beim Anhören wird der Knopf am REC zum Beenden (`recButtonEnds()`): Er führt an
die Stelle im Song zurück, an der man vorher war. Pausieren geht über die große
Wiedergabetaste.

## Aufnahme und Zwischenspeicher

Eine laufende Aufnahme landet alle 5 s stückweise in der Datenbank
(`recDraft`, `recDraftChunk`, `createRecDraft()`). Beendet das System die App,
bietet der nächste Start den REC an (`offerRecDrafts()`: anhören und speichern,
verwerfen, später). Gelöscht wird der Zwischenspeicher erst mit dem Speichern
oder Verwerfen; in die Sicherung kommt er nicht. Eine Sperre je Aufnahme
verhindert, dass ein zweiter Tab sie als „gefunden“ anbietet.

Meldet der Browser einen Fehler oder fällt das Mikrofon weg, bleibt das bis
dahin Aufgenommene als Take stehen (`interruptRecording()`). Liefert das
Mikrofon länger als 1 s nichts, erscheint ein Hinweis.

Ein Update wird nicht übernommen, solange eine Aufnahme, ein Import, eine
Wiederherstellung oder der Notizen-Editor offen ist (`reloadWouldLose()`); der
Hinweis kommt danach wieder.

## Aufnahmen importieren

„Aufnahmen importieren“ im +-Menü der Songs-Seite (`#rec-import-input`,
`importRecordingFiles()`) nimmt alles, was das Gerät als Ton abspielt
(`sortImportFiles()`, siehe [Import](#import)) — auch Sprachnachrichten und die
Tonspur eines Videos bis 200 MB — sowie `.json`-REC-Pakete
(siehe [REC-Pakete](#rec-pakete)). Eine ZIP führt nach Rückfrage zum
Song-Import, eine Sicherung zum Einspielen. WebM ist das Aufnahmeformat der App
in Chrome/Android: RECs, die für die MP3-Umwandlung zu lang sind, gehen beim
Export so hinaus und müssen sich zurückholen lassen. Solche Dateien tragen oft
keine Länge im Kopf; `probeAudioDuration()` springt dann einmal ans Ende, bis
der Browser die Dauer kennt (höchstens 15 s). Die Dateien laufen nacheinander;
gelesen wird nur der Dateianfang (`inspectRecImportFile()`): ID3-Tags,
Codec/Kanäle (`inspectNormalizationMetadata()`) und Dauer
(`probeAudioDuration()`).

- **Jede Aufnahme bekommt einen Dialog** „Zu welchem Song gehört diese
  Aufnahme?“ (`pickSongForRecording()`), aufgebaut wie das „Speichern
  unter“-Blatt des Recorders: Song (Suchfeld, Liste, „Neuer Song …“ legt
  einen Platzhalter an und wählt ihn aus, der Dialog bleibt offen) und
  **Stimme** (optional, dieselben Pills `REC_VOICE_CHOICES` inkl. Full für
  Mitschnitte des ganzen Chors). Der **Name** der Aufnahme steht oben in der
  Zeile mit dem Dateinamen; der Stift dahinter benennt sie vor dem Import um
  (bewusst kein eigenes Feld — „Name“ unter „Song“ las sich wie der
  Songname). Alles ist nur Vorschlag — auch bei
  **eigenen REC-Exporten** (ID3-Kennung `TXXX:ChorAppREC` oder Dateiname nach
  `recFileBaseName()`, zerlegt von `parseRecExportName()`), die früher still
  zugeordnet wurden: kommen sie von einem anderen Handy, heißt der Song dort
  oft anders, und es entstand ein doppelter Platzhalter.
  - Song: beim Export der Song gleichen Titels (`findSongByTitle()`); gibt es
    ihn nicht, nennt der Dialog den Titel aus dem Export, wählt nichts vor und
    belegt „Neuer Song …“ damit vor. Sonst der beste Treffer
    (`bestSongMatchForFiles()`: normalisierter Songtitel als ganze Wortfolge
    im Dateinamen oder Album-Tag, die meisten Treffer gewinnen, bei
    Gleichstand der längere Titel; ohne Treffer keine Vorauswahl).
  - Stimme: aus dem Export, sonst `guessVoiceForFiles()` über `detectVoice()`.
  - Name: aus dem Export, sonst der Dateiname ohne Endung (Endung gedämpft
    angezeigt, solange nicht umbenannt); Datum aus dem
    Export, sonst `file.lastModified`.
  - Mehrere Dateien: „1 von 3“, „Überspringen“ lässt nur diese Datei weg
    (zählt im Ergebnisbanner als übersprungen), und „Song und Stimme auch für
    die übrigen … übernehmen“ ordnet den Rest ohne weitere Dialoge zu (Name je
    Datei wie oben).
  `mimeType` kommt aus der Endung, sonst aus dem erkannten Inhalt (`AUDIO_MIME`: m4a → `audio/mp4`, wav →
  `audio/wav`, aac → `audio/aac`, mp3 → `audio/mpeg`).
- **Komprimieren anbieten** (eigene wie fremde Aufnahmen,
  `storeImportedRecording()`): wenn die Datei größer als 10 MB ist **und**
  mehr als 200 kbit/s hat (`shouldOfferRecCompression()` — eine große, aber
  schon komprimierte AAC/MP3 würde nur schlechter, nicht kleiner). Der Dialog
  nennt Datei, Größe und die geschätzte Größe als MP3
  (`estimateMp3Bytes()`, Dauer × 128 kbit/s); „Komprimieren“ ist der
  Standard, „Original behalten“ speichert unverändert. Ergebnis ist eine
  MP3 mit 128 kbit/s (`audio/mpeg`, `.mp3`), Mono bleibt Mono, mit
  Fortschrittsbalken. **WAV** (PCM 16/24 Bit, 32 Bit Float, Mono/Stereo, eine
  MP3-Abtastrate bis 48 kHz — `wavStreamable()`) läuft stückweise:
  `readWavLayout()` findet `fmt `/`data`, `encodeWavToMp3()` liest den
  data-Chunk in Stücken über `blob.slice()` und füttert lamejs blockweise —
  kein `decodeAudioData`, damit keine Längengrenze. Alles andere (andere
  WAVs, M4A/AAC, Apple Lossless) geht über `decodeToPcm()` +
  `encodePcmToMp3()`, aber nur, wenn Dauer × 44 100 × Kanäle × 4 B unter
  `REC_EXPORT_MAX_PCM_BYTES` bleibt (`recDecodeFits()`); sonst ein Hinweis,
  und das Original wird gespeichert.
- **Apple Lossless** (ALAC in `.m4a`, iPhone-Sprachmemos mit Audioqualität
  „Verlustfrei“; Codec aus `inspectMp4Metadata()`): Kann das Gerät es nicht
  dekodieren (`alacDecodable()`: `canPlayType('audio/mp4; codecs="alac"')`,
  sonst ein echter Dekodierversuch — in Chrome/Android scheitert beides),
  wird die Datei nicht importiert; die Meldung nennt den Tipp, in Sprachmemos
  „Komprimiert“ zu wählen. Kann es
  dekodieren (Safari), kommt der Komprimier-Dialog unabhängig von der Größe,
  mit dem Hinweis, dass das Original sonst nur auf Apple-Geräten spielt.

Dateiendungen beim REC-Export (Originalformat bei zu langen RECs), beim
Wiederherstellen aus einer Sicherung und beim Speichern eines Takes leitet
`audioExtForMime()` aus dem MIME-Typ ab (mp4 → m4a, mpeg → mp3, wav → wav,
aac → aac, ogg → ogg, webm → webm) — eine WAV-Aufnahme bekam vorher
fälschlich `.webm`. Der normale REC-Export kodiert weiterhin jede Aufnahme,
auch eine behaltene WAV, als MP3.

## REC-Pakete

Wer einen Song in Teilen aufnimmt (Intro, Strophe, Refrain …), kann die RECs zu
einem **Paket** verknüpfen: eine benannte, geordnete Folge von RECs desselben
Songs, die immer hintereinander läuft und als eine Datei weitergegeben werden
kann.

- **Anlegen:** REC in der Liste lang drücken (500 ms; am Desktop Rechtsklick,
  sonst „Verknüpfen …“ im REC-Menü) startet den Auswahlmodus — weitere RECs
  antippen, dann „Verknüpfen“. Der Dialog setzt Namen, Haken und Reihenfolge
  (Ziehpunkt oder Pfeil hoch/runter am fokussierten Griff; derselbe Baustein
  `routineOrderList` wie beim Choirgym). Über „Bearbeiten“ im Paketmenü lassen
  sich später Teile hinzufügen, entfernen und umsortieren, „Paket auflösen“
  löst nur die Verknüpfung — die RECs bleiben.
- **Datenmodell:** meta-Typ `recChain` (`id`, `songId`, `songTitle`, `name`,
  `recIds` in Abspielreihenfolge, `createdAt`). Ein REC gehört zu höchstens
  einem Paket; `normalizeRecChains()` räumt beim Laden eines Songs auf
  (gelöschte RECs fallen heraus, unter zwei Teilen ist kein Paket mehr). Pakete
  folgen ihrem Song wie RECs und Loops (`songLinkRecords`,
  `reconnectPendingRecordings`).
- **Abspielen:** Kopfzeile des Pakets spielt von vorn, ein Teil antippen ab
  diesem Teil. Die Teile laufen über dieselbe Vorschau wie ein einzelner REC;
  weitergeschaltet wird in `onPlaybackEnded()` und `Audio.onPreviewBoundStop`
  (`recChainAdvance()`), den Teil bestimmt `audioPreview.tag.savedId`. Zwischen
  den Teilen liegt die kurze Ladezeit des nächsten Blobs, kein nahtloser Übergang.
  Die Dauerschleife eines einzelnen Teils und ein Choirgym-Programm haben Vorrang
  (starten stoppt das Paket).
- **Export/Import:** „Exportieren“ im Paketmenü schreibt eine `.json` im Format
  der Sicherung (`BACKUP_FORMAT`, mit `"package":"recChain"`): die RECs mit
  Audio, Zuschnitt und Anker plus `recChains` mit der Reihenfolge. Importiert
  wird über „Aufnahmen importieren“ (`.json` neben einzelnen Aufnahmen, siehe
  [Aufnahmen importieren](#aufnahmen-importieren)) oder „Sicherung
  einspielen“ — beides läuft durch `restoreBackup()`, ein fehlender Song wird beim
  Paketimport als Platzhalter angelegt, schon vorhandene RECs (Name + Song) nicht
  doppelt. Vollsicherungen enthalten die Pakete ebenfalls (`recChains`, RECs
  tragen dafür ihre `id`).

## Song-Export/-Import

Ein einzelner Song lässt sich samt allem, was an ihm hängt, als **eine Datei**
weitergeben — etwa an andere Chormitglieder oder aufs neue Handy.

- **Exportieren:** Einstellungen → „Speicher verwalten“ → Download-Symbol in der
  Zeile des Songs (`exportSong()`). Der Dialog fragt nur nach den großen Teilen:
  „Stimmen und Noten (Audio)“ und „Eigene Aufnahmen (RECs)“ (jeweils mit
  Größe). Immer dabei: Interpret, offizieller Liedtext, eigene Liedtexte,
  Notizen, Loops und die Übeprogramme des Songs (Loops/REC).
- **Format:** das der Sicherung (`BACKUP_FORMAT`, mit `"package":"song"`),
  gebaut von `buildSongPackageParts()` aus Blob-Teilstücken (nie ein String
  über alle Audiodaten). Spuren/Noten laufen über `songAudioEntryParts()`, RECs
  über `recordingExportMeta()` — dieselben Bausteine wie `buildBackupParts()`.
  Alles hängt am Titel, nicht an der Gerätekennung.
- **Importieren:** „+“-Menü der Songs-Seite → „Songs importieren“ →
  „Dateien auswählen“ und die `.json` wählen (`importSongPackage()`, nimmt
  nur `package: "song"`; siehe [Import](#import)). Läuft durch
  `restoreBackup(…, { pkg: 'song' })`: Es wird nichts überschrieben und nichts
  doppelt angelegt (Loops/RECs nach Name + Song, Notizen und eigene Liedtexte
  eine je Song). Hat der Song hier schon Stimmen oder Noten, bleiben sie
  unverändert; fehlen ihm Interpret oder Liedtext, werden sie ergänzt. Wurde der
  Song vorher gelöscht, hängen sich dort liegengebliebene Loops, Notizen und RECs
  wieder an ihn. Einstellungen, Setlisten und Übungsstände aus einer Datei
  werden dabei bewusst ignoriert. Die normale „Wiederherstellen“-Funktion liest
  eine Song-Datei ebenfalls, fragt dann aber wie bei einer Sicherung.

## Übe-Programme

An drei Stellen (aktuelle Setliste, übrige Setlisten, Loops und REC im
Player) öffnet ein Knopf (in der Loop-Leiste beschriftet „Üben", sonst
dasselbe Symbol ohne Text; bei Setlisten auch im Menü als „Übeprogramm")
einen Dialog zum Zusammenstellen eines
Übe-Programms (Choirgym; Vorlagen-Chips „Kennenlernen", „Festigen",
„Durchsingen" belegen die Schritte vor): eine Folge aus „N mal auf Tempo X als Stimme Y, dann …",
danach automatisch der nächste Song/Loop/REC. Je Setliste bzw. Song wird
genau ein zuletzt benutztes Programm gespeichert (`meta`-Typ `routine`) und
beim nächsten Öffnen des Dialogs wieder vorbelegt — gespeichert wird erst
beim Starten, nie schon beim Bearbeiten. Läuft ein Programm, hat es Vorrang
vor `repeatMode`/Shuffle und der normalen Playlist-Weiterschaltung; bei
REC-Programmen bleibt der leise mitlaufende Originaltrack für die Dauer des
Programms erzwungen aus. Verwaiste Verweise (gelöschte Setliste/Song/Loop)
werden beim Laden still herausgefiltert, nie als Fehler gemeldet.

## Lichtshow

Im Tools-Reiter unter Lichtshow gibt es acht kleine Bühnen-Einlagen für den
Auftritt: Vollbild-Lichtfarben, die jede Stimme als räumlichen Block behandeln.
Von links nach rechts werden Sopran, Alt, Tenor und Bass inszeniert; die Farben
sind dabei bewusst unabhängig von den sonst verwendeten Stimmfarben.
Die Handys reden während der Show nicht miteinander. Vorher wird jedes Gerät
über den Knopf am Anfang der Lichtshow-Ansicht einmal mit der Atomuhr der PTB
(Physikalisch-Technische Bundesanstalt,
Deutschlands nationales Metrologie-Institut, `wss://uhr.ptb.de/time`)
abgeglichen. Die daraus ermittelte Zeitkorrektur fließt
in alle Vorschauen und Shows ein. Danach ist das Bild wieder eine reine
Funktion der korrigierten Zeit (`lightshowFrame()`), auf jedem Gerät identisch.
Die PTB verteilt ihre Zeit extra für den Browser-Einsatz über
WebSocket statt NTP — normaler TLS-Verkehr auf Port 443, der durch
Firmen-/Schul-WLANs kommt, wo klassisches UDP-NTP (Port 123) oft blockiert
wäre. Anders als bei der externen Liedsuche (deren Hinweis nur beim
allerersten Mal erscheint) fragt der Bestätigungsdialog hier jedes Mal
neu, weil dabei eine echte Netzwerkanfrage ausgelöst wird.

## Designs

Unter Einstellungen → „Aussehen und Sprache“ wählt die Zeile „Design“ zwischen
„Konfetti“ (Standard, bunt, Baloo 2) und „Serious Cartoonist“ (ruhige Flächen,
Bricolage Grotesque, Songs und Player nach dem Entwurf „C · Serious
Cartoonist“). Gespeichert wird in den Einstellungen (IndexedDB) über zwei
Felder: `design` (`'konfetti'` | `'serious'`) und `seriousAccent` (id aus
`SERIOUS_ACCENTS`: indigo, green, blackberry, cobalt, ochre, carmine). Die
Konfetti-Akzentfarbe `accentColor` bleibt davon unberührt. Beide Felder laufen
über `sanitizeSettingsPatch()` und die Sicherung mit.

`applyDesign()` setzt `data-design` am `<html>`-Element, schaltet die
Akzent-Variablen (`--accent`, `--accent-foreground`, `--accent-ink`,
`--sc-accent-tint`/`-tint-2`/`-dark`) und `theme-color` um. Alle
Serious-Regeln stehen gesammelt am Ende des `<style>`-Blocks in `index.html`
und beginnen mit `:root[data-design="serious"]`; Konfetti ändert sich dadurch
nicht. Nur für Serious gedachtes Markup (Titel über der Suche, Beschriftung am
Import-Knopf, Mini-Player) ist in Konfetti per CSS
ausgeblendet. Die Setlisten-Zeile hängt `applyDesign()` bei Serious in den
farbigen Player-Kopf um; `--sc-voice` (Farbe der gewählten Stimme) setzt
`updateSeriousVoiceColor()`.

### Dunkles Design

Beide Designs haben eine dunkle Fassung. Sie folgt der Handy-Einstellung
(`prefers-color-scheme`), auch im laufenden Betrieb; der Schalter „Dunkles
Design“ (`darkWithPhone`) stellt auf „immer hell“. Steht das Handy zum ersten
Mal auf Dunkel, fragt die App einmal nach (`darkModeAsked`), aber nicht während
Einrichtung, Aufnahme, Import oder über einem anderen Dialog. Die Entscheidung
trifft `themeDecision()`.

`applyDesign()` setzt `data-theme` am `<html>`. Die dunklen Farben stehen
gesammelt am Ende des `<style>`-Blocks in `index.html`, für die Tool-Seiten am
Ende von `ueben.css` und für das Groove Lab am Ende seines Stil-Blocks. Neue
Regeln brauchen dort nichts, solange sie die Farbvariablen nutzen. Notenblätter,
Druck, Textanzeige für andere und Lichtshow bleiben, wie sie sind.

IndexedDB ist beim ersten Bild noch nicht gelesen. Damit trotzdem nichts
aufblitzt, richtet sich `theme-start.css` zuerst nach dem Handy, und
`boot-guard.js` setzt danach `data-theme`. Bei „immer hell“ legt
`syncThemeStart()` im Shell-Cache eine Fassung dieser Datei ab, die nie auf
Dunkel schaltet.

## Bedienung: Meldungen, Zurück, Leisten

- **Meldungen** (`banner()`): dunkle Karten am oberen Rand (im dunklen Design
  hell), mit Symbol, erstem Satz fett und Fehlercode als Marke. Fehler bleiben
  stehen, bis man sie schließt; kurze Bestätigungen verschwinden nach 3 s, mit
  Knopf („Rückgängig“) nach 8 s.
- **Fortschritt** (`showProgressCard()`): Fenster mit Tonspur (`progressWave()`),
  die stillsteht, wenn länger kein Fortschritt kommt. `finish()` zeigt das
  Ergebnis im selben Fenster. Die Import-Maske nutzt dieselbe Tonspur.
- **Zurück-Taste:** Ein offenes Fenster oder Menü schließt zuerst
  (`watchBackKey()`, `CloseWatcher`; ohne diese Schnittstelle fängt der
  `popstate`-Handler den Schritt ab). Was „zurück“ in einem Fenster heißt, sagt
  `openModal(…, { onBack })`.
- **Setliste:** Änderungen werden beim Verlassen gespeichert
  (`saveDraftOnLeave()`), die Meldung bietet „Rückgängig“ an.
- **Laufende Aufnahme:** Außerhalb der Aufnahme-Ansicht zeigt `#rec-bar` die
  Dauer und führt zurück (`updateRecBar()`).
- **Bedienleiste im Player:** Ein Pfeil klappt sie auf eine Zeile ein und auf.
  Auf niedrigen Bildschirmen ist sie von selbst eingeklappt, bei „Serious“ im
  Lyrics-Reiter immer (`updateFooterCompact()`).
- **Menü des Songs:** online suchen, umbenennen, exportieren, löschen
  (`openSongMenu()`). Frühere Titel merkt sich der Song (`aliases`), damit
  Dropbox, Setlisten und Sicherungen ihn weiter erkennen.
- **Mehrere Fenster:** Änderungen an Einstellungen und Bestand gehen über einen
  `BroadcastChannel` an andere offene Fenster; `refreshOpenSong()` gleicht den
  offenen Song ab, der Ton wechselt erst, wenn gerade nichts läuft.

## Wichtige Regel für Änderungen

Nach jeder Änderung an einer der in `SHELL_REQUIRED`/`SHELL_OPTIONAL` in `sw.js`
gelisteten Dateien (oder an `sw.js`) `node werkzeug/stempel.mjs` ausführen und
`sw.js` mit einchecken. Das Skript erhöht `SW_VERSION` und schreibt je Datei
eine Prüfsumme in `SHELL_HASHES`. Beim Update

- kommen unveränderte Dateien aus dem alten Cache, nur der Rest aus dem Netz;
- wird eine Datei mit falscher Prüfsumme nie gespeichert: Ist ein Update erst
  halb ausgeliefert, bleibt die bisherige App in Betrieb, und der nächste Start
  versucht es erneut.

Ohne den Stempel bekommt also niemand das Update. Liegt die App länger offen,
sucht sie bei der Rückkehr in den Vordergrund höchstens alle drei Stunden nach
einer neuen Fassung.

## Content-Security-Policy

Ein `<meta http-equiv="Content-Security-Policy">` in `index.html` setzt
`default-src 'none'` als Grundhärtung und erlaubt darüber hinaus nur explizit
Genanntes:

```
default-src 'none'; script-src 'self' blob: 'wasm-unsafe-eval'; worker-src 'self';
style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:;
media-src 'self' blob:; frame-src 'self' blob:; connect-src 'self' wss://uhr.ptb.de https://lrclib.net https://*.workers.dev;
manifest-src 'self'; object-src 'none'; base-uri 'none'; form-action 'none';
```

- `script-src`/`worker-src`: die eigene Herkunft, dazu `blob:` (für das
  AudioWorklet-Modul des Zeitdehners) und `'wasm-unsafe-eval'` (für dessen
  WASM-Instanziierung).
- `style-src`: `'unsafe-inline'` bleibt nötig wegen der `style="…"`-Attribute
  im Markup.
- `img-src`/`font-src`: `data:` für Icons bzw. die eingebettete
  woff2-Schrift.
- `media-src`/`frame-src`: `blob:` für `<audio>`-Wiedergabe aus Blob-URLs
  bzw. die PDF-Vorschau im iframe; `frame-src 'self'` zusätzlich für die
  Tool-Seiten (`uebe-lab.html`, `einsingen.html`, `piano.html`, `licks.html`, `metronom.html`, Tools-Reiter). Die
  haben jeweils eine eigene, engere CSP im `<head>`; ein iframe erbt die von
  `index.html` nicht.
- `connect-src` erlaubt neben der eigenen Herkunft ausschließlich
  `wss://uhr.ptb.de` (Internetzeit per WebSocket, siehe
  [Lichtshow](#lichtshow)) und `https://lrclib.net` (Liedtext-Abruf, siehe
  [Externe Liedsuche](#externe-liedsuche)); jede andere Netzwerkanfrage aus
  dem Code wäre damit von vornherein blockiert. Dazu kommt
  `https://*.workers.dev` für den [Dropbox-Abgleich](#dropbox-abgleich): die
  Server-Adresse trägt man in der App selbst ein, deshalb kann hier keine
  feste Adresse stehen; die App nimmt auch nur solche Adressen an.
- `manifest-src 'self'`, `object-src 'none'`, `base-uri 'none'` und
  `form-action 'none'` schließen die übrigen Kanäle.

`frame-ancestors` ist absichtlich nicht Teil davon — über ein Meta-Tag
ohnehin nicht durchsetzbar, GitHub Pages kann keine Header setzen. Ob
Zeitdehner-Worklets zusätzlich `worker-src blob:` brauchen, ist auf echtem
Safari/WebKit noch nicht geprüft (in dieser Umgebung stand kein WebKit zur
Verfügung) — offen, bis das nachgeholt ist.

## Bewusst offene Punkte

- **Keine vollständige Modularisierung.** `app.js` ist weiterhin eine
  einzelne Datei ohne Bundler oder `package.json` — nur aus `index.html`
  ausgelagert, damit die CSP oben überhaupt möglich wurde.

## Third-Party

Siehe [`THIRD-PARTY.md`](./THIRD-PARTY.md) für Herkunft, Version, Hashes und
Lizenz der vendorierten Komponenten `lame.min.js` (lamejs/LAME, LGPL-3.0; der
unminifizierte Quelltext liegt unter `third-party/lamejs-1.2.1/`) und
`signalsmith-stretch.js` (MIT).


### Optionale Lautstärkenormalisierung

Die standardmäßig ausgeschaltete Einstellung analysiert importierte Übungsspuren lokal und speichert nur einen kleinen Verstärkungswert; Originaldateien, Exporte, RECs, Hintergrundspur und die tatsächliche Wiedergabequalität bleiben unverändert. Die Analyse selbst decodiert dafür nie mit der vollen Quell-Samplerate, sondern höchstens mit 32 kHz (`Math.min(Quell-Samplerate, 32000)`) — eine Quelle, die bereits darunter liegt, wird nicht künstlich hochgerechnet. Diese 32-kHz-Fassung existiert nur temporär im Speicher für die Dauer der Analyse und wird danach verworfen; die Kanalzahl bleibt dabei unverändert (Stereo bleibt Stereo). Gemessen wird weiterhin sample-gewichtete RMS-Energie aller Kanäle in 400-ms-Fenstern mit zweistufigem −70-dBFS/−10-dB-Gate. Der Verstärkungswert ist auf +12 dB und auf −1 dBFS absoluten Sample-Peak begrenzt. Das ist RMS-Normalisierung, kein EBU R128/LUFS. Die Sample-Peak-Grenze garantiert weder True-Peak-Schutz noch Schutz vor Spitzen nach HD-Verarbeitung oder Mischung — und misst diesen Peak jetzt auf dem für die Analyse resampleten Signal, das dem Sample-Peak des Originals nahekommt, aber nicht zwingend exakt entspricht.

Vor dem Decodieren gelten konservative Grenzen: höchstens 600 Sekunden, 60 MiB komprimierte Daten und ein PCM-*Budget* von 128 MiB (`Dauer × tatsächliche Analyse-Samplerate (≤ 32 kHz) × Kanäle × 4`) — seit der 32-kHz-Deckelung kosten 5-minütige Stereo-Aufnahmen bei 44,1 kHz und bei 48 kHz beide nur noch ≈ 73 MiB, weil beide für die Analyse auf dieselbe 32-kHz-Rate begrenzt werden; kein garantierter Gesamtspeicher-Ceiling für jedes Gerät, und das Limit wird bei einem Fehlschlag nie automatisch weiter angehoben. Unbekannte oder ungültige, nicht zur Quellenrevision gehörende Metadaten werden nicht als Null behandelt, sondern übersprungen. Zehn Minuten sind daher nur eine Obergrenze; kürzere Mehrkanal-/Hochratenaufnahmen können bereits das Budget überschreiten. Diese Grenzen reduzieren den Speicherbedarf, garantieren aber keine Browser-Spitzenspeichersicherheit. Die Offline-Decodierung ist nicht abbrechbar; ein einzelner serialisierter Worker wartet auf ihr Ende und verwirft veraltete Ergebnisse. Kooperative Unterbrechbarkeit (Wiedergabe/Aufnahme/Import/versteckte App) bleibt erhalten — geprüft wird nur seltener, alle 12 statt alle 3 ms Rechenzeit, was Yield-/Timer-Overhead deutlich senkt, ohne die UI-Reaktionsfähigkeit spürbar zu beeinträchtigen. Analyse läuft nur bei sichtbarer, inaktiver App und nicht über den Service Worker bei geschlossener App.

Frisch importierte Spuren kommen ohne Dauer/Samplerate/Kanalzahl an (`durationSec: null`) — der Worker ermittelt das selbst, bevor er über Eignung entscheidet: begrenztes Kopf-Byte-Lesen (dieselbe Routine wie beim ersten Abspielen) plus ein kurzlebiges, timeout-gesichertes `<audio>`-Metadaten-Element (niemals das Wiedergabeelement, niemals ein AudioContext, niemals Wiedergabe). Gelingt das nicht, wird mit dem passenden Grund übersprungen — sobald echte Metadaten später auf anderem Weg eintreffen (z. B. beim tatsächlichen Abspielen), wird dieser Überspringen-Eintrag automatisch verworfen und die Spur erneut eingeplant, ohne dass Nutzer:innen etwas tun müssen. Analyseergebnisse werden atomar geschrieben: unmittelbar vor dem Schreiben wird die Spur anhand ihres Dateischlüssels neu gesucht (Songschlüssel ändern sich beim Umbenennen) und nur übernommen, wenn Song/Spur noch existieren und Dateischlüssel, Quellenrevision und Algorithmusversion noch zum Auftrag passen — ein zwischenzeitlich gelöschter oder ersetzter Song bekommt dadurch nie ein verspätetes Ergebnis angehängt. Durch Wiedergabe, Aufnahme, Import, das Verstecken der App oder eine Kompatibilitätsumschaltung unterbrochene Analysen gelten als vorübergehend pausiert, nicht als gescheitert — sie laufen bei der nächsten Gelegenheit automatisch weiter, ohne manuellen Neustart.

**Kopfdaten je Container** (`inspectNormalizationMetadata()`): Samplerate und Kanalzahl liest jeder erkannte Container aus seinen eigenen Feldern — WAV (`fmt `-Chunk, auch hinter großen Chunks), MP4/M4A (`inspectMp4Metadata()`: Top-Level-Boxen über `blob.slice()` abgelaufen, `moov` vorne oder hinten, höchstens 8 MB davon gelesen; erste Tonspur `hdlr = soun` → `stsd`; bei `mp4a` aus `esds`/AudioSpecificConfig inklusive HE-AAC/SBR und PS, bei `alac` aus dessen Konfigurationsbox), FLAC (STREAMINFO), Ogg (Vorbis/Opus) und rohes ADTS-AAC (implizit signalisiertes HE-AAC zeigt dort nur die Grundrate). Nur ohne erkannten Container wird nach einem MP3-Frame gesucht — früher fand diese Suche in m4a-Dateien Zufallstreffer in den Audiodaten (AAC 44,1 kHz Mono wurde als 32 kHz gespeichert). Defekte oder abgeschnittene Dateien ergeben `null`, nie einen Wurf. Zusätzlich liefert die Funktion `codec` (z. B. `mp4a`, `alac`) für den Import von Aufnahmen; in den Track wandern über `normalizationTrackMetadata()` nur `sampleRate`/`channelCount` (`rememberDuration()` übernimmt sonst jeden Schlüssel). Früher falsch gespeicherte Werte überschreibt das nächste Laden der Spur.

Die Eignungsprüfung (welche Grenzen gelten) trägt eine eigene `eligibilityPolicyVersion`, unabhängig von der unveränderten Analyse-Algorithmusversion. Steigt sie — etwa weil das PCM-Budget angehoben wurde —, bekommt jede zuvor wegen PCM übersprungene Spur beim nächsten Aktivieren/Abgleich genau eine automatische Neubewertung: passt sie jetzt unter das neue Limit, wird sie eingeplant; ist sie weiterhin zu groß, bleibt sie mit dem aktuellen Limit als Grund übersprungen. Alle anderen Übersprungen-/Fehlgeschlagen-Gründe und bereits erfolgreiche Analysen bleiben davon unberührt — es gibt keine pauschale Neuanalyse.

Unter dem Normalisierungs-Schalter listet „Analyseergebnisse je Datei" jede betroffene Spur mit Dateiname, Song/Stimme (falls bekannt), Status und einer konkreten, ehrlichen Zeile. Für übersprungene/fehlgeschlagene Spuren ist das ein Grund (Dauer-/Größen-/PCM-Grenze, fehlende/ungültige Metadaten, Timeout, fehlende Decoder-Unterstützung, Decoder-Fehler, Speicherfehler oder ein offen benannter „unbekannter Grund") — nie eine geratene Pauschalaussage wie „nicht unterstützt" oder „beschädigt". Für erfolgreich analysierte Spuren ist es stattdessen eine kompakte Performancezeile, z. B. „Decode 1,3 s · Analyse 0,6 s · PCM 36,6 MiB": Decode- und Analysezeit werden mit `performance.now()` eng um den jeweiligen Arbeitsschritt gemessen, und der PCM-Wert ist ausdrücklich der geschätzte Speicher des dekodierten Analyse-Audiopuffers (`Samples × Kanäle × 4 Byte`, siehe Tooltip) — nicht der gesamte Browser-/Tab-Speicher, den kein Browser portabel und zuverlässig misst. Technische Fehlernamen (z. B. eine `DOMException`) stehen nur in einem ausklappbaren Detailbereich, nie in der Hauptzeile. Gespeichert werden ausschließlich kleine strukturierte Diagnosedaten (Grundcode/Messwerte bzw. Decode-/Analysezeit und geschätzte PCM-Größe, Policy-Version, Quellenrevision); der Text wird bei jedem Rendern frisch in der aktuellen UI-Sprache erzeugt, sodass die Liste nach einem Neustart korrekt rekonstruiert wird und bei Sprachwechsel sofort mitzieht. Ältere, bereits analysierte Spuren ohne diese Zeitfelder erzeugen bewusst keine Performancezeile statt erfundener Nullwerte. Fehlgeschlagene Dateien haben einen eigenen „Erneut versuchen"-Knopf. Filter-Chips über der Liste („Alle" / „Erfolgreich analysiert" / „Übersprungen/Fehlgeschlagen", jeweils mit Anzahl) blenden auf Wunsch nur eine Kategorie ein. Die Liste bleibt sichtbar, auch nachdem die Normalisierung wieder deaktiviert wurde — sie zeigt weiterhin, was zuvor gefunden wurde. Ein „Alle Informationen löschen"-Knopf (mit Sicherheitsabfrage) setzt zum Ausprobieren alle gespeicherten Ergebnisse aller Songs zurück (Originaldateien bleiben unberührt); ist die Normalisierung noch aktiviert, beginnt danach automatisch eine neue Analyse.

**Schutz gegen wiederholte Abstürze:** Vor jeder vollständigen Dekodierung schreibt der Worker einen In-Flight-Marker (Dateischlüssel, Quellenrevision, Algorithmusversion) in IndexedDB und wartet auf den abgeschlossenen Schreibvorgang, bevor die Dekodierung beginnt; schlägt das Schreiben fehl, startet sie gar nicht erst. Der Marker wird nur nach sauberem Abschluss oder kontrollierter Unterbrechung entfernt. Findet die App beim Start einen verwaisten Marker (und kein anderer Tab hat die Analyse laut Cross-Tab-Koordination via `BroadcastChannel` noch aktiv), wird das als möglicher Absturz gewertet: die betroffene Spur bekommt einen `crashGuard`-Fehlereintrag, und ein persistenter globaler Pause-Zustand blockiert jede automatische Analyse — über beliebig viele weitere Neustarts hinweg —, bis die Nutzer:in über „Fortsetzen" explizit zustimmt. Der Banner benennt die zuletzt betroffene Datei, unterstellt aber bewusst keine bestätigte Ursache (ein gewöhnliches manuelles Schließen der App hinterlässt denselben Marker). „Fortsetzen" hebt nur die globale Pause auf und lässt andere Dateien weiterlaufen; die konkret betroffene Datei bleibt dauerhaft ausgenommen und wird nur über ihren eigenen „Diese Datei erneut versuchen"-Knopf erneut eingeplant — weder der automatische Abgleich noch eine künftige Anhebung des PCM-Limits fasst sie ungefragt an.
