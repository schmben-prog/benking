import { h } from './dom.js';
import * as D from './dates.js';
import * as S from './store.js';
import { findPatterns, MIN_DAYS } from './analysis.js';
import { buildIcs } from './ics.js';
import { createDefaults } from './defaults.js';

const root = document.getElementById('app');
const sheet = document.getElementById('sheet');
const KIND = {
  impuls: { one: 'Impuls', many: 'Impulse', hint: 'Was du tust oder erlebst' },
  echo: { one: 'Echo', many: 'Echos', hint: 'Was dein Körper oder Kopf zurückgibt' },
  anker: { one: 'Anker', many: 'Anker', hint: 'Was dir bei einem Echo hilft' },
};
const TYPE = { bool: 'Ja / Nein', level: 'Stärke (keine bis stark)', scale: 'Skala 1 bis 10', number: 'Zahl', choice: 'Auswahl' };
const LEVELS = ['Nein', 'Leicht', 'Mittel', 'Stark'];
const LEVELS_GOOD = ['Nein', 'Etwas', 'Gut', 'Sehr'];
const WEEKDAYS = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'];

let data;
let today = D.todayKey();
const ui = { view: 'kalender', day: today, month: today.slice(0, 7), flow: null, echoFilter: null };

// ---------- Grundgerüst ----------

function commit() {
  try {
    S.save(data);
  } catch {
    toast('Speichern fehlgeschlagen. Bitte sichere deine Daten und prüfe den Speicherplatz.');
  }
}
function update(fn) { fn(); commit(); render(); }

let toastTimer;
function toast(text) {
  const el = document.getElementById('toast');
  el.textContent = text;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 3500);
}

function render() {
  const focus = document.activeElement?.dataset?.focus;
  const y = window.scrollY;
  root.replaceChildren(...(ui.flow ? [flowView()] : [VIEWS[ui.view](), nav()]));
  window.scrollTo(0, y);
  if (focus) root.querySelector(`[data-focus="${CSS.escape(focus)}"]`)?.focus({ preventScroll: true });
}
function go(changes) { Object.assign(ui, changes); render(); window.scrollTo(0, 0); }

function nav() {
  const tab = (view, label) => h('button', {
    class: 'tab', 'aria-current': ui.view === view && 'page', onclick: () => go({ view }),
  }, label);
  return h('nav', { class: 'nav' },
    tab('kalender', 'Kalender'), tab('muster', 'Muster'),
    h('button', { class: 'plus', 'aria-label': 'Hinzufügen', onclick: addSheet }, '+'),
    tab('sammlung', 'Sammlung'), tab('mehr', 'Mehr'));
}

const header = (title, sub) => h('header', { class: 'head' }, h('h1', {}, title), sub && h('p', { class: 'muted' }, sub));

// ---------- Kalender ----------

const isActive = (item, v) => (item.type === 'bool' ? v === true : item.type === 'level' && v > 0);

function calendarView() {
  const [y, m] = ui.month.split('-').map(Number);
  const first = `${ui.month}-01`;
  const count = new Date(y, m, 0).getDate();
  const shift = (n) => {
    const d = new Date(y, m - 1 + n, 1, 12);
    go({ month: D.toKey(d).slice(0, 7) });
  };
  const cells = Array.from({ length: D.weekday(first) }, () => h('span'));
  for (let i = 0; i < count; i++) cells.push(dayCell(D.addDays(first, i)));
  return h('main', {},
    h('header', { class: 'head month' },
      h('h1', {}, D.format(first, { month: 'long' }), ' ', h('span', { class: 'muted' }, String(y))),
      h('div', { class: 'row' },
        ui.month !== today.slice(0, 7) && h('button', { class: 'link', onclick: () => go({ month: today.slice(0, 7), day: today }) }, 'Heute'),
        h('button', { class: 'round', 'aria-label': 'Vorheriger Monat', onclick: () => shift(-1) }, '‹'),
        h('button', { class: 'round', 'aria-label': 'Nächster Monat', disabled: ui.month >= today.slice(0, 7), onclick: () => shift(1) }, '›'))),
    h('div', { class: 'grid weekdays', 'aria-hidden': 'true' }, WEEKDAYS.map((w) => h('span', {}, w))),
    h('div', { class: 'grid' }, cells),
    h('p', { class: 'legend' }, ['impuls', 'echo', 'anker'].map((k) => h('span', {}, h('i', { class: `dot ${k}` }), KIND[k].many))),
    dayCard());
}

