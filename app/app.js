'use strict';

/* ---------- Speicher ---------- */
const STORE_KEY = 'kopfschmerz-tagebuch.v1';

function defaultData() {
  return { version: 1, entries: {}, meds: [] };
}

function load() {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    if (!raw) return defaultData();
    const d = JSON.parse(raw);
    return { ...defaultData(), ...d };
  } catch (e) {
    console.error(e);
    return defaultData();
  }
}

let data = load();
function save() {
  localStorage.setItem(STORE_KEY, JSON.stringify(data));
}

/* ---------- Datum ---------- */
const MONTHS = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli',
  'August', 'September', 'Oktober', 'November', 'Dezember'];
const WEEKDAYS = ['Sonntag', 'Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag'];

const pad = (n) => String(n).padStart(2, '0');
const isoDate = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const parseIso = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const todayIso = () => isoDate(new Date());
const daysInMonth = (y, m) => new Date(y, m + 1, 0).getDate();
const fmtLong = (s) => { const d = parseIso(s); return `${WEEKDAYS[d.getDay()]}, ${d.getDate()}. ${MONTHS[d.getMonth()]} ${d.getFullYear()}`; };

const now = new Date();
let calY = now.getFullYear(), calM = now.getMonth();
let statY = calY, statM = calM;

/* ---------- Helfer ---------- */
const $ = (sel) => document.querySelector(sel);
function el(tag, attrs = {}, ...children) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'class') e.className = v;
    else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (v === true) e.setAttribute(k, '');
    else if (v !== false && v != null) e.setAttribute(k, v);
  }
  for (const c of children.flat()) {
    if (c == null || c === false) continue;
    e.append(c instanceof Node ? c : document.createTextNode(String(c)));
  }
  return e;
}
const uid = () => Math.random().toString(36).slice(2, 10);
const medById = (id) => data.meds.find((m) => m.id === id) || (data.archivedMeds || []).find((m) => m.id === id);

/* ---------- Kalender ---------- */
const FIELD_OF = { headacheType: 'type' };

function pointsFor(entry) {
  const pts = [];
  for (const [group, colors] of Object.entries(DOT_STYLE.POINTS)) {
    const v = entry[FIELD_OF[group] || group];
    const ids = Array.isArray(v) ? v : v == null ? [] : [v];
    for (const id of ids) if (colors[id]) pts.push({ color: colors[id], label: optLabel(group, id), square: DOT_STYLE.squareGroups.includes(group) });
  }
  return pts.slice(0, DOT_STYLE.maxPoints);
}

function ringFor(entry) {
  return DOT_STYLE.RING.filter((r) => r.test(entry));
}

function ringGradient(segs) {
  const n = segs.length, gap = n > 1 ? 4 : 0, step = 360 / n, parts = [];
  segs.forEach((r, i) => {
    const a = i * step, b = (i + 1) * step - gap;
    parts.push(`${r.color} ${a}deg ${b}deg`);
    if (gap) parts.push(`transparent ${b}deg ${(i + 1) * step}deg`);
  });
  return `conic-gradient(${parts.join(', ')})`;
}

function buildDot({ fill, ring, ringSegs = [], points = [], small, thin }) {
  const outer = el('span', { class: 'dot' + (small ? ' small' : '') + (thin ? ' thin' : '') });
  if (ringSegs.length) outer.style.background = ringGradient(ringSegs);
  else if (ring) outer.style.background = ring;
  const inner = el('span', { class: 'dot-inner' + (ringSegs.length || ring ? '' : ' no-ring') });
  inner.style.background = fill;
  if (points.length) {
    inner.classList.add(points.length > 9 ? 'p16' : points.length > 4 ? 'p9' : 'p4');
    points.forEach((p) => {
      const m = el('span', { class: 'pt' + (p.square ? ' sq' : ''), title: p.label });
      m.style.background = p.color;
      inner.append(m);
    });
  }
  outer.append(inner);
  return outer;
}

function dotFor(entry) {
  if (!entry) return buildDot({ fill: '#fff', ring: DOT_STYLE.undocumented.ring, thin: true });
  return buildDot({
    fill: entry.headache ? DOT_STYLE.headache.fill : DOT_STYLE.free.fill,
    ringSegs: ringFor(entry),
    points: pointsFor(entry),
  });
}

