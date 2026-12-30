import { createDefaults } from './defaults.js';
import { weekday } from './dates.js';

const KEY = 'nachklang';
export const KINDS = ['impuls', 'echo', 'anker'];
export const TYPES = ['bool', 'level', 'scale', 'number', 'choice'];

/** Prüft und bereinigt geladene Daten. Wirft bei unbrauchbaren Dateien. */
export function normalize(raw) {
  const isObj = (x) => x && typeof x === 'object' && !Array.isArray(x);
  if (!isObj(raw) || raw.version !== 1 || !Array.isArray(raw.stations) || !Array.isArray(raw.items) || !isObj(raw.days)) {
    throw new Error('Das ist keine Nachklang-Sicherung.');
  }
  const named = (x) => isObj(x) && typeof x.id === 'string' && typeof x.name === 'string';
  const stations = raw.stations.filter(named).map((s) => ({
    ...s,
    question: String(s.question || s.name),
    days: Array.isArray(s.days) ? s.days.filter((d) => Number.isInteger(d) && d >= 0 && d < 7) : [0, 1, 2, 3, 4, 5, 6],
  }));
  const ids = new Set(stations.map((s) => s.id));
  const items = raw.items.filter((i) => named(i) && KINDS.includes(i.kind)
    && (i.kind === 'anker' ? Array.isArray(i.echoes) : TYPES.includes(i.type) && ids.has(i.station))
    && (i.type !== 'choice' || Array.isArray(i.options)));
  if (!stations.length) throw new Error('Die Sicherung enthält keine Stationen.');
  const days = {};
  for (const [k, d] of Object.entries(raw.days)) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(k) || !isObj(d)) continue;
    days[k] = {
      answers: isObj(d.answers) ? d.answers : {},
      anker: isObj(d.anker) ? d.anker : {},
      done: isObj(d.done) ? d.done : {},
      note: typeof d.note === 'string' ? d.note : '',
    };
  }
  const s = isObj(raw.settings) ? raw.settings : {};
  const reminders = (Array.isArray(s.reminders) ? s.reminders : []).filter((t) => /^([01]\d|2[0-3]):[0-5]\d$/.test(t));
  return { version: 1, stations, items, days, settings: { reminders, lastExport: s.lastExport || null } };
}

export function load() {
  const text = localStorage.getItem(KEY);
  return text ? normalize(JSON.parse(text)) : createDefaults();
}
export const save = (data) => localStorage.setItem(KEY, JSON.stringify(data));

const EMPTY = Object.freeze({ answers: {}, anker: {}, done: {}, note: '' });
export const getDay = (data, key) => data.days[key] || EMPTY;
export const editDay = (data, key) => (data.days[key] ||= { answers: {}, anker: {}, done: {}, note: '' });

export const active = (data, kind) => data.items.filter((i) => i.kind === kind && !i.archived);

/** Fragen einer Station, die an diesem Tag sichtbar sind (Folgefragen nur nach „Ja“). */
export function questions(data, key, stationId) {
  const { answers } = getDay(data, key);
  return data.items.filter((i) => i.kind !== 'anker' && !i.archived && i.station === stationId
    && (!i.showIf || answers[i.showIf] === true));
}

export function setAnswer(data, key, id, value) {
  const day = editDay(data, key);
  if (value === undefined) delete day.answers[id];
  else day.answers[id] = value;
  if (value !== true) {
    for (const child of data.items) {
      if (child.showIf === id && child.id in day.answers) setAnswer(data, key, child.id, undefined);
    }
  }
  if (!value) delete day.anker[id];
}

/** Beantwortet offene Ja/Nein- und Stärke-Fragen einer Station mit „Nein“. */
export function restIsNo(data, key, stationId) {
  for (const q of questions(data, key, stationId)) {
    if (getDay(data, key).answers[q.id] !== undefined) continue;
    if (q.type === 'bool') setAnswer(data, key, q.id, false);
    if (q.type === 'level') setAnswer(data, key, q.id, 0);
  }
}

export function stationStatus(data, key, station) {
  const day = getDay(data, key);
  const qs = questions(data, key, station.id);
  const answered = qs.filter((q) => day.answers[q.id] !== undefined).length;
  return { answered, total: qs.length, done: !!day.done[station.id] || (qs.length > 0 && answered === qs.length) };
}

/** Stationen, die an diesem Wochentag dran sind oder schon Antworten haben. */
export function stationsFor(data, key) {
  const wd = weekday(key);
  return data.stations.filter((s) => {
    const { answered, total } = stationStatus(data, key, s);
    return total > 0 && (s.days.includes(wd) || answered > 0);
  });
}

/** Erfolgsquote der Anker, optional nur für ein Echo; geglättet, damit ein einzelner Treffer nicht gewinnt. */
export function ankerStats(data, ankerId, echoId) {
  let used = 0, rated = 0, sum = 0;
  for (const day of Object.values(data.days)) {
    for (const [e, map] of Object.entries(day.anker)) {
      if (echoId && e !== echoId) continue;
      const entry = map?.[ankerId];
      if (!entry) continue;
      used++;
      if (typeof entry.helped === 'number') { rated++; sum += entry.helped; }
    }
  }
  return { used, rated, rate: rated ? sum / rated : null, score: (sum + 1) / (rated + 2) };
}

export const suggestions = (data, echoId) => active(data, 'anker')
  .filter((a) => a.echoes.includes(echoId))
  .map((a) => ({ anker: a, ...ankerStats(data, a.id, echoId) }))
  .sort((a, b) => b.score - a.score);
