import { db, save, wFmt, suggest, sessionOn, extrasOn, dayStatus, metric, sessionsSorted, toDisp, fromDisp, unit, remainingOf, sessionName, durationOf } from './store.js';
import { PLAN, MODES, CARDIO_NAMES } from './data.js';
import { esc, fmtTime, todayStr, addDays, weekday, fmtDate, parseYmd, ymd } from './util.js';
import { go, render, state } from './app.js';
import { startWorkout, targetStr } from './workout.js';
import { icon } from './icons.js';

const DOW = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
const MODE_ICON = { full: 'dumbbell', hotel: 'hotel', body: 'body' };
const leftStr = r => [r.lifts.length ? `${r.lifts.length} lift${r.lifts.length > 1 ? 's' : ''}` : '', r.cardio ? 'cardio' : ''].filter(Boolean).join(' + ');
const mondayOf = d => addDays(d, -((weekday(d) + 6) % 7));

function weekStrip() {
  const mon = mondayOf(todayStr());
  return `<div class="week">${[0, 1, 2, 3, 4, 5, 6].map(i => {
    const d = addDays(mon, i);
    return `<div class="wd">${DOW[weekday(d)]}<div class="dot ${dayStatus(d)}">${Number(d.slice(8))}</div></div>`;
  }).join('')}</div>`;
}

function planCard(date) {
  const plan = PLAN[weekday(date)];
  const sets = plan.lifts.reduce((n, l) => n + l.sets, 0);
  const lifts = plan.lifts.map((def, i) => {
    const s = suggest(def.id, def);
    const w = s.w ? `${wFmt(s.w)}${s.up ? '<small>↑ up</small>' : ''}` : '';
    return `<div class="ex-row"><div class="n">${i + 1}</div><div class="t"><b>${esc(def.name)}</b><span>${targetStr(def)}</span></div><div class="w">${w}</div></div>`;
  }).join('');
  return `<div class="hero">
    <p class="eyebrow">${plan.focus} day</p>
    <h1>${plan.name}</h1>
    <div class="hero-stats"><div><span>Lifts</span><b>${plan.lifts.length}</b></div><div><span>Sets</span><b>${sets}</b></div><div><span>Cardio</span><b>${CARDIO_NAMES[plan.cardio].split(' ')[0]}</b></div></div>
    <div class="list">${lifts}<div class="ex-row cardio"><div class="n">${icon('play')}</div><div class="t"><b>${CARDIO_NAMES[plan.cardio]}</b><span>After lifts</span></div></div></div>
    <button class="btn primary" data-act="open-mode" data-date="${date}">${icon('play')} Begin workout</button></div>`;
}

export function todayView() {
  const t = todayStr(), plan = PLAN[weekday(t)];
  let main;
  if (db.active) {
    main = `<div class="card"><h2>${esc(db.active.name)}${db.active.continueOf ? ' (continued)' : ''} in progress</h2>
      <p class="muted">Started ${new Date(db.active.startedAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}</p>
      <button class="btn primary" data-act="go-workout">Resume workout</button></div>`;
  } else if (sessionOn(t)) {
    const s = sessionOn(t), rem = remainingOf(s);
    main = `<div class="card"><h2>${PLAN[s.day].name} ${rem ? 'partly done' : 'done <span class="ok">✓</span>'}</h2>
      ${rem ? `<p class="muted">${leftStr(rem)} left</p><button class="btn primary" data-act="continue" data-id="${s.id}">Continue workout</button>` : ''}
      <button class="btn" data-act="open-session" data-id="${s.id}">View summary</button></div>`;
  } else if (!plan) {
    main = '<div class="card"><h2>Recover</h2><p class="muted">Recover, eat, sleep. Back at it Monday.</p></div>';
  } else {
    main = planCard(t);
  }
  const mon = mondayOf(t);
  const missed = [];
  for (let d = mon; d < t; d = addDays(d, 1)) if (dayStatus(d) === 'missed') missed.push(d);
  const makeups = !db.active && missed.length ? `<h3>Missed this week</h3><div class="list">${missed.map(d =>
    `<div class="row"><span>${fmtDate(d, { weekday: 'long' })} · ${PLAN[weekday(d)].name}</span><button class="chip" data-act="open-mode" data-date="${d}">Make up</button></div>`).join('')}</div>` : '';
  const unfinished = [];
  for (let d = mon; d < t; d = addDays(d, 1)) { const s = sessionOn(d); if (remainingOf(s)) unfinished.push(s); }
  const cont = !db.active && unfinished.length ? `<h3>Unfinished this week</h3><div class="list">${unfinished.map(s =>
    `<div class="row"><span>${fmtDate(s.date, { weekday: 'long' })} · ${PLAN[s.day].name}<br><small class="muted">${leftStr(remainingOf(s))} left</small></span><button class="chip" data-act="continue" data-id="${s.id}">Continue</button></div>`).join('')}</div>` : '';
  const extras = extrasOn(t).map(s => `<button class="row link" data-act="open-session" data-id="${s.id}"><span>${esc(s.name)} <span class="ok">✓</span></span><span>›</span></button>`).join('');
  const custom = db.active ? '' : `<h3>Extra workout</h3>${extras ? `<div class="list">${extras}</div>` : ''}
    <button class="btn" data-act="plan">${icon("plus")} ${db.draft?.items?.length || db.draft?.cardio ? 'Continue planning your custom workout' : 'Plan a custom workout'}</button>`;
  return `<p class="eyebrow">${fmtDate(t, { weekday: 'long', month: 'long', day: 'numeric' })}</p>
    <h1>${plan ? 'Today' : 'Rest day'}</h1>
    ${weekStrip()}${main}${cont}${makeups}${custom}`;
}

