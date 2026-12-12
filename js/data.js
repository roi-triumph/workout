export const slug = s => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

// L(name, sets, reps 'min-max', rest sec, hotel swap, bodyweight swap, opts)
const L = (name, sets, reps, rest, hotel, body, o = {}) => {
  const [repMin, repMax] = String(reps).split('-').map(Number);
  return { id: slug(name), name, sets, repMin, repMax: repMax || repMin, rest, swaps: { hotel, body }, ...o };
};

export const PLAN = {
  1: {
    name: 'Push A', focus: 'Strength', cardio: 'intervals', lifts: [
      L('Barbell bench press', 4, '4-6', 180, 'Dumbbell bench press', 'Deficit push-ups', { key: true }),
      L('Standing overhead press', 3, '5-6', 150, 'Standing dumbbell press', 'Pike push-ups', { key: true }),
      L('Incline dumbbell press', 3, '8-10', 120, 'Incline dumbbell press', 'Decline push-ups'),
      L('Weighted dips', 2, '6-10', 120, 'Bench dips', 'Chair dips'),
      L('Cable lateral raises', 3, '12-15', 60, 'Dumbbell lateral raises', 'Backpack lateral raises'),
      L('Triceps rope pushdown', 3, '10-12', 60, 'Dumbbell overhead triceps extension', 'Diamond push-ups'),
    ],
  },
  2: {
    name: 'Pull A', focus: 'Strength', cardio: 'zone2', lifts: [
      L('Pull-ups', 3, '5-8', 150, 'Pull-ups', 'Pull-ups', { note: 'Weighted or assisted. No bar? Towel door rows.' }),
      L('Barbell row', 3, '5-8', 150, 'Dumbbell bent-over row', 'Inverted table rows', { key: true }),
      L('Lat pulldown', 3, '8-10', 90, 'Single-arm dumbbell row', 'Towel door rows'),
      L('Seated cable row', 2, '10-12', 90, 'Chest-supported dumbbell row', 'Backpack bent-over row'),
      L('Face pulls', 3, '12-15', 60, 'Rear-delt dumbbell fly', 'Prone Y-T-W raises'),
      L('EZ-bar curls', 3, '8-10', 60, 'Dumbbell curls', 'Backpack curls'),
      L("Heavy farmer's carry", 3, '40', 90, "Dumbbell farmer's carry", 'Backpack suitcase carry', { unit: 'm' }),
    ],
  },
  3: {
    name: 'Legs A', focus: 'Strength', cardio: 'bike', lifts: [
      L('Barbell back squat', 4, '4-6', 180, 'Goblet squat', 'Tempo backpack squats', { key: true }),
      L('Romanian deadlift', 3, '6-8', 150, 'Dumbbell Romanian deadlift', 'Single-leg RDL', { key: true }),
      L('Leg press', 3, '8-10', 120, 'Dumbbell step-ups', 'Chair step-ups'),
      L('Bulgarian split squat', 2, '8', 90, 'Dumbbell Bulgarian split squat', 'Bulgarian split squat', { each: true }),
      L('Seated hamstring curl', 3, '10-12', 90, 'Dumbbell hamstring curl', 'Towel slider curls'),
      L('Standing calf raises', 3, '12-15', 60, 'Single-leg dumbbell calf raise', 'Single-leg stair calf raise'),
      L('Tibialis raises', 2, '15-20', 60, 'Wall tib raises', 'Wall tib raises'),
      L('Hanging leg raises', 3, '12-15', 60, 'Lying bench leg raises', 'Lying leg raises'),
    ],
  },
  4: {
    name: 'Push B', focus: 'Hypertrophy', cardio: 'intervals', lifts: [
      L('Incline barbell bench press', 3, '8-10', 120, 'Incline dumbbell press', 'Decline push-ups', { key: true }),
      L('Flat dumbbell press', 3, '10-12', 90, 'Flat dumbbell press', 'Slow tempo push-ups'),
      L('Seated dumbbell shoulder press', 3, '8-12', 90, 'Seated dumbbell shoulder press', 'Pike push-ups'),
      L('Cable chest fly', 3, '12-15', 60, 'Dumbbell chest fly', 'Towel slider fly'),
      L('Dumbbell lateral raises', 4, '15-20', 60, 'Dumbbell lateral raises', 'Backpack lateral raises'),
      L('Overhead cable triceps extension', 3, '12-15', 60, 'Dumbbell overhead triceps extension', 'Chair triceps extensions'),
    ],
  },
  5: {
    name: 'Pull B', focus: 'Hypertrophy', cardio: 'row', lifts: [
      L('Neutral-grip lat pulldown', 3, '10-12', 90, 'Single-arm dumbbell row', 'Neutral-grip towel door rows'),
      L('Chest-supported dumbbell row', 3, '10-12', 90, 'Chest-supported dumbbell row', 'Inverted table rows'),
      L('Single-arm cable row', 2, '12', 90, 'Single-arm dumbbell row', 'Single-arm towel door row', { each: true }),
      L('Reverse pec deck', 3, '15-20', 60, 'Rear-delt dumbbell fly', 'Prone T raises'),
      L('Incline dumbbell curls', 3, '10-12', 60, 'Incline dumbbell curls', 'Backpack curls'),
      L('Hammer curls', 2, '12-15', 60, 'Hammer curls', 'Towel hammer curl holds'),
      L('Straight-arm cable pulldown', 2, '15-20', 60, 'Dumbbell pullover', 'Prone swimmers'),
    ],
  },
  6: {
    name: 'Legs B', focus: 'Hyrox', cardio: 'hyrox', lifts: [
      L('Front squat', 3, '8-10', 120, 'Goblet squat', 'Backpack front-hold squats', { key: true }),
      L('Barbell hip thrust', 3, '10-12', 90, 'Dumbbell hip thrust', 'Single-leg hip thrust', { key: true }),
      L('Lying hamstring curl', 2, '12-15', 60, 'Dumbbell hamstring curl', 'Towel slider curls'),
      L('Seated calf raises', 3, '15-20', 60, 'Seated dumbbell calf raise', 'Seated backpack calf raise'),
      L('Cable crunches', 3, '12-15', 60, 'Dumbbell weighted crunch', 'Crunches'),
    ],
  },
};

