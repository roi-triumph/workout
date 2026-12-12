import { db, save, toDisp, fromDisp, incDisp, unit, wFmt, suggest, durationOf } from './store.js';
import { PLAN, liftFor, slug } from './data.js';
import { esc, fmtTime, weekday, setText } from './util.js';
import { go, render, state } from './app.js';
import { beep, unlockAudio, keepAwake } from './audio.js';
import { cardioSetupView, cardioRunView, cardioTick } from './cardio.js';
import { icon } from './icons.js';

const A = () => db.active;
const cur = () => A().exercises[A().exIdx];
const lastSet = () => cur().sets[cur().sets.length - 1];

export const repRange = t => (t.repMin === t.repMax ? `${t.repMin}` : `${t.repMin}–${t.repMax}`) + (t.unit === 'm' ? ' m' : '') + (t.each ? ' each' : '');
export const targetStr = t => `${t.sets} × ${repRange(t)}`;

export function startWorkout(date, mode) {
  unlockAudio();
  db.active = buildActive(date, mode);
  save();
  keepAwake(true);
  go('today', 'workout');
}

export function buildActive(date, mode) {
  const day = weekday(date);
  return {
    date, day, mode, name: PLAN[day].name, cardioKind: PLAN[day].cardio, startedAt: Date.now(), readyAt: Date.now(), exIdx: 0, phase: 'ready',
    exercises: PLAN[day].lifts.map(def => {
      const l = liftFor(def, mode);
      return {
        baseId: def.id, id: l.id, name: l.name, sets: [],
        target: { sets: def.sets, repMin: def.repMin, repMax: def.repMax, rest: def.rest, unit: def.unit || 'reps', each: !!def.each, note: def.note || '' },
      };
    }),
  };
}

export function workoutView() {
  const a = A();
  if (a.phase === 'cardio-setup') return cardioSetupView();
  if (a.phase === 'cardio') return cardioRunView();
  return exerciseView();
}

export const topBar = title => `<div class="wk-top">
  <button class="icon circle" data-act="wk-menu" aria-label="Workout menu">${icon('x')}</button>
  <span>${esc(title)}</span><span class="mono" data-timer="total"></span></div>`;

const RING_C = 2 * Math.PI * 104;
const ring = (inner, cls = '') => `<div class="ring ${cls}"><svg viewBox="0 0 230 230"><circle class="track" cx="115" cy="115" r="104"/>
  <circle class="fill" cx="115" cy="115" r="104" stroke-dasharray="${RING_C}" stroke-dashoffset="${cls === 'good' ? 0 : RING_C}" data-timer="ring"/></svg><div class="inner">${inner}</div></div>`;

function plannedWeight(e, sug) {
  return e.sets.length ? e.sets[e.sets.length - 1].w : sug.w;
}

function exerciseView() {
  const a = A(), e = cur(), n = a.exercises.length, si = e.sets.length, t = e.target;
  const sug = suggest(e.id, t);
  const planned = plannedWeight(e, sug);
  const rows = [];
  for (let i = 0; i < Math.max(t.sets, si + (a.phase === 'set' ? 1 : 0)); i++) {
    if (i < si) rows.push(`<div class="set done"><span class="k">Set ${i + 1}</span><span class="v">${wFmt(e.sets[i].w)} <small>×</small> ${e.sets[i].r}</span><span class="check">${icon('check')}</span></div>`);
    else rows.push(`<div class="set ${i === si ? 'now' : 'later'}"><span class="k">Set ${i + 1}</span><span class="v">${wFmt(planned)} <small>× ${repRange(t)}</small></span></div>`);
  }
  const dots = a.exercises.map((x, i) => `<i class="${i < a.exIdx ? 'done' : i === a.exIdx ? 'now' : ''}"></i>`).join('');
  const last = sug.last ? `<p class="muted small">Last time: ${sug.last.map(s => `${toDisp(s.w) || 'BW'}×${s.r}`).join(', ')}</p>` : '';
  const up = sug.up && si === 0 ? `<span class="pill good">↑ Try ${wFmt(sug.w)} today</span>` : '';
  return `${topBar(`Exercise ${a.exIdx + 1} of ${n}`)}
    <div class="progress-dots">${dots}</div>
    <h1>${esc(e.name)}</h1>
    <div class="chips"><span class="pill accent">${targetStr(t)}</span><span class="pill">Rest ${fmtTime(t.rest)}</span>${up}${si === 0 && a.phase === 'ready' ? `<button class="chip" data-act="wk-swap">Swap</button>` : ''}</div>
    ${t.note ? `<p class="muted small">${esc(t.note)}</p>` : ''}
    ${stageBlock(a, e, si)}
    <div class="sets">${rows.join('')}</div>${last}`;
}

