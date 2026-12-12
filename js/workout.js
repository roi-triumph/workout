import { db, save, toDisp, fromDisp, incDisp, unit, wFmt, suggest } from './store.js';
import { PLAN, liftFor, slug } from './data.js';
import { esc, fmtTime, weekday, setText } from './util.js';
import { go, render, state } from './app.js';
import { beep, unlockAudio, keepAwake } from './audio.js';
import { cardioSetupView, cardioRunView, cardioTick } from './cardio.js';

const A = () => db.active;
const cur = () => A().exercises[A().exIdx];

export const repRange = t => (t.repMin === t.repMax ? `${t.repMin}` : `${t.repMin}–${t.repMax}`) + (t.unit === 'm' ? ' m' : '') + (t.each ? ' each' : '');
export const targetStr = t => `${t.sets} × ${repRange(t)}`;

export function startWorkout(date, mode) {
  unlockAudio();
  const day = weekday(date);
  db.active = {
    date, day, mode, startedAt: Date.now(), exIdx: 0, phase: 'ready',
    exercises: PLAN[day].lifts.map(def => {
      const l = liftFor(def, mode);
      return {
        baseId: def.id, id: l.id, name: l.name, sets: [],
        target: { sets: def.sets, repMin: def.repMin, repMax: def.repMax, rest: def.rest, unit: def.unit || 'reps', each: !!def.each, note: def.note || '' },
      };
    }),
  };
  save();
  keepAwake(true);
  go('today', 'workout');
}

export function workoutView() {
  const a = A();
  if (a.phase === 'cardio-setup') return cardioSetupView();
  if (a.phase === 'cardio') return cardioRunView();
  return exerciseView();
}

export const topBar = title => `<div class="wk-top">
  <button class="icon" data-act="wk-menu" aria-label="Workout menu">✕</button>
  <span>${esc(title)}</span><span class="mono" data-timer="total"></span></div>`;

function plannedWeight(e, sug) {
  return e.sets.length ? e.sets[e.sets.length - 1].w : sug.w;
}

function exerciseView() {
  const a = A(), e = cur(), n = a.exercises.length, si = e.sets.length, t = e.target;
  const sug = suggest(e.id, t);
  const planned = plannedWeight(e, sug);
  const rows = [];
  for (let i = 0; i < Math.max(t.sets, si + (a.phase === 'set' || a.phase === 'log' ? 1 : 0)); i++) {
    if (i < si) rows.push(`<div class="row"><span>Set ${i + 1}</span><span>${wFmt(e.sets[i].w)} × ${e.sets[i].r} <b class="ok">✓</b></span></div>`);
    else rows.push(`<div class="row ${i === si ? 'now' : 'muted'}"><span>Set ${i + 1}</span><span>${wFmt(planned)} × ${repRange(t)}</span></div>`);
  }
  const last = sug.last ? `<p class="muted small">Last time: ${sug.last.map(s => `${toDisp(s.w) || 'BW'}×${s.r}`).join(', ')}</p>` : '';
  const up = sug.up && si === 0 ? `<span class="pill good">↑ Try ${wFmt(sug.w)} today</span>` : '';
  return `${topBar(`Exercise ${a.exIdx + 1} of ${n}`)}
    <h1>${esc(e.name)}</h1>
    <p class="muted">${targetStr(t)} · rest ${fmtTime(t.rest)}${t.note ? ` · ${esc(t.note)}` : ''}</p>
    <div class="chips">${up}${si === 0 && a.phase === 'ready' ? '<button class="chip" data-act="wk-swap">Swap</button>' : ''}</div>
    <div class="list">${rows.join('')}</div>${last}
    ${phaseBlock(a, e, si, planned, sug)}`;
}

