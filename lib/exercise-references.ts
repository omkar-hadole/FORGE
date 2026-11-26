import type { Exercise } from './plan';

type Reference = { photos: string; variant?: string; descriptions?: [string, string]; source?: string };

const references: Record<string, Reference> = {
  'incline-dumbbell-press': {photos:'Incline_Dumbbell_Press'},
  'medium-grip-lat-pulldown': {photos:'Wide-Grip_Lat_Pulldown',variant:'Wide-grip version shown. Use the grip in your plan.'},
  'flat-machine-dumbbell-chest-press': {photos:'Dumbbell_Bench_Press',variant:'Flat dumbbell version shown.'},
  'seated-cable-row': {photos:'Seated_Cable_Rows'},
  'lateral-raise': {photos:'Side_Lateral_Raise',variant:'Dumbbell version shown.'},
  'rope-triceps-pushdown': {photos:'Triceps_Pushdown_-_Rope_Attachment'},
  'hammer-curl': {photos:'Hammer_Curls'},
  'leg-press': {photos:'Leg_Press',descriptions:['Feet on the sled with legs extended','Sled lowered with knees bent']},
  'seated-leg-curl': {photos:'Seated_Leg_Curl',descriptions:['Legs extended against the roller','Knees bent with the roller pulled down']},
  'leg-extension': {photos:'Leg_Extensions'},
  'single-leg-floor-glute-bridge': {photos:'Single_Leg_Glute_Bridge'},
  'standing-calf-raise': {photos:'Standing_Calf_Raises'},
  'reverse-crunch': {photos:'Reverse_Crunch'},
  'machine-dumbbell-shoulder-press': {photos:'Dumbbell_Shoulder_Press',variant:'Seated dumbbell version shown.'},
  'pec-deck-cable-chest-fly': {photos:'Butterfly',variant:'Pec deck version shown.'},
  'reverse-pec-deck': {photos:'Reverse_Machine_Flyes'},
  'cable-biceps-curl': {photos:'Standing_Biceps_Cable_Curl'},
  'overhead-cable-triceps-extension': {photos:'Cable_Rope_Overhead_Triceps_Extension'},
  'bodyweight-split-squat': {photos:'Split_Squat_with_Dumbbells',variant:'Rear-foot-elevated dumbbell variation shown. For the bodyweight split squat in your plan, keep your rear foot on the floor.'},
  'dumbbell-romanian-deadlift': {photos:'Stiff-Legged_Dumbbell_Deadlift',variant:'Related hinge shown. These photos demonstrate a stiff-legged dumbbell deadlift.'},
  'kneeling-cable-crunch': {photos:'Cable_Crunch'},
  'incline-dumbbell-machine-press': {photos:'Incline_Dumbbell_Press',variant:'Incline dumbbell version shown.'},
  'reverse-fly': {photos:'Reverse_Flyes'},
  'wrist-curl-machine': {
    photos:'Seated_Two-Arm_Palms-Up_Low-Pulley_Wrist_Curl',
    variant:'Related cable version shown. Your plan uses the wrist curl machine.',
    source:'https://app.zulta.app/en/exercises/machine-wrist-curl/',
  },
};

export function exerciseReference(exercise: Exercise) {
  const name = exercise.name.toLowerCase().trim().replace(/[^a-z0-9]+/g,'-');
  return Object.hasOwn(references, name) ? references[name] : undefined;
}
