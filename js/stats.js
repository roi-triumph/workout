import { db, save, toDisp, fromDisp, unit } from './store.js';
import { todayStr, addDays, fmtDate, dayNum, lineChart } from './util.js';
import { render } from './app.js';
import { logWeight } from './home.js';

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

