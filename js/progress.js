import { db, toDisp, unit, setsHistory, metric, sessionsSorted, e1rm } from './store.js';
import { CARDIO_NAMES, MODES } from './data.js';
import { esc, fmtTime, todayStr, addDays, fmtDate, dayNum, lineChart } from './util.js';
import { render, state } from './app.js';

const CARDIO_METRIC = {
  intervals: { label: 'Jog speed', get: c => c.jogMph, fmt: v => `${Math.round(v * 10) / 10} mph`, lowerBetter: false },
  row: { label: 'Avg 500 m split', get: c => c.splits?.length ? c.splits.reduce((a, b) => a + b, 0) / c.splits.length : null, fmt: fmtTime, lowerBetter: true },
  hyrox: { label: 'Total time', get: c => c.totalSec, fmt: fmtTime, lowerBetter: true },
  zone2: { label: 'Time', get: c => c.totalSec, fmt: fmtTime, lowerBetter: false },
  bike: { label: 'Time', get: c => c.totalSec, fmt: fmtTime, lowerBetter: false },
};

// Top-weight view, for lifts where est. 1RM isn't the only story.
const topMetric = (sets, target) => {
  const m = metric(sets, target);
  if (m.label !== 'Est. 1RM') return m;
  return { v: Math.max(...sets.map(s => s.w)), label: 'Top weight', fmt: v => `${toDisp(v)} ${unit()}` };
};

const short = d => fmtDate(d, { month: 'short', day: 'numeric' });

function spark(vals) {
  if (vals.length < 2) return '<svg class="spark"></svg>';
  const lo = Math.min(...vals), hi = Math.max(...vals), r = hi - lo || 1;
  const pts = vals.map((v, i) => `${(i / (vals.length - 1)) * 60 + 2},${22 - ((v - lo) / r) * 18}`).join(' ');
  return `<svg class="spark" viewBox="0 0 64 26"><polyline points="${pts}"/></svg>`;
}

function deltaHtml(d, fmt, lowerBetter = false) {
  if (Math.abs(d) < 0.01) return '<span class="delta flat">—</span>';
  const good = lowerBetter ? d < 0 : d > 0;
  return `<span class="delta ${good ? 'up' : 'down'}">${d > 0 ? '+' : '−'}${fmt(Math.abs(d))} ${d > 0 ? '↑' : '↓'}</span>`;
}

// Value 4 weeks ago, or the first entry when history is shorter.
const baseline = (hist, get) => {
  const cut = addDays(todayStr(), -28);
  const old = hist.filter(h => h.date <= cut);
  return get(old.length ? old[old.length - 1] : hist[0]);
};

function liftRows() {
  const ids = new Map();
  for (const s of sessionsSorted()) for (const e of s.exercises) if (e.sets.length) ids.set(e.id, s.date);
  return [...ids].sort((a, b) => b[1].localeCompare(a[1])).map(([id]) => {
    const hist = setsHistory(id), ms = hist.map(h => metric(h.sets, h.target)), m = ms[ms.length - 1];
    const d = m.v - baseline(hist.map((h, i) => ({ date: h.date, v: ms[i].v })), x => x.v);
    return `<button class="pg-row" data-act="pg-open" data-id="${id}"><div class="t"><b>${esc(hist[hist.length - 1].name)}</b><span>${m.label} ${m.fmt(m.v)}</span></div>
      ${spark(ms.slice(-10).map(x => x.v))}${deltaHtml(d, v => m.fmt(v).replace(/ (lb|kg)$/, ''))}</button>`;
  });
}

function cardioHist(kind) {
  const cm = CARDIO_METRIC[kind];
  return sessionsSorted().filter(s => s.cardio?.kind === kind).map(s => ({ date: s.date, v: cm.get(s.cardio), mode: s.mode, total: s.cardio.totalSec }));
}

function cardioRows() {
  const kinds = [...new Set(db.sessions.filter(s => s.cardio).map(s => s.cardio.kind))];
  return kinds.map(k => {
    const cm = CARDIO_METRIC[k], hist = cardioHist(k).filter(h => h.v != null);
    if (!hist.length) return '';
    const cur = hist[hist.length - 1].v, d = cur - baseline(hist, x => x.v);
    return `<button class="pg-row" data-act="pg-open" data-id="cardio:${k}"><div class="t"><b>${CARDIO_NAMES[k]}</b><span>${cm.label} ${cm.fmt(cur)}</span></div>
      ${spark(hist.slice(-10).map(x => x.v))}${deltaHtml(d, cm.fmt, cm.lowerBetter)}</button>`;
  }).join('');
}

export function progressView() {
  if (state.prog) return state.prog.startsWith('cardio:') ? cardioDetail(state.prog.slice(7)) : liftDetail(state.prog);
  const lifts = liftRows(), cardio = cardioRows();
  if (!lifts.length && !cardio) return '<h1>Progress</h1><p class="muted">Finish your first workout and your charts show up here.</p>';
  return `<h1>Progress</h1><p class="muted small">Change over the last 4 weeks. Tap any row for details.</p>
    ${lifts.length ? `<h3>Lifts</h3><div class="list">${lifts.join('')}</div>` : ''}
    ${cardio ? `<h3>Cardio</h3><div class="list">${cardio}</div>` : ''}`;
}