// The big ring is always the current stage: ready (counting up), set (counting up), rest (counting down).
function stageBlock(a, e, si) {
  const t = e.target, isLastEx = a.exIdx === a.exercises.length - 1;
  if (a.phase === 'set') {
    return `<div class="timer-block">${ring(`<span>Set ${si + 1}</span><div class="big good" data-timer="stage">0:00</div>`, 'good')}</div>
      <button class="btn primary" data-act="wk-endset">End set</button>`;
  }
  if (a.phase === 'rest') {
    const next = { next: `Next: ${esc(a.exercises[a.exIdx + 1]?.name)}`, cardio: a.cardioKind ? 'Next: cardio' : 'Next: finish', same: `Next: set ${si + 1}` }[a.afterRest];
    return `<div class="timer-block">${ring(`<span>Rest</span><div class="big" data-timer="stage">${fmtTime(a.restTotal)}</div><span class="sub">${next}</span>`)}</div>
      <div class="btn-row"><button class="btn" data-act="wk-rest" data-d="-15">−15s</button><button class="btn" data-act="wk-rest" data-d="15">+15s</button><button class="btn" data-act="wk-rest-skip">Skip</button></div>
      ${logCard(e)}`;
  }
  const done = si >= t.sets;
  const main = done
    ? `<button class="btn primary" data-act="wk-next">${isLastEx ? (a.cardioKind ? 'On to cardio' : 'Finish workout') : 'Next exercise'}</button><button class="btn" data-act="wk-start">Add a set</button>`
    : `<button class="btn primary" data-act="wk-start">Start set ${si + 1}</button>`;
  return `<div class="timer-block">${ring(`<span>${done ? 'Done' : 'Ready'}</span><div class="big" data-timer="stage">0:00</div>`)}</div>
    ${main}<div class="btn-row nav">
      <button class="btn ghost" data-act="wk-prev" ${a.exIdx === 0 ? 'disabled' : ''}>‹ Prev</button>
      <button class="btn ghost" data-act="wk-next">${isLastEx ? (a.cardioKind ? 'Cardio ›' : 'Finish ›') : 'Skip ›'}</button></div>`;
}

// Edits the set just finished; changes save immediately.
function logCard(e) {
  const s = e.sets[e.sets.length - 1], t = e.target, step = t.unit === 'm' ? 5 : 1;
  return `<div class="card log"><p class="eyebrow">Set ${e.sets.length} · how did it go?</p>
    <div class="stepper"><button data-act="wk-w" data-d="-1">−</button>
      <label><input id="in-w" type="number" inputmode="decimal" step="any" value="${toDisp(s.w)}" data-change="wk-w"><span>${unit()}${s.w ? '' : ' · bodyweight'}</span></label>
      <button data-act="wk-w" data-d="1">+</button></div>
    <div class="stepper"><button data-act="wk-r" data-d="-${step}">−</button>
      <label><input id="in-r" type="number" inputmode="numeric" value="${s.r}" data-change="wk-r"><span>${t.unit === 'm' ? 'meters' : 'reps'}</span></label>
      <button data-act="wk-r" data-d="${step}">+</button></div>
    <div class="seg">${['easy', 'solid', 'grind'].map(f => `<button class="${s.feel === f ? 'on' : ''}" data-act="wk-feel" data-v="${f}">${f[0].toUpperCase() + f.slice(1)}</button>`).join('')}</div>
    </div>`;
}