function renderCalendar() {
  $('#month-label').textContent = `${MONTHS[calM]} ${calY}`;
  const cal = $('#calendar');
  cal.innerHTML = '';
  const first = new Date(calY, calM, 1);
  const offset = (first.getDay() + 6) % 7; // Montag zuerst
  for (let i = 0; i < offset; i++) cal.append(el('span', { class: 'day empty' }));
  const today = todayIso();
  for (let d = 1; d <= daysInMonth(calY, calM); d++) {
    const iso = `${calY}-${pad(calM + 1)}-${pad(d)}`;
    const entry = data.entries[iso];
    const future = iso > today;
    const btn = el('button', {
      class: 'day' + (iso === today ? ' today' : '') + (future ? ' future' : ''),
      disabled: future,
      'aria-label': fmtLong(iso),
      onclick: () => openDay(iso),
    }, el('span', { class: 'num' }, d), dotFor(entry));
    cal.append(btn);
  }
  renderLegend();
  renderMonthSummary();
}

function renderLegend() {
  const lg = $('#legend');
  lg.innerHTML = '';
  const row = (title, items) => el('div', { class: 'legend-row' },
    el('span', { class: 'legend-title' }, title), ...items);
  const item = (dot, label) => el('span', { class: 'legend-item' }, dot, label);
  const pt = (color, sq) => { const s = el('span', { class: 'pt solo' + (sq ? ' sq' : '') }); s.style.background = color; return s; };

  lg.append(row('Tag', [
    item(buildDot({ fill: '#fff', ring: DOT_STYLE.undocumented.ring, small: true, thin: true }), DOT_STYLE.undocumented.label),
    item(buildDot({ fill: DOT_STYLE.free.fill, small: true }), DOT_STYLE.free.label),
    item(buildDot({ fill: DOT_STYLE.headache.fill, ring: '#c7ccd6', small: true }), DOT_STYLE.headache.label),
  ]));
  lg.append(row('Ring', DOT_STYLE.RING.map((r) =>
    item(buildDot({ fill: '#fff', ringSegs: [r], small: true }), r.label))));
  for (const [group, colors] of Object.entries(DOT_STYLE.POINTS)) {
    const entries = Object.entries(colors);
    if (!entries.length) continue;
    const seen = new Set();
    const items = [];
    for (const [id, c] of entries) {
      if (seen.has(c)) continue; // gleiche Farbe nur einmal zeigen
      seen.add(c);
      items.push(item(pt(c, DOT_STYLE.squareGroups.includes(group)), optLabel(group, isNaN(id) ? id : Number(id))));
    }
    lg.append(row(GROUP_TITLES[group] || group, items));
  }
}
const GROUP_TITLES = { intensity: 'Stärke', headacheType: 'Art', impairment: 'Beeinträchtigung',
  symptoms: 'Symptome', wellbeing: 'Sonstiges', triggers: 'Auslöser' };

function renderMonthSummary() {
  const s = monthStats(calY, calM);
  $('#month-summary').innerHTML = '';
  $('#month-summary').append(
    statBox(s.headacheDays, 'Kopfschmerztage'),
    statBox(s.migraineDays, 'Migränetage'),
    statBox(s.medDays, 'Medikamententage'),
  );
}
const statBox = (n, label, warn) =>
  el('div', { class: 'stat' + (warn ? ' warn' : '') }, el('strong', {}, n), el('span', {}, label));

/* ---------- Tageseintrag ---------- */
let draft = null;
let draftDate = null;

function emptyEntry() {
  return {
    headache: null, type: null, intensity: null, start: '', duration: '', allDay: false,
    location: [], quality: [], symptoms: [], impairment: null, triggers: [],
    meds: [], wellbeing: [], sleep: '', mood: null, note: '',
  };
}

function openDay(iso) {
  draftDate = iso;
  const existing = data.entries[iso];
  draft = existing ? { ...emptyEntry(), ...structuredClone(existing) } : emptyEntry();
  $('#day-title').textContent = fmtLong(iso);
  $('#day-delete').hidden = !existing;
  renderEditor();
  $('#day-dialog').showModal();
  $('#day-body').scrollTop = 0;
}

function section(title, ...content) {
  return el('fieldset', { class: 'section' }, el('legend', {}, title), ...content);
}

