// ============================================================
//  ØVELSER OG INNSTILLINGER – endre her.
//  Ikke legg inn nye øvelser før fysioen har godkjent dem.
// ============================================================

export const settings = {
  weeklyGoal: 7,      // økter per uke (teller maks én per dag)
  restSec: 45,        // pause mellom set
  sidePauseSec: 15,   // kort pause mellom venstre og høyre side
};

// sides:
//   'none' = ingen sider
//   'both' = begge ben samtidig
//   'each' = venstre, kort pause, høyre – det er ett set
//
// reps/sets: min og maks. Appen starter alltid på min.
// holdSec: statisk hold én gang før første set (valgfritt).
export const exercises = [
  {
    id: 'svai',
    name: 'Svai',
    subtitle: 'McKenzie-ekstensjon',
    cue: 'Ligg på magen. Press overkroppen opp på underarmene.',
    holdSec: 30,
    reps: { min: 14, max: 14 },
    sets: { min: 2, max: 2 },
    sides: 'none',
  },
  {
    id: 'benloft',
    name: 'Sideliggende benløft',
    cue: 'Ligg på siden. Løft benet.',
    reps: { min: 14, max: 16 },
    sets: { min: 2, max: 3 },
    sides: 'each',
  },
  {
    id: 'taloft',
    name: 'Tåløft',
    cue: 'Stå eller sitt. Løft forfoten. Stå på hælene.',
    reps: { min: 14, max: 16 },
    sets: { min: 2, max: 3 },
    sides: 'both',
  },
  {
    id: 'sideplanke',
    name: 'Sideplanke med hofteløft',
    cue: 'Senk og løft hofta.',
    reps: { min: 12, max: 12 },
    sets: { min: 2, max: 2 },
    sides: 'each',
  },
  {
    id: 'catcamel',
    name: 'Cat and camel',
    cue: 'På alle fire. Rund og svai ryggen.',
    reps: { min: 12, max: 12 },
    sets: { min: 2, max: 2 },
    sides: 'none',
  },
];

export const SIDE_LABEL = { venstre: 'Venstre side', hoyre: 'Høyre side', both: 'Begge ben' };

export function sidesFor(ex) {
  return ex.sides === 'each' ? ['venstre', 'hoyre'] : [ex.sides === 'both' ? 'both' : null];
}

export function doseText(ex) {
  const r = ex.reps.min === ex.reps.max ? ex.reps.min : `${ex.reps.min}–${ex.reps.max}`;
  const s = ex.sets.min === ex.sets.max ? ex.sets.min : `${ex.sets.min}–${ex.sets.max}`;
  const side = ex.sides === 'each' ? ' · hver side' : ex.sides === 'both' ? ' · begge ben' : '';
  const hold = ex.holdSec ? `${ex.holdSec} sek hold, så ` : '';
  return `${hold}${r} reps × ${s} set${side}`;
}
