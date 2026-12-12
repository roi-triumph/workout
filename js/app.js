import { db } from './store.js';
import * as W from './workout.js';
import * as C from './cardio.js';
import * as H from './home.js';
import * as S from './stats.js';
import * as P from './settings.js';
import { keepAwake } from './audio.js';
import { icon } from './icons.js';
import { loadDemo } from './demo.js';
import * as PL from './plan.js';
import * as G from './progress.js';

export const state = { tab: 'today', route: null, params: {}, sheet: null, sheetParams: {} };

export function go(tab, route = null, params = {}) {
  Object.assign(state, { tab, route, params, sheet: null });
  render();
  window.scrollTo(0, 0);
}

const TABS = [['today', 'Today', 'home'], ['calendar', 'Calendar', 'calendar'], ['progress', 'Progress', 'chart'], ['weight', 'Weight', 'scale'], ['settings', 'Settings', 'gear']];
const tabBar = () => `<nav class="tabs">${TABS.map(([k, l, i]) =>
  `<button class="${state.tab === k ? 'on' : ''}" data-act="tab" data-tab="${k}">${icon(i)}${l}</button>`).join('')}</nav>`;

const SHEETS = { mode: H.modeSheet, swap: W.swapSheet, quit: W.quitSheet };
const VIEWS = { today: H.todayView, calendar: H.calendarView, progress: G.progressView, weight: S.weightView, settings: P.settingsView };

export function render() {
  document.documentElement.dataset.theme = db.settings.theme;
  let main, tabs = true;
  if (!db.settings.setupDone || state.route === 'setup') { main = H.setupView(); tabs = db.settings.setupDone; }
  else if (state.route === 'workout' && db.active) { main = W.workoutView(); tabs = false; }
  else if (state.route === 'plan') main = PL.plannerView();
  else if (state.route === 'session') main = H.sessionView(state.params);
  else main = VIEWS[state.tab]();
  const sheet = state.sheet ? `<div class="overlay" data-act="close-sheet"><div class="sheet" data-stop>${SHEETS[state.sheet]()}</div></div>` : '';
  document.getElementById('app').innerHTML = `<main class="${tabs ? 'with-tabs' : ''}">${main}</main>${tabs ? tabBar() : ''}${sheet}`;
  W.tick();
}

const actions = {
  ...W.actions, ...C.cardioActions, ...H.actions, ...S.actions, ...P.actions, ...PL.actions, ...G.actions,
  'tab': el => go(el.dataset.tab),
  'close-sheet': () => { state.sheet = null; render(); },
};
const changes = { ...W.changes, ...C.cardioChanges, ...P.changes, ...PL.changes };

document.addEventListener('click', e => {
  const el = e.target.closest('[data-act]');
  if (!el || el.disabled) return;
  if (el.dataset.act === 'close-sheet' && e.target.closest('[data-stop]')) return;
  actions[el.dataset.act]?.(el);
});
document.addEventListener('change', e => {
  const el = e.target.closest('[data-change]');
  if (el) changes[el.dataset.change]?.(el);
});
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && db.active && state.route === 'workout') { keepAwake(true); W.tick(); }
});

const qs = new URLSearchParams(location.search);
if (qs.has('demo')) loadDemo(qs.get('demo'), qs.get('theme'), state);
else if (db.active) state.route = 'workout';
render();
setInterval(W.tick, 250);

if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js');
