/* benking – core logic (pure, no DOM). Exported as window.BenkingCore and module.exports for tests. */
(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.BenkingCore = api;
})(typeof self !== 'undefined' ? self : globalThis, function () {
  'use strict';

  const CATEGORIES = ['Wohnen', 'Lebensmittel', 'Mobilität', 'Freizeit', 'Gesundheit', 'Abos', 'Sonstiges'];
  const INCOME_CATEGORY = 'Einkommen';

  const CATEGORY_PATTERNS = {
    Wohnen: ['MIETE', 'MIETZINS', 'WOHNUNG', 'NEBENKOSTEN', 'STROM', 'ELEKTRIZIT', 'GAS ', 'WASSER', 'HEIZUNG', 'STADTWERKE', 'ENBW', 'VATTENFALL', 'GASAG', 'EWE', 'RWE', 'EON', 'Muell', 'ABFALL', 'WEG ', 'HAUSMEISTER', 'GRUNDSTEUER', 'SCHORNSTEIN', 'WOHN', 'IMMOBILIEN'],
    Lebensmittel: ['REWE', 'EDEKA', 'ALDI', 'LIDL', 'NETTO', 'PENNY', 'KAUFLAND', 'GLOBUS', 'METRO', 'NORMA', 'DENN', 'BIOCOMPANY', 'BIO ', 'BAECKER', 'BAECKerei', 'BACKER', 'BACKSHOP', 'FLEISCH', 'SUPERMARKT', 'MARKT', 'OBST', 'GEMUESE', 'LEBENSMITTEL', 'SCHEUNENHOF', 'WOCHENMARKT', 'GOURMET'],
    Mobilität: ['TANKEN', 'SHELL', 'ARAL', 'ESSO', 'JET', 'AVIA', 'HEM', 'TOTAL', 'BVG', 'BAHN', 'DB ', 'BUS', 'TRAM', 'UBAHN', 'SBAHN', 'TAXI', 'UBER', 'BOLT', 'PARKEN', 'PARKHAUS', 'MAUT', 'TOLL', 'WERKSTATT', 'TUEV', 'REIFEN', 'AUTOHAUS', 'KFZ', 'OPNV', 'FLUG', 'RYANAIR', 'EUROWINGS', 'LUFTHANSA'],
    Freizeit: ['KINO', 'RESTAURANT', 'CAFE', 'CAFFE', 'MCDONALD', 'BURGER', 'PIZZA', 'PIZZERIA', 'DOENER', 'KEBAB', 'SUSHI', 'BAR ', 'CLUB', 'KONZERT', 'TICKET', 'EVENT', 'FREIZEITPARK', 'HOBBY', 'BUCHHANDLUNG', 'BOOK', 'GAME', 'STEAM', 'PLAYSTATION', 'XBOX', 'SPIEL', 'GRILL', 'BIERGARTEN', 'EISCAFE', 'FREIZEIT', 'HOTEL', 'AIRBNB', 'URLAUB', 'TIERPARK', 'MUSEUM', 'SCHWIMMBAD'],
    Gesundheit: ['APOTHEKE', 'ARZT', 'DOKTOR', 'ZAHNARZT', 'KRANKENHAUS', 'KRANKENKASSE', 'AOK', 'BARMER', 'DAK', 'PHYSIOTHERAPIE', 'FITNESS', 'MC FIT', 'FITNESSFIRST', 'ROSSMANN', 'DM ', 'MUELLER', 'OPTIKER', 'BRILLE', 'HEILPRAKTIKER', 'KRANKENGYMNASTIK', 'ZAHNKLINIK', 'LABOR', 'MR ', 'MRT', 'GESUNDHEIT', 'DROGERIE'],
    Abos: ['NETFLIX', 'SPOTIFY', 'AMAZON PRIME', 'PRIME VIDEO', 'DISNEY', 'APPLE.COM', 'ICLOUD', 'GOOGLE', 'YOUTUBE', 'DROPBOX', 'ADOBE', 'MICROSOFT', 'OFFICE 365', 'MAGENTA', 'TELEKOM', 'VODAFONE', 'O2 ', 'DSL', 'INTERNET', 'ZEITUNG', 'MAGAZIN', 'ABO', 'VERSICHERUNG', 'ADAC', 'PATREON', 'TWITCH', 'AUDIBLE', 'KINDLE', 'GYM', 'MEMBERSHIP', 'MITGLIED']
  };

  /* ---------------- utils ---------------- */

  function mulberry32(seed) {
    let a = seed >>> 0;
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function clamp(v, lo, hi) { return Math.min(hi, Math.max(lo, v)); }

  const eur = new Intl.NumberFormat('de-DE', { style: 'currency', currency: 'EUR' });
  function formatEUR(n) { return eur.format(n); }

  function formatDate(iso) {
    const d = new Date(iso + 'T00:00:00');
    return d.toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric' });
  }

  function monthKey(iso) { return iso.slice(0, 7); }
  function yearKey(iso) { return iso.slice(0, 4); }

  function addMonths(date, n) {
    const d = new Date(date);
    d.setMonth(d.getMonth() + n);
    return d;
  }

  function isoOf(d) {
    const y = d.getFullYear(), m = String(d.getMonth() + 1).padStart(2, '0'), day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }

  /* ---------------- number / date parsing ---------------- */

  // Handles "1.234,56", "1,234.56", "-12,90", "12.90", " 1 234,56 ", quotes.
  function parseAmount(str) {
    if (str == null) return null;
    let s = String(str).trim().replace(/["'\u00A0\u202F ]/g, '');
    if (!s) return null;
    s = s.replace(/€/g, '');
    const neg = /^-/.test(s);
    s = s.replace(/^[+-]/, '');
    const hasComma = s.indexOf(',') !== -1;
    const hasDot = s.indexOf('.') !== -1;
    if (hasComma && hasDot) {
      if (s.lastIndexOf(',') > s.lastIndexOf('.')) { s = s.replace(/\./g, '').replace(',', '.'); }
      else { s = s.replace(/,/g, ''); }
    } else if (hasComma) {
      const parts = s.split(',');
      if (parts.length === 2 && parts[1].length !== 3) s = s.replace(',', '.');
      else if (parts.length === 2 && parts[1].length === 3) s = s.replace(',', '');
      else s = s.replace(',', '.');
    }
    const n = parseFloat(s);
    if (!isFinite(n)) return null;
    return neg ? -n : n;
  }

  function parseDate(str) {
    if (str == null) return null;
    if (str instanceof Date) return isNaN(str) ? null : isoOf(str);
    const s = String(str).trim();
    // Excel-Seriennummer (Tage seit 1899-12-30), z. B. 45292 = 31.01.2024
    if (/^\d{4,6}(\.\d+)?$/.test(s)) {
      const serial = parseFloat(s);
      if (serial > 20000 && serial < 80000) {
        const d = new Date(Math.round((serial - 25569) * 86400000));
        if (!isNaN(d)) return isoOf(d);
      }
    }
    let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);            // 2024-01-31
    if (m) return valid(m[1], m[2], m[3]);
    m = s.match(/^(\d{1,2})[.\/](\d{1,2})[.\/](\d{4})/);          // 31.01.2024 / 31/01/2024
    if (m) return valid(m[3], m[2], m[1]);
    m = s.match(/^(\d{1,2})[.\-](\d{1,2})[.\-](\d{2})$/);         // 31.01.24
    if (m) return valid('20' + m[3], m[2], m[1]);
    const d = new Date(s);
    if (!isNaN(d)) return isoOf(d);
    return null;
    function valid(y, mo, d) {
      const yy = +y, mm = +mo, dd = +d;
      if (mm < 1 || mm > 12 || dd < 1 || dd > 31) return null;
      return `${String(yy).padStart(4, '0')}-${String(mm).padStart(2, '0')}-${String(dd).padStart(2, '0')}`;
    }
  }

  /* ---------------- CSV ---------------- */

  function stripQuoted(line) {
    return line.replace(/"(?:[^"]|"")*"/g, '""');
  }

  function detectDelimiter(sampleText) {
    const lines = sampleText.split(/\r?\n/).filter(l => l.trim()).slice(0, 10).map(stripQuoted);
    const candidates = [';', '\t', ',', '|'];
    let best = ';', bestScore = -1;
    for (const c of candidates) {
      const counts = lines.map(l => l.split(c).length);
      const min = Math.min(...counts);
      const consistent = counts.every(n => n === counts[0]);
      const score = consistent ? min * 10 : min;
      if (score > bestScore) { bestScore = score; best = c; }
    }
    return best;
  }

  function parseCSV(text) {
    const rows = [];
    let row = [], field = '', inQuotes = false;
    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      if (inQuotes) {
        if (ch === '"') {
          if (text[i + 1] === '"') { field += '"'; i++; }
          else inQuotes = false;
        } else field += ch;
      } else if (ch === '"') inQuotes = true;
      else if (ch === ',' || ch === ';' || ch === '\t') { row.push(field); field = ''; }
      else if (ch === '\n' || ch === '\r') {
        if (ch === '\r' && text[i + 1] === '\n') i++;
        row.push(field); field = '';
        if (row.length > 1 || row[0].trim() !== '') rows.push(row);
        row = [];
      } else field += ch;
    }
    if (field !== '' || row.length) { row.push(field); if (row.length > 1 || row[0].trim() !== '') rows.push(row); }
    return rows;
  }

  const DATE_HEADERS = ['datum', 'date', 'buchungsdatum', 'wertstellung', 'valutadatum', 'tag'];
  const AMOUNT_HEADERS = ['betrag', 'amount', 'umsatz', 'wert', 'saldo', 'summe', 'total', 'eur', '€'];
  const DESC_HEADERS = ['verwendungszweck', 'beschreibung', 'buchungstext', 'text', 'name', 'empfaenger', 'zahlungspflichtiger', 'details', 'partie', 'merchant', 'merchant_name'];
  const SOLL_HEADERS = ['soll', 'belastung', 'debit', 'ausgang'];
  const HABEN_HEADERS = ['haben', 'gutschrift', 'credit', 'eingang'];

  function normHeader(h) { return String(h || '').trim().toLowerCase().replace(/[^a-zäöü€]/g, ''); }

  function detectColumns(header, sampleRows) {
    const h = header.map(normHeader);
    const find = (list) => h.findIndex(x => list.some(k => x.includes(k) || k.includes(x) && x.length > 2));
    let dateIdx = find(DATE_HEADERS);
    let descIdx = find(DESC_HEADERS);
    let amountIdx = find(AMOUNT_HEADERS);
    let sollIdx = find(SOLL_HEADERS);
    let habenIdx = find(HABEN_HEADERS);

    // Fallbacks by inspecting data rows
    const rows = sampleRows.slice(0, 30);
    if (dateIdx < 0) {
      for (let i = 0; i < header.length; i++) {
        if (rows.filter(r => parseDate(r[i])).length >= rows.length * 0.7) { dateIdx = i; break; }
      }
    }
    if (amountIdx < 0 && sollIdx < 0 && habenIdx < 0) {
      let best = -1, bestCount = 0;
      for (let i = 0; i < header.length; i++) {
        if (i === dateIdx) continue;
        const c = rows.filter(r => parseAmount(r[i]) !== null).length;
        if (c > bestCount) { bestCount = c; best = i; }
      }
      if (bestCount >= rows.length * 0.5) amountIdx = best;
    }
    if (descIdx < 0) {
      let best = -1, bestLen = 0;
      for (let i = 0; i < header.length; i++) {
        if (i === dateIdx || i === amountIdx || i === sollIdx || i === habenIdx) continue;
        const avg = rows.reduce((a, r) => a + String(r[i] || '').length, 0) / Math.max(1, rows.length);
        if (avg > bestLen) { bestLen = avg; best = i; }
      }
      descIdx = best;
    }
    return { dateIdx, amountIdx, descIdx, sollIdx, habenIdx };
  }

  // rows: array of arrays. First row = header. Returns {transactions, skipped}
  function rowsToTransactions(rows) {
    if (!rows.length) return { transactions: [], skipped: 0 };
    const header = rows[0];
    const body = rows.slice(1);
    const cols = detectColumns(header, body);
    const txs = [];
    let skipped = 0;
    for (const r of body) {
      const date = cols.dateIdx >= 0 ? parseDate(r[cols.dateIdx]) : null;
      let amount = null;
      if (cols.amountIdx >= 0) amount = parseAmount(r[cols.amountIdx]);
      else if (cols.sollIdx >= 0 || cols.habenIdx >= 0) {
        const soll = cols.sollIdx >= 0 ? parseAmount(r[cols.sollIdx]) || 0 : 0;
        const haben = cols.habenIdx >= 0 ? parseAmount(r[cols.habenIdx]) || 0 : 0;
        amount = haben - soll;
        if (amount === 0) { skipped++; continue; }
      }
      const desc = cols.descIdx >= 0 ? String(r[cols.descIdx] || '').trim() : '';
      if (!date || amount === null || !desc) { skipped++; continue; }
      txs.push({ date, amount: Math.round(amount * 100) / 100, description: desc });
    }
    return { transactions: txs, skipped };
  }

  function parseCSVFile(text) {
    const delim = detectDelimiter(text.slice(0, 4000));
    const rows = parseCSV(text).map(r => r); // parseCSV handles all delimiters; re-split per delim
    // parseCSV split on , ; \t simultaneously; to keep delimiter-specific fields intact, reparse:
    const rows2 = parseCSVWithDelim(text, delim);
    return rowsToTransactions(rows2.length ? rows2 : rows);
  }

  function parseCSVWithDelim(text, delim) {
    const rows = [];
    let row = [], field = '', inQuotes = false;
    const isDelim = (ch) => ch === delim;
    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      if (inQuotes) {
        if (ch === '"') {
          if (text[i + 1] === '"') { field += '"'; i++; }
          else inQuotes = false;
        } else field += ch;
      } else if (ch === '"') inQuotes = true;
      else if (isDelim(ch)) { row.push(field); field = ''; }
      else if (ch === '\n' || ch === '\r') {
        if (ch === '\r' && text[i + 1] === '\n') i++;
        row.push(field); field = '';
        if (row.length > 1 || row[0].trim() !== '') rows.push(row);
        row = [];
      } else field += ch;
    }
    if (field !== '' || row.length) { row.push(field); if (row.length > 1 || row[0].trim() !== '') rows.push(row); }
    return rows;
  }

  /* ---------------- categorization ---------------- */

  function normalizeDesc(desc) {
    return String(desc || '')
      .toUpperCase()
      .normalize('NFD').replace(/[̀-ͯ]/g, '')
      .replace(/[^A-Z0-9 ]/g, ' ')
      .replace(/\d+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function matchKeyword(norm, kw) {
    if (!norm) return false;
    const tokens = norm.split(' ');
    for (const t of tokens) {
      if (kw.length <= 3) { if (t === kw || t.startsWith(kw)) return true; }
      else if (t === kw || t.startsWith(kw)) return true;
    }
    return false;
  }

  // rules: Map/object normalizedDesc -> category
  function categorize(description, rules) {
    const norm = normalizeDesc(description);
    if (!norm) return 'Sonstiges';
    if (rules) {
      if (rules[norm]) return rules[norm];
      // try progressive prefixes (merchant key)
      for (const key of Object.keys(rules)) {
        if (key && (norm === key || norm.startsWith(key + ' ') || key.startsWith(norm + ' '))) return rules[key];
      }
    }
    let best = null, bestLen = -1;
    for (const cat of Object.keys(CATEGORY_PATTERNS)) {
      for (const kw of CATEGORY_PATTERNS[cat]) {
        const k = kw.trim();
        if (k.length > bestLen && matchKeyword(norm, k)) { best = cat; bestLen = k.length; }
      }
    }
    return best || 'Sonstiges';
  }

  /* ---------------- aggregation ---------------- */

  function sumIncome(txs) { return txs.reduce((a, t) => a + (t.amount > 0 ? t.amount : 0), 0); }
  function sumExpense(txs) { return txs.reduce((a, t) => a + (t.amount < 0 ? -t.amount : 0), 0); }

  function monthlySeries(txs, nMonths) {
    const now = new Date();
    const buckets = [];
    for (let i = nMonths - 1; i >= 0; i--) {
      const d = addMonths(new Date(now.getFullYear(), now.getMonth(), 1), -i);
      buckets.push({ key: isoOf(d).slice(0, 7), label: d.toLocaleDateString('de-DE', { month: 'short' }), income: 0, expense: 0 });
    }
    const map = {};
    buckets.forEach(b => map[b.key] = b);
    for (const t of txs) {
      const k = monthKey(t.date);
      if (map[k]) { if (t.amount > 0) map[k].income += t.amount; else map[k].expense += -t.amount; }
    }
    return buckets;
  }

  function byCategory(txs) {
    const map = {};
    for (const t of txs) {
      if (t.amount >= 0) continue;
      const c = t.category || 'Sonstiges';
      map[c] = (map[c] || 0) + (-t.amount);
    }
    return Object.entries(map)
      .map(([category, sum]) => ({ category, sum: Math.round(sum * 100) / 100 }))
      .sort((a, b) => b.sum - a.sum);
  }

  function periodKey(dateIso, period) {
    if (period === 'year') return yearKey(dateIso);
    if (period === 'quarter') {
      const m = +dateIso.slice(5, 7);
      return dateIso.slice(0, 4) + '-Q' + Math.ceil(m / 3);
    }
    return monthKey(dateIso);
  }

  function periodLabel(key, period) {
    if (period === 'year') return key;
    if (period === 'quarter') {
      const [y, q] = key.split('-Q');
      return 'Q' + q + ' ' + y;
    }
    const d = new Date(key + '-02T00:00:00');
    return d.toLocaleDateString('de-DE', { month: 'short', year: '2-digit' });
  }

  function aggregateByPeriod(txs, period) {
    const map = {};
    const order = [];
    for (const t of txs) {
      const k = periodKey(t.date, period);
      if (!map[k]) { map[k] = { key: k, income: 0, expense: 0 }; order.push(k); }
      if (t.amount > 0) map[k].income += t.amount; else map[k].expense += -t.amount;
    }
    order.sort();
    return order.map(k => ({ key: k, label: periodLabel(k, period), income: map[k].income, expense: map[k].expense }));
  }

  function savingsRate(income, expense) {
    if (income <= 0) return 0;
    return Math.round(((income - expense) / income) * 1000) / 10;
  }

  /* ---------------- anomalies & subscriptions ---------------- */

  function findAnomalies(txs) {
    const out = [];
    const expenses = txs.filter(t => t.amount < 0).sort((a, b) => a.date.localeCompare(b.date));
    // ungewöhnlich hohe Beträge vs. Kategoriedurchschnitt
    const byCat = {};
    for (const t of expenses) {
      (byCat[t.category || 'Sonstiges'] = byCat[t.category || 'Sonstiges'] || []).push(t);
    }
    for (const cat of Object.keys(byCat)) {
      const list = byCat[cat];
      for (let i = 0; i < list.length; i++) {
        const t = list[i];
        const prev = list.slice(Math.max(0, i - 8), i).map(x => Math.abs(x.amount));
        if (prev.length >= 4) {
          const avg = prev.reduce((a, b) => a + b, 0) / prev.length;
          if (Math.abs(t.amount) > 3 * avg && Math.abs(t.amount) > 100) {
            out.push({
              type: 'high', tx: t,
              title: 'Ungewöhnlich hoher Betrag',
              sub: `${t.description} · ${formatEUR(Math.abs(t.amount))} (Ø ${formatEUR(avg)} in ${cat})`
            });
          }
        }
      }
    }
    // mögliche Doppelbuchungen: gleicher Betrag + ähnliche Beschreibung innerhalb 3 Tagen
    for (let i = 0; i < expenses.length; i++) {
      for (let j = i + 1; j < expenses.length; j++) {
        const a = expenses[i], b = expenses[j];
        const dayDiff = Math.abs((new Date(b.date) - new Date(a.date)) / 86400000);
        if (dayDiff > 3) break;
        if (Math.abs(a.amount - b.amount) < 0.01 && Math.abs(a.amount) >= 30 && normalizeDesc(a.description) === normalizeDesc(b.description)) {
          // nur melden, wenn es kein offensichtliches wiederkehrendes Muster ist (>=3 gleiche Buchungen in 14 Tagen)
          const near = expenses.filter(x =>
            normalizeDesc(x.description) === normalizeDesc(a.description) &&
            Math.abs(x.amount - a.amount) < 0.01 &&
            Math.abs((new Date(x.date) - new Date(a.date)) / 86400000) <= 7
          ).length;
          if (near < 3) {
            out.push({
              type: 'duplicate', tx: b,
              title: 'Mögliche Doppelbuchung',
              sub: `${b.description} · ${formatEUR(Math.abs(b.amount))} am ${formatDate(a.date)} und ${formatDate(b.date)}`
            });
          }
        }
      }
    }
    // Abweichung vom Kategoriedurchschnitt (monatlich)
    const monthlyCat = {};
    for (const t of expenses) {
      const k = monthKey(t.date) + '|' + (t.category || 'Sonstiges');
      monthlyCat[k] = (monthlyCat[k] || 0) + Math.abs(t.amount);
    }
    const months = [...new Set(expenses.map(t => monthKey(t.date)))].sort();
    for (const m of months) {
      const cats = CATEGORIES;
      for (const c of cats) {
        const cur = monthlyCat[m + '|' + c] || 0;
        const prev = months.filter(x => x < m).slice(-3).map(x => monthlyCat[x + '|' + c] || 0);
        if (prev.length >= 2 && prev.some(v => v > 0)) {
          const avg = prev.reduce((a, b) => a + b, 0) / prev.length;
          if (cur > 1.6 * avg && cur - avg > 100) {
            out.push({
              type: 'deviation', tx: null, month: m, category: c,
              title: `Mehr Ausgaben in „${c}"`,
              sub: `${formatEUR(cur)} im ${m} (Ø ${formatEUR(avg)} der Vormonate)`
            });
          }
        }
      }
    }
    return out.slice(0, 20);
  }

  function findSubscriptions(txs) {
    const expenses = txs.filter(t => t.amount < 0);
    const groups = {};
    for (const t of expenses) {
      const key = normalizeDesc(t.description);
      if (!key) continue;
      (groups[key] = groups[key] || []).push(t);
    }
    const subs = [];
    for (const key of Object.keys(groups)) {
      const list = groups[key].sort((a, b) => a.date.localeCompare(b.date));
      if (list.length < 3) continue;
      const amounts = list.map(t => Math.abs(t.amount));
      const median = amounts.slice().sort((a, b) => a - b)[Math.floor(amounts.length / 2)];
      const spread = Math.max(...amounts) - Math.min(...amounts);
      if (spread > median * 0.2 + 1) continue; // Betrag nicht stabil genug
      const dates = list.map(t => new Date(t.date + 'T00:00:00'));
      const intervals = [];
      for (let i = 1; i < dates.length; i++) intervals.push((dates[i] - dates[i - 1]) / 86400000);
      const avgInterval = intervals.reduce((a, b) => a + b, 0) / intervals.length;
      let perYear;
      if (avgInterval <= 40) perYear = 12;        // monatlich
      else if (avgInterval <= 100) perYear = 4;   // vierteljährlich
      else if (avgInterval <= 200) perYear = 2;   // halbjährlich
      else if (avgInterval <= 400) perYear = 1;   // jährlich
      else continue;
      const yearly = Math.round(median * perYear * 100) / 100;
      if (yearly < 20) continue;
      const name = prettify(list[0].description);
      subs.push({ name, key, monthly: Math.round(median * 100) / 100, perYear, yearly, count: list.length });
    }
    return subs.sort((a, b) => b.yearly - a.yearly).slice(0, 12);
  }

  function prettify(s) {
    return String(s || '').toLowerCase().replace(/(^|\s)\S/g, c => c.toUpperCase()).trim() || 'Unbekannt';
  }

  /* ---------------- dummy data (12 months, seeded) ---------------- */

  function generateDummy(seed) {
    seed = seed || 20240131;
    const rnd = mulberry32(seed);
    const pick = (arr) => arr[Math.floor(rnd() * arr.length)];
    const rand = (min, max) => Math.round((min + rnd() * (max - min)) * 100) / 100;
    const txs = [];
    let id = 0;
    const push = (date, amount, description, category) => {
      txs.push({ id: 'd' + (id++), date: isoOf(date), amount: Math.round(amount * 100) / 100, description, category });
    };
    const now = new Date();
    const groceries = ['REWE SAGT DANKE', 'EDEKA MARKT', 'ALDI SUED', 'LIDL', 'NETTO CITY', 'BIO COMPANY', 'WOCHENMARKT BERLIN'];
    const food = ['RESTAURANT LORENZO', 'CAFE ANKER', 'MCDONALDS', 'PIZZERIA DA VINCI', 'DOENER KING', 'SUSHI BAR SAKURA', 'BURGER HOUSE', 'EISCAFE VENEZIA'];
    const fuel = ['SHELL TANKSTELLE', 'ARAL', 'ESSO', 'JET TANKSTELLE', 'AVIA'];
    const transit = ['BVG TICKET', 'DB BAHN AG', 'UBER TRIP', 'TAXI BERLIN'];
    const fun = ['KINO CINESTAR', 'KONZERT FESTIVAL', 'MUSEUM', 'SPIELWAREN', 'STEAM GAMES', 'FREIZEITPARK'];
    const health = ['APOTHEKE AM MARKT', 'ZAHNARZT DR. WEBER', 'ROSSMANN', 'MC FIT', 'OPTIKER', 'ARZT PRAXIS DR. MUELLER'];
    const now0 = new Date(now.getFullYear(), now.getMonth(), 1);
    for (let m = 11; m >= 0; m--) {
      const first = addMonths(now0, -m);
      const y = first.getFullYear(), mo = first.getMonth();
      const on = (day) => new Date(y, mo, Math.min(day, 28));
      push(on(1), 4250.00, 'GEHALT Muster GmbH', INCOME_CATEGORY);
      if (m === 5 || m === 11) push(on(15), rand(300, 600), 'BONUS', INCOME_CATEGORY);
      if (rnd() < 0.15) push(on(Math.floor(rnd() * 20) + 5), rand(50, 250), 'VERKAUF EBAY KLEINANZEIGEN', INCOME_CATEGORY);
      push(on(3), -950.00, 'MIETE WOHNUNG', 'Wohnen');
      push(on(5), -rand(70, 110), 'STADTWERKE STROM', 'Wohnen');
      push(on(7), -rand(25, 45), 'WASSER WERKE', 'Wohnen');
      push(on(10), -39.99, 'TELEKOM MAGENTA', 'Abos');
      push(on(12), -12.99, 'NETFLIX', 'Abos');
      push(on(14), -10.99, 'SPOTIFY ABO', 'Abos');
      push(on(16), -29.99, 'MC FIT FITNESS', 'Gesundheit');
      if (m % 3 === 2) push(on(20), -rand(90, 160), 'VERSICHERUNG HUK', 'Abos');
      push(on(25), -49.00, 'BVG MONATSKARTE', 'Mobilität');
      const nGroc = 5 + Math.floor(rnd() * 3);
      for (let i = 0; i < nGroc; i++) push(on(1 + Math.floor(rnd() * 27)), -rand(18, 95), pick(groceries), 'Lebensmittel');
      const nFood = 3 + Math.floor(rnd() * 3);
      for (let i = 0; i < nFood; i++) push(on(1 + Math.floor(rnd() * 27)), -rand(9, 65), pick(food), 'Freizeit');
      const nFuel = 1 + Math.floor(rnd() * 2);
      for (let i = 0; i < nFuel; i++) push(on(1 + Math.floor(rnd() * 27)), -rand(45, 80), pick(fuel), 'Mobilität');
      const nTransit = Math.floor(rnd() * 4);
      for (let i = 0; i < nTransit; i++) push(on(1 + Math.floor(rnd() * 27)), -rand(3, 60), pick(transit), 'Mobilität');
      const nFun = 1 + Math.floor(rnd() * 3);
      for (let i = 0; i < nFun; i++) push(on(1 + Math.floor(rnd() * 27)), -rand(8, 120), pick(fun), 'Freizeit');
      const nHealth = Math.floor(rnd() * 3);
      for (let i = 0; i < nHealth; i++) push(on(1 + Math.floor(rnd() * 27)), -rand(6, 90), pick(health), 'Gesundheit');
      if (rnd() < 0.7) push(on(1 + Math.floor(rnd() * 27)), -rand(15, 150), pick(['OBI BAUMARKT', 'IKEA', 'AMAZON.DE', 'ZALANDO', 'DECATHLON', 'BUECHER', 'ELEKTRO MARKT']), 'Sonstiges');
    }
    return txs.sort((a, b) => a.date.localeCompare(b.date));
  }

  /* ---------------- export ---------------- */

  function toCSV(txs) {
    const esc = (v) => {
      const s = String(v);
      return /[;"\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
    };
    const lines = ['Datum;Betrag;Verwendungszweck;Kategorie'];
    for (const t of txs) {
      lines.push([formatDate(t.date), (Math.round(t.amount * 100) / 100).toFixed(2).replace('.', ','), esc(t.description), esc(t.category || '')].join(';'));
    }
    return '﻿' + lines.join('\n');
  }

  return {
    CATEGORIES, INCOME_CATEGORY,
    mulberry32, clamp, formatEUR, formatDate, monthKey, yearKey, isoOf,
    parseAmount, parseDate, detectDelimiter, parseCSV, parseCSVWithDelim, parseCSVFile,
    detectColumns, rowsToTransactions,
    normalizeDesc, categorize,
    sumIncome, sumExpense, monthlySeries, byCategory, aggregateByPeriod, periodKey, periodLabel, savingsRate,
    findAnomalies, findSubscriptions, prettify,
    generateDummy, toCSV
  };
});