function dayCell(key) {
  const day = S.getDay(data, key);
  const on = (kind) => S.active(data, kind).filter((i) => isActive(i, day.answers[i.id]));
  const imp = on('impuls').length, ech = on('echo').length;
  const ank = Object.values(day.anker).reduce((n, map) => n + Object.keys(map).length, 0);
  const dots = [...Array(Math.min(imp, 3)).fill('impuls'), ...Array(Math.min(ech, 2)).fill('echo'), ...Array(Math.min(ank, 1)).fill('anker')];
  return h('button', {
    class: `day${key === today ? ' today' : ''}`, 'data-focus': key, disabled: key > today,
    'aria-pressed': String(key === ui.day),
    'aria-label': `${D.format(key, { day: 'numeric', month: 'long' })}, ${imp} Impulse, ${ech} Echos, ${ank} Anker`,
    onclick: () => { ui.day = key; render(); },
  }, h('span', { class: 'num' }, String(Number(key.slice(8)))),
  h('span', { class: 'dots' }, dots.map((k) => h('i', { class: `dot ${k}` }))));
}

function dayCard() {
  const key = ui.day;
  const stations = S.stationsFor(data, key);
  const status = stations.map((s) => S.stationStatus(data, key, s));
  const done = status.filter((s) => s.done).length;
  const day = S.getDay(data, key);
  const started = status.some((s) => s.answered || s.done);
  const name = key === today ? 'Heute' : key === D.addDays(today, -1) ? 'Gestern' : D.format(key, { weekday: 'long' });
  const next = Math.max(0, status.findIndex((s) => !s.done));
  return h('section', { class: 'card' },
    h('div', { class: 'row between' },
      h('h2', {}, name, ' ', h('span', { class: 'muted' }, D.format(key, { day: 'numeric', month: 'long' }))),
      h('span', { class: 'muted small' }, `${done} von ${stations.length}`)),
    h('ol', { class: 'path' }, stations.map((s, i) => h('li', {},
      h('button', { class: status[i].done ? 'done' : '', onclick: () => go({ flow: { key, station: s.id } }) },
        h('i', { class: 'mark', 'aria-hidden': 'true' }, status[i].done ? '✓' : ''),
        h('span', { class: 'grow' }, s.name),
        h('span', { class: 'muted small' }, summary(key, s) || (status[i].done ? 'erledigt' : '')))))),
    day.note && h('p', { class: 'note' }, day.note),
    done < stations.length && h('button', { class: 'primary', onclick: () => go({ flow: { key, station: stations[next].id } }) },
      started ? 'Weitermachen' : 'Tag durchgehen'));
}

function display(item, v) {
  if (item.type === 'bool') return item.name;
  if (item.type === 'level') return item.name;
  if (item.type === 'scale') return `${item.name} ${v}`;
  if (item.type === 'number') return `${v.toLocaleString('de-DE')} ${item.unit || item.name}`;
  return String(v);
}
function summary(key, station) {
  const { answers } = S.getDay(data, key);
  return S.questions(data, key, station.id)
    .filter((q) => answers[q.id] !== undefined && answers[q.id] !== false && answers[q.id] !== 0)
    .map((q) => display(q, answers[q.id])).slice(0, 2).join(', ');
}

// ---------- Der Tag in Stationen ----------

