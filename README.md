# Nachklang

Web-App fürs iPhone: Du gehst abends entspannt durch die Stationen deines Tages und siehst mit der Zeit, was zusammenhängt.

- **Impulse**: was du tust oder erlebst (Sport, Alkohol, Kita-Stress …)
- **Echos**: was Körper und Kopf zurückgeben (Kopfschmerzen, gute Laune …)
- **Anker**: was bei einem Echo hilft (Spaziergang, Dehnen …)

Alle Einträge liegen im lokalen Speicher des Browsers. Es gibt keinen Server und kein Konto.

## Entwicklung

Kein Build, keine Abhängigkeiten. Die App liegt in `public/`.

    npm start   # http://localhost:8080
    npm test

## Auswertung

`public/js/analysis.js` vergleicht jeden Impuls mit jedem Echo am selben Tag sowie ein und zwei Tage danach
(Mann-Whitney-U-Test, mindestens 14 gemeinsame Tage und 5 je Gruppe). Skalen und Zahlen werden am eigenen Median geteilt.
Unbeantwortete Fragen zählen nicht als „Nein“. „Deutlich“ heißt: auch nach Korrektur für die vielen
Vergleiche (Benjamini-Hochberg) unter 5 %. „Erste Hinweise“ sind nur unkorrigiert auffällig.

## Offen

- Hosting
- Push-Erinnerung, die ausbleibt, wenn der Tag schon eingetragen ist (bis dahin: täglicher Termin im iPhone-Kalender)
