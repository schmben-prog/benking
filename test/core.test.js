const assert = require('assert');
const C = require('../js/core.js');

// ---- Beträge ----
assert.strictEqual(C.parseAmount('1.234,56'), 1234.56);
assert.strictEqual(C.parseAmount('1,234.56'), 1234.56);
assert.strictEqual(C.parseAmount('-12,90'), -12.9);
assert.strictEqual(C.parseAmount('42.50'), 42.5);
assert.strictEqual(C.parseAmount('"1.500,00 €"'), 1500);
assert.strictEqual(C.parseAmount('abc'), null);
console.log('parseAmount OK');

// ---- Datum ----
assert.strictEqual(C.parseDate('31.01.2024'), '2024-01-31');
assert.strictEqual(C.parseDate('2024-01-31'), '2024-01-31');
assert.strictEqual(C.parseDate('5.3.24'), '2024-03-05');
assert.strictEqual(C.parseDate('31/01/2024'), '2024-01-31');
assert.strictEqual(C.parseDate('13.13.2024'), null);
console.log('parseDate OK');

// ---- CSV: Semikolon + Komma-Dezimal ----
const csvDe = `Datum;Betrag;Verwendungszweck
01.01.2024;-1.234,56;REWE SAGT DANKE
15.01.2024;4.250,00;GEHALT Muster GmbH
20.01.2024;-39,99;TELEKOM`;
let res = C.rowsToTransactions(C.parseCSVWithDelim(csvDe, C.detectDelimiter(csvDe)));
assert.strictEqual(res.transactions.length, 3);
assert.strictEqual(res.transactions[0].amount, -1234.56);
assert.strictEqual(res.transactions[0].date, '2024-01-01');
assert.strictEqual(res.transactions[1].amount, 4250);
console.log('CSV de OK');

// ---- CSV: Komma-Trennzeichen + Punkt-Dezimal + quoted ----
const csvEn = `Date,Amount,Description
2024-02-01,-12.50,"NETFLIX, Monthly"
2024-02-02,100.00,"PAYROLL"`;
res = C.rowsToTransactions(C.parseCSVWithDelim(csvEn, C.detectDelimiter(csvEn)));
assert.strictEqual(res.transactions.length, 2);
assert.strictEqual(res.transactions[0].description, 'NETFLIX, Monthly');
assert.strictEqual(res.transactions[0].amount, -12.5);
console.log('CSV en OK');

// ---- CSV: Soll/Haben ----
const csvBank = `Buchungsdatum;Verwendungszweck;Soll;Haben
01.03.2024;MIETE;950,00;
02.03.2024;GEHALT;;4250,00`;
res = C.rowsToTransactions(C.parseCSVWithDelim(csvBank, C.detectDelimiter(csvBank)));
assert.strictEqual(res.transactions[0].amount, -950);
assert.strictEqual(res.transactions[1].amount, 4250);
console.log('CSV Soll/Haben OK');

// ---- Kategorisierung ----
assert.strictEqual(C.categorize('REWE SAGT DANKE', {}), 'Lebensmittel');
assert.strictEqual(C.categorize('Netflix GmbH', {}), 'Abos');
assert.strictEqual(C.categorize('Monatskarte BVG', {}), 'Mobilität');
assert.strictEqual(C.categorize('APOTHEKE AM MARKT', {}), 'Gesundheit');
assert.strictEqual(C.categorize('XY unbekannt', {}), 'Sonstiges');
// nachlernende Regel schlägt Muster
const rules = { 'REWE SAGT DANKE': 'Sonstiges' };
assert.strictEqual(C.categorize('REWE SAGT DANKE', rules), 'Sonstiges');
assert.strictEqual(C.categorize('REWE SAGT DANKE BERLIN', rules), 'Sonstiges');
console.log('categorize OK');

// ---- Dummy-Daten ----
const dummy = C.generateDummy(20240131);
assert.ok(dummy.length > 300, 'genug dummy tx: ' + dummy.length);
const months = new Set(dummy.map(t => t.date.slice(0, 7)));
assert.strictEqual(months.size, 12);
assert.ok(dummy.every(t => /\d{4}-\d{2}-\d{2}/.test(t.date)));
assert.ok(dummy.some(t => t.amount > 0) && dummy.some(t => t.amount < 0));
console.log('dummy OK:', dummy.length, 'txs,', months.size, 'Monate');

// ---- Anomalien ----
const txs = [
  ...Array.from({ length: 6 }, (_, i) => ({ id: 'a' + i, date: `2024-01-0${i + 1}`, amount: -50, description: 'REWE', category: 'Lebensmittel' })),
  { id: 'big', date: '2024-01-20', amount: -900, description: 'REWE', category: 'Lebensmittel' },
  { id: 'd1', date: '2024-02-01', amount: -39.99, description: 'NETFLIX', category: 'Abos' },
  { id: 'd2', date: '2024-02-02', amount: -39.99, description: 'NETFLIX', category: 'Abos' }
];
const anomalies = C.findAnomalies(txs);
assert.ok(anomalies.some(a => a.type === 'high' && a.tx.id === 'big'), 'high amount erkannt');
assert.ok(anomalies.some(a => a.type === 'duplicate'), 'Doppelbuchung erkannt');
console.log('anomalies OK:', anomalies.map(a => a.type).join(','));

// ---- Abos / Sparpotenzial ----
const subTxs = [];
for (let m = 0; m < 12; m++) {
  subTxs.push({ id: 's' + m, date: `2024-${String(m + 1).padStart(2, '0')}-15`, amount: -11.99, description: 'SPOTIFY ABO', category: 'Abos' });
}
const subs = C.findSubscriptions(subTxs);
assert.strictEqual(subs.length, 1);
assert.ok(Math.abs(subs[0].yearly - 143.88) < 0.01, 'yearly=' + subs[0].yearly);
console.log('subscriptions OK:', subs[0].name, subs[0].yearly, '€/Jahr');

// ---- Aggregation ----
const series = C.aggregateByPeriod(dummy, 'month');
assert.strictEqual(series.length, 12);
const byCat = C.byCategory(dummy);
assert.ok(byCat.length > 0 && byCat[0].sum > 0);
assert.ok(['Wohnen', 'Lebensmittel'].includes(byCat[0].category));
const sr = C.savingsRate(4250, 3000);
assert.strictEqual(sr, 29.4);
console.log('aggregation OK');

// ---- Export ----
const csvOut = C.toCSV(dummy.slice(0, 3));
assert.ok(csvOut.includes('Datum;Betrag;Verwendungszweck;Kategorie'));
assert.ok(/\d{2}\.\d{2}\.\d{4};-?\d+,\d{2};/.test(csvOut));
console.log('toCSV OK');

console.log('\nALLE CORE-TESTS BESTANDEN');