function singleChips(group, key, opts = {}) {
  return el('div', { class: 'chips' + (opts.big ? ' big' : '') },
    OPTIONS[group].map((o) => el('button', {
      type: 'button',
      class: 'chip' + (draft[key] === o.id ? ' on' : ''),
      'aria-pressed': String(draft[key] === o.id),
      onclick: () => { draft[key] = draft[key] === o.id ? null : o.id; renderEditor(); },
    }, o.label)));
}

function multiChips(group, key) {
  return el('div', { class: 'chips' },
    OPTIONS[group].map((o) => {
      const on = draft[key].includes(o.id);
      return el('button', {
        type: 'button',
        class: 'chip' + (on ? ' on' : ''),
        'aria-pressed': String(on),
        onclick: () => {
          draft[key] = on ? draft[key].filter((x) => x !== o.id) : [...draft[key], o.id];
          renderEditor();
        },
      }, o.label);
    }));
}

function medsSection() {
  const wrap = el('div', { class: 'meds' });
  if (!data.meds.length) {
    wrap.append(el('p', { class: 'hint' }, 'Noch keine Medikamente angelegt.'));
  }
  for (const m of data.meds) {
    const taken = draft.meds.find((x) => x.medId === m.id);
    const row = el('div', { class: 'med-row' + (taken ? ' on' : '') });
    row.append(el('button', {
      type: 'button', class: 'chip' + (taken ? ' on' : ''),
      onclick: () => {
        if (taken) draft.meds = draft.meds.filter((x) => x !== taken);
        else draft.meds.push({ medId: m.id, count: 1, time: '', effect: null });
        renderEditor();
      },
    }, m.name));
    if (taken) {
      row.append(el('div', { class: 'med-detail' },
        el('div', { class: 'stepper' },
          el('button', { type: 'button', onclick: () => { taken.count = Math.max(1, taken.count - 1); renderEditor(); } }, '−'),
          el('span', {}, `${taken.count}×`),
          el('button', { type: 'button', onclick: () => { taken.count++; renderEditor(); } }, '+')),
        el('input', { type: 'time', value: taken.time, 'aria-label': 'Uhrzeit erste Einnahme',
          onchange: (e) => { taken.time = e.target.value; } }),
        el('div', { class: 'chips mini' }, el('span', { class: 'mini-label' }, 'Wirkung:'),
          OPTIONS.effect.map((o) => el('button', {
            type: 'button', class: 'chip' + (taken.effect === o.id ? ' on' : ''),
            onclick: () => { taken.effect = taken.effect === o.id ? null : o.id; renderEditor(); },
          }, o.label)))));
    }
    wrap.append(row);
  }
  const input = el('input', { placeholder: 'Neues Medikament …' });
  const cat = el('select', {}, OPTIONS.medCategory.map((c) => el('option', { value: c.id }, c.label)));
  wrap.append(el('div', { class: 'row-form' }, input, cat,
    el('button', { type: 'button', class: 'secondary', onclick: () => {
      const name = input.value.trim();
      if (!name) return;
      const m = { id: uid(), name, category: cat.value };
      data.meds.push(m); save();
      draft.meds.push({ medId: m.id, count: 1, time: '', effect: null });
      renderEditor();
    } }, '+')));
  return wrap;
}