export function swapSheet() {
  const a = A(), e = cur();
  const def = a.custom ? null : PLAN[a.day].lifts.find(d => d.id === e.baseId);
  const opts = def ? [...new Set([def.name, def.swaps.hotel, def.swaps.body])] : [e.name];
  const tag = n => !def ? 'Planned' : n === def.name ? 'Gym' : n === def.swaps.hotel ? 'Hotel' : 'Body';
  return `<h2>Swap ${esc(e.name)}</h2>
    ${opts.map(n => `<button class="opt ${slug(n) === e.id ? 'on' : ''}" data-act="wk-doswap" data-name="${esc(n)}"><span>${esc(n)}</span><span class="pill">${tag(n)}</span></button>`).join('')}
    <div class="inline"><input id="swap-custom" placeholder="Something else, like machine chest press"><button class="btn" data-act="wk-swap-custom">Use</button></div>
    <p class="muted small">Each exercise keeps its own history.</p>`;
}

export function quitSheet() {
  const a = A(), inCardio = a.phase === 'cardio' || a.phase === 'cardio-setup';
  return `<h2>Workout</h2>
    <button class="opt" data-act="wk-later"><span>Keep it and go home</span><span class="muted">Resume anytime</span></button>
    ${inCardio || !a.cardioKind ? '' : '<button class="opt" data-act="wk-tocardio"><span>Finish lifts, start cardio</span></button>'}
    <button class="opt" data-act="wk-finish"><span>Finish workout now</span><span class="muted">Saves what you logged</span></button>
    <button class="opt danger" data-act="wk-discard"><span>Discard workout</span></button>`;
}

function startRest(afterRest) {
  const a = A(), sec = cur().target.rest;
  Object.assign(a, { phase: 'rest', restEnd: Date.now() + sec * 1000, restTotal: sec, afterRest });
}

function endRest() {
  const a = A();
  if (a.afterRest === 'cardio') return toCardio();
  if (a.afterRest === 'next') a.exIdx++;
  toReady(a);
  save(); render();
}

function toReady(a) {
  a.phase = 'ready';
  a.readyAt = Date.now();
}

function toCardio() {
  if (!A().cardioKind) return finishWorkout();
  A().phase = 'cardio-setup';
  state.sheet = null;
  save(); render();
}

export function finishWorkout() {
  const a = A();
  const exercises = a.exercises.filter(e => e.sets.length).map(({ baseId, id, name, sets, target }) => ({ baseId, id, name, sets, target }));
  const durationSec = Math.round((Date.now() - a.startedAt) / 1000);
  const prev = a.continueOf && db.sessions.find(x => x.id === a.continueOf);
  let s;
  if (prev) {
    s = prev;
    mergeInto(s, exercises);
    if (a.cardioResult) s.cardio = a.cardioResult;
    s.durationSec = durationOf(s) + durationSec;
  } else {
    s = {
      id: String(Date.now()), date: a.date, day: a.day, mode: a.mode, startedAt: a.startedAt, endedAt: Date.now(), durationSec,
      exercises, cardio: a.cardioResult || null, ...(a.custom ? { custom: true, name: a.name, cardioKind: a.cardioKind } : {}),
    };
    db.sessions.push(s);
  }
  db.active = null;
  save();
  keepAwake(false);
  go('today', 'session', { id: s.id, fresh: true });
}

// Continued exercises replace their partial version; order follows the day's plan.
function mergeInto(s, exercises) {
  for (const e of exercises) {
    const i = s.exercises.findIndex(x => x.baseId === e.baseId);
    if (i >= 0) s.exercises[i] = e; else s.exercises.push(e);
  }
  const order = PLAN[s.day].lifts.map(d => d.id);
  s.exercises.sort((x, y) => order.indexOf(x.baseId) - order.indexOf(y.baseId));
}