export const MODES = {
  full: { name: 'Full gym', desc: 'As programmed' },
  hotel: { name: 'Hotel gym', desc: 'Dumbbells, bench, treadmill, bike' },
  body: { name: 'Bodyweight', desc: 'Room, backpack, door, outside' },
};

export const liftFor = (def, mode) => {
  const name = mode === 'full' ? def.name : def.swaps[mode];
  return { id: slug(name), name };
};

export const CARDIO_NAMES = {
  intervals: 'Running intervals', zone2: 'Zone 2 incline walk', bike: 'Active recovery bike',
  row: 'Row 3 × 500 m', hyrox: 'Hyrox split',
};

export const DEFAULT_INTERVALS = {
  warm: { min: 5, mph: 3 }, jog: { min: 4, mph: 5 }, walk: { min: 2, mph: 3 }, rounds: 5, cool: { min: 5, mph: 3 },
};

// Phases with sec are countdowns; without sec they're stopwatches ended by tapping Done.
const T = (label, detail, sec, kind = 'work') => ({ label, detail, sec, kind });
const O = (label, detail, kind = 'work') => ({ label, detail, kind });

export function cardioPhases(kind, mode, iv) {
  const body = mode === 'body';
  if (kind === 'intervals') {
    const walk = m => body ? 'Easy walk outside' : `Treadmill ${m} mph`;
    const ph = [T('Warm-up walk', walk(iv.warm.mph), iv.warm.min * 60, 'easy')];
    for (let i = 1; i <= iv.rounds; i++) {
      ph.push(T(`Jog · round ${i} of ${iv.rounds}`, body ? 'Jog outside, or high knees in place' : `Treadmill ${iv.jog.mph} mph`, iv.jog.min * 60));
      ph.push(T(`Walk · round ${i} of ${iv.rounds}`, walk(iv.walk.mph), iv.walk.min * 60, 'easy'));
    }
    ph.push(T('Cooldown walk', walk(iv.cool.mph), iv.cool.min * 60, 'easy'));
    return ph;
  }
  if (kind === 'zone2') {
    return [body ? T('Brisk walk', 'Outside — hills or stairs if you can', 2400) : T('Incline walk', 'Treadmill 5% incline · 3.0 mph', 2400)];
  }
  if (kind === 'bike') {
    return [body ? T('Easy walk or mobility', 'Keep it light', 900, 'easy') : T('Stationary bike', 'Resistance 3, easy', 900, 'easy')];
  }
  if (kind === 'row') {
    const work = i => mode === 'full' ? O(`Row 500 m · ${i} of 3`, 'Hard, steady pace — tap Done at 500 m')
      : mode === 'hotel' ? T(`Bike hard · ${i} of 3`, 'Max sustainable effort', 120)
        : T(`Burpees + mountain climbers · ${i} of 3`, 'Alternate 30 s each', 120);
    return [work(1), T('Rest', 'Walk it off', 90, 'rest'), work(2), T('Rest', 'Walk it off', 90, 'rest'), work(3)];
  }
  const jog = body ? O('400 m jog', 'Outside, or 2 min jog in place') : O('400 m treadmill jog', '4.5–5 mph');
  return [
    jog,
    mode === 'full' ? O('500 m row', 'Moderate effort') : mode === 'hotel' ? O('Bike 2 min hard', 'Stand-in for the row') : O('20 burpees', 'Stand-in for the row'),
    O('10 burpee broad jumps', 'Controlled landings'),
    jog,
    body ? O('Backpack carry 40 m', 'Loaded backpack or luggage') : O("Farmer's carry 40 m", '35–45 lb dumbbells per hand'),
    body ? O('20 backpack walking lunges', 'Loaded backpack') : O('20 weighted walking lunges', '15–25 lb dumbbells per hand'),
    body ? O('15 backpack thrusters', 'Loaded backpack') : O('15 dumbbell thrusters', '10–20 lb dumbbells per hand'),
  ];
}
