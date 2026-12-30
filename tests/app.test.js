import test from 'node:test';
import assert from 'node:assert/strict';
import { createDefaults } from '../public/js/defaults.js';
import * as S from '../public/js/store.js';
import * as D from '../public/js/dates.js';
import { findPatterns, mannWhitney } from '../public/js/analysis.js';
import { buildIcs } from '../public/js/ics.js';

const rng = (s) => () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 2 ** 32; };
const fill = (n, fn) => {
  const data = createDefaults();
  for (let i = 0; i < n; i++) {
    const key = D.addDays('2026-01-01', i);
    for (const [id, v] of Object.entries(fn(i))) S.setAnswer(data, key, id, v);
  }
  return data;
};

test('Datumsrechnung übersteht Zeitumstellung und Jahreswechsel', () => {
  assert.equal(D.addDays('2026-03-28', 2), '2026-03-30');
  assert.equal(D.addDays('2026-12-31', 1), '2027-01-01');
  assert.equal(D.weekday('2026-12-28'), 0);
});

test('Folgefragen erscheinen nur nach Ja und werden sonst geleert', () => {
  const data = createDefaults(), k = '2026-12-28';
  const ids = () => S.questions(data, k, 'kita').map((q) => q.id);
  assert.deepEqual(ids(), ['kitagebracht']);
  S.setAnswer(data, k, 'kitagebracht', true);
  S.setAnswer(data, k, 'kitastress', 8);
  assert.deepEqual(ids(), ['kitagebracht', 'kitastress']);
  S.setAnswer(data, k, 'kitagebracht', false);
  assert.equal(S.getDay(data, k).answers.kitastress, undefined);
});

test('Kita und Arbeit sind am Wochenende nicht dran', () => {
  const data = createDefaults();
  assert.equal(S.stationsFor(data, '2026-12-28').length, 7);
  assert.equal(S.stationsFor(data, '2026-12-27').length, 5);
});

test('Rest ist Nein lässt vorhandene Antworten und Skalen in Ruhe', () => {
  const data = createDefaults(), k = '2026-12-28';
  S.setAnswer(data, k, 'nachtswach', true);
  S.restIsNo(data, k, 'nacht');
  assert.deepEqual(S.getDay(data, k).answers, { nachtswach: true });
});

test('findet ein verzögertes Echo mit richtigem Zeitversatz', () => {
  const r = rng(7), alk = Array.from({ length: 90 }, () => r() < 0.35);
  const data = fill(90, (i) => ({ alkohol: alk[i], yoga: r() < 0.5, kopfschmerzen: r() < (alk[i - 1] ? 0.8 : 0.1) ? 2 : 0 }));
  const { patterns } = findPatterns(data);
  const p = patterns.find((x) => x.impuls.id === 'alkohol' && x.echo.id === 'kopfschmerzen');
  assert.ok(p.strong);
  assert.equal(p.lag, 1);
  assert.ok(p.a > p.b);
});

test('meldet bei reinem Zufall fast nie deutliche Muster', () => {
  let hits = 0;
  for (let s = 1; s <= 40; s++) {
    const r = rng(s * 977);
    const data = fill(60, () => ({ alkohol: r() < 0.3, sport: r() < 0.5, yoga: r() < 0.3, wasser: r() < 0.6, kopfschmerzen: r() < 0.3 ? 1 : 0, muedigkeit: Math.floor(r() * 4) }));
    if (findPatterns(data).patterns.some((p) => p.strong)) hits++;
  }
  assert.ok(hits <= 5, `${hits} von 40 Läufen mit Fehlalarm`);
});

test('unbeantwortete Tage zählen nicht als Nein', () => {
  const data = fill(30, (i) => (i % 2 ? { alkohol: true, kopfschmerzen: 2 } : { kopfschmerzen: 0 }));
  assert.equal(findPatterns(data).tested, 0);
});

test('Mann-Whitney stimmt mit bekanntem Wert überein', () => {
  // U = 0, n = 5/5: z = (12,5 - 0,5) / sqrt(22,9167) = 2,5067 -> p = 0,0122
  assert.ok(Math.abs(mannWhitney([1, 2, 3, 4, 5], [6, 7, 8, 9, 10]) - 0.0122) < 0.0002);
  assert.equal(mannWhitney([1, 1], [1, 1]), 1);
});

test('Anker werden nach Erfolg sortiert', () => {
  const data = createDefaults();
  for (let i = 0; i < 3; i++) S.editDay(data, D.addDays('2026-01-01', i)).anker.kopfschmerzen = { 'a-schlafen': { helped: 1 }, 'a-wasser': { helped: 0 } };
  const list = S.suggestions(data, 'kopfschmerzen').map((s) => s.anker.id);
  assert.equal(list[0], 'a-schlafen');
  assert.equal(list.at(-1), 'a-wasser');
});

test('Sicherung: Rundlauf gelingt, Fremddateien werden abgelehnt', () => {
  const data = fill(3, () => ({ sport: true }));
  assert.deepEqual(S.normalize(JSON.parse(JSON.stringify(data))), data);
  assert.throws(() => S.normalize({ foo: 1 }));
  assert.throws(() => S.normalize(null));
});

test('Kalenderdatei enthält tägliche Termine mit Hinweis', () => {
  const ics = buildIcs(['20:30', '08:00'], '2026-12-30', 'https://example.com/');
  assert.match(ics, /DTSTART:20261230T203000\r\n/);
  assert.equal(ics.match(/RRULE:FREQ=DAILY/g).length, 2);
});