export function tick() {
  const a = A();
  if (!a || state.route !== 'workout') return;
  const now = Date.now();
  setText('[data-timer=total]', fmtTime((now - a.startedAt) / 1000));
  if (a.phase === 'ready') setText('[data-timer=stage]', fmtTime((now - (a.readyAt || a.startedAt)) / 1000));
  if (a.phase === 'set') setText('[data-timer=stage]', fmtTime((now - a.setStart) / 1000));
  if (a.phase === 'rest') {
    const left = (a.restEnd - now) / 1000;
    if (left <= 0) { beep(3); endRest(); return; }
    setText('[data-timer=stage]', fmtTime(Math.ceil(left)));
    const r = document.querySelector('[data-timer=ring]');
    if (r) r.style.strokeDashoffset = String(RING_C * Math.min(1, left / a.restTotal));
  }
  if (a.phase === 'cardio') cardioTick(now);
}

const num = v => { const n = parseFloat(v); return Number.isFinite(n) && n >= 0 ? n : 0; };

export const actions = {
  'wk-start': () => { unlockAudio(); Object.assign(A(), { phase: 'set', setStart: Date.now() }); save(); render(); },
  'wk-endset': () => {
    const a = A(), e = cur(), sug = suggest(e.id, e.target);
    const lastSame = sug.last?.[e.sets.length]?.r;
    e.sets.push({ w: plannedWeight(e, sug), r: e.sets.length ? e.sets[e.sets.length - 1].r : (lastSame ?? e.target.repMax), feel: 'solid', dur: Math.round((Date.now() - a.setStart) / 1000) });
    const moreSets = e.sets.length < e.target.sets, lastEx = a.exIdx === a.exercises.length - 1;
    startRest(moreSets ? 'same' : lastEx ? 'cardio' : 'next');
    save(); render();
  },
  'wk-w': el => { const s = lastSet(); s.w = fromDisp(Math.max(0, toDisp(s.w) + Number(el.dataset.d) * incDisp())); save(); render(); },
  'wk-r': el => { const s = lastSet(); s.r = Math.max(0, s.r + Number(el.dataset.d)); save(); render(); },
  'wk-feel': el => { lastSet().feel = el.dataset.v; save(); render(); },
  'wk-rest': el => { A().restEnd += Number(el.dataset.d) * 1000; A().restTotal = Math.max(1, A().restTotal + Number(el.dataset.d)); save(); tick(); },
  'wk-rest-skip': () => endRest(),
  'wk-next': () => {
    const a = A();
    if (a.exIdx === a.exercises.length - 1) return toCardio();
    a.exIdx++; toReady(a); save(); render();
  },
  'wk-prev': () => { const a = A(); a.exIdx = Math.max(0, a.exIdx - 1); toReady(a); save(); render(); },
  'wk-swap': () => { state.sheet = 'swap'; render(); },
  'wk-doswap': el => { const e = cur(); e.name = el.dataset.name; e.id = slug(e.name); state.sheet = null; save(); render(); },
  'wk-swap-custom': () => {
    const v = document.getElementById('swap-custom').value.trim();
    if (!v) return;
    const e = cur(); e.name = v; e.id = slug(v); state.sheet = null; save(); render();
  },
  'wk-menu': () => { state.sheet = 'quit'; render(); },
  'wk-later': () => go('today'),
  'wk-tocardio': () => toCardio(),
  'wk-finish': () => { state.sheet = null; finishWorkout(); },
  'wk-discard': () => {
    if (!confirm('Discard this workout? Nothing from it will be saved.')) return;
    db.active = null; save(); keepAwake(false); go('today');
  },
  'go-workout': () => { unlockAudio(); keepAwake(true); go('today', 'workout'); },
};

export const changes = {
  'wk-w': el => { lastSet().w = fromDisp(num(el.value)); save(); render(); },
  'wk-r': el => { lastSet().r = Math.round(num(el.value)); save(); render(); },
};