function renderEditor() {
  const body = $('#day-body');
  const scroll = body.scrollTop;
  body.innerHTML = '';

  body.append(section('Hattest du heute Kopfschmerzen?',
    el('div', { class: 'chips big' },
      el('button', { type: 'button', class: 'chip' + (draft.headache === false ? ' on' : ''),
        onclick: () => { draft.headache = false; renderEditor(); } }, 'Nein, kopfschmerzfrei'),
      el('button', { type: 'button', class: 'chip' + (draft.headache === true ? ' on' : ''),
        onclick: () => { draft.headache = true; renderEditor(); } }, 'Ja'))));

  if (draft.headache) {
    body.append(
      section('Art', singleChips('headacheType', 'type')),
      section('Stärke', singleChips('intensity', 'intensity', { big: true })),
      section('Zeitraum',
        el('div', { class: 'grid2' },
          el('label', {}, 'Beginn', el('input', { type: 'time', value: draft.start,
            onchange: (e) => { draft.start = e.target.value; } })),
          el('label', {}, 'Dauer (Std.)', el('input', { type: 'number', min: 0, max: 72, step: 0.5,
            inputmode: 'decimal', value: draft.duration, disabled: draft.allDay,
            onchange: (e) => { draft.duration = e.target.value; } }))),
        el('label', { class: 'check' }, el('input', { type: 'checkbox', checked: draft.allDay,
          onchange: (e) => { draft.allDay = e.target.checked; renderEditor(); } }), 'den ganzen Tag')),
      section('Wo?', multiChips('location', 'location')),
      section('Wie fühlt es sich an?', multiChips('quality', 'quality')),
      section('Begleitsymptome', multiChips('symptoms', 'symptoms')),
      section('Beeinträchtigung im Alltag', singleChips('impairment', 'impairment')),
      section('Akutmedikamente', medsSection()),
      section('Mögliche Auslöser', multiChips('triggers', 'triggers')),
    );
  }

  if (draft.headache !== null) {
    body.append(
      section('Sonstiges', multiChips('wellbeing', 'wellbeing')),
      section('Schlaf & Stimmung',
        el('label', {}, 'Schlaf letzte Nacht (Std.)', el('input', { type: 'number', min: 0, max: 24, step: 0.5,
          inputmode: 'decimal', value: draft.sleep, onchange: (e) => { draft.sleep = e.target.value; } })),
        el('div', { class: 'mood-label' }, 'Stimmung'),
        singleChips('mood', 'mood', { big: true })),
      section('Notiz', el('textarea', { rows: 3, placeholder: 'Freitext …',
        oninput: (e) => { draft.note = e.target.value; } }, draft.note)),
    );
  }
  body.scrollTop = scroll;
}

$('#day-form').addEventListener('submit', (e) => {
  if (draft.headache === null) {
    e.preventDefault();
    alert('Bitte zuerst angeben, ob du Kopfschmerzen hattest.');
    return;
  }
  const entry = structuredClone(draft);
  if (!entry.headache) {
    // Kopfschmerz-spezifische Felder verwerfen
    Object.assign(entry, { type: null, intensity: null, start: '', duration: '', allDay: false,
      location: [], quality: [], symptoms: [], impairment: null, triggers: [], meds: [] });
  }
  entry.updated = new Date().toISOString();
  data.entries[draftDate] = entry;
  save();
  renderAll();
});
$('#day-cancel').addEventListener('click', () => $('#day-dialog').close());
$('#day-delete').addEventListener('click', () => {
  if (!confirm('Eintrag für diesen Tag löschen?')) return;
  delete data.entries[draftDate];
  save();
  $('#day-dialog').close();
  renderAll();
});

/* ---------- Statistik ---------- */
const LIMITED_CATS = OPTIONS.medCategory.filter((c) => c.limit).map((c) => c.id);
const SPECIFIC_CATS = OPTIONS.medCategory.filter((c) => c.limit === 10).map((c) => c.id);

function monthStats(y, m) {
  const prefix = `${y}-${pad(m + 1)}-`;
  const days = Object.entries(data.entries).filter(([k]) => k.startsWith(prefix)).map(([, v]) => v);
  const ha = days.filter((e) => e.headache);
  const catDays = {};
  let medDays = 0, specificDays = 0, limitedDays = 0, doses = 0;
  for (const e of days) {
    if (!e.meds || !e.meds.length) continue;
    medDays++;
    const cats = new Set(e.meds.map((x) => (medById(x.medId) || {}).category || 'andere'));
    e.meds.forEach((x) => { doses += x.count || 1; });
    cats.forEach((c) => { catDays[c] = (catDays[c] || 0) + 1; });
    if ([...cats].some((c) => SPECIFIC_CATS.includes(c))) specificDays++;
    if ([...cats].some((c) => LIMITED_CATS.includes(c))) limitedDays++;
  }
  const count = (key) => {
    const c = {};
    ha.forEach((e) => (e[key] || []).forEach((id) => { c[id] = (c[id] || 0) + 1; }));
    return Object.entries(c).sort((a, b) => b[1] - a[1]);
  };
  const withInt = ha.filter((e) => e.intensity);
  const withDur = ha.filter((e) => e.duration !== '' && e.duration != null && !e.allDay);
  return {
    total: daysInMonth(y, m),
    documented: days.length,
    freeDays: days.filter((e) => !e.headache).length,
    headacheDays: ha.length,
    migraineDays: ha.filter((e) => e.type === 'migraene' || e.type === 'migraene_aura').length,
    auraDays: ha.filter((e) => e.type === 'migraene_aura' || (e.symptoms || []).some((s) => s.startsWith('aura'))).length,
    severeDays: ha.filter((e) => e.intensity >= 3).length,
    impairedDays: ha.filter((e) => e.impairment >= 2).length,
    missedDays: days.filter((e) => (e.wellbeing || []).includes('arbeit_ausfall')).length,
    menstruationDays: days.filter((e) => (e.wellbeing || []).includes('menstruation')).length,
    avgIntensity: withInt.length ? withInt.reduce((s, e) => s + e.intensity, 0) / withInt.length : null,
    avgDuration: withDur.length ? withDur.reduce((s, e) => s + Number(e.duration), 0) / withDur.length : null,
    medDays, specificDays, limitedDays, doses, catDays,
    triggers: count('triggers'),
    symptoms: count('symptoms'),
    types: Object.entries(ha.reduce((c, e) => { const t = e.type || 'unklar'; c[t] = (c[t] || 0) + 1; return c; }, {})),
  };
}