// "205 × 6, 5, 5, 6" when every set shares a weight.
function setsStr(sets) {
  const w = sets[0].w;
  if (sets.every(s => s.w === w)) return `${toDisp(w) || 'BW'} × ${sets.map(s => s.r).join(', ')}`;
  return sets.map(s => `${toDisp(s.w) || 'BW'}×${s.r}`).join(', ');
}

const dateLabels = pts => {
  if (pts.length < 2) return [];
  const mid = pts[Math.floor(pts.length / 2)];
  return [pts[0], mid, pts[pts.length - 1]].map(p => [p[0], short(p.date)]);
};

function liftDetail(id) {
  const hist = setsHistory(id);
  if (!hist.length) { state.prog = null; return progressView(); }
  const weighted = metric(hist[0].sets, hist[0].target).label === 'Est. 1RM';
  const view = weighted && state.progMode === 'top' ? topMetric : metric;
  const ms = hist.map(h => view(h.sets, h.target)), m = ms[ms.length - 1];
  const d = m.v - baseline(hist.map((h, i) => ({ date: h.date, v: ms[i].v })), x => x.v);
  const best = hist.flatMap(h => h.sets).reduce((b, s) => (e1rm(s.w, s.r) > e1rm(b.w, b.r) ? s : b));
  const pts = hist.map((h, i) => Object.assign([dayNum(h.date) + i * 0.01, ms[i].v], { date: h.date }));
  const rows = hist.slice(-15).reverse().map(h => `<div class="hist-row"><span class="d">${fmtDate(h.date)}<small>${h.custom ? 'Extra' : h.mode !== 'full' ? MODES[h.mode].name : ''}</small></span><span class="s">${setsStr(h.sets)}</span></div>`).join('');
  return `<button class="btn ghost back" data-act="pg-back">‹ All progress</button>
    <h1>${esc(hist[hist.length - 1].name)}</h1>
    ${weighted ? `<div class="seg">${[['e1rm', 'Est. 1RM'], ['top', 'Top weight']].map(([k, l]) => `<button class="${(state.progMode || 'e1rm') === k ? 'on' : ''}" data-act="pg-mode" data-v="${k}">${l}</button>`).join('')}</div>` : ''}
    <div class="stats"><div><span>${m.label}</span><b>${m.fmt(m.v)}</b></div><div><span>4 weeks</span><b>${d >= 0 ? '+' : '−'}${m.fmt(Math.abs(d)).replace(/ (lb|kg)$/, '')}</b></div>
      ${weighted ? `<div><span>Best set</span><b>${toDisp(best.w)}×${best.r}</b></div>` : ''}</div>
    ${lineChart([{ pts, cls: 'l-accent', dots: true }], { fmtY: m.fmt, labels: dateLabels(pts) })}
    <h3>History</h3><div class="list">${rows}</div>`;
}

function cardioDetail(kind) {
  const cm = CARDIO_METRIC[kind], hist = cardioHist(kind), withV = hist.filter(h => h.v != null);
  const pts = withV.map((h, i) => Object.assign([dayNum(h.date) + i * 0.01, h.v], { date: h.date }));
  const cur = withV.length ? withV[withV.length - 1].v : null;
  const best = withV.length ? (cm.lowerBetter ? Math.min : Math.max)(...withV.map(h => h.v)) : null;
  const rows = hist.slice(-15).reverse().map(h => `<div class="hist-row"><span class="d">${fmtDate(h.date)}<small>${h.mode !== 'full' ? MODES[h.mode].name : ''}</small></span><span class="s">${h.v != null ? cm.fmt(h.v) : fmtTime(h.total)}</span></div>`).join('');
  return `<button class="btn ghost back" data-act="pg-back">‹ All progress</button>
    <h1>${CARDIO_NAMES[kind]}</h1>
    ${cur != null ? `<div class="stats"><div><span>${cm.label}</span><b>${cm.fmt(cur)}</b></div><div><span>Best</span><b>${cm.fmt(best)}</b></div><div><span>Sessions</span><b>${hist.length}</b></div></div>` : ''}
    ${lineChart([{ pts, cls: 'l-accent', dots: true }], { fmtY: cm.fmt, labels: dateLabels(pts) })}
    <p class="muted small">${cm.label}${cm.lowerBetter ? ' · lower is better' : ''}</p>
    <h3>History</h3><div class="list">${rows}</div>`;
}

export const actions = {
  'pg-open': el => { state.prog = el.dataset.id; render(); window.scrollTo(0, 0); },
  'pg-back': () => { state.prog = null; render(); window.scrollTo(0, 0); },
  'pg-mode': el => { state.progMode = el.dataset.v; render(); },
};
