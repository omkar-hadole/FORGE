export type Exercise = { id: string; name: string; sets: number; reps: string; group: string; note?: string };
export type Plan = { name: string; time: string; minutes: number; exercises: Exercise[]; note?: string };
const lift = (name: string, sets: number, reps: string, group: string, note?: string): Exercise =>
  ({ id: name.toLowerCase().replace(/[^a-z0-9]+/g, '-'), name, sets, reps, group, note });
const day = (name: string, exercises: Exercise[], note?: string): Plan => ({ name, time: '18:15', minutes: 75, exercises, note });
export const rest = (): Plan => ({ name: 'Rest day', time: '', minutes: 0, exercises: [] });
const pull = (sets: number, reps = '8–12') => lift('Medium-grip lat pulldown', sets, reps, 'Back');
const row = (sets: number, reps = '8–12') => lift('Seated cable row', sets, reps, 'Back');
const side = (sets: number) => lift('Lateral raise', sets, '12–20', 'Shoulders');
const pushdown = () => lift('Rope triceps pushdown', 2, '10–15', 'Arms');
const curl = () => lift('Cable biceps curl', 2, '10–15', 'Arms');
const legCurl = () => lift('Seated leg curl', 3, '10–15', 'Hamstrings');
const calves = () => lift('Standing calf raise', 3, '12–20', 'Calves');
// Sunday = 0, matching local Date.getDay(). The five session templates are from the recurring calendar.
export const baseWeek: Plan[] = [
  rest(),
  day('Upper A + Biceps', [
    lift('Incline dumbbell press', 3, '8–12', 'Chest'), pull(3),
    lift('Flat machine / dumbbell chest press', 2, '8–12', 'Chest'), row(2), side(2), pushdown(),
    lift('Hammer curl', 2, '10–15', 'Arms')
  ], 'Warm up and use pain-free, cleared movements.'),
  day('Lower A + Abs', [
    lift('Leg press', 3, '8–12', 'Quads'), legCurl(), lift('Leg extension', 2, '10–15', 'Quads'),
    lift('Single-leg floor glute bridge', 2, '10–15 each', 'Glutes'), calves(), lift('Reverse crunch', 3, '10–15', 'Core')
  ]),
  day('Upper B + Triceps', [
    row(3), pull(2), lift('Machine / dumbbell shoulder press', 2, '8–12', 'Shoulders'),
    lift('Pec deck / cable chest fly', 2, '10–15', 'Chest'), side(2),
    lift('Reverse pec deck', 2, '12–20', 'Shoulders'), curl(),
    lift('Overhead cable triceps extension', 2, '10–15', 'Arms', 'If comfortable and cleared. Alternative: triceps pushdown.')
  ]),
  rest(),
  day('Lower B + Cable Abs', [
    lift('Leg press', 3, '10–12', 'Quads'), legCurl(), lift('Bodyweight split squat', 2, '10–12/leg', 'Quads'),
    lift('Dumbbell Romanian deadlift', 2, '8–12', 'Hamstrings', 'If cleared. Alternative: floor glute bridge.'), calves(),
    lift('Kneeling cable crunch', 3, '10–15', 'Core', 'If comfortable. Alternative: reverse crunch.')
  ]),
  day('Upper C + Arms & Forearms', [
    lift('Incline dumbbell / machine press', 3, '8–12', 'Chest'), pull(2, '10–12'), row(2, '10–12'),
    side(3), lift('Reverse fly', 2, '12–20', 'Shoulders'), curl(), pushdown(),
    lift('Wrist curl machine', 2, '12–20', 'Forearms')
  ], 'Your plan specifies this session after elbow assessment and clearance. Warm up for 5–10 minutes.')
];
