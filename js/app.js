/* benking – UI wiring */
(function () {
  'use strict';
  const C = window.BenkingCore;
  const DB = window.BenkingDB;
  const XLSX = window.BenkingXLSX;
  const CH = window.BenkingCharts;
  const Lock = window.BenkingLock;

  const state = {
    txs: [],
    rules: {},
    view: 'overview',
    txFilter: { q: '', category: '', period: 'all' },
    trendPeriod: 'month',
    unlocked: false
  };

  const $ = (sel) => document.querySelector(sel);
  const $$ = (sel) => Array.from(document.querySelectorAll(sel));

  function toast(msg) {
    const t = $('#toast');
    t.textContent = msg;
    t.classList.remove('hidden');
    clearTimeout(t._h);
    t._h = setTimeout(() => t.classList.add('hidden'), 2600);
  }

  function amountHTML(amount) {
    const cls = amount >= 0 ? 'income' : 'expense';
    const sign = amount >= 0 ? '+' : '−';
    const abs = Math.abs(amount);
    const op = C.clamp(0.35 + Math.min(1, abs / 500) * 0.65, 0.35, 1);
    return `<span class="amount ${cls}" style="opacity:${op.toFixed(2)}">${sign}${C.formatEUR(abs).replace('€', '€')}</span>`;
  }

  function catInitial(cat) {
    const map = { Wohnen: 'W', Lebensmittel: 'L', Mobilität: 'M', Freizeit: 'F', Gesundheit: 'G', Abos: 'A', Sonstiges: 'S', Einkommen: 'E' };
    return map[cat] || '?';
  }

  function groupByDay(txs) {
    const groups = [];
    let cur = null;
    for (const t of txs) {
      if (!cur || cur.date !== t.date) {
        cur = { date: t.date, items: [] };
        groups.push(cur);
      }
      cur.items.push(t);
    }
    return groups;
  }

  function txRowHTML(t) {
    return `<div class="tx-row" data-id="${t.id}">
      <div class="tx-icon">${catInitial(t.category)}</div>
      <div class="tx-main">
        <div class="tx-desc">${esc(t.description)}</div>
        <div class="tx-cat">${esc(t.category || 'Sonstiges')}</div>
      </div>
      ${amountHTML(t.amount)}
    </div>`;
  }

  function esc(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }

  /* ---------------- data loading ---------------- */

  async function reload() {
    state.txs = await DB.getAllTransactions();
    state.rules = await DB.getRules();
    renderAll();
  }

  function renderAll() {
    renderOverview();
    renderTransactions();
    renderCategories();
    renderTrends();
  }

  /* ---------------- views ---------------- */

  function renderOverview() {
    const txs = state.txs;
    const saldo = txs.reduce((a, t) => a + t.amount, 0);
    $('#ov-saldo').textContent = C.formatEUR(saldo);
    const nowKey = C.isoOf(new Date()).slice(0, 7);
    const month = txs.filter(t => t.date.slice(0, 7) === nowKey);
    $('#ov-income').textContent = '+' + C.formatEUR(C.sumIncome(month));
    $('#ov-expense').textContent = '−' + C.formatEUR(C.sumExpense(month));
    $('#ov-minichart').innerHTML = CH.barChart(C.monthlySeries(txs, 6), { width: 320, height: 130 });

    const anomalies = C.findAnomalies(txs);
    $('#ov-anomalies').innerHTML = anomalies.length
      ? anomalies.slice(0, 3).map(a => `<div class="anomaly-item ${a.type === 'duplicate' ? 'warn' : ''}"><div class="a-title">${esc(a.title)}</div><div class="a-sub">${esc(a.sub)}</div></div>`).join('')
      : '<div class="empty-note">Keine Auffälligkeiten erkannt.</div>';

    $('#ov-last').innerHTML = txs.length
      ? txs.slice(0, 5).map(txRowHTML).join('')
      : '<div class="empty-note">Noch keine Daten. Importiere eine Datei oder lade Dummy-Daten.</div>';
    bindTxRows($('#ov-last'));
  }

  function filteredTxs() {
    let txs = state.txs;
    const f = state.txFilter;
    if (f.q) {
      const q = f.q.toLowerCase();
      txs = txs.filter(t => t.description.toLowerCase().includes(q));
    }
    if (f.category) txs = txs.filter(t => (t.category || 'Sonstiges') === f.category);
    const now = new Date();
    const nowKey = C.isoOf(now).slice(0, 7);
    if (f.period === 'month') txs = txs.filter(t => t.date.slice(0, 7) === nowKey);
    else if (f.period === 'lastmonth') {
      const lm = C.isoOf(new Date(now.getFullYear(), now.getMonth() - 1, 1)).slice(0, 7);
      txs = txs.filter(t => t.date.slice(0, 7) === lm);
    } else if (f.period === 'year') txs = txs.filter(t => t.date.slice(0, 4) === String(now.getFullYear()));
    return txs;
  }

  function renderTransactions() {
    const txs = filteredTxs();
    const groups = groupByDay(txs);
    const el = $('#tx-list');
    if (!txs.length) {
      el.innerHTML = '<div class="empty-note">Keine Transaktionen gefunden.</div>';
      return;
    }
    el.innerHTML = groups.map(g => {
      const d = new Date(g.date + 'T00:00:00');
      const label = d.toLocaleDateString('de-DE', { weekday: 'long', day: '2-digit', month: '2-digit', year: 'numeric' });
      return `<div class="tx-group-label">${esc(label)}</div>` + g.items.map(txRowHTML).join('');
    }).join('');
    bindTxRows(el);

    const catSel = $('#tx-filter-category');
    const current = catSel.value;
    const cats = [''].concat(C.CATEGORIES, [C.INCOME_CATEGORY]);
    catSel.innerHTML = cats.map(c => `<option value="${esc(c)}">${c ? esc(c) : 'Alle Kategorien'}</option>`).join('');
    catSel.value = current;
  }

  function renderCategories() {
    const cats = C.byCategory(state.txs);
    const total = cats.reduce((a, c) => a + c.sum, 0);
    const el = $('#cat-bars');
    if (!cats.length) { el.innerHTML = '<div class="empty-note">Keine Ausgaben vorhanden.</div>'; return; }
    el.innerHTML = cats.map(c => {
      const pct = total ? (c.sum / total) * 100 : 0;
      const w = total ? Math.max(2, (c.sum / cats[0].sum) * 100) : 0;
      return `<div class="cat-row" data-cat="${esc(c.category)}">
        <span class="cat-name">${esc(c.category)}</span>
        <span class="cat-track"><span class="cat-fill" style="width:${w.toFixed(1)}%"></span></span>
        <span class="cat-val">${C.formatEUR(c.sum)} · ${pct.toFixed(0)}%</span>
      </div>`;
    }).join('');
    $$('#cat-bars .cat-row').forEach(row => row.addEventListener('click', () => {
      state.txFilter.category = row.dataset.cat;
      state.txFilter.period = 'all';
      $('#tx-filter-period').value = 'all';
      switchView('transactions');
    }));
  }

  function renderTrends() {
    const period = state.trendPeriod;
    const series = C.aggregateByPeriod(state.txs, period);
    $('#tr-chart').innerHTML = series.length
      ? CH.barChart(series.slice(-18), { width: 340, height: 180 })
      : '<div class="empty-note">Keine Daten.</div>';

    const year = String(new Date().getFullYear());
    const yearTxs = state.txs.filter(t => t.date.slice(0, 4) === year && t.amount < 0);
    const cats = C.byCategory(yearTxs);
    const pieEl = $('#tr-pie');
    if (cats.length) {
      const total = cats.reduce((a, c) => a + c.sum, 0);
      const d = CH.donut(cats.map(c => ({ label: c.category, value: c.sum })), { center: C.formatEUR(total), centerSub: 'Ausgaben ' + year });
      pieEl.innerHTML = `<div>${d.svg}</div><div class="pie-legend">` + cats.map((c, i) =>
        `<div class="row"><span class="swatch" style="background:${d.colors[i]}"></span>${esc(c.category)}<span class="val">${C.formatEUR(c.sum)}</span></div>`).join('') + `</div>`;
    } else {
      pieEl.innerHTML = '<div class="empty-note">Keine Ausgaben in diesem Jahr.</div>';
    }

    const income = C.sumIncome(state.txs);
    const expense = C.sumExpense(state.txs);
    const months = new Set(state.txs.map(t => t.date.slice(0, 7))).size || 1;
    const kpis = [
      { label: 'Saldo gesamt', val: C.formatEUR(income - expense) },
      { label: 'Sparquote', val: C.savingsRate(income, expense) + ' %' },
      { label: 'Ø Ausgaben / Monat', val: C.formatEUR(expense / months) },
      { label: 'Ø Einnahmen / Monat', val: C.formatEUR(income / months) }
    ];
    $('#tr-kpis').innerHTML = kpis.map(k => `<div class="kpi"><div class="k-label">${k.label}</div><div class="k-val">${esc(k.val)}</div></div>`).join('');

    const subs = C.findSubscriptions(state.txs);
    $('#tr-subscriptions').innerHTML = subs.length
      ? subs.map(s => `<div class="anomaly-item"><div class="a-title">${esc(s.name)}</div><div class="a-sub">${C.formatEUR(s.monthly)}/Monat · kostet ${C.formatEUR(s.yearly)}/Jahr</div></div>`).join('')
      : '<div class="empty-note">Keine wiederkehrenden Abos gefunden.</div>';
  }

  /* ---------------- modal / detail ---------------- */

  function bindTxRows(container) {
    container.querySelectorAll('.tx-row').forEach(row => {
      row.addEventListener('click', () => openDetail(row.dataset.id));
    });
  }

  function openDetail(id) {
    const t = state.txs.find(x => x.id === id);
    if (!t) return;
    $('#modal-title').textContent = 'Transaktion';
    const cats = [C.INCOME_CATEGORY].concat(C.CATEGORIES);
    $('#modal-body').innerHTML = `
      <div class="detail-amount">${amountHTML(t.amount)}</div>
      <div class="detail-row"><span class="lbl">Datum</span><span>${C.formatDate(t.date)}</span></div>
      <div class="detail-row"><span class="lbl">Verwendungszweck</span><span>${esc(t.description)}</span></div>
      <div class="detail-row"><span class="lbl">Kategorie</span>
        <select id="detail-cat" class="input">${cats.map(c => `<option value="${esc(c)}" ${c === (t.category || 'Sonstiges') ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select>
      </div>
      <button class="btn" id="detail-save">Speichern</button>`;
    $('#modal').classList.remove('hidden');
    $('#detail-save').addEventListener('click', async () => {
      const newCat = $('#detail-cat').value;
      t.category = newCat;
      await DB.putTransaction(t);
      if (C.normalizeDesc(t.description)) {
        state.rules[C.normalizeDesc(t.description)] = newCat;
        await DB.saveRule(C.normalizeDesc(t.description), newCat);
      }
      closeModal();
      await reload();
      toast('Kategorie gespeichert – wird für künftige Importe übernommen');
    });
  }

  function closeModal() { $('#modal').classList.add('hidden'); }

  /* ---------------- import ---------------- */

  async function importFile(file) {
    if (!file) return;
    const name = file.name.toLowerCase();
    if (name.endsWith('.pdf')) { await importReceiptPDF(file); return; }
    let rows;
    try {
      if (name.endsWith('.xlsx') || name.endsWith('.xlsm')) {
        const buf = await file.arrayBuffer();
        rows = await XLSX.readXLSX(buf);
      } else {
        const text = await file.text();
        const res = C.rowsToTransactions(C.parseCSVWithDelim(text, C.detectDelimiter(text.slice(0, 4000))));
        rows = null;
        await finishImport(res.transactions, res.skipped, file.name);
        return;
      }
      const res = C.rowsToTransactions(rows);
      await finishImport(res.transactions, res.skipped, file.name);
    } catch (e) {
      console.error(e);
      toast('Import fehlgeschlagen: ' + e.message);
    }
  }

  async function importReceiptPDF(file) {
    try {
      const buf = await file.arrayBuffer();
      const text = await window.BenkingPDF.extractText(buf);
      const r = window.BenkingReceipt.parseReceipt(text);
      if (!r) { toast('Kein Kassenbon erkannt (kein Datum/Gesamtbetrag gefunden)'); return; }
      const auto = C.categorize(r.description, state.rules);
      if (auto !== 'Sonstiges') r.category = auto;
      await DB.addTransactions([r]);
      await reload();
      toast(`Kassenbon importiert: ${r.description} · ${C.formatEUR(-r.amount)} · ${r.category}`);
    } catch (e) {
      console.error(e);
      toast('PDF konnte nicht gelesen werden: ' + e.message);
    }
  }

  async function finishImport(transactions, skipped, fileName) {
    if (!transactions.length) { toast('Keine gültigen Buchungen in ' + fileName + ' gefunden'); return; }
    for (const t of transactions) t.category = C.categorize(t.description, state.rules);
    await DB.addTransactions(transactions);
    await reload();
    const cats = {};
    for (const t of transactions) cats[t.category] = (cats[t.category] || 0) + 1;
    const top = Object.entries(cats).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([k, v]) => `${k}: ${v}`).join(', ');
    toast(`${transactions.length} Buchungen importiert${skipped ? ` (${skipped} übersprungen)` : ''}${top ? ' · ' + top : ''}`);
  }

  async function loadSharedFile() {
    // Service worker caches a file received via the OS share sheet
    if (!('caches' in window)) return;
    try {
      const cache = await caches.open('benking-share');
      const res = await cache.match('/share-target');
      if (res) {
        await cache.delete('/share-target');
        const file = await res.blob().then(b => new File([b], res.headers.get('x-file-name') || 'import.csv'));
        await importFile(file);
      }
    } catch (e) { /* ignore */ }
  }

  /* ---------------- export ---------------- */

  function download(name, content, type) {
    const blob = new Blob([content], { type });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function exportCSV() {
    download('benking-backup.csv', C.toCSV(state.txs), 'text/csv;charset=utf-8');
    toast('CSV-Backup exportiert');
  }

  async function exportJSON() {
    const data = {
      app: 'benking', exportedAt: new Date().toISOString(),
      transactions: state.txs, rules: state.rules
    };
    download('benking-backup.json', JSON.stringify(data, null, 2), 'application/json');
    toast('JSON-Backup exportiert');
  }

  /* ---------------- tabs ---------------- */

  function switchView(name) {
    state.view = name;
    $$('.view').forEach(v => v.classList.add('hidden'));
    $('#view-' + name).classList.remove('hidden');
    $$('.tab').forEach(t => t.classList.toggle('active', t.dataset.view === name));
    if (name === 'overview') renderOverview();
    if (name === 'transactions') renderTransactions();
    if (name === 'categories') renderCategories();
    if (name === 'trends') renderTrends();
    $('#content').scrollTop = 0;
  }

  /* ---------------- lock screen ---------------- */

  let pinBuffer = '';

  function showLock() {
    $('#lock-screen').classList.remove('hidden');
    $('#app').classList.add('hidden');
    pinBuffer = '';
    updatePinDots();
    Lock.bioAvailable().then(ok => {
      $('#pin-bio').classList.toggle('hidden', !(ok && state.bioEnabled));
    });
  }

  function updatePinDots() {
    $$('#pin-dots span').forEach((d, i) => d.classList.toggle('filled', i < pinBuffer.length));
  }

  async function tryUnlock() {
    if (await Lock.verifyPin(pinBuffer)) {
      state.unlocked = true;
      $('#lock-screen').classList.add('hidden');
      $('#app').classList.remove('hidden');
    } else {
      $('#lock-error').classList.remove('hidden');
      pinBuffer = '';
      updatePinDots();
    }
  }

  function wireLock() {
    $('#pin-pad').addEventListener('click', async (e) => {
      const btn = e.target.closest('button');
      if (!btn) return;
      const d = btn.dataset.digit;
      if (d === 'del') { pinBuffer = pinBuffer.slice(0, -1); updatePinDots(); return; }
      if (d === 'bio') {
        try {
          if (await Lock.verifyBio()) {
            state.unlocked = true;
            $('#lock-screen').classList.add('hidden');
            $('#app').classList.remove('hidden');
          } else toast('Biometrische Authentifizierung fehlgeschlagen');
        } catch (err) { toast('Biometrie nicht verfügbar'); }
        return;
      }
      pinBuffer += d;
      updatePinDots();
      if (pinBuffer.length >= 4) await tryUnlock();
    });
  }

  /* ---------------- settings ---------------- */

  async function wireSettings() {
    $('#btn-import').addEventListener('click', () => $('#file-input').click());
    $('#file-input').addEventListener('change', (e) => {
      importFile(e.target.files[0]);
      e.target.value = '';
    });
    $('#btn-export-csv').addEventListener('click', exportCSV);
    $('#btn-export-json').addEventListener('click', exportJSON);
    $('#btn-dummy').addEventListener('click', async () => {
      const has = state.txs.length > 0;
      if (has && !confirm('Vorhandene Daten werden durch Dummy-Daten ersetzt. Fortfahren?')) return;
      if (has) await DB.clearTransactions();
      const txs = C.generateDummy(20240131);
      await DB.addTransactions(txs);
      await reload();
      toast(txs.length + ' Dummy-Buchungen (12 Monate) geladen');
    });
    $('#btn-wipe').addEventListener('click', async () => {
      if (!confirm('Wirklich ALLE Daten löschen? Das kann nicht rückgängig gemacht werden.')) return;
      await DB.wipeAll();
      state.rules = {};
      await reload();
      toast('Alle Daten gelöscht');
    });

    const toggleLock = $('#toggle-lock');
    toggleLock.checked = await Lock.isEnabled();
    state.bioEnabled = (await DB.getMeta('bioEnabled')) === true;
    $('#toggle-bio').checked = state.bioEnabled;

    toggleLock.addEventListener('change', async () => {
      if (toggleLock.checked) {
        $('#pin-setup').classList.remove('hidden');
      } else {
        if (!confirm('App-Sperre deaktivieren?')) { toggleLock.checked = true; return; }
        await Lock.disable();
        $('#pin-setup').classList.add('hidden');
        state.bioEnabled = false;
        $('#toggle-bio').checked = false;
        toast('App-Sperre deaktiviert');
      }
    });

    $('#btn-save-pin').addEventListener('click', async () => {
      const p1 = $('#pin-new').value, p2 = $('#pin-confirm').value;
      if (p1 !== p2) { toast('PINs stimmen nicht überein'); return; }
      try {
        await Lock.setupPin(p1);
        $('#pin-new').value = $('#pin-confirm').value = '';
        $('#pin-setup').classList.add('hidden');
        toast('PIN gespeichert – App-Sperre aktiv');
      } catch (e) { toast(e.message); }
    });

    $('#toggle-bio').addEventListener('change', async () => {
      const on = $('#toggle-bio').checked;
      if (on) {
        if (!(await Lock.isEnabled())) { $('#toggle-bio').checked = false; toast('Zuerst PIN-Sperre aktivieren'); return; }
        try {
          await Lock.enableBio();
          state.bioEnabled = true;
          toast('Biometrie aktiviert');
        } catch (e) {
          $('#toggle-bio').checked = false;
          toast('Biometrie nicht verfügbar: ' + e.message);
        }
      } else {
        await DB.setMeta('bioEnabled', false);
        state.bioEnabled = false;
      }
    });
  }

  /* ---------------- boot ---------------- */

  async function boot() {
    wireLock();
    $('#modal-close').addEventListener('click', closeModal);
    $('#modal').addEventListener('click', (e) => { if (e.target.id === 'modal') closeModal(); });
    $$('.tab').forEach(t => t.addEventListener('click', () => switchView(t.dataset.view)));

    $('#tx-search').addEventListener('input', (e) => { state.txFilter.q = e.target.value; renderTransactions(); });
    $('#tx-filter-category').addEventListener('change', (e) => { state.txFilter.category = e.target.value; renderTransactions(); });
    $('#tx-filter-period').addEventListener('change', (e) => { state.txFilter.period = e.target.value; renderTransactions(); });
    $('#tr-period').addEventListener('change', (e) => { state.trendPeriod = e.target.value; renderTrends(); });

    await wireSettings();
    await reload();

    const enabled = await Lock.isEnabled();
    if (enabled) showLock();
    else { $('#app').classList.remove('hidden'); }

    await loadSharedFile();

    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('sw.js').catch(() => {});
    }
  }

  document.addEventListener('DOMContentLoaded', boot);
})();
