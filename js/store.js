import { DEFAULT_INTERVALS, PLAN } from './data.js';
import { todayStr, weekday } from './util.js';

const KEY = 'workout.v1';

function blank() {
  return {
    version: 1,
    settings: { unit: 'lb', theme: 'volt', goalLb: null, incLb: 5, sound: true, setupDone: false, startDate: null },
    startWeights: {},
    sessions: [],
    weights: [],
    intervals: structuredClone(DEFAULT_INTERVALS),
    active: null,
  };
}

function normalize(d) {
  const b = blank();
  return { ...b, ...d, settings: { ...b.settings, ...d.settings } };
}

function load() {
  try {
    const d = JSON.parse(localStorage.getItem(KEY));
    if (d && d.version === 1) return normalize(d);
  } catch { /* corrupt storage falls back to a blank profile */ }
  return blank();
}

export let db = load();
let demo = false;
// Demo data lives in memory only so it never touches real saved workouts.
export const save = () => { if (!demo) localStorage.setItem(KEY, JSON.stringify(db)); };
export function useDemo(d) { demo = true; db = normalize(d); }
export function replaceDb(d) { db = normalize(d); save(); }
export function resetDb() { db = blank(); save(); }
export const isValidBackup = d => d && d.version === 1 && Array.isArray(d.sessions) && Array.isArray(d.weights);

// Weights are stored in lb; kg is display-only.
const KG = 0.45359237;
export const isKg = () => db.settings.unit === 'kg';
export const unit = () => db.settings.unit;
export const toDisp = lb => (lb == null ? '' : Math.round((isKg() ? lb * KG : lb) * 2) / 2);
export const fromDisp = v => (isKg() ? v / KG : v);
export const incDisp = () => (isKg() ? 2.5 : db.settings.incLb);
export const wFmt = lb => (lb ? `${toDisp(lb)} ${unit()}` : 'BW');

const byTime = (a, b) => a.endedAt - b.endedAt;
export const sessionsSorted = () => [...db.sessions].sort(byTime);
// Planned split session for a date; impromptu sessions never count toward the split.
export const sessionOn = date => db.sessions.find(s => s.date === date && !s.custom);
export const extrasOn = date => db.sessions.filter(s => s.date === date && s.custom);
export const sessionName = s => s.name || PLAN[s.day].name;
export const durationOf = s => s.durationSec ?? Math.round((s.endedAt - s.startedAt) / 1000);

// What's left of a planned day: unfinished lifts and whether cardio was skipped; null when complete.
export function remainingOf(s) {
  if (!s || s.custom) return null;
  const lifts = PLAN[s.day].lifts.filter(def => {
    const e = s.exercises.find(x => x.baseId === def.id);
    return !e || e.sets.length < def.sets;
  });
  const cardio = !s.cardio;
  return lifts.length || cardio ? { lifts, cardio } : null;
}

export function setsHistory(id) {
  return sessionsSorted().flatMap(s => s.exercises.filter(e => e.id === id && e.sets.length)
    .map(e => ({ date: s.date, endedAt: s.endedAt, mode: s.mode, custom: !!s.custom, sets: e.sets, name: e.name, target: e.target })));
}

export const e1rm = (w, r) => w * (1 + r / 30);

// Progress metric: est. 1RM, top weight for carries, total reps for bodyweight work.
export function metric(sets, target) {
  const top = Math.max(...sets.map(s => s.w));
  if (target?.unit === 'm') return { v: top, label: 'Top weight', fmt: v => `${toDisp(v)} ${unit()}` };
  if (!top) return { v: sets.reduce((n, s) => n + s.r, 0), label: 'Total reps', fmt: v => `${v}` };
  return { v: Math.max(...sets.map(s => e1rm(s.w, s.r))), label: 'Est. 1RM', fmt: v => `${toDisp(v)} ${unit()}` };
}

// Next weight: add one increment once every set hit the top of the rep range.
export function suggest(id, target) {
  const hist = setsHistory(id);
  const last = hist.length ? hist[hist.length - 1].sets : null;
  if (!last) return { w: db.startWeights[id] ?? 0, up: false, last: null };
  const w = Math.max(...last.map(s => s.w));
  const hit = w > 0 && last.length >= target.sets && last.every(s => s.r >= target.repMax);
  return { w: hit ? w + fromDisp(incDisp()) : w, up: hit, last };
}

export function dayStatus(date) {
  const extra = extrasOn(date).length ? ' extra' : '';
  const s = sessionOn(date);
  if (s) return (s.mode === 'full' ? 'done' : 'done travel') + (remainingOf(s) ? ' partial' : '') + extra;
  if (weekday(date) === 0) return 'rest' + extra;
  const t = todayStr();
  if (date === t) return 'today' + extra;
  if (date < t && db.settings.startDate && date >= db.settings.startDate) return 'missed' + extra;
  return 'future' + extra;
}