export function modeSheet() {
  const d = state.sheetParams.date;
  const label = d === todayStr() ? '' : ` · ${fmtDate(d, { weekday: 'long' })}`;
  return `<h2>Where are you training?${label}</h2>
    ${Object.entries(MODES).map(([k, m]) => `<button class="opt" data-act="start-workout" data-mode="${k}"><span class="oi">${icon(MODE_ICON[k])}</span><span class="ot">${m.name}<small>${m.desc}</small></span></button>`).join('')}`;
}

export function sessionView({ id, fresh }) {
  const s = db.sessions.find(x => x.id === id);
  if (!s) return '<p>Session not found.</p>';
  const rem = !db.active && remainingOf(s);
  const prior = sessionsSorted().filter(x => x.endedAt < s.endedAt);
  const volume = s.exercises.filter(e => e.target.unit !== 'm').reduce((n, e) => n + e.sets.reduce((m, st) => m + st.w * st.r, 0), 0);
  const prs = [], next = [];
  for (const e of s.exercises) {
    const m = metric(e.sets, e.target);
    const prev = prior.flatMap(x => x.exercises.filter(y => y.id === e.id && y.sets.length)).map(y => metric(y.sets, y.target).v);
    if (prev.length && m.v > Math.max(...prev) + 0.01) prs.push(`<div class="row"><span>🏆 ${esc(e.name)}</span><span>${m.fmt(m.v)}</span></div>`);
    const sug = suggest(e.id, e.target), top = Math.max(...e.sets.map(x => x.w));
    if (top) next.push(`<div class="row"><span>${esc(e.name)}</span><span class="${sug.up ? 'ok' : 'muted'}">${sug.up ? `${wFmt(top)} → ${wFmt(sug.w)}` : `stay at ${wFmt(top)}`}</span></div>`);
  }
  const ex = s.exercises.map(e => `<div class="row"><span>${esc(e.name)}</span><span class="muted">${e.sets.map(x => `${toDisp(x.w) || 'BW'}×${x.r}`).join(', ')}</span></div>`).join('');
  const c = s.cardio;
  const cardio = c ? `<h3>${esc(c.name)}</h3><div class="list"><div class="row"><span>Time</span><span>${fmtTime(c.totalSec)}</span></div>
    ${c.jogMph ? `<div class="row"><span>Jog speed</span><span>${c.jogMph} mph</span></div>` : ''}
    ${c.kind === 'hyrox' || c.kind === 'row' ? c.log.map(l => `<div class="row"><span>${esc(l.label)}</span><span>${fmtTime(l.sec)}</span></div>`).join('') : ''}</div>` : '';
  return `${fresh ? '' : '<button class="btn ghost back" data-act="back">‹ Back</button>'}
    <h1>${esc(sessionName(s))}${fresh ? ' done' : ''}</h1>
    <p class="muted">${fmtDate(s.date, { weekday: 'long', month: 'short', day: 'numeric' })} · ${s.custom ? 'Extra workout' : MODES[s.mode].name}</p>
    ${rem ? `<div class="card"><p class="eyebrow">Not finished</p><p>${leftStr(rem)} left</p><button class="btn primary" data-act="continue" data-id="${s.id}">Continue workout</button></div>` : ''}
    <div class="stats"><div><span>Time</span><b>${fmtTime(durationOf(s))}</b></div>
      <div><span>Volume</span><b>${Math.round(toDisp(volume)).toLocaleString()} ${unit()}</b></div></div>
    ${prs.length ? `<h3>Personal records</h3><div class="list">${prs.join('')}</div>` : ''}
    ${next.length ? `<h3>Next time</h3><div class="list">${next.join('')}</div>` : ''}
    <h3>Lifts</h3><div class="list">${ex || '<div class="row muted">No sets logged</div>'}</div>
    ${cardio}
    ${fresh ? '<button class="btn primary" data-act="back">Done</button>' : `<button class="btn ghost danger" data-act="del-session" data-id="${s.id}">Delete this session</button>`}`;
}