function flowView() {
  const { key, station: id } = ui.flow;
  const station = data.stations.find((s) => s.id === id);
  const list = S.stationsFor(data, key);
  if (!list.includes(station)) list.push(station);
  const index = list.indexOf(station);
  const qs = S.questions(data, key, id);
  const day = S.getDay(data, key);
  const open = qs.some((q) => ['bool', 'level'].includes(q.type) && day.answers[q.id] === undefined);
  const last = index === list.length - 1;
  const close = () => go({ flow: null, day: key, month: key.slice(0, 7) });

  return h('main', { class: 'flow' },
    h('div', { class: 'row between' },
      h('button', { class: 'round', 'aria-label': 'Zurück', onclick: () => (index ? go({ flow: { key, station: list[index - 1].id } }) : close()) }, '‹'),
      h('div', { class: 'steps', role: 'img', 'aria-label': `Station ${index + 1} von ${list.length}` },
        list.map((_, i) => h('i', { class: i === index ? 'now' : i < index ? 'past' : '' }))),
      h('button', { class: 'round', 'aria-label': 'Schließen', onclick: close }, '×')),
    h('header', { class: 'head' },
      h('p', { class: 'muted' }, station.name, key !== today && ` · ${D.format(key, { weekday: 'short', day: 'numeric', month: 'short' })}`),
      h('h1', {}, station.question)),
    qs.map((q) => question(key, q, day)),
    last && h('label', { class: 'q' }, h('span', { class: 'q-title' }, 'Noch ein Gedanke zum Tag?'),
      h('textarea', {
        rows: 3, placeholder: 'Optional', 'data-focus': 'note', value: day.note,
        oninput: (e) => { S.editDay(data, key).note = e.target.value; commit(); },
      })),
    h('footer', { class: 'flow-foot' },
      open && h('button', { class: 'secondary', onclick: () => update(() => S.restIsNo(data, key, id)) }, 'Rest ist Nein'),
      h('button', {
        class: 'primary', onclick: () => {
          S.editDay(data, key).done[id] = true;
          commit();
          if (last) { close(); toast('Schön, dass du dir die Zeit genommen hast.'); } else go({ flow: { key, station: list[index + 1].id } });
        },
      }, last ? 'Tag abschließen' : 'Weiter')));
}

function question(key, q, day) {
  const v = day.answers[q.id];
  const set = (value) => update(() => S.setAnswer(data, key, q.id, value === v ? undefined : value));
  const pick = (value, label, cls = '') => h('button', {
    class: `pick ${cls}`, 'aria-pressed': String(v === value), 'data-focus': `${q.id}:${value}`, onclick: () => set(value),
  }, label);
  let control;
  if (q.type === 'bool') control = h('div', { class: 'picks' }, pick(true, 'Ja'), pick(false, 'Nein'));
  if (q.type === 'level') control = h('div', { class: 'picks' }, (q.good ? LEVELS_GOOD : LEVELS).map((l, i) => pick(i, l)));
  if (q.type === 'choice') control = h('div', { class: 'picks wrap' }, q.options.map((o) => pick(o, o)));
  if (q.type === 'scale') {
    control = h('div', {}, h('div', { class: 'scale' }, Array.from({ length: 10 }, (_, i) => pick(i + 1, String(i + 1), v > i + 1 ? 'below' : ''))),
      (q.low || q.high) && h('div', { class: 'row between muted small' }, h('span', {}, q.low || ''), h('span', {}, q.high || '')));
  }
  if (q.type === 'number') {
    const step = q.step || 1;
    const bump = (dir) => set(v === undefined ? (dir > 0 ? q.start ?? 1 : Math.max(0, (q.start ?? 1) - step)) : Math.max(0, v + dir * step));
    control = h('div', { class: 'stepper' },
      h('button', { class: 'round', 'aria-label': 'Weniger', 'data-focus': `${q.id}:-`, disabled: v === 0, onclick: () => bump(-1) }, '−'),
      h('output', { class: v === undefined ? 'muted' : '' }, v === undefined ? '–' : v.toLocaleString('de-DE'), h('small', {}, q.unit ? ` ${q.unit}` : '')),
      h('button', { class: 'round', 'aria-label': 'Mehr', 'data-focus': `${q.id}:+`, onclick: () => bump(1) }, '+'));
  }
  return h('section', { class: `q ${q.kind}`, role: 'group', 'aria-label': q.question },
    h('p', { class: 'q-title' }, q.question), control,
    q.kind === 'echo' && !q.good && v && ankerPicker(key, q, day));
}

