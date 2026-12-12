import { useDemo, db } from './store.js';
import { PLAN, liftFor, DEFAULT_INTERVALS, CARDIO_NAMES, cardioPhases } from './data.js';
import { todayStr, addDays, weekday, parseYmd } from './util.js';
import { buildActive } from './workout.js';

const BASE = {
  'barbell-bench-press': 170, 'standing-overhead-press': 100, 'incline-dumbbell-press': 50, 'weighted-dips': 20,
  'cable-lateral-raises': 15, 'triceps-rope-pushdown': 40, 'pull-ups': 0, 'barbell-row': 150, 'lat-pulldown': 125,
  'seated-cable-row': 115, 'face-pulls': 40, 'ez-bar-curls': 55, 'heavy-farmer-s-carry': 50, 'barbell-back-squat': 210,
  'romanian-deadlift': 180, 'leg-press': 340, 'bulgarian-split-squat': 35, 'seated-hamstring-curl': 80,
  'standing-calf-raises': 140, 'tibialis-raises': 0, 'hanging-leg-raises': 0, 'incline-barbell-bench-press': 140,
  'flat-dumbbell-press': 60, 'seated-dumbbell-shoulder-press': 45, 'cable-chest-fly': 25, 'dumbbell-lateral-raises': 17.5,
  'overhead-cable-triceps-extension': 35, 'neutral-grip-lat-pulldown': 120, 'chest-supported-dumbbell-row': 45,
  'single-arm-cable-row': 50, 'reverse-pec-deck': 70, 'incline-dumbbell-curls': 25, 'hammer-curls': 30,
  'straight-arm-cable-pulldown': 40, 'front-squat': 150, 'barbell-hip-thrust': 200, 'lying-hamstring-curl': 70,
  'seated-calf-raises': 90, 'cable-crunches': 70,
};
const MISSED = new Set([9, 23, 38]);

// Eight weeks of plausible history ending yesterday.
function history() {
  const t = todayStr(), start = addDays(t, -55), sessions = [], weights = [];
  for (let i = 0; i < 55; i++) {
    const d = addDays(start, i), wd = weekday(d), wk = Math.floor(i / 7);
    if (i % 2 === 0 || i > 50) weights.push({ date: d, lb: Math.round((188.5 - i * 0.09 + Math.sin(i * 1.7) * 0.8) * 10) / 10 });
    if (wd === 0 || MISSED.has(i)) continue;
    const mode = i >= 29 && i <= 33 ? 'hotel' : 'full', plan = PLAN[wd];
    const exercises = plan.lifts.map(def => {
      const l = liftFor(def, mode), base = BASE[def.id] ?? 30;
      const w = mode === 'full' ? base + (base ? 5 * Math.floor(wk / (def.key ? 1 : 2)) : 0) : Math.round(base * 0.35 / 5) * 5;
      const sets = Array.from({ length: def.sets }, (_, k) => ({ w, r: def.unit === 'm' ? 40 : Math.max(def.repMin, def.repMax - ((k + wk) % 2)), feel: k === def.sets - 1 ? 'grind' : 'solid', dur: 35 }));
      return { baseId: def.id, id: l.id, name: l.name, sets, target: { sets: def.sets, repMin: def.repMin, repMax: def.repMax, rest: def.rest, unit: def.unit || 'reps', each: !!def.each } };
    });
    const iv = { ...DEFAULT_INTERVALS, jog: { min: 4, mph: Math.round((5 + wk * 0.1) * 10) / 10 } };
    const phases = cardioPhases(plan.cardio, mode, iv);
    const fit = 1 - wk * 0.015;
    const log = phases.map((p, j) => ({ label: p.label, kind: p.kind, sec: p.sec ?? Math.round([170, 125, 45, 175, 40, 95, 80][j % 7] * fit) }));
    const cardio = { kind: plan.cardio, name: CARDIO_NAMES[plan.cardio], totalSec: log.reduce((n, l) => n + l.sec, 0), log };
    if (plan.cardio === 'intervals' && mode !== 'body') cardio.jogMph = iv.jog.mph;
    if (plan.cardio === 'row' && mode === 'full') cardio.splits = log.filter(l => l.kind === 'work').map(l => l.sec);
    const end = parseYmd(d).setHours(19, 10);
    sessions.push({ id: String(end), date: d, day: wd, mode, startedAt: end - 98 * 60000, endedAt: end, exercises, cardio });
  }
  return {
    version: 1,
    settings: { unit: 'lb', theme: 'volt', goalLb: 180, incLb: 5, sound: false, setupDone: true, startDate: start },
    startWeights: {}, sessions, weights, intervals: structuredClone(DEFAULT_INTERVALS), active: null,
  };
}