function overuseWarning(s) {
  if (s.specificDays >= 10 || s.limitedDays >= 15) {
    return 'Achtung: Die Akutmedikation lag in diesem Monat im Bereich, in dem ein Kopfschmerz durch Medikamenten-Übergebrauch entstehen kann (Triptane/Kombipräparate/Opioide an ≥ 10 Tagen bzw. Schmerzmittel an ≥ 15 Tagen). Bitte sprich mit deiner Ärztin oder deinem Arzt.';
  }
  if (s.limitedDays >= 8) {
    return 'Hinweis: Du hast an vielen Tagen Akutmedikamente genommen. Behalte die 10-Tage-Regel im Blick.';
  }
  return null;
}

function renderStats() {
  $('#stats-label').textContent = `${MONTHS[statM]} ${statY}`;
  const s = monthStats(statY, statM);
  const c = $('#stats-content');
  c.innerHTML = '';
  const warn = overuseWarning(s);
  if (warn) c.append(el('div', { class: 'alert' + (s.specificDays >= 10 || s.limitedDays >= 15 ? ' strong' : '') }, warn));

  c.append(el('div', { class: 'card summary grid' },
    statBox(`${s.documented}/${s.total}`, 'Tage eingetragen'),
    statBox(s.headacheDays, 'Kopfschmerztage'),
    statBox(s.migraineDays, 'Migränetage'),
    statBox(s.severeDays, 'starke Tage'),
    statBox(s.medDays, 'Medikamententage', s.limitedDays >= 10),
    statBox(s.doses, 'Einnahmen gesamt'),
    statBox(s.impairedDays, 'stark beeinträchtigt'),
    statBox(s.missedDays, 'Ausfalltage'),
    statBox(s.avgIntensity ? s.avgIntensity.toFixed(1) : '–', 'Ø Stärke (1–4)'),
    statBox(s.avgDuration ? `${s.avgDuration.toFixed(1)} h` : '–', 'Ø Dauer'),
  ));

  const list = (title, rows, labeler) => rows.length
    ? el('div', { class: 'card' }, el('h3', {}, title),
      el('ul', { class: 'bars' }, rows.slice(0, 8).map(([id, n]) => {
        const max = rows[0][1];
        return el('li', {}, el('span', { class: 'bar-label' }, labeler(id)),
          el('span', { class: 'bar' }, el('span', { style: `width:${(n / max) * 100}%` })),
          el('span', { class: 'bar-n' }, n));
      })))
    : null;

  c.append(
    list('Kopfschmerzarten', s.types.sort((a, b) => b[1] - a[1]), (id) => optLabel('headacheType', id)) || '',
    list('Medikamententage nach Kategorie', Object.entries(s.catDays).sort((a, b) => b[1] - a[1]), (id) => optLabel('medCategory', id)) || '',
    list('Häufigste Auslöser', s.triggers, (id) => optLabel('triggers', id)) || '',
    list('Häufigste Begleitsymptome', s.symptoms, (id) => optLabel('symptoms', id)) || '',
  );
  renderHistory();
}