function ankerPicker(key, echo, day) {
  const list = S.suggestions(data, echo.id);
  if (!list.length) return null;
  const used = day.anker[echo.id] || {};
  const edit = (fn) => update(() => {
    const map = (S.editDay(data, key).anker[echo.id] ||= {});
    fn(map);
    if (!Object.keys(map).length) delete data.days[key].anker[echo.id];
  });
  return h('div', { class: 'anker-box' },
    h('p', { class: 'small' }, 'Was hast du dagegen getan?'),
    h('div', { class: 'picks wrap' }, list.map(({ anker, rated, rate }) => h('button', {
      class: 'pick anker', 'aria-pressed': String(!!used[anker.id]), 'data-focus': `${echo.id}:${anker.id}`,
      onclick: () => edit((map) => { if (map[anker.id]) delete map[anker.id]; else map[anker.id] = { helped: null }; }),
    }, anker.name, rated >= 2 && h('small', {}, ` ${Math.round(rate * 100)} %`)))),
    list.filter(({ anker }) => used[anker.id]).map(({ anker }) => h('div', { class: 'helped' },
      h('span', { class: 'small' }, `${anker.name}: geholfen?`),
      h('div', { class: 'picks' }, [[1, 'Ja'], [0.5, 'Etwas'], [0, 'Nein']].map(([val, label]) => h('button', {
        class: 'pick anker', 'aria-pressed': String(used[anker.id].helped === val), 'data-focus': `${echo.id}:${anker.id}:${val}`,
        onclick: () => edit((map) => { map[anker.id].helped = map[anker.id].helped === val ? null : val; }),
      }, label))))));
}

// ---------- Muster ----------

const LAG = ['am selben Tag', 'am Tag danach', 'zwei Tage danach'];

function patternsView() {
  const { patterns, tested } = findPatterns(data);
  const days = Object.values(data.days).filter((d) => Object.keys(d.answers).length).length;
  const echoes = S.active(data, 'echo').filter((e) => patterns.some((p) => p.echo.id === e.id));
  if (!echoes.some((e) => e.id === ui.echoFilter)) ui.echoFilter = null;
  const shown = patterns.filter((p) => !ui.echoFilter || p.echo.id === ui.echoFilter);
  const chip = (id, label) => h('button', { class: 'pick', 'aria-pressed': String(ui.echoFilter === id), 'data-focus': `f:${id}`, onclick: () => { ui.echoFilter = id; render(); } }, label);
  const group = (title, hint, list) => list.length > 0 && [h('h2', { class: 'section' }, title), h('p', { class: 'muted small' }, hint), list.map(patternCard)];
  return h('main', {},
    header('Muster', 'Welche Impulse welche Echos nach sich ziehen'),
    !patterns.length && h('section', { class: 'card' },
      h('h2', {}, tested ? 'Noch kein klares Muster' : 'Noch zu wenige Tage'),
      tested
        ? h('p', { class: 'muted' }, `${tested} Vergleiche geprüft, keiner ist auffällig. Mit jedem weiteren Tag wird die Auswertung genauer.`)
        : [h('p', { class: 'muted' }, `Ab etwa ${MIN_DAYS} Tagen mit Einträgen zeigen sich hier erste Zusammenhänge, sobald ein Impuls mal da war und mal nicht.`),
          h('progress', { max: MIN_DAYS, value: Math.min(days, MIN_DAYS), 'aria-label': 'Tage mit Einträgen' }),
          h('p', { class: 'small muted' }, `${days} ${days === 1 ? 'Tag' : 'Tage'} bisher`)]),
    echoes.length > 1 && h('div', { class: 'picks wrap filter' }, chip(null, 'Alle'), echoes.map((e) => chip(e.id, e.name))),
    group('Deutlich', 'Diese Zusammenhänge sind wahrscheinlich kein Zufall.', shown.filter((p) => p.strong)),
    group('Erste Hinweise', 'Auffällig, kann aber noch Zufall sein.', shown.filter((p) => !p.strong)),
    h('p', { class: 'muted small fine' }, 'Ein Muster zeigt, was zusammen auftritt, nicht was die Ursache ist. Bei starken oder häufigen Beschwerden sprich bitte mit einer Ärztin oder einem Arzt.'));
}

