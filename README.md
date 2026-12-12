# Kopfschmerz-Tagebuch

Offline-fähige Web-App (PWA) zum Dokumentieren von Kopfschmerz- und Migränetagen.
Alle Daten bleiben lokal im Browser (localStorage); Backup per JSON, Export als CSV,
Monatsbericht zum Ausdrucken für Arzt/Ärztin.

## Starten

```bash
cd app && python3 -m http.server 8000
```

Dann `http://localhost:8000` öffnen. Auf dem Handy über „Zum Startbildschirm hinzufügen“ installierbar.

## Anpassen

- `app/options.js` – alle Auswahlmöglichkeiten des Tageseintrags und die Farben der Tages-Punkte
- `app/app.js` – Logik (Kalender, Eintrag, Statistik, Export)
- `app/styles.css` – Gestaltung

Kein Medizinprodukt, ersetzt keine ärztliche Beratung.