function renderHistory() {
  const t = $('#history-table');
  t.innerHTML = '';
  t.append(el('thead', {}, el('tr', {}, ['Monat', 'Einträge', 'KS-Tage', 'Migräne', 'Med.-Tage'].map((h) => el('th', {}, h)))));
  const tb = el('tbody');
  for (let i = 0; i < 12; i++) {
    const d = new Date(statY, statM - i, 1);
    const s = monthStats(d.getFullYear(), d.getMonth());
    tb.append(el('tr', {},
      el('td', {}, `${MONTHS[d.getMonth()].slice(0, 3)} ${d.getFullYear()}`),
      el('td', {}, s.documented), el('td', {}, s.headacheDays), el('td', {}, s.migraineDays),
      el('td', { class: s.specificDays >= 10 || s.limitedDays >= 15 ? 'warn' : '' }, s.medDays)));
  }
  t.append(tb);
}

/* ---------- Druckbericht ---------- */
function printReport() {
  const s = monthStats(statY, statM);
  const pa = $('#print-area');
  pa.innerHTML = '';
  pa.append(el('h1', {}, `Kopfschmerz-Tagebuch – ${MONTHS[statM]} ${statY}`),
    el('p', {}, `Eingetragen: ${s.documented}/${s.total} Tage · Kopfschmerztage: ${s.headacheDays} · Migränetage: ${s.migraineDays} · Medikamententage: ${s.medDays} (Einnahmen: ${s.doses})`));
  const warn = overuseWarning(s);
  if (warn) pa.append(el('p', { class: 'alert' }, warn));
  const rows = [];
  for (let d = 1; d <= s.total; d++) {
    const iso = `${statY}-${pad(statM + 1)}-${pad(d)}`;
    const e = data.entries[iso];
    rows.push(el('tr', {},
      el('td', {}, `${pad(d)}.${pad(statM + 1)}.`),
      el('td', {}, !e ? '–' : e.headache ? 'ja' : 'nein'),
      el('td', {}, e && e.type ? optLabel('headacheType', e.type) : ''),
      el('td', {}, e && e.intensity ? optLabel('intensity', e.intensity) : ''),
      el('td', {}, e && e.headache ? (e.allDay ? 'ganztägig' : e.duration ? `${e.duration} h` : '') : ''),
      el('td', {}, e ? (e.meds || []).map((x) => `${(medById(x.medId) || { name: '?' }).name} ${x.count}×${x.effect ? ` (${x.effect})` : ''}`).join(', ') : ''),
      el('td', {}, e ? (e.symptoms || []).map((x) => optLabel('symptoms', x)).join(', ') : ''),
      el('td', {}, e ? (e.triggers || []).map((x) => optLabel('triggers', x)).join(', ') : ''),
      el('td', {}, e ? e.note : '')));
  }
  pa.append(el('table', {},
    el('thead', {}, el('tr', {}, ['Datum', 'KS', 'Art', 'Stärke', 'Dauer', 'Medikamente', 'Symptome', 'Auslöser', 'Notiz'].map((h) => el('th', {}, h)))),
    el('tbody', {}, rows)));
  window.print();
}

/* ---------- Einstellungen ---------- */
function renderSettings() {
  const ul = $('#med-list');
  ul.innerHTML = '';
  if (!data.meds.length) ul.append(el('li', { class: 'hint' }, 'Noch keine Medikamente.'));
  for (const m of data.meds) {
    ul.append(el('li', {},
      el('span', {}, el('strong', {}, m.name), el('small', {}, optLabel('medCategory', m.category))),
      el('button', { class: 'icon-btn', 'aria-label': 'Entfernen', onclick: () => {
        if (!confirm(`„${m.name}“ entfernen? Bereits eingetragene Einnahmen bleiben erhalten.`)) return;
        data.meds = data.meds.filter((x) => x !== m);
        data.archivedMeds = [...(data.archivedMeds || []), m];
        save(); renderSettings();
      } }, '✕')));
  }
}

$('#med-cat').append(...OPTIONS.medCategory.map((c) => el('option', { value: c.id }, c.label)));
$('#med-form').addEventListener('submit', (e) => {
  e.preventDefault();
  const name = $('#med-name').value.trim();
  if (!name) return;
  data.meds.push({ id: uid(), name, category: $('#med-cat').value });
  save();
  $('#med-name').value = '';
  renderSettings();
});

