import { db, save } from './store.js';
import { PLAN, CARDIO_NAMES, cardioPhases } from './data.js';
import { esc, fmtTime, setText } from './util.js';
import { render } from './app.js';
import { beep, unlockAudio } from './audio.js';
import { topBar, finishWorkout } from './workout.js';

const A = () => db.active;
const totalOf = phases => phases.every(p => p.sec) ? phases.reduce((n, p) => n + p.sec, 0) : null;

export function intervalsForm() {
  const iv = db.intervals;
  const f = (k, label) => `<div class="row"><span>${label}</span><span class="ins">
      <input type="number" inputmode="decimal" value="${iv[k].min}" data-change="iv" data-k="${k}.min"> min
      <input type="number" inputmode="decimal" step="0.1" value="${iv[k].mph}" data-change="iv" data-k="${k}.mph"> mph</span></div>`;
  return `<div class="list">${f('warm', 'Warm-up walk')}${f('jog', 'Jog')}${f('walk', 'Walk')}
    <div class="row"><span>Rounds</span><span class="ins"><input type="number" inputmode="numeric" value="${iv.rounds}" data-change="iv" data-k="rounds"></span></div>
    ${f('cool', 'Cooldown walk')}</div>`;
}

export function cardioSetupView() {
  const a = A(), kind = PLAN[a.day].cardio, phases = cardioPhases(kind, a.mode, db.intervals);
  const total = totalOf(phases);
  const body = kind === 'intervals'
    ? `${intervalsForm()}<p class="muted small">Changes are saved as your new default.</p>`
    : `<div class="list">${phases.map(p => `<div class="row"><span>${esc(p.label)}</span><span class="muted">${p.sec ? fmtTime(p.sec) : esc(p.detail)}</span></div>`).join('')}</div>`;
  return `${topBar('Cardio')}
    <h1>${CARDIO_NAMES[kind]}</h1>
    <p class="muted">${total ? `${Math.round(total / 60)} min total` : 'Tap Done as you finish each step'}</p>
    ${body}
    <button class="btn primary" data-act="c-start">Start cardio</button>
    <button class="btn ghost" data-act="wk-finish">Skip cardio and finish</button>`;
}

const elapsed = (c, now) => ((c.pausedAt || now) - c.phaseStart) / 1000;

export function cardioRunView() {
  const c = A().cardio, p = c.phases[c.idx], nx = c.phases[c.idx + 1];
  const segs = c.phases.map((q, i) => `<i class="${q.kind} ${i < c.idx ? 'past' : i === c.idx ? 'now' : ''}" style="flex:${q.sec || 90}"></i>`).join('');
  const btns = p.sec
    ? `<div class="btn-row"><button class="btn" data-act="c-pause">${c.pausedAt ? 'Resume' : 'Pause'}</button><button class="btn" data-act="c-done">Skip step</button></div>`
    : `<button class="btn primary" data-act="c-done">Done</button><button class="btn" data-act="c-pause">${c.pausedAt ? 'Resume' : 'Pause'}</button>`;
  return `${topBar(c.name)}
    <p class="muted">Step ${c.idx + 1} of ${c.phases.length}</p>
    <div class="cbox ${p.kind}"><div>${esc(p.label)}</div><div class="big mono" data-timer="phase">${fmtTime(p.sec ? p.sec - elapsed(c, Date.now()) : elapsed(c, Date.now()))}</div><div>${esc(p.detail)}</div></div>
    <div class="segs">${segs}</div>
    <div class="list">
      <div class="row"><span>Next</span><span>${nx ? `${esc(nx.label)}${nx.sec ? ` · ${fmtTime(nx.sec)}` : ''}` : 'Finish'}</span></div>
      <div class="row"><span>Cardio time</span><span class="mono" data-timer="ctotal"></span></div>
    </div>
    ${btns}
    <button class="btn ghost" data-act="c-end">End cardio</button>`;
}

function advance(c, sec) {
  const p = c.phases[c.idx];
  c.log.push({ label: p.label, kind: p.kind, sec: Math.round(sec) });
  c.idx++;
}

function finishCardio() {
  const a = A(), c = a.cardio;
  const result = { kind: c.kind, name: c.name, totalSec: c.log.reduce((n, l) => n + l.sec, 0), log: c.log };
  if (c.kind === 'intervals' && a.mode !== 'body') result.jogMph = c.iv.jog.mph;
  if (c.kind === 'row' && a.mode === 'full') result.splits = c.log.filter(l => l.kind === 'work').map(l => l.sec);
  a.cardioResult = result;
  finishWorkout();
}

export function cardioTick(now) {
  const c = A().cardio;
  if (c.pausedAt) return;
  let changed = false;
  // Loop catches up multiple phases after the phone was locked.
  while (c.idx < c.phases.length) {
    const p = c.phases[c.idx];
    if (!p.sec || now < c.phaseStart + p.sec * 1000) break;
    c.phaseStart += p.sec * 1000;
    advance(c, p.sec);
    changed = true;
  }
  if (changed) {
    beep(3);
    if (c.idx >= c.phases.length) return finishCardio();
    save(); render(); return;
  }
  const p = c.phases[c.idx], e = elapsed(c, now);
  setText('[data-timer=phase]', fmtTime(p.sec ? Math.ceil(p.sec - e) : e));
  setText('[data-timer=ctotal]', fmtTime(c.log.reduce((n, l) => n + l.sec, 0) + e));
}

export const cardioActions = {
  'c-start': () => {
    unlockAudio();
    const a = A(), kind = PLAN[a.day].cardio;
    a.cardio = {
      kind, name: CARDIO_NAMES[kind], phases: cardioPhases(kind, a.mode, db.intervals),
      idx: 0, phaseStart: Date.now(), pausedAt: null, log: [], iv: structuredClone(db.intervals),
    };
    a.phase = 'cardio';
    beep(1); save(); render();
  },
  'c-pause': () => {
    const c = A().cardio, now = Date.now();
    if (c.pausedAt) { c.phaseStart += now - c.pausedAt; c.pausedAt = null; } else c.pausedAt = now;
    save(); render();
  },
  'c-done': () => {
    const c = A().cardio, now = Date.now();
    advance(c, elapsed(c, now));
    c.phaseStart = now; c.pausedAt = null;
    if (c.idx >= c.phases.length) return finishCardio();
    beep(1); save(); render();
  },
  'c-end': () => {
    if (!confirm('End cardio and finish the workout?')) return;
    const c = A().cardio, e = elapsed(c, Date.now());
    if (e >= 1) advance(c, e);
    finishCardio();
  },
};

export const cardioChanges = {
  iv: el => {
    const [k, f] = el.dataset.k.split('.'), v = parseFloat(el.value);
    if (!Number.isFinite(v) || v <= 0) return render();
    if (f) db.intervals[k][f] = Math.round(v * 10) / 10;
    else db.intervals[k] = Math.max(1, Math.round(v));
    save(); render();
  },
};