const s = n => Date.now() - n * 1000;

// Puts the app on one screen of the flow; demo data is never saved.
export function loadDemo(screen, theme, state) {
  useDemo(history());
  if (theme) db.settings.theme = theme;
  const t = todayStr();
  const monday = addDays(t, -((weekday(t) + 6) % 7));
  const workout = (date, patch) => { db.active = Object.assign(buildActive(date, 'full'), { startedAt: s(1260) }, patch); state.route = 'workout'; };
  const logged = (a, i, n) => { const e = a.exercises[i]; e.sets = Array.from({ length: n }, () => ({ w: 185, r: 6, feel: 'solid', dur: 32 })); };
  switch (screen) {
    case 'setup': db.settings.setupDone = false; break;
    case 'mode': state.sheet = 'mode'; state.sheetParams = { date: t }; break;
    case 'ready': workout(monday, { readyAt: s(14) }); logged(db.active, 0, 1); db.active.phase = 'ready'; break;
    case 'set': workout(monday, { phase: 'set', setStart: s(28) }); logged(db.active, 0, 1); break;
    case 'rest':
      workout(monday, { phase: 'rest', restEnd: Date.now() + 600000, restTotal: 180, afterRest: 'same' });
      logged(db.active, 0, 2);
      db.active.restEnd = Date.now() + 111000;
      break;
    case 'swap': workout(monday, { exIdx: 2, readyAt: s(6) }); logged(db.active, 0, 4); logged(db.active, 1, 3); state.sheet = 'swap'; break;
    case 'menu': workout(monday, { exIdx: 3, readyAt: s(40) }); state.sheet = 'quit'; break;
    case 'cardio-setup': workout(monday, { phase: 'cardio-setup' }); break;
    case 'cardio': {
      workout(monday, { phase: 'cardio' });
      const phases = cardioPhases('intervals', 'full', DEFAULT_INTERVALS);
      db.active.cardio = { kind: 'intervals', name: CARDIO_NAMES.intervals, phases, idx: 5, phaseStart: s(52), pausedAt: null, iv: structuredClone(DEFAULT_INTERVALS),
        log: phases.slice(0, 5).map(p => ({ label: p.label, kind: p.kind, sec: p.sec })) };
      break;
    }
    case 'hyrox': {
      workout(addDays(monday, 5), { phase: 'cardio' });
      const phases = cardioPhases('hyrox', 'full', DEFAULT_INTERVALS);
      db.active.cardio = { kind: 'hyrox', name: CARDIO_NAMES.hyrox, phases, idx: 2, phaseStart: s(31), pausedAt: null, iv: null,
        log: [{ label: phases[0].label, kind: 'work', sec: 168 }, { label: phases[1].label, kind: 'work', sec: 122 }] };
      break;
    }
    case 'summary': state.route = 'session'; state.params = { id: db.sessions.filter(x => x.exercises.some(e => e.id === 'barbell-bench-press')).pop().id, fresh: true }; break;
    case 'calendar': state.tab = 'calendar'; break;
    case 'progress': state.tab = 'progress'; break;
    case 'progress-detail': state.tab = 'progress'; state.prog = 'barbell-bench-press'; break;
    case 'plan': state.route = 'plan'; db.draft = { name: 'Arms and abs', cardio: 'bike', items: ['EZ-bar curls', 'Hammer curls', 'Triceps rope pushdown', 'Cable crunches'].map(n => ({ name: n, sets: 3, repMin: 10, repMax: 12, rest: 60 })) }; break;
    case 'unfinished': { const last = db.sessions[db.sessions.length - 1]; last.exercises = last.exercises.slice(0, 3); last.cardio = null; break; }
    case 'weight': state.tab = 'weight'; break;
    case 'settings': state.tab = 'settings'; break;
    default: break;
  }
}