function download(name, content, type) {
  const a = el('a', { href: URL.createObjectURL(new Blob([content], { type })), download: name });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

$('#export-json').addEventListener('click', () =>
  download(`kopfschmerz-backup-${todayIso()}.json`, JSON.stringify(data, null, 2), 'application/json'));

$('#import-json').addEventListener('change', async (e) => {
  const file = e.target.files[0];
  if (!file) return;
  try {
    const d = JSON.parse(await file.text());
    if (!d || typeof d.entries !== 'object') throw new Error('Ungültige Datei');
    if (!confirm('Vorhandene Daten durch das Backup ersetzen?')) return;
    data = { ...defaultData(), ...d };
    save(); renderAll();
    alert('Backup importiert.');
  } catch (err) {
    alert('Import fehlgeschlagen: ' + err.message);
  } finally {
    e.target.value = '';
  }
});

$('#export-csv').addEventListener('click', () => {
  const cols = ['Datum', 'Kopfschmerz', 'Art', 'Stärke', 'Beginn', 'Dauer_h', 'Ganztägig', 'Ort', 'Charakter',
    'Symptome', 'Beeinträchtigung', 'Medikamente', 'Auslöser', 'Sonstiges', 'Schlaf_h', 'Stimmung', 'Notiz'];
  const q = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const lines = [cols.join(';')];
  for (const k of Object.keys(data.entries).sort()) {
    const e = data.entries[k];
    const L = (g, arr) => (arr || []).map((x) => optLabel(g, x)).join(', ');
    lines.push([
      k, e.headache ? 'ja' : 'nein', e.type ? optLabel('headacheType', e.type) : '',
      e.intensity ? optLabel('intensity', e.intensity) : '', e.start, e.duration, e.allDay ? 'ja' : '',
      L('location', e.location), L('quality', e.quality), L('symptoms', e.symptoms),
      e.impairment != null ? optLabel('impairment', e.impairment) : '',
      (e.meds || []).map((x) => `${(medById(x.medId) || { name: '?' }).name} ${x.count}x${x.time ? ' ' + x.time : ''}${x.effect ? ' (' + x.effect + ')' : ''}`).join(', '),
      L('triggers', e.triggers), L('wellbeing', e.wellbeing), e.sleep, e.mood ?? '', e.note,
    ].map(q).join(';'));
  }
  download(`kopfschmerz-${todayIso()}.csv`, '﻿' + lines.join('\r\n'), 'text/csv');
});

$('#wipe').addEventListener('click', () => {
  if (!confirm('Wirklich ALLE Einträge und Medikamente löschen?')) return;
  if (!confirm('Sicher? Das kann nicht rückgängig gemacht werden.')) return;
  data = defaultData(); save(); renderAll();
});

/* ---------- Navigation ---------- */
document.querySelectorAll('.tabbar button').forEach((b) => b.addEventListener('click', () => {
  document.querySelectorAll('.tabbar button').forEach((x) => x.classList.toggle('active', x === b));
  document.querySelectorAll('.view').forEach((v) => v.classList.toggle('active', v.id === `view-${b.dataset.view}`));
  if (b.dataset.view === 'stats') { statY = calY; statM = calM; renderStats(); }
  if (b.dataset.view === 'settings') renderSettings();
}));

function shiftMonth(y, m, delta) { const d = new Date(y, m + delta, 1); return [d.getFullYear(), d.getMonth()]; }
$('#prev-month').addEventListener('click', () => { [calY, calM] = shiftMonth(calY, calM, -1); renderCalendar(); });
$('#next-month').addEventListener('click', () => { [calY, calM] = shiftMonth(calY, calM, 1); renderCalendar(); });
$('#stats-prev').addEventListener('click', () => { [statY, statM] = shiftMonth(statY, statM, -1); renderStats(); });
$('#stats-next').addEventListener('click', () => { [statY, statM] = shiftMonth(statY, statM, 1); renderStats(); });
$('#today-btn').addEventListener('click', () => openDay(todayIso()));
$('#print-btn').addEventListener('click', printReport);

// Wischgesten im Kalender
let touchX = null;
$('#calendar').addEventListener('touchstart', (e) => { touchX = e.touches[0].clientX; }, { passive: true });
$('#calendar').addEventListener('touchend', (e) => {
  if (touchX == null) return;
  const dx = e.changedTouches[0].clientX - touchX;
  touchX = null;
  if (Math.abs(dx) > 60) { [calY, calM] = shiftMonth(calY, calM, dx < 0 ? 1 : -1); renderCalendar(); }
});

function renderAll() {
  renderCalendar();
  if ($('#view-stats').classList.contains('active')) renderStats();
  renderSettings();
}

renderAll();

if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}
