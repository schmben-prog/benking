import { addDays } from './dates.js';

export const MIN_DAYS = 14; // gemeinsame Tage je Paar
export const MIN_GROUP = 5; // Tage je Vergleichsgruppe
const LAGS = [0, 1, 2];

const mean = (xs) => xs.reduce((a, b) => a + b, 0) / xs.length;
const num = (v) => (typeof v === 'boolean' ? Number(v) : v);

/** Zweiseitiger Mann-Whitney-U-Test (Normalnäherung, Bindungs- und Stetigkeitskorrektur). */
export function mannWhitney(a, b) {
  const all = [...a.map((v) => [v, 0]), ...b.map((v) => [v, 1])].sort((x, y) => x[0] - y[0]);
  const n = all.length;
  let rankSum = 0, ties = 0;
  for (let i = 0; i < n;) {
    let j = i;
    while (j < n && all[j][0] === all[i][0]) j++;
    const t = j - i, rank = (i + j + 1) / 2;
    ties += t ** 3 - t;
    for (let k = i; k < j; k++) if (all[k][1] === 0) rankSum += rank;
    i = j;
  }
  const u = rankSum - (a.length * (a.length + 1)) / 2;
  const variance = ((a.length * b.length) / 12) * (n + 1 - ties / (n * (n - 1)));
  if (variance <= 0) return 1;
  const z = Math.max(0, Math.abs(u - (a.length * b.length) / 2) - 0.5) / Math.sqrt(variance);
  return Math.min(1, erfc(z / Math.SQRT2));
}

function erfc(x) { // Abramowitz & Stegun 7.1.26, x >= 0
  const t = 1 / (1 + 0.3275911 * x);
  return t * (0.254829592 + t * (-0.284496736 + t * (1.421413741 + t * (-1.453152027 + t * 1.061405429)))) * Math.exp(-x * x);
}

const de = (v) => v.toLocaleString('de-DE', { maximumFractionDigits: 1 });

/** Teilt die Antworten eines Impulses in zwei Vergleichsgruppen auf. */
export function splits(item, values) {
  if (item.type === 'bool') return [{ test: (v) => v === true, withLabel: 'Ja', withoutLabel: 'Nein' }];
  if (item.type === 'level') return [{ test: (v) => v > 0, withLabel: 'Ja', withoutLabel: 'Nein' }];
  if (item.type === 'choice') {
    return item.options.map((o) => ({ option: o, test: (v) => v === o, withLabel: o, withoutLabel: 'Sonst' }));
  }
  if (!values.length) return [];
  const sorted = [...values].sort((a, b) => a - b);
  const median = sorted[Math.floor(sorted.length / 2)];
  const unit = item.unit ? ` ${item.unit}` : '';
  const atLeast = values.filter((v) => v < median).length >= values.filter((v) => v > median).length;
  return [atLeast
    ? { high: true, test: (v) => v >= median, withLabel: `ab ${de(median)}${unit}`, withoutLabel: `unter ${de(median)}${unit}` }
    : { high: true, test: (v) => v > median, withLabel: `über ${de(median)}${unit}`, withoutLabel: `bis ${de(median)}${unit}` }];
}

function compare(echo, withs, withouts) {
  const rate = (xs) => xs.filter((v) => v > 0).length / xs.length;
  if (echo.type === 'bool' || echo.type === 'level') {
    const a = rate(withs), b = rate(withouts);
    if (Math.abs(a - b) >= 0.1) return { metric: 'rate', a, b, max: 1 };
  }
  const a = mean(withs), b = mean(withouts);
  const max = { level: 3, scale: 10, bool: 1 }[echo.type] || Math.max(a, b, 1);
  return { metric: 'mean', a, b, max };
}

/**
 * Vergleicht jeden Impuls mit jedem Echo am selben Tag und bis zwei Tage danach.
 * Nur gemeinsam beantwortete Tage zählen: „nicht beantwortet“ ist kein „Nein“.
 * Weil viele Paare geprüft werden, wird nach Benjamini-Hochberg korrigiert.
 */
export function findPatterns(data) {
  const live = data.items.filter((i) => !i.archived);
  const impulses = live.filter((i) => i.kind === 'impuls');
  const echoes = live.filter((i) => i.kind === 'echo');
  const keys = Object.keys(data.days);
  const tests = [];

  for (const impuls of impulses) {
    const seen = keys.filter((k) => data.days[k].answers[impuls.id] !== undefined);
    for (const split of splits(impuls, seen.map((k) => data.days[k].answers[impuls.id]))) {
      for (const echo of echoes) {
        for (const lag of LAGS) {
          const withs = [], withouts = [];
          for (const k of seen) {
            const v = data.days[addDays(k, lag)]?.answers[echo.id];
            if (v === undefined) continue;
            (split.test(data.days[k].answers[impuls.id]) ? withs : withouts).push(num(v));
          }
          if (withs.length < MIN_GROUP || withouts.length < MIN_GROUP || withs.length + withouts.length < MIN_DAYS) continue;
          tests.push({
            impuls, echo, lag, split, nWith: withs.length, nWithout: withouts.length,
            p: mannWhitney(withs, withouts), ...compare(echo, withs, withouts),
          });
        }
      }
    }
  }

  tests.sort((x, y) => x.p - y.p);
  let q = 1;
  for (let i = tests.length - 1; i >= 0; i--) {
    q = Math.min(q, (tests[i].p * tests.length) / (i + 1));
    tests[i].q = q;
  }
  const best = new Map(); // je Paar nur der stärkste Zeitversatz
  for (const t of tests) {
    if (t.p >= 0.05 || t.a === t.b) continue;
    const id = `${t.impuls.id}|${t.split.option ?? ''}|${t.echo.id}`;
    if (!best.has(id)) best.set(id, { ...t, strong: t.q < 0.05 });
  }
  return { patterns: [...best.values()], tested: tests.length };
}