export function calendarView() {
  const t = todayStr();
  const month = state.cal || t.slice(0, 7);
  const first = parseYmd(`${month}-01`);
  const start = addDays(ymd(first), -((first.getDay() + 6) % 7));
  const cells = [];
  let done = 0, planned = 0;
  for (let i = 0; i < 42; i++) {
    const d = addDays(start, i), inMonth = d.slice(0, 7) === month, st = dayStatus(d);
    if (i >= 35 && !inMonth) break;
    if (inMonth && st.startsWith('done')) done++;
    if (inMonth && (st.startsWith('done') || st === 'missed')) planned++;
    const s = sessionOn(d);
    cells.push(`<button class="dot ${inMonth ? st : 'out'} ${d === t ? 'is-today' : ''}" ${s ? `data-act="open-session" data-id="${s.id}"` : ''}>${Number(d.slice(8))}</button>`);
  }
  const shift = n => { const d = new Date(first); d.setMonth(d.getMonth() + n); return ymd(d).slice(0, 7); };
  return `<div class="cal-head"><button class="icon" data-act="cal" data-m="${shift(-1)}">‹</button>
      <h1>${first.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}</h1>
      <button class="icon" data-act="cal" data-m="${shift(1)}">›</button></div>
    <div class="cal">${['M', 'T', 'W', 'T', 'F', 'S', 'S'].map(d => `<span>${d}</span>`).join('')}${cells.join('')}</div>
    <div class="legend"><span><i class="dot done"></i>Done</span><span><i class="dot done travel"></i>Hotel / bodyweight</span><span><i class="dot missed"></i>Missed</span><span><i class="dot done partial"></i>Unfinished</span><span><i class="dot extra-key"></i>Extra workout</span></div>
    <div class="stats"><div><span>This month</span><b>${done} of ${planned}</b></div><div><span>Streak</span><b>${streak()} in a row</b></div></div>
    <p class="muted small">Tap a completed day to see that session.</p>`;
}

function streak() {
  let d = todayStr(), n = 0;
  if (!dayStatus(d).startsWith('done')) d = addDays(d, -1);
  for (let i = 0; i < 400; i++, d = addDays(d, -1)) {
    const st = dayStatus(d);
    if (st.startsWith('done')) n++;
    else if (st !== 'rest') break;
  }
  return n;
}

const KEY_LIFTS = Object.values(PLAN).flatMap(p => p.lifts.filter(l => l.key));

export function setupView() {
  const u = db.settings.unit;
  const bw = db.weights.length ? toDisp(db.weights[db.weights.length - 1].lb) : '';
  return `<h1>Welcome</h1><p class="muted">Quick setup. Everything here can be changed later.</p>
    <div class="list">
      <div class="row"><span>Units</span><span class="seg small">${['lb', 'kg'].map(x => `<button class="${u === x ? 'on' : ''}" data-act="set-unit" data-u="${x}">${x}</button>`).join('')}</span></div>
      <div class="row"><span>Body weight</span><span class="ins"><input id="su-bw" type="number" inputmode="decimal" value="${bw}"> ${u}</span></div>
      <div class="row"><span>Goal weight</span><span class="ins"><input id="su-goal" type="number" inputmode="decimal" value="${toDisp(db.settings.goalLb)}"> ${u}</span></div>
    </div>
    <h3>Starting weights</h3><p class="muted small">Optional. Leave blank and the app learns from your first session.</p>
    <div class="list">${KEY_LIFTS.map(l => `<div class="row"><span>${l.name}</span><span class="ins"><input type="number" inputmode="decimal" data-sw="${l.id}" value="${toDisp(db.startWeights[l.id])}"> ${u}</span></div>`).join('')}</div>
    <button class="btn primary" data-act="setup-save">${db.settings.setupDone ? 'Save' : 'Start training'}</button>`;
}

const posNum = v => { const n = parseFloat(v); return Number.isFinite(n) && n > 0 ? n : null; };

export function logWeight(lb) {
  const t = todayStr();
  db.weights = db.weights.filter(w => w.date !== t);
  db.weights.push({ date: t, lb });
  db.weights.sort((a, b) => a.date.localeCompare(b.date));
}

export const actions = {
  'open-mode': el => { state.sheet = 'mode'; state.sheetParams = { date: el.dataset.date }; render(); },
  'start-workout': el => { state.sheet = null; startWorkout(state.sheetParams.date, el.dataset.mode); },
  'open-session': el => go(state.tab, 'session', { id: el.dataset.id }),
  'back': () => go(state.tab),
  'del-session': el => {
    if (!confirm('Delete this session? This cannot be undone.')) return;
    db.sessions = db.sessions.filter(s => s.id !== el.dataset.id); save(); go(state.tab);
  },
  'cal': el => { state.cal = el.dataset.m; render(); },
  'set-unit': el => { db.settings.unit = el.dataset.u; save(); render(); },
  'setup-save': () => {
    const bw = posNum(document.getElementById('su-bw').value);
    if (bw) logWeight(fromDisp(bw));
    const goal = posNum(document.getElementById('su-goal').value);
    db.settings.goalLb = goal ? fromDisp(goal) : null;
    document.querySelectorAll('[data-sw]').forEach(i => {
      const v = posNum(i.value);
      if (v) db.startWeights[i.dataset.sw] = fromDisp(v); else delete db.startWeights[i.dataset.sw];
    });
    const first = !db.settings.setupDone;
    db.settings.setupDone = true;
    db.settings.startDate ||= todayStr();
    save();
    go(first ? 'today' : 'settings');
  },
};
