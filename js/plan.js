import { db, save, remainingOf, sessionsSorted } from './store.js';
import { PLAN, CARDIO_NAMES, slug } from './data.js';
import { esc, todayStr, weekday } from './util.js';
import { go, render, state } from './app.js';
import { buildActive } from './workout.js';
import { unlockAudio, keepAwake } from './audio.js';
import { icon } from './icons.js';

const LIB = (() => {
  const m = new Map();
  for (const p of Object.values(PLAN)) for (const d of p.lifts) {
    const t = { sets: d.sets, repMin: d.repMin, repMax: d.repMax, rest: d.rest };
    for (const n of [d.name, d.swaps.hotel, d.swaps.body]) if (!m.has(n)) m.set(n, t);
  }
  return m;
})();

const blankDraft = () => ({ name: '', items: [], cardio: '' });
const draft = () => (db.draft ||= blankDraft());
const itemFor = name => ({ name, ...(LIB.get(name) || { sets: 3, repMin: 8, repMax: 12, rest: 90 }) });

export function plannerView() {
  const d = draft();
  const names = new Set([...LIB.keys(), ...sessionsSorted().flatMap(s => s.exercises.map(e => e.name))]);
  const items = d.items.map((it, i) => `<div class="plan-item">
      <div class="pi-head"><span class="n">${i + 1}</span><b>${esc(it.name)}</b>
        <button class="icon small" data-act="pl-up" data-i="${i}" aria-label="Move up" ${i ? '' : 'disabled'}>↑</button>
        <button class="icon small" data-act="pl-del" data-i="${i}" aria-label="Remove">${icon('x')}</button></div>
      <div class="pi-fields">
        <label>Sets<input type="number" inputmode="numeric" value="${it.sets}" data-change="pl-f" data-i="${i}" data-f="sets"></label>
        <label>Reps<span class="pair"><input type="number" inputmode="numeric" value="${it.repMin}" data-change="pl-f" data-i="${i}" data-f="repMin">–<input type="number" inputmode="numeric" value="${it.repMax}" data-change="pl-f" data-i="${i}" data-f="repMax"></span></label>
        <label>Rest s<input type="number" inputmode="numeric" value="${it.rest}" data-change="pl-f" data-i="${i}" data-f="rest"></label>
      </div></div>`).join('');
  const days = Object.entries(PLAN).map(([k, p]) => `<button class="chip" data-act="pl-copy" data-d="${k}">${p.name}</button>`).join('');
  return `<button class="btn ghost back" data-act="back">‹ Today</button>
    <h1>Plan a workout</h1>
    <p class="muted">Logged as an extra session. Your weekly split isn't affected.</p>
    <div class="list"><div class="row"><span>Name</span><span class="ins"><input id="pl-name" style="width:180px;text-align:right" placeholder="Custom workout" value="${esc(d.name)}" data-change="pl-name"></span></div></div>
    <h3>Exercises</h3>
    ${items || '<p class="muted small">Add exercises below, or start from one of your days.</p>'}
    <div class="inline"><input id="pl-add" list="pl-lib" placeholder="Add exercise, like goblet squat"><button class="btn" data-act="pl-add">Add</button></div>
    <datalist id="pl-lib">${[...names].sort().map(n => `<option value="${esc(n)}">`).join('')}</datalist>
    <div class="chips"><span class="muted small">Start from:</span>${days}</div>
    <h3>Cardio</h3>
    <select data-change="pl-cardio"><option value="">None</option>${Object.entries(CARDIO_NAMES).map(([k, n]) => `<option value="${k}" ${d.cardio === k ? 'selected' : ''}>${n}</option>`).join('')}</select>
    <p class="err" id="pl-err"></p>
    <button class="btn primary" data-act="pl-start">${icon('play')} Start workout</button>
    ${d.items.length || d.cardio || d.name ? '<button class="btn ghost danger" data-act="pl-clear">Clear plan</button>' : ''}`;
}

function buildCustom(d) {
  return {
    date: todayStr(), day: weekday(todayStr()), mode: 'full', custom: true, name: d.name.trim() || 'Custom workout',
    cardioKind: d.cardio || null, startedAt: Date.now(), readyAt: Date.now(), exIdx: 0,
    phase: d.items.length ? 'ready' : 'cardio-setup',
    exercises: d.items.map(it => ({
      baseId: slug(it.name), id: slug(it.name), name: it.name, sets: [],
      target: { sets: it.sets, repMin: Math.min(it.repMin, it.repMax), repMax: Math.max(it.repMin, it.repMax), rest: it.rest, unit: 'reps', each: false, note: '' },
    })),
  };
}

// Runs only what's left of a planned day; half-done lifts keep their logged sets.
export function continueSession(s) {
  const rem = remainingOf(s);
  const a = buildActive(s.date, s.mode);
  a.exercises = a.exercises.filter(e => rem.lifts.some(d => d.id === e.baseId)).map(e => {
    const prev = s.exercises.find(x => x.baseId === e.baseId);
    return prev ? { ...e, id: prev.id, name: prev.name, sets: prev.sets.map(x => ({ ...x })) } : e;
  });
  a.continueOf = s.id;
  if (!rem.cardio) a.cardioKind = null;
  if (!a.exercises.length) a.phase = 'cardio-setup';
  else a.exIdx = Math.max(0, a.exercises.findIndex(e => e.sets.length < e.target.sets));
  return a;
}

const begin = a => { unlockAudio(); db.active = a; save(); keepAwake(true); go('today', 'workout'); };
const posInt = v => { const n = Math.round(parseFloat(v)); return Number.isFinite(n) && n > 0 ? n : null; };

export const actions = {
  'plan': () => go('today', 'plan'),
  'pl-add': () => {
    const v = document.getElementById('pl-add').value.trim();
    if (!v) return;
    draft().items.push(itemFor(v)); save(); render();
  },
  'pl-del': el => { draft().items.splice(Number(el.dataset.i), 1); save(); render(); },
  'pl-up': el => {
    const i = Number(el.dataset.i), it = draft().items;
    [it[i - 1], it[i]] = [it[i], it[i - 1]]; save(); render();
  },
  'pl-copy': el => {
    const p = PLAN[el.dataset.d], d = draft();
    d.items = p.lifts.filter(l => l.unit !== 'm').map(l => itemFor(l.name));
    d.cardio = p.cardio;
    d.name ||= `${p.name} (extra)`;
    save(); render();
  },
  'pl-clear': () => { db.draft = blankDraft(); save(); render(); },
  'pl-start': () => {
    const d = draft();
    if (!d.items.length && !d.cardio) {
      document.getElementById('pl-err').textContent = 'Add at least one exercise or a cardio session first.';
      return;
    }
    const a = buildCustom(d);
    db.draft = null;
    begin(a);
  },
  'continue': el => {
    const s = db.sessions.find(x => x.id === el.dataset.id);
    if (s && remainingOf(s)) begin(continueSession(s));
  },
};

export const changes = {
  'pl-name': el => { draft().name = el.value; save(); },
  'pl-cardio': el => { draft().cardio = el.value; save(); },
  'pl-f': el => {
    const it = draft().items[Number(el.dataset.i)], v = posInt(el.value);
    if (it && v) it[el.dataset.f] = v;
    save(); render();
  },
};
