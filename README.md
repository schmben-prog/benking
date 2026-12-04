# benking

Persönliche Finance-App als mobil-optimierte Web-App / PWA — eine einzige Codebase,
identische Screens auf iOS und Android. **100 % lokal**: IndexedDB auf dem Gerät,
kein Server, kein Login, keine Cloud. Alle Charts und der XLSX-Parser laufen offline
(keine externen Bibliotheken, keine CDNs).

## Starten

Beliebigen statischen Server im Projektverzeichnis starten, z. B.:

```bash
python3 -m http.server 8000
# dann http://localhost:8000 öffnen und als App zum Homescreen hinzufügen
```

## Funktionen

- **Import**: CSV (Semikolon/Komma-Dezimal, Soll/Haben-Spalten, automatische
  Spaltenerkennung) und .xlsx (eingebauter Offline-Parser, inkl. Excel-Serien⭐daten)
  per Datei-Picker oder OS-Share-Sheet (Manifest `share_target`).
- **Kassenbons**: Digitale Bons (PDF) aus der dm- oder REWE-App per Share-Sheet an
  benking senden — rein lokaler PDF-Textextraktor (`js/pdf.js`), Erkennung von
  Datum, Gesamtbetrag und Händler (`js/receipt.js`).
- **Speicherung**: IndexedDB, nur lokal.
- **Kategorisierung**: Mustererkennung im Verwendungszweck (7 Kategorien) +
  nachlernende Regeln (manuelle Umkategorisierung wird gespeichert).
- **Bewertung**: ungewöhnlich hohe Beträge, mögliche Doppelbuchungen, Abweichungen
  vom Kategoriedurchschnitt; Sparpotenzial (wiederkehrende Abos mit Jahreskosten).
- **Trends**: Einnahmen vs. Ausgaben (Monat/Quartal/Jahr), Ausgaben pro Kategorie,
  Saldo, Sparquote, Ø pro Monat.
- **Sicherheit**: App-Sperre per PIN (SHA-256 + Salt) und optional biometrisch (WebAuthn).
- **Backup**: Export aller Daten als CSV oder JSON.
- **Dummy-Daten**: 12 Monate realistischer Testdaten auf Knopfdruck.

## Screens (Bottom-Tab-Bar)

Übersicht · Transaktionen · Kategorien · Trends · Einstellungen

## Design

Name kleingeschrieben als fetter Wortmark, Akzentfarbe `#4D9FFF`, monochrom
(`#FFFFFF`/`#F5F7FA`/`#E5EAF0`, Text `#0F172A`/`#64748B`), Karten mit 16 px Radius.
Beträge: Einnahmen `+` in `#4D9FFF`, Ausgaben `−` in `#1E40AF`, Deckkraft skaliert
mit der Betragshöhe. UI-Sprache Deutsch.

## Tests

```bash
node test/core.test.js      # CSV/XLSX-Parsing, Kategorisierung, Anomalien, Dummy-Daten
node test/receipt.test.js   # PDF-Kassenbon-Extraktion (dm/REWE-Beispiele)
```

## Struktur

```
index.html          App-Shell, 5 Views, Lock-Screen, Modal
css/style.css       komplettes Design-System
js/core.js          reine Kernlogik (CSV, Kategorisierung, Analyse, Dummy-Daten)
js/xlsx.js          minimaler Offline-XLSX-Reader (DecompressionStream)
js/pdf.js           minimaler Offline-PDF-Textextraktor (FlateDecode, WinAnsi/ToUnicode)
js/receipt.js       Kassenbon-Parsing (dm, REWE, …)
js/db.js            IndexedDB-Wrapper
js/charts.js        SVG-Charts ohne Abhängigkeiten
js/lock.js          PIN + WebAuthn
js/app.js           UI-Wiring
manifest.webmanifest  PWA + Share-Sheet-Ziel
sw.js               Service Worker (Offline-Cache + Share-Target)
```
