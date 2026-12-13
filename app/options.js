/*
 * Alle Auswahlmöglichkeiten des Tageseintrags an einer Stelle.
 * Neue Optionen einfach hier ergänzen – Kalender, Statistik und Export
 * übernehmen sie automatisch.
 */
const OPTIONS = {
  headacheType: [
    { id: 'migraene', label: 'Migräne' },
    { id: 'migraene_aura', label: 'Migräne mit Aura' },
    { id: 'spannung', label: 'Spannungskopfschmerz' },
    { id: 'cluster', label: 'Clusterkopfschmerz' },
    { id: 'andere', label: 'Andere' },
    { id: 'unklar', label: 'Unklar' },
  ],
  intensity: [
    { id: 1, label: 'leicht' },
    { id: 2, label: 'mittel' },
    { id: 3, label: 'stark' },
    { id: 4, label: 'sehr stark' },
  ],
  location: [
    { id: 'links', label: 'links' },
    { id: 'rechts', label: 'rechts' },
    { id: 'beidseitig', label: 'beidseitig' },
    { id: 'stirn', label: 'Stirn' },
    { id: 'schlaefe', label: 'Schläfe' },
    { id: 'auge', label: 'hinter dem Auge' },
    { id: 'hinterkopf', label: 'Hinterkopf' },
    { id: 'nacken', label: 'Nacken' },
  ],
  quality: [
    { id: 'pulsierend', label: 'pulsierend / pochend' },
    { id: 'drueckend', label: 'drückend / dumpf' },
    { id: 'stechend', label: 'stechend' },
    { id: 'brennend', label: 'brennend' },
  ],
  symptoms: [
    { id: 'uebelkeit', label: 'Übelkeit' },
    { id: 'erbrechen', label: 'Erbrechen' },
    { id: 'licht', label: 'Lichtempfindlichkeit' },
    { id: 'laerm', label: 'Lärmempfindlichkeit' },
    { id: 'geruch', label: 'Geruchsempfindlichkeit' },
    { id: 'bewegung', label: 'schlimmer bei Bewegung' },
    { id: 'aura_seh', label: 'Aura: Sehstörung' },
    { id: 'aura_gefuehl', label: 'Aura: Kribbeln/Taubheit' },
    { id: 'aura_sprache', label: 'Aura: Sprachstörung' },
    { id: 'schwindel', label: 'Schwindel' },
    { id: 'auge_traenen', label: 'Augentränen / Nasenlaufen' },
    { id: 'konzentration', label: 'Konzentrationsprobleme' },
    { id: 'muedigkeit', label: 'Müdigkeit' },
  ],
  impairment: [
    { id: 0, label: 'keine' },
    { id: 1, label: 'leicht' },
    { id: 2, label: 'deutlich' },
    { id: 3, label: 'bettlägerig' },
  ],
  triggers: [
    { id: 'stress', label: 'Stress' },
    { id: 'entspannung', label: 'Entspannung nach Stress' },
    { id: 'schlaf_wenig', label: 'zu wenig Schlaf' },
    { id: 'schlaf_viel', label: 'zu viel Schlaf' },
    { id: 'rhythmus', label: 'veränderter Tagesrhythmus' },
    { id: 'wetter', label: 'Wetterwechsel' },
    { id: 'alkohol', label: 'Alkohol' },
    { id: 'koffein', label: 'Koffein (zu viel/Entzug)' },
    { id: 'mahlzeit', label: 'Mahlzeit ausgelassen' },
    { id: 'trinken', label: 'zu wenig getrunken' },
    { id: 'lebensmittel', label: 'bestimmte Lebensmittel' },
    { id: 'bildschirm', label: 'Bildschirmarbeit' },
    { id: 'reize', label: 'Licht / Lärm / Gerüche' },
    { id: 'sport', label: 'körperliche Anstrengung' },
    { id: 'zyklus', label: 'Zyklus / Hormone' },
    { id: 'reise', label: 'Reise' },
  ],
  effect: [
    { id: 'gut', label: 'gut' },
    { id: 'teilweise', label: 'teilweise' },
    { id: 'keine', label: 'keine' },
  ],
  mood: [
    { id: 1, label: '😞' },
    { id: 2, label: '🙁' },
    { id: 3, label: '😐' },
    { id: 4, label: '🙂' },
    { id: 5, label: '😄' },
  ],
  wellbeing: [
    { id: 'menstruation', label: 'Menstruation' },
    { id: 'prophylaxe', label: 'Prophylaxe eingenommen' },
    { id: 'entspannung_uebung', label: 'Entspannungsübung' },
    { id: 'ausdauersport', label: 'Ausdauersport' },
    { id: 'arbeit_ausfall', label: 'Arbeit/Schule ausgefallen' },
    { id: 'arzt', label: 'Arzt-/Notaufnahmebesuch' },
  ],
  medCategory: [
    { id: 'triptan', label: 'Triptan', limit: 10 },
    { id: 'kombi', label: 'Kombinationspräparat', limit: 10 },
    { id: 'opioid', label: 'Opioid', limit: 10 },
    { id: 'ergotamin', label: 'Ergotamin', limit: 10 },
    { id: 'gepant', label: 'Gepant', limit: null },
    { id: 'analgetikum', label: 'Einfaches Schmerzmittel', limit: 15 },
    { id: 'antiemetikum', label: 'Mittel gegen Übelkeit', limit: null },
    { id: 'andere', label: 'Andere', limit: null },
  ],
};

