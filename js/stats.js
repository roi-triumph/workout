import { db, save, toDisp, fromDisp, unit, setsHistory, metric, sessionsSorted } from './store.js';
import { PLAN, CARDIO_NAMES } from './data.js';
import { esc, fmtTime, todayStr, addDays, fmtDate, dayNum, lineChart, weekday } from './util.js';
import { render, state } from './app.js';
import { logWeight } from './home.js';

const CARDIO_METRIC = {
  intervals: { label: 'Jog speed', get: c => c.jogMph, fmt: v => `${v} mph` },
  row: { label: 'Avg 500 m split', get: c => c.splits?.length ? c.splits.reduce((a, b) => a + b, 0) / c.splits.length : null, fmt: fmtTime },
  hyrox: { label: 'Total time', get: c => c.totalSec, fmt: fmtTime },
  zone2: { label: 'Time', get: c => c.totalSec, fmt: fmtTime },
  bike: { label: 'Time', get: c => c.totalSec, fmt: fmtTime },
};

function options() {
  const lifts = new Map();
  for (const s of sessionsSorted()) for (const e of s.exercises) if (e.sets.length) lifts.set(e.id, e.name);
  const cardio = [...new Set(db.sessions.filter(s => s.cardio).map(s => s.cardio.kind))];
  return { lifts, cardio };
}

export function progressView() {
  const { lifts, cardio } = options();
  if (!lifts.size && !cardio.length) return '<h1>Progress</h1><p class="muted">Finish your first workout and your charts show up here.</p>';
  const todays = (PLAN[weekday(todayStr())]?.lifts || []).map(l => l.id).find(id => lifts.has(id));
  const sel = state.prog || todays || [...lifts.keys()][0] || `cardio:${cardio[0]}`;
  const opts = [...lifts].map(([id, n]) => `<option value="${id}" ${id === sel ? 'selected' : ''}>${esc(n)}</option>`).join('')
    + cardio.map(k => `<option value="cardio:${k}" ${`cardio:${k}` === sel ? 'selected' : ''}>${CARDIO_NAMES[k]}</option>`).join('');
  const body = sel.startsWith('cardio:') ? cardioProgress(sel.slice(7)) : liftProgress(sel);
  return `<h1>Progress</h1><select data-change="prog">${opts}</select>${body}`;
}

function liftProgress(id) {
  const hist = setsHistory(id);
  if (!hist.length) return '';
  const ms = hist.map(h => metric(h.sets, h.target));
  const m = ms[ms.length - 1];
  const best = Math.max(...ms.map(x => x.v));
  const first = ms[0].v, delta = m.v - first;
  const pts = hist.map((h, i) => [dayNum(h.date) + i * 0.01, ms[i].v]);
  const rows = hist.slice(-12).reverse().map(h => `<div class="row"><span>${fmtDate(h.date)}</span><span class="muted">${h.sets.map(s => `${toDisp(s.w) || 'BW'}×${s.r}`).join(', ')}</span></div>`).join('');
  return `<div class="stats"><div><span>${m.label}</span><b>${m.fmt(m.v)}</b></div><div><span>Best</span><b>${m.fmt(best)}</b></div></div>
    ${lineChart([{ pts, cls: 'l-accent' }], { fmtY: m.fmt })}
    <p class="muted small">${m.label} over ${hist.length} sessions${hist.length > 1 ? ` · ${delta >= 0 ? '+' : '−'}${m.fmt(Math.abs(delta))}` : ''}</p>
    <h3>History</h3><div class="list">${rows}</div>`;
}

function cardioProgress(kind) {
  const cm = CARDIO_METRIC[kind];
  const hist = sessionsSorted().filter(s => s.cardio?.kind === kind).map(s => ({ date: s.date, v: cm.get(s.cardio), c: s.cardio }));
  const pts = hist.filter(h => h.v != null).map((h, i) => [dayNum(h.date) + i * 0.01, h.v]);
  const rows = hist.slice(-12).reverse().map(h => `<div class="row"><span>${fmtDate(h.date)}</span><span class="muted">${h.v != null ? cm.fmt(h.v) : fmtTime(h.c.totalSec)}</span></div>`).join('');
  return `${lineChart([{ pts, cls: 'l-accent' }], { fmtY: cm.fmt === fmtTime ? fmtTime : v => Math.round(v * 10) / 10 })}
    <p class="muted small">${cm.label}${kind === 'row' || kind === 'hyrox' ? ' — lower is better' : ''}</p>
    <h3>History</h3><div class="list">${rows}</div>`;
}

const avgSince = (ws, from) => {
  const xs = ws.filter(w => w.date >= from);
  return xs.length ? xs.reduce((n, w) => n + w.lb, 0) / xs.length : null;
};

export function weightView() {
  const ws = db.weights, t = todayStr(), u = unit();
  const today = ws.find(w => w.date === t);
  const avg7 = avgSince(ws, addDays(t, -6));
  const goal = db.settings.goalLb;
  const recent = ws.filter(w => w.date >= addDays(t, -90));
  const trend = recent.map(w => [dayNum(w.date), toDisp(avgSince(recent.filter(x => x.date <= w.date), addDays(w.date, -6)))]);
  const then = ws.filter(w => w.date <= addDays(t, -30)).pop();
  const change = then && avg7 != null ? avg7 - then.lb : null;
  return `<h1>Body weight</h1>
    <div class="inline"><input id="bw-in" type="number" inputmode="decimal" placeholder="${today ? toDisp(today.lb) : '182.4'}"><button class="btn primary" data-act="bw-log">Log ${u}</button></div>
    <div class="stats"><div><span>Today</span><b>${today ? toDisp(today.lb) : '—'}</b></div><div><span>7-day avg</span><b>${avg7 != null ? toDisp(avg7) : '—'}</b></div>
      <div><span>Goal</span><b>${goal ? toDisp(goal) : '—'}</b></div></div>
    ${lineChart([{ pts: recent.map(w => [dayNum(w.date), toDisp(w.lb)]), cls: 'l-faint' }, { pts: trend, cls: 'l-good' }], { goal: goal ? toDisp(goal) : null, fmtY: v => Math.round(v * 10) / 10 })}
    <p class="muted small">Daily weigh-ins (gray), 7-day trend (green)${goal ? ', goal dashed' : ''}${change != null ? ` · ${change <= 0 ? '−' : '+'}${toDisp(Math.abs(change))} ${u} over 30 days` : ''}</p>
    <h3>Recent</h3><div class="list">${ws.slice(-14).reverse().map(w => `<div class="row"><span>${fmtDate(w.date)}</span><span>${toDisp(w.lb)} ${u} <button class="icon small" data-act="bw-del" data-d="${w.date}" aria-label="Delete">✕</button></span></div>`).join('') || '<div class="row muted">No weigh-ins yet</div>'}</div>`;
}

export const actions = {
  'bw-log': () => {
    const v = parseFloat(document.getElementById('bw-in').value);
    if (!Number.isFinite(v) || v <= 0) return;
    logWeight(fromDisp(v)); save(); render();
  },
  'bw-del': el => { db.weights = db.weights.filter(w => w.date !== el.dataset.d); save(); render(); },
};

export const changes = { prog: el => { state.prog = el.value; render(); } };