function phaseBlock(a, e, si, planned, sug) {
  const t = e.target, isLastEx = a.exIdx === a.exercises.length - 1;
  if (a.phase === 'set') {
    return `<div class="timer-block"><div class="big good mono" data-timer="set">0:00</div><p class="muted">Set ${si + 1} in progress</p></div>
      <button class="btn primary" data-act="wk-endset">End set</button>`;
  }
  if (a.phase === 'log') {
    const p = a.pending, step = t.unit === 'm' ? 5 : 1;
    return `<div class="card log"><p class="muted">How did set ${si + 1} go?</p>
      <div class="stepper"><button data-act="wk-w" data-d="-1">−</button>
        <label><input id="in-w" type="number" inputmode="decimal" step="any" value="${toDisp(p.w)}" data-change="wk-w"><span>${unit()}${p.w ? '' : ' · BW'}</span></label>
        <button data-act="wk-w" data-d="1">+</button></div>
      <div class="stepper"><button data-act="wk-r" data-d="-${step}">−</button>
        <label><input id="in-r" type="number" inputmode="numeric" value="${p.r}" data-change="wk-r"><span>${t.unit === 'm' ? 'meters' : 'reps'}</span></label>
        <button data-act="wk-r" data-d="${step}">+</button></div>
      <div class="seg">${['easy', 'solid', 'grind'].map(f => `<button class="${p.feel === f ? 'on' : ''}" data-act="wk-feel" data-v="${f}">${f[0].toUpperCase() + f.slice(1)}</button>`).join('')}</div>
      </div><button class="btn primary" data-act="wk-save">Save set</button>`;
  }
  if (a.phase === 'rest') {
    const next = a.afterRest === 'next' ? `Next: ${esc(a.exercises[a.exIdx + 1].name)}` : `Next: set ${si + 1}`;
    return `<div class="timer-block"><p class="muted">Rest</p><div class="big mono" data-timer="rest">${fmtTime(a.restTotal)}</div>
      <div class="bar"><i data-timer="restbar"></i></div><p class="muted">${next}</p></div>
      <div class="btn-row"><button class="btn" data-act="wk-rest" data-d="-15">−15s</button><button class="btn" data-act="wk-rest" data-d="15">+15s</button><button class="btn" data-act="wk-rest-skip">Skip</button></div>`;
  }
  const done = si >= t.sets;
  const main = done
    ? `<button class="btn primary" data-act="wk-next">${isLastEx ? 'On to cardio' : 'Next exercise'}</button><button class="btn" data-act="wk-start">Add a set</button>`
    : `<button class="btn primary" data-act="wk-start">Start set ${si + 1}</button>`;
  return `${main}<div class="btn-row nav">
      <button class="btn ghost" data-act="wk-prev" ${a.exIdx === 0 ? 'disabled' : ''}>‹ Prev</button>
      <button class="btn ghost" data-act="wk-next">${isLastEx ? 'Cardio ›' : 'Skip ›'}</button></div>`;
}

export function swapSheet() {
  const a = A(), e = cur();
  const def = PLAN[a.day].lifts.find(d => d.id === e.baseId);
  const opts = [...new Set([def.name, def.swaps.hotel, def.swaps.body])];
  const tag = n => n === def.name ? 'Gym' : n === def.swaps.hotel ? 'Hotel' : 'Body';
  return `<h2>Swap ${esc(e.name)}</h2>
    ${opts.map(n => `<button class="opt ${slug(n) === e.id ? 'on' : ''}" data-act="wk-doswap" data-name="${esc(n)}"><span>${esc(n)}</span><span class="pill">${tag(n)}</span></button>`).join('')}
    <div class="inline"><input id="swap-custom" placeholder="Something else, like machine chest press"><button class="btn" data-act="wk-swap-custom">Use</button></div>
    <p class="muted small">Each exercise keeps its own history.</p>`;
}

export function quitSheet() {
  const a = A(), inCardio = a.phase === 'cardio' || a.phase === 'cardio-setup';
  return `<h2>Workout</h2>
    <button class="opt" data-act="wk-later"><span>Keep it and go home</span><span class="muted">Resume anytime</span></button>
    ${inCardio ? '' : '<button class="opt" data-act="wk-tocardio"><span>Finish lifts, start cardio</span></button>'}
    <button class="opt" data-act="wk-finish"><span>Finish workout now</span><span class="muted">Saves what you logged</span></button>
    <button class="opt danger" data-act="wk-discard"><span>Discard workout</span></button>`;
}