function patternCard(p) {
  const more = p.a > p.b;
  const word = p.metric === 'rate' ? (more ? 'häufiger' : 'seltener') : p.echo.type === 'number' || p.echo.type === 'scale' ? (more ? 'höher' : 'niedriger') : (more ? 'stärker' : 'schwächer');
  const good = more === !!p.echo.good;
  const fmt = (v) => (p.metric === 'rate' ? `${Math.round(v * 100)} %` : `Ø ${v.toLocaleString('de-DE', { maximumFractionDigits: 1 })}`);
  const bar = (label, v, n, cls) => h('div', { class: 'bar' },
    h('span', {}, label, h('small', { class: 'muted' }, ` ${n} Tage`)),
    h('span', { class: 'track' }, h('i', { class: cls, style: { width: `${Math.max(1, (v / p.max) * 100)}%` } })),
    h('b', {}, fmt(v)));
  return h('article', { class: 'card pattern' },
    h('h3', {}, p.impuls.name, p.split.option && `: ${p.split.option}`, h('span', { class: 'muted' }, ' → '), p.echo.name),
    h('p', { class: `small ${good ? 'good' : 'bad'}` }, `${word}, ${LAG[p.lag]}`),
    bar(p.split.withLabel, p.a, p.nWith, 'fill'), bar(p.split.withoutLabel, p.b, p.nWithout, 'fill rest'));
}

// ---------- Sammlung ----------

function collectionView() {
  const archived = data.items.filter((i) => i.archived);
  const row = (item, sub) => h('li', {}, h('button', { onclick: () => itemSheet(item.kind, item) },
    h('i', { class: `dot ${item.kind}` }), h('span', { class: 'grow' }, item.name), h('span', { class: 'muted small' }, sub)));
  return h('main', {},
    header('Sammlung', 'Alles, was dein Tag erzählt'),
    data.stations.map((s) => {
      const items = data.items.filter((i) => i.station === s.id && i.kind !== 'anker' && !i.archived);
      return h('section', { class: 'card list' },
        h('div', { class: 'row between' }, h('h2', {}, s.name), h('button', { class: 'link', 'aria-label': `Station ${s.name} bearbeiten`, onclick: () => stationSheet(s) }, 'Bearbeiten')),
        s.days.length < 7 && h('p', { class: 'muted small' }, s.days.map((d) => WEEKDAYS[d]).join(' ')),
        h('ul', {}, items.map((i) => row(i, TYPE[i.type].split(' (')[0]))),
        !items.length && h('p', { class: 'muted small' }, 'Noch leer. Füge über + etwas hinzu.'));
    }),
    h('button', { class: 'secondary', onclick: () => stationSheet() }, 'Neue Station'),
    h('section', { class: 'card list' }, h('h2', {}, 'Anker'),
      h('ul', {}, S.active(data, 'anker').map((a) => {
        const st = S.ankerStats(data, a.id);
        return row(a, st.rated ? `hilft zu ${Math.round(st.rate * 100)} %` : st.used ? `${st.used}× genutzt` : '');
      }))),
    archived.length > 0 && h('section', { class: 'card list' }, h('h2', {}, 'Ausgeblendet'),
      h('ul', {}, archived.map((i) => h('li', {}, h('button', { onclick: () => update(() => { delete i.archived; }) },
        h('i', { class: `dot ${i.kind}` }), h('span', { class: 'grow' }, i.name), h('span', { class: 'link' }, 'Zurückholen')))))));
}

// ---------- Dialoge ----------

function openSheet(title, ...content) {
  sheet.replaceChildren(h('div', { class: 'row between' }, h('h2', { id: 'sheet-title' }, title),
    h('button', { class: 'round', type: 'button', 'aria-label': 'Schließen', onclick: () => sheet.close() }, '×')), ...content.filter(Boolean));
  if (!sheet.open) sheet.showModal();
  sheet.scrollTop = 0;
}
sheet.addEventListener('click', (e) => { if (e.target === sheet) sheet.close(); });

function addSheet() {
  openSheet('Was kommt dazu?', h('div', { class: 'choices' }, S.KINDS.map((k) => h('button', { onclick: () => itemSheet(k) },
    h('i', { class: `dot big ${k}` }), h('span', {}, h('b', {}, KIND[k].one), h('small', { class: 'muted' }, KIND[k].hint))))));
}

