import { blankSet, initial, monday, planAt, shift, type SetLog, type State } from './model.ts';
import type { Exercise } from './plan.ts';

const startingLoads: Record<string, number> = {
  'leg-press': 70, 'seated-leg-curl': 22.5, 'leg-extension': 20,
  'standing-calf-raise': 25, 'medium-grip-lat-pulldown': 32.5,
  'seated-cable-row': 30, 'incline-dumbbell-press': 12.5,
  'incline-dumbbell-machine-press': 12.5, 'flat-machine-dumbbell-chest-press': 15,
  'machine-dumbbell-shoulder-press': 10, 'lateral-raise': 5,
  'bodyweight-split-squat': 0, 'single-leg-floor-glute-bridge': 0, 'reverse-crunch': 0,
};

function exampleSet(exercise: Exercise, day: number, set: number): SetLog {
  const starting = startingLoads[exercise.id] ?? 10;
  const increment = starting >= 20 ? 2.5 : 1.25;
  const kg = starting ? String(starting + Math.floor(day / 14) * increment) : '';
  const [min, max] = exercise.reps.match(/\d+/g)!.map(Number);
  const reps = min + ((day + set) % (max - min + 1));
  return {kg, reps: String(reps), done: true};
}

export function demoDate(date: string) {
  return shift(monday(date), 4);
}

// Populate only the sample journal, using the same dated records that the UI reads for a real journal.
export function demoJournal(today: string): State {
  const start = shift(today,-41);
  const state = initial(start);
  state.bodyWeights = {};
  state.habits.push({id:'walk',name:'Evening walk',since:start});
  for (let day=0; day<42; day++) {
    const date = shift(start,day);
    state.checks[date] = {creatine: day % 13 !== 2, protein: day % 9 !== 5, walk: day % 4 !== 1};
    if (day % 3 === 0 || date === today) {
      const kg = 72.1 + day * 0.026 + 0.22 * Math.sin(day);
      state.bodyWeights[date] = Number(kg.toFixed(1));
    }
    const plan = planAt(state,date);
    if (!plan.exercises.length || day === 12 || day === 24) continue;
    const sets: Record<string,SetLog[]> = {};
    for (const [index,exercise] of plan.exercises.entries()) {
      sets[exercise.id] = Array.from({length:exercise.sets},(_,i) =>
        date === today && (index > 0 || i > 0) ? blankSet() : exampleSet(exercise,day,i)
      );
    }
    state.sessions[date] = {plan:structuredClone(plan),sets};
  }
  return state;
}