function startRest(afterRest) {
  const a = A(), sec = cur().target.rest;
  Object.assign(a, { phase: 'rest', restEnd: Date.now() + sec * 1000, restTotal: sec, afterRest });
}

function endRest() {
  const a = A();
  if (a.afterRest === 'next') a.exIdx++;
  a.phase = 'ready';
  save(); render();
}

function toCardio() {
  A().phase = 'cardio-setup';
  state.sheet = null;
  save(); render();
}

export function finishWorkout() {
  const a = A();
  const s = {
    id: String(Date.now()), date: a.date, day: a.day, mode: a.mode, startedAt: a.startedAt, endedAt: Date.now(),
    exercises: a.exercises.filter(e => e.sets.length).map(({ baseId, id, name, sets, target }) => ({ baseId, id, name, sets, target })),
    cardio: a.cardioResult || null,
  };
  db.sessions.push(s);
  db.active = null;
  save();
  keepAwake(false);
  go('today', 'session', { id: s.id, fresh: true });
}

export function tick() {
  const a = A();
  if (!a || state.route !== 'workout') return;
  const now = Date.now();
  setText('[data-timer=total]', fmtTime((now - a.startedAt) / 1000));
  if (a.phase === 'set') setText('[data-timer=set]', fmtTime((now - a.setStart) / 1000));
  if (a.phase === 'rest') {
    const left = (a.restEnd - now) / 1000;
    if (left <= 0) { beep(3); endRest(); return; }
    setText('[data-timer=rest]', fmtTime(Math.ceil(left)));
    const bar = document.querySelector('[data-timer=restbar]');
    if (bar) bar.style.width = `${Math.min(100, (1 - left / a.restTotal) * 100)}%`;
  }
  if (a.phase === 'cardio') cardioTick(now);
}

const num = v => { const n = parseFloat(v); return Number.isFinite(n) && n >= 0 ? n : 0; };

export const actions = {
  'wk-start': () => { unlockAudio(); Object.assign(A(), { phase: 'set', setStart: Date.now() }); save(); render(); },
  'wk-endset': () => {
    const a = A(), e = cur(), sug = suggest(e.id, e.target);
    const lastSame = sug.last?.[e.sets.length]?.r;
    a.pending = { w: plannedWeight(e, sug), r: e.sets.length ? e.sets[e.sets.length - 1].r : (lastSame ?? e.target.repMax), feel: 'solid', dur: Math.round((Date.now() - a.setStart) / 1000) };
    a.phase = 'log'; save(); render();
  },
  'wk-w': el => { const p = A().pending; p.w = fromDisp(Math.max(0, toDisp(p.w) + Number(el.dataset.d) * incDisp())); save(); render(); },
  'wk-r': el => { const p = A().pending; p.r = Math.max(0, p.r + Number(el.dataset.d)); save(); render(); },
  'wk-feel': el => { A().pending.feel = el.dataset.v; save(); render(); },
  'wk-save': () => {
    const a = A(), e = cur(), p = a.pending, t = e.target;
    e.sets.push({ w: p.w, r: p.r, feel: p.feel, dur: p.dur });
    a.pending = null;
    const moreSets = e.sets.length < t.sets, lastEx = a.exIdx === a.exercises.length - 1;
    if (!moreSets && lastEx) a.phase = 'cardio-setup';
    else startRest(moreSets ? 'same' : 'next');
    save(); render();
  },
  'wk-rest': el => { A().restEnd += Number(el.dataset.d) * 1000; A().restTotal = Math.max(1, A().restTotal + Number(el.dataset.d)); save(); tick(); },
  'wk-rest-skip': () => endRest(),
  'wk-next': () => {
    const a = A();
    if (a.exIdx === a.exercises.length - 1) return toCardio();
    a.exIdx++; a.phase = 'ready'; save(); render();
  },
  'wk-prev': () => { const a = A(); a.exIdx = Math.max(0, a.exIdx - 1); a.phase = 'ready'; save(); render(); },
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
  'wk-w': el => { A().pending.w = fromDisp(num(el.value)); save(); render(); },
  'wk-r': el => { A().pending.r = Math.round(num(el.value)); save(); render(); },
};