const field = (label, control) => h('label', { class: 'field' }, h('span', {}, label), control);
const select = (options, value, props = {}) => h('select', props, options.map(([v, l]) => h('option', { value: v, selected: v === value }, l)));
const checks = (label, options, chosen) => {
  const boxes = options.map(([v, l]) => {
    const input = h('input', { type: 'checkbox', checked: chosen.includes(v) });
    return { v, input, el: h('label', { class: 'check' }, input, h('span', {}, l)) };
  });
  return { el: h('fieldset', { class: 'field' }, h('legend', {}, label), h('div', { class: 'picks wrap' }, boxes.map((b) => b.el))), get: () => boxes.filter((b) => b.input.checked).map((b) => b.v) };
};
const hasData = (id) => Object.values(data.days).some((d) => d.answers[id] !== undefined);
const newId = () => `x-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
const swap = (list, a, b) => { const i = list.indexOf(a), j = list.indexOf(b); [list[i], list[j]] = [b, a]; };
const mover = (list, siblings, x) => {
  const i = siblings.indexOf(x);
  const btn = (label, other) => h('button', { type: 'button', class: 'secondary', disabled: !other, onclick: () => { update(() => swap(list, x, other)); sheet.close(); } }, label);
  return h('div', { class: 'row' }, btn('Nach oben', siblings[i - 1]), btn('Nach unten', siblings[i + 1]));
};

function itemSheet(kind, item) {
  const example = { impuls: 'z. B. Sauna', echo: 'z. B. Rückenschmerzen', anker: 'z. B. Wärmflasche' }[kind];
  const name = h('input', { required: true, maxlength: 40, placeholder: example, value: item?.name || '', autocomplete: 'off' });
  const actions = item && [
    kind !== 'anker' && mover(data.items, data.items.filter((i) => i.station === item.station && i.kind !== 'anker' && !i.archived), item),
    h('button', { type: 'button', class: 'link', onclick: () => { update(() => { item.archived = true; }); sheet.close(); toast('Ausgeblendet. Deine Einträge bleiben erhalten.'); } }, 'Ausblenden'),
  ].filter(Boolean);
  const finish = (values) => {
    update(() => { if (item) Object.assign(item, values); else data.items.push({ id: newId(), kind, ...values }); });
    sheet.close();
    if (!item) toast(`„${values.name}“ ist dabei.`);
  };
  const build = (fields, collect) => {
    openSheet(item ? `${KIND[kind].one} bearbeiten` : kind === 'echo' ? 'Neues Echo' : `Neuer ${KIND[kind].one}`,
      h('form', {
        onsubmit: (e) => {
          e.preventDefault();
          const n = name.value.trim();
          if (!n) { name.value = ''; name.reportValidity(); return; }
          const values = collect(n);
          if (values) finish(values);
        },
      }, field('Name', name), ...fields, h('button', { class: 'primary' }, item ? 'Speichern' : 'Hinzufügen'), ...(actions || [])));
  };

  if (kind === 'anker') {
    const echoes = checks('Hilft bei', S.active(data, 'echo').filter((e) => !e.good).map((e) => [e.id, e.name]), item?.echoes || []);
    build([echoes.el], (n) => {
      const ids = echoes.get();
      if (!ids.length) { toast('Wähle mindestens ein Echo, bei dem der Anker hilft.'); return null; }
      return { name: n, echoes: ids };
    });
    return;
  }

  const q = h('input', { maxlength: 80, placeholder: 'Optional, sonst der Name', value: item && item.question !== item.name ? item.question : '', autocomplete: 'off' });
  const types = S.TYPES.filter((t) => kind === 'impuls' || t !== 'choice');
  const locked = item && hasData(item.id);
  const type = select(types.map((t) => [t, TYPE[t]]), item?.type || (kind === 'echo' ? 'level' : 'bool'), { disabled: locked, onchange: () => sync() });
  const unit = h('input', { maxlength: 12, placeholder: 'z. B. Minuten', value: item?.unit || '', autocomplete: 'off' });
  const step = select([['0.5', '0,5'], ['1', '1'], ['5', '5'], ['10', '10']], String(item?.step || 1));
  const options = h('input', { maxlength: 200, placeholder: 'Mit Komma trennen', value: item?.options?.join(', ') || '', autocomplete: 'off' });
  const station = select(data.stations.map((s) => [s.id, s.name]), item?.station || (kind === 'echo' ? data.stations.at(-1).id : data.stations[0].id), { onchange: () => sync() });
  const cond = h('select');
  const condField = field('Nur fragen nach „Ja“ bei', cond);
  const good = h('input', { type: 'checkbox', checked: !!item?.good });
  const unitField = field('Einheit', unit), stepField = field('Schrittweite', step), optField = field('Antworten', options);
  const sync = () => {
    unitField.hidden = stepField.hidden = type.value !== 'number';
    optField.hidden = type.value !== 'choice';
    // Nur eine Ebene Folgefragen: Fragen mit eigener Bedingung oder eigenen Folgefragen scheiden aus.
    const hasChildren = item && data.items.some((i) => i.showIf === item.id);
    const parents = hasChildren ? [] : data.items.filter((i) => i.type === 'bool' && !i.archived && !i.showIf && i.station === station.value && i !== item);
    const current = cond.value || item?.showIf || '';
    cond.replaceChildren(h('option', { value: '' }, 'Immer fragen'), ...parents.map((p) => h('option', { value: p.id, selected: p.id === current }, p.name)));
    condField.hidden = !parents.length;
  };
  sync();
  build([
    field('Frage', q), field('Antwortart', type),
    locked && h('p', { class: 'muted small' }, 'Die Antwortart steht fest, weil es schon Einträge gibt.'),
    unitField, stepField, optField, field('Station', station), condField,
    kind === 'echo' && h('label', { class: 'check wide' }, good, h('span', {}, 'Das ist ein gutes Echo')),
  ].filter(Boolean), (n) => {
    const values = { name: n, question: q.value.trim() || n, type: type.value, station: station.value, showIf: cond.value || undefined };
    if (kind === 'echo') values.good = good.checked;
    if (values.type === 'number') Object.assign(values, { unit: unit.value.trim(), step: Number(step.value), start: item?.start ?? Number(step.value) });
    if (values.type === 'choice') {
      values.options = [...new Set(options.value.split(',').map((o) => o.trim()).filter(Boolean))];
      if (values.options.length < 2) { toast('Gib mindestens zwei Antworten an, getrennt durch Komma.'); return null; }
    }
    // Folgefragen ziehen mit ihrer Hauptfrage um.
    if (item) for (const child of data.items) if (child.showIf === item.id) child.station = values.station;
    return values;
  });
}

function stationSheet(station) {
  const name = h('input', { required: true, maxlength: 30, placeholder: 'z. B. Feierabend', value: station?.name || '', autocomplete: 'off' });
  const q = h('input', { maxlength: 80, placeholder: 'z. B. Wie war dein Feierabend?', value: station?.question || '', autocomplete: 'off' });
  const days = checks('An diesen Tagen', WEEKDAYS.map((w, i) => [i, w]), station?.days || [0, 1, 2, 3, 4, 5, 6]);
  const empty = station && !data.items.some((i) => i.station === station.id);
  openSheet(station ? 'Station bearbeiten' : 'Neue Station', h('form', {
    onsubmit: (e) => {
      e.preventDefault();
      const n = name.value.trim();
      if (!n) { name.value = ''; name.reportValidity(); return; }
      if (!days.get().length) { toast('Wähle mindestens einen Tag.'); return; }
      const values = { name: n, question: q.value.trim() || n, days: days.get() };
      update(() => {
        if (station) Object.assign(station, values);
        else data.stations.splice(Math.max(0, data.stations.length - 1), 0, { id: newId(), ...values });
      });
      sheet.close();
    },
  }, field('Name', name), field('Leitfrage', q), days.el, h('button', { class: 'primary' }, 'Speichern'),
  ...(station ? [mover(data.stations, data.stations, station)] : []),
  ...(empty && data.stations.length > 1 ? [h('button', { type: 'button', class: 'link danger', onclick: () => { update(() => { data.stations = data.stations.filter((s) => s !== station); }); sheet.close(); } }, 'Leere Station löschen')] : [])));
}

// ---------- Mehr ----------

async function shareFile(name, type, text) {
  const file = new File([text], name, { type });
  if (navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file] }); return true; } catch (e) { if (e.name === 'AbortError') return false; }
  }
  const url = URL.createObjectURL(file);
  h('a', { href: url, download: name }).click();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
  return true;
}

function moreView() {
  const { settings } = data;
  const file = h('input', {
    type: 'file', accept: '.json,application/json', hidden: true, onchange: async () => {
      if (!file.files[0]) return;
      try {
        const next = S.normalize(JSON.parse(await file.files[0].text()));
        if (confirm(`Sicherung mit ${Object.keys(next.days).length} Tagen laden? Deine aktuellen Daten werden ersetzt.`)) {
          update(() => { data = next; });
          toast('Sicherung geladen.');
        }
      } catch (e) {
        toast(e instanceof SyntaxError ? 'Die Datei lässt sich nicht lesen.' : e.message);
      }
      file.value = '';
    },
  });
  return h('main', {},
    header('Mehr'),
    h('section', { class: 'card' }, h('h2', {}, 'Erinnerung'),
      h('p', { class: 'muted small' }, 'Lege die Zeiten fest und übernimm sie als tägliche Termine in deinen iPhone-Kalender. Änderst du sie später, lösche dort zuerst die alten Termine.'),
      settings.reminders.map((t, i) => h('div', { class: 'row' },
        h('input', { type: 'time', value: t, 'aria-label': `Erinnerung ${i + 1}`, onchange: (e) => { if (e.target.value) { settings.reminders[i] = e.target.value; commit(); } } }),
        h('button', { class: 'link', onclick: () => update(() => settings.reminders.splice(i, 1)) }, 'Entfernen'))),
      h('button', { class: 'secondary', onclick: () => update(() => settings.reminders.push(settings.reminders.length ? '08:00' : '20:30')) }, 'Weitere Zeit'),
      settings.reminders.length > 0 && h('button', {
        class: 'primary', onclick: () => shareFile('nachklang-erinnerung.ics', 'text/calendar', buildIcs([...new Set(settings.reminders)], today, location.origin + location.pathname)),
      }, 'In den Kalender übernehmen')),
    h('section', { class: 'card' }, h('h2', {}, 'Deine Daten'),
      h('p', { class: 'muted small' }, 'Alles liegt nur auf diesem Gerät. Löschst du die App, sind auch die Einträge weg. Sichere sie deshalb ab und zu.'),
      h('p', { class: 'small' }, settings.lastExport ? `Letzte Sicherung: ${D.format(settings.lastExport, { dateStyle: 'medium' })}` : 'Noch keine Sicherung erstellt'),
      h('button', {
        class: 'primary', onclick: async () => {
          if (await shareFile(`nachklang-${today}.json`, 'application/json', JSON.stringify(data))) update(() => { data.settings.lastExport = today; });
        },
      }, 'Sicherung erstellen'),
      h('button', { class: 'secondary', onclick: () => file.click() }, 'Sicherung laden'), file,
      h('button', {
        class: 'link danger', onclick: () => {
          if (confirm('Wirklich alle Einträge und eigenen Anpassungen löschen? Das lässt sich nicht rückgängig machen.')) update(() => { data = createDefaults(); });
        },
      }, 'Alles löschen')));
}

// ---------- Start ----------

const VIEWS = { kalender: calendarView, muster: patternsView, sammlung: collectionView, mehr: moreView };

function newDayCheck() {
  const now = D.todayKey();
  if (now === today) return;
  const wasToday = ui.day === today;
  today = now;
  if (wasToday && !ui.flow) Object.assign(ui, { day: now, month: now.slice(0, 7) });
  render();
}

try {
  data = S.load();
  render();
  document.addEventListener('visibilitychange', () => { if (!document.hidden) newDayCheck(); });
  // Zweites Fenster derselben App: neuesten Stand übernehmen statt ihn zu überschreiben.
  window.addEventListener('storage', () => { data = S.load(); render(); });
  navigator.storage?.persist?.();
} catch (e) {
  // Beschädigte Daten nie überschreiben.
  console.error(e);
  root.replaceChildren(h('main', {}, header('Daten nicht lesbar', 'Die gespeicherten Einträge konnten nicht geladen werden. Es wurde nichts verändert.')));
}
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(console.error);