/*
 * Darstellung der Tages-Punkte im Kalender.
 *
 *  - Füllung:  grün = kopfschmerzfrei, hell = Kopfschmerztag
 *  - Im Punkt: kleine Farbpunkte – je ein Punkt pro angehakter Antwort,
 *              die in POINTS eine Farbe hat (Reihenfolge = Reihenfolge hier)
 *  - Ring:     farbige Ring-Segmente für Zusatzinfos (RING)
 *
 * Farben ändern / Punkte hinzufügen: einfach die Einträge unten anpassen.
 * Gruppen-Namen entsprechen den Schlüsseln in OPTIONS.
 */
const DOT_STYLE = {
  undocumented: { fill: 'transparent', ring: '#c7ccd6', label: 'nicht eingetragen' },
  free:         { fill: '#5cb85c', label: 'kopfschmerzfrei' },
  headache:     { fill: '#eef0ff', label: 'Kopfschmerztag' },
  maxPoints: 16,
  squareGroups: ['triggers'],   // diese Gruppen als Quadrate statt Punkte

  // Kleine Punkte im Tages-Punkt
  POINTS: {
    intensity: {             // Stärke: Blau → Lila
      1: '#8ec5ff',
      2: '#3b7ddd',
      3: '#7a4fd6',
      4: '#4a1d8c',
    },
    headacheType: {
      migraene: '#e64980',
      migraene_aura: '#e64980',
      spannung: '#20c997',
      cluster: '#f76707',
      andere: '#868e96',
      unklar: '#adb5bd',
    },
    impairment: {
      2: '#fab005',          // deutlich
      3: '#e8590c',          // bettlägerig
    },
    symptoms: {
      uebelkeit: '#94d82d',
      erbrechen: '#5c940d',
      licht: '#ffe066',          // gelb wie Licht
      laerm: '#ff922b',          // orange
      geruch: '#c0eb75',         // hellgrün
      bewegung: '#ff6b6b',       // koralle
      konzentration: '#99e9f2',  // hellcyan
      muedigkeit: '#a68a64',     // taupe
    },
    wellbeing: {
      prophylaxe: '#15aabf',
      entspannung_uebung: '#63e6be',
      ausdauersport: '#0ca678',
      arbeit_ausfall: '#495057',
      arzt: '#c92a2a',
    },
    triggers: {                  // werden als kleine Quadrate gezeigt
      stress: '#a61e4d',         // weinrot
      entspannung: '#faa2c1',    // rosé
      schlaf_wenig: '#1c2a6b',   // nachtblau
      schlaf_viel: '#6f7fd6',    // taubenblau
      rhythmus: '#9aa5ce',       // graublau
      wetter: '#3bc9db',         // himmelcyan
      alkohol: '#862e9c',        // weinviolett
      koffein: '#6f4518',        // kaffeebraun
      mahlzeit: '#e67700',       // dunkelorange
      trinken: '#4dabf7',        // wasserblau
      lebensmittel: '#82c91e',   // grasgrün
      sport: '#2b8a3e',          // dunkelgrün
    },
  },

  // Ring-Segmente um den Tages-Punkt
  RING: [
    { id: 'meds', label: 'Akutmedikament', color: '#f03e3e',
      test: (e) => (e.meds || []).length > 0 },
    { id: 'aura', label: 'Aura', color: '#ffd43b',
      test: (e) => e.type === 'migraene_aura' || (e.symptoms || []).some((s) => s.startsWith('aura')) },
    { id: 'menstruation', label: 'Menstruation', color: '#f783ac',
      test: (e) => (e.wellbeing || []).includes('menstruation') },
  ],
};

function optLabel(group, id) {
  const o = OPTIONS[group].find((x) => x.id === id);
  return o ? o.label : String(id);
}
