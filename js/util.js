export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const pad = n => String(n).padStart(2, '0');

export function fmtTime(sec) {
  sec = Math.max(0, Math.round(sec));
  const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
  return h ? `${h}:${pad(m)}:${pad(s)}` : `${m}:${pad(s)}`;
}

export const ymd = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const todayStr = () => ymd(new Date());
export const parseYmd = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
export const addDays = (s, n) => { const d = parseYmd(s); d.setDate(d.getDate() + n); return ymd(d); };
export const weekday = s => parseYmd(s).getDay();
export const fmtDate = (s, o = { weekday: 'short', month: 'short', day: 'numeric' }) => parseYmd(s).toLocaleDateString(undefined, o);
export const dayNum = s => Math.round(parseYmd(s).getTime() / 86400000);

export function setText(sel, text) {
  const el = document.querySelector(sel);
  if (el && el.textContent !== text) el.textContent = text;
}

// series: [{ pts: [[x, y]], cls, dots }]; labels: [[x, text]] along the bottom; goal draws a dashed line.
export function lineChart(series, { goal = null, fmtY = v => Math.round(v), labels = [] } = {}) {
  const pts = series.flatMap(s => s.pts);
  if (pts.length < 2) return '<div class="chart empty">Log a couple more to see a chart.</div>';
  const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]).concat(goal != null ? [goal] : []);
  let x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  if (x1 === x0) x1 = x0 + 1;
  const lo = y0, hi = y1, padY = (y1 - y0) * 0.15 || 1;
  y0 -= padY; y1 += padY;
  const W = 300, H = 150, P = 6;
  const X = x => P + ((x - x0) / (x1 - x0)) * (W - 2 * P), Y = y => H - ((y - y0) / (y1 - y0)) * H;
  const grid = [0.25, 0.5, 0.75].map(f => `<line class="grid" x1="0" x2="${W}" y1="${H * f}" y2="${H * f}"/>`).join('');
  const lines = series.map(s => `<polyline class="${s.cls}" points="${s.pts.map(p => `${X(p[0]).toFixed(1)},${Y(p[1]).toFixed(1)}`).join(' ')}"/>`
    + (s.dots ? s.pts.map(p => `<circle class="${s.cls}" cx="${X(p[0]).toFixed(1)}" cy="${Y(p[1]).toFixed(1)}" r="3.5"/>`).join('') : '')).join('');
  const g = goal != null ? `<line class="goal" x1="0" x2="${W}" y1="${Y(goal).toFixed(1)}" y2="${Y(goal).toFixed(1)}"/>` : '';
  const xl = labels.length ? `<div class="xl">${labels.map(([x, t]) => `<span style="left:${((X(x) / W) * 100).toFixed(1)}%">${t}</span>`).join('')}</div>` : '';
  return `<div class="chart"><span>${fmtY(hi)}</span><svg viewBox="0 0 ${W} ${H}">${grid}${g}${lines}</svg><span>${fmtY(lo)}</span>${xl}</div>`;
}
