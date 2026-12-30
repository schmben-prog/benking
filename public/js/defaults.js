const WORKDAYS = [0, 1, 2, 3, 4];
const ALL = [0, 1, 2, 3, 4, 5, 6];

const stations = [
  { id: 'nacht', name: 'Nacht', question: 'Wie war deine Nacht?', days: ALL },
  { id: 'morgen', name: 'Morgen', question: 'Wie bist du in den Tag gekommen?', days: ALL },
  { id: 'kita', name: 'Kita-Weg', question: 'Wie lief der Weg zur Kita?', days: WORKDAYS },
  { id: 'arbeit', name: 'Arbeit', question: 'Wie war dein Arbeitstag?', days: WORKDAYS },
  { id: 'bewegung', name: 'Bewegung', question: 'Was hat dich bewegt?', days: ALL },
  { id: 'genuss', name: 'Essen & Trinken', question: 'Was gab es heute?', days: ALL },
  { id: 'ausklang', name: 'Ausklang', question: 'Was klingt heute nach?', days: ALL },
];

const imp = (station, id, name, question, type = 'bool', extra = {}) =>
  ({ id, kind: 'impuls', name, question, type, station, ...extra });
const echo = (id, name, good = false) =>
  ({ id, kind: 'echo', name, question: name, type: 'level', station: 'ausklang', good });
const anker = (id, name, echoes) => ({ id, kind: 'anker', name, echoes });

const items = [
  imp('nacht', 'schlafdauer', 'Schlafdauer', 'Wie lange hast du geschlafen?', 'number', { unit: 'h', step: 0.5, start: 7 }),
  imp('nacht', 'schlafqualitaet', 'Schlafqualität', 'Wie gut hast du geschlafen?', 'scale', { low: 'schlecht', high: 'wunderbar' }),
  imp('nacht', 'nachtswach', 'Nachts wach', 'Lagst du nachts länger wach?'),

  imp('morgen', 'morgenroutine', 'Morgenroutine', 'Zeit für deine Morgenroutine gehabt?'),
  imp('morgen', 'fruehstueck', 'Frühstück', 'Gefrühstückt?'),

  imp('kita', 'kitagebracht', 'Kinder zur Kita gebracht', 'Hast du die Kinder zur Kita gebracht?'),
  imp('kita', 'kitastress', 'Kita-Stress', 'Wie stressig war es?', 'scale', { showIf: 'kitagebracht', low: 'entspannt', high: 'Chaos' }),

  imp('arbeit', 'arbeitsort', 'Arbeitsort', 'Wo warst du heute?', 'choice', { options: ['Home Office', 'Büro', 'Frei'] }),
  imp('arbeit', 'arbeitsstress', 'Arbeitsstress', 'Wie stressig war der Tag?', 'scale', { low: 'entspannt', high: 'sehr stressig' }),
  imp('arbeit', 'bildschirm', 'Viel Bildschirmzeit', 'Lange am Bildschirm gesessen?'),

  imp('bewegung', 'sport', 'Sport', 'Sport gemacht?'),
  imp('bewegung', 'kopfball', 'Kopfball', 'Kopfbälle dabei?', 'bool', { showIf: 'sport' }),
  imp('bewegung', 'yoga', 'Yoga', 'Yoga gemacht?'),
  imp('bewegung', 'frischeluft', 'Frische Luft', 'Draußen an der frischen Luft gewesen?'),

  imp('genuss', 'wasser', 'Genug Wasser', 'Genug Wasser getrunken?'),
  imp('genuss', 'koffein', 'Koffein', 'Wie viele Tassen Kaffee oder Ähnliches?', 'number', { unit: 'Tassen', step: 1, start: 1 }),
  imp('genuss', 'zucker', 'Viel Zucker', 'Viel Süßes gegessen?'),
  imp('genuss', 'spaetgegessen', 'Spät gegessen', 'Spät am Abend noch gegessen?'),
  imp('genuss', 'alkohol', 'Alkohol', 'Alkohol getrunken?'),
  imp('genuss', 'alkoholmenge', 'Alkoholmenge', 'Wie viele Gläser?', 'number', { unit: 'Gläser', step: 1, start: 1, showIf: 'alkohol' }),

  echo('kopfschmerzen', 'Kopfschmerzen'),
  echo('nacken', 'Nackenschmerzen'),
  echo('muedigkeit', 'Müdigkeit'),
  echo('konzentration', 'Schlechte Konzentration'),
  echo('laune', 'Gute Laune', true),
  echo('energie', 'Viel Energie', true),

  anker('a-wasser', 'Wasser trinken', ['kopfschmerzen', 'muedigkeit', 'konzentration']),
  anker('a-spaziergang', 'Spaziergang', ['kopfschmerzen', 'muedigkeit', 'konzentration']),
  anker('a-dehnen', 'Dehnen', ['nacken', 'kopfschmerzen']),
  anker('a-schlafen', 'Hinlegen', ['kopfschmerzen', 'muedigkeit']),
  anker('a-tablette', 'Tablette', ['kopfschmerzen', 'nacken']),
];

export const createDefaults = () => structuredClone({
  version: 1, stations, items, days: {}, settings: { reminders: ['20:30'], lastExport: null },
});
