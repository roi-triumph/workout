import { db, save, replaceDb, resetDb, isValidBackup } from './store.js';
import { todayStr } from './util.js';
import { go, render } from './app.js';
import { intervalsForm } from './cardio.js';

export function settingsView() {
  const s = db.settings;
  const seg = (act, cur, vals) => `<span class="seg small">${vals.map(([v, l]) => `<button class="${cur === v ? 'on' : ''}" data-act="${act}" data-v="${v}">${l}</button>`).join('')}</span>`;
  const last = db.lastBackup ? `Last backup ${db.lastBackup}` : 'No backup yet';
  return `<h1>Settings</h1>
    <div class="list">
      <div class="row"><span>Theme</span>${seg('set-theme', s.theme, [['volt', 'Volt'], ['forest', 'Forest'], ['mono', 'Mono']])}</div>
      <div class="row"><span>Units</span>${seg('set-unit2', s.unit, [['lb', 'lb'], ['kg', 'kg']])}</div>
      ${s.unit === 'lb' ? `<div class="row"><span>Weight jumps</span>${seg('set-inc', String(s.incLb), [['2.5', '2.5'], ['5', '5'], ['10', '10']])}</div>` : ''}
      <div class="row"><span>Sounds</span>${seg('set-sound', String(s.sound), [['true', 'On'], ['false', 'Off']])}</div>
      <button class="row link" data-act="edit-setup"><span>Body goal and starting weights</span><span>›</span></button>
    </div>
    <h3>Running intervals default</h3>${intervalsForm()}
    <h3>Backup</h3><p class="muted small">Your data lives only on this phone. ${last}.</p>
    <div class="list">
      <button class="row link" data-act="export"><span>Export backup</span><span>↓</span></button>
      <label class="row link"><span>Import backup</span><span>↑</span><input type="file" accept="application/json,.json" data-change="import" hidden></label>
    </div>
    <button class="btn ghost danger" data-act="reset">Erase all data</button>`;
}

async function exportBackup() {
  const name = `workout-backup-${todayStr()}.json`;
  const file = new File([JSON.stringify(db, null, 1)], name, { type: 'application/json' });
  try {
    if (navigator.canShare?.({ files: [file] })) await navigator.share({ files: [file], title: name });
    else {
      const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(file), download: name });
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    }
    db.lastBackup = todayStr(); save(); render();
  } catch (e) {
    if (e.name !== 'AbortError') alert(`Export failed: ${e.message}`);
  }
}

export const actions = {
  'set-theme': el => { db.settings.theme = el.dataset.v; save(); render(); },
  'set-unit2': el => { db.settings.unit = el.dataset.v; save(); render(); },
  'set-inc': el => { db.settings.incLb = Number(el.dataset.v); save(); render(); },
  'set-sound': el => { db.settings.sound = el.dataset.v === 'true'; save(); render(); },
  'edit-setup': () => go('settings', 'setup'),
  'export': () => exportBackup(),
  'reset': () => {
    if (!confirm('Erase every workout, weigh-in and setting on this phone? Export a backup first if you want to keep it.')) return;
    resetDb(); go('today');
  },
};

export const changes = {
  import: async el => {
    const f = el.files?.[0];
    if (!f) return;
    try {
      const d = JSON.parse(await f.text());
      if (!isValidBackup(d)) throw new Error('not a workout backup');
      if (!confirm(`Replace everything on this phone with this backup (${d.sessions.length} sessions)?`)) return;
      replaceDb(d); go('today');
    } catch (e) {
      alert(`Couldn't import: ${e.message}`);
    }
  },
};
