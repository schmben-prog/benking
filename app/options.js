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
 * VORLÄUFIG: neutrale Graustufen – Farben und Logik werden noch festgelegt.
 */
const DOT_STYLE = {
  undocumented: { fill: 'transparent', ring: '#c7ccd6', label: 'nicht eingetragen' },
  free:         { fill: '#e3e6ec', ring: '#e3e6ec', label: 'kopfschmerzfrei' },
  intensity: {
    1: { fill: '#b8bfcc', label: 'leicht' },
    2: { fill: '#8a93a6', label: 'mittel' },
    3: { fill: '#5b6479', label: 'stark' },
    4: { fill: '#2e3547', label: 'sehr stark' },
  },
  medicationMarker: '#2e3547',
};

function optLabel(group, id) {
  const o = OPTIONS[group].find((x) => x.id === id);
  return o ? o.label : String(id);
}
