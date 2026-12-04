/* benking – digital receipt (Kassenbon) parsing for dm / REWE PDFs. Pure, testable. */
(function (root, factory) {
  const api = factory(typeof module !== 'undefined' && module.exports ? require('./core.js') : root.BenkingCore);
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.BenkingReceipt = api;
})(typeof self !== 'undefined' ? self : globalThis, function (C) {
  'use strict';

  const MERCHANTS = [
    { re: /\bREWE\b/i, name: 'REWE', category: 'Lebensmittel' },
    { re: /\bdm[- ]?drogerie|dm markt|dm-drogerie/i, name: 'dm Drogeriemarkt', category: 'Lebensmittel' },
    { re: /\bEDEKA\b/i, name: 'EDEKA', category: 'Lebensmittel' },
    { re: /\bALDI\b/i, name: 'ALDI', category: 'Lebensmittel' },
    { re: /\bLIDL\b/i, name: 'LIDL', category: 'Lebensmittel' },
    { re: /\bNETTO\b/i, name: 'Netto', category: 'Lebensmittel' },
    { re: /\bROSSMANN\b/i, name: 'Rossmann', category: 'Gesundheit' },
    { re: /\b Müller\b/i, name: 'Müller', category: 'Gesundheit' }
  ];

  function parseAmountLoose(s) {
    return C.parseAmount(s);
  }

  // Find total: look for keywords GESAMT/Summe/Total/Zu zahlen/Betrag, else largest amount
  function findTotal(lines) {
    const kw = /(gesamt|summe|total|zu zahlen|betrag|kartenzahlung|ec-?zahlung|barzahlung)/i;
    let best = null;
    for (const line of lines) {
      if (!kw.test(line)) continue;
      const nums = line.match(/-?\d{1,3}(?:[.\s]\d{3})*,\d{2}\s*€?|-?\d+,\d{2}\s*€?|-?\d+\.\d{2}\s*€?/g);
      if (!nums) continue;
      const val = Math.abs(parseAmountLoose(nums[nums.length - 1].replace(/\s/g, '')) || 0);
      if (val > 0 && (!best || val > best.val)) best = { val, line };
    }
    if (best) return best.val;
    // fallback: largest absolute amount in document
    let max = 0;
    for (const line of lines) {
      const nums = line.match(/-?\d{1,3}(?:[.\s]\d{3})*,\d{2}\s*€?|-?\d+,\d{2}\s*€?/g);
      if (!nums) continue;
      for (const n of nums) {
        const v = Math.abs(parseAmountLoose(n.replace(/\s/g, '')) || 0);
        if (v > max && v < 100000) max = v;
      }
    }
    return max || null;
  }

  function findDate(lines) {
    for (const line of lines) {
      const m = line.match(/(\d{2})[.\/](\d{2})[.\/](\d{4})/);
      if (m) {
        const iso = C.parseDate(`${m[1]}.${m[2]}.${m[3]}`);
        if (iso) return iso;
      }
    }
    return null;
  }

  function findMerchant(lines) {
    for (const line of lines.slice(0, 15)) {
      for (const m of MERCHANTS) {
        if (m.re.test(line)) return m;
      }
    }
    return null;
  }

  // text: extracted PDF text -> {merchant, date, total, description, category} or null
  function parseReceipt(text) {
    if (!text || text.length < 10) return null;
    const lines = text.split('\n').map(l => l.trim()).filter(Boolean);
    const merchant = findMerchant(lines);
    const date = findDate(lines);
    const total = findTotal(lines);
    if (!date || !total) return null;
    const name = merchant ? merchant.name : 'Kassenbon';
    const category = merchant ? merchant.category : C.categorize(name, {});
    return {
      date,
      amount: -Math.round(total * 100) / 100,
      description: `${name} Kassenbon`,
      category
    };
  }

  return { parseReceipt, MERCHANTS };
});
