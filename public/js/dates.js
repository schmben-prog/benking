// Tage werden als lokaler Schlüssel "JJJJ-MM-TT" geführt; 12 Uhr vermeidet Zeitumstellungsfehler.
const pad = (n) => String(n).padStart(2, '0');
export const toKey = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const fromKey = (key) => {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d, 12);
};
export const todayKey = () => toKey(new Date());
export const addDays = (key, n) => {
  const d = fromKey(key);
  d.setDate(d.getDate() + n);
  return toKey(d);
};
/** 0 = Montag … 6 = Sonntag */
export const weekday = (key) => (fromKey(key).getDay() + 6) % 7;
export const format = (key, opts) => fromKey(key).toLocaleDateString('de-DE', opts);
