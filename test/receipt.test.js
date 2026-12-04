const fs = require('fs');
const path = require('path');
const PDF = require('../js/pdf.js');
const R = require('../js/receipt.js');

(async () => {
  const results = {};
  for (const f of ['receipt-dm.pdf', 'receipt-rewe.pdf']) {
    const buf = fs.readFileSync(path.join(__dirname, f));
    const ab = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
    const text = await PDF.extractText(ab);
    if (!text || text.length < 20) throw new Error('Textextraktion fehlgeschlagen: ' + f);
    results[f] = R.parseReceipt(text);
    if (!results[f] || !results[f].date || !results[f].amount) throw new Error('Parsing fehlgeschlagen: ' + f);
  }
  const assert = require('assert');
  assert.strictEqual(results['receipt-dm.pdf'].amount, -7.77);
  assert.strictEqual(results['receipt-dm.pdf'].date, '2024-03-05');
  assert.strictEqual(results['receipt-dm.pdf'].category, 'Lebensmittel');
  assert.strictEqual(results['receipt-rewe.pdf'].amount, -7.48);
  assert.strictEqual(results['receipt-rewe.pdf'].date, '2024-06-12');
  assert.strictEqual(results['receipt-rewe.pdf'].description.includes('REWE'), true);
  console.log('RECEIPT-TESTS BESTANDEN');
})().catch(e => { console.error('FAIL', e); process.exit(1); });
