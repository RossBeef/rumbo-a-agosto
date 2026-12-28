import type { Exercise, Routine, RoutineItem, Settings, State } from './types'

type Extra = Partial<Exercise>
const ex = (id: string, name: string, unit: Exercise['unit'], weight: number, step: number, rest: number,
  sets: number, repMin: number, repMax: number, extra: Extra = {}): Exercise =>
  ({ id, name, unit, weight, step, rest, sets, repMin, repMax, ...extra })

const LUMBAR = 'Lumbar pegada al respaldo.'
const list: Exercise[] = [
  ex('remo_barra', 'Remo con barra', 'kg', 70, 2.5, 150, 4, 6, 8, { basic: true, alt: 'remo_maquina' }),
  ex('press_banca', 'Press banca', 'kg', 80, 2.5, 150, 4, 6, 8, { basic: true, alt: 'press_maquina' }),
  ex('sentadilla', 'Sentadilla trasera', 'kg', 100, 2.5, 180, 4, 6, 8, { basic: true, alt: 'prensa' }),
  ex('dominadas', 'Dominadas', 'corporal', 0, 2.5, 150, 4, 5, 8, { basic: true, alt: 'jalon' }),
  ex('jalon', 'Jalón agarre neutro', 'kg', 47, 5, 90, 3, 10, 10, { alt: 'remo_maquina' }),
  ex('laterales', 'Elevaciones laterales', 'kg', 9, 1, 60, 3, 15, 15, { alt: 'laterales_polea', maxWeight: 9, repCap: 20, note: 'Ligeras: 8-9 kg como mucho.' }),
  ex('face_pull', 'Face pull', 'kg', 20, 3, 60, 3, 15, 20, { maxWeight: 20, note: 'Ligero: 17-20 kg, sin tirones.' }),
  ex('rueda', 'Rueda abdominal', 'sin', 0, 0, 60, 3, 10, 10, { alt: 'crunch_polea', repCap: 15 }),
  ex('hip_thrust', 'Hip thrust', 'kg', 80, 5, 120, 3, 8, 10, { alt: 'curl_femoral', manualWeight: 80, manualAt: '2026-12-28' }),
  ex('prensa', 'Prensa de piernas', 'kg', 120, 5, 120, 3, 10, 12, { alt: 'ext_cuadriceps', note: LUMBAR }),
  ex('curl_femoral', 'Curl femoral sentado', 'kg', 40, 5, 90, 3, 10, 12),
  ex('gemelos', 'Gemelos de pie', 'kg', 60, 5, 60, 4, 12, 15, { alt: 'gemelos_prensa', note: 'Si molesta la espalda, hazlos en prensa.' }),
  ex('remo_polea', 'Remo en polea baja', 'kg', 58, 5, 90, 3, 10, 12, { alt: 'remo_maquina' }),
  ex('press_inclinado', 'Press inclinado en multipower', 'kg', 50, 2.5, 120, 3, 8, 10, { alt: 'press_maquina' }),
  ex('curl_w', 'Curl con barra W', 'lado', 10, 1.25, 60, 3, 10, 12, { alt: 'curl_polea', note: 'Siempre con barra W.' }),
  ex('triceps_polea', 'Extensión de tríceps en polea', 'kg', 47, 5, 60, 3, 12, 12),
  ex('crunch_polea', 'Crunch en polea', 'kg', 47, 5, 60, 3, 12, 15, { alt: 'crunch_fitball' }),
  ex('elev_piernas', 'Elevaciones de piernas colgado', 'sin', 0, 0, 60, 3, 12, 12, { alt: 'crunch_polea', repCap: 20 }),
  ex('cardio', 'Cardio moderado', 'min', 0, 0, 0, 1, 15, 20, { note: 'Cinta o bici, a un ritmo que te deje hablar.' }),
  // Alternativas y extras
  ex('press_maquina', 'Press de pecho en máquina', 'kg', 40, 5, 120, 3, 8, 12, { estimated: true, note: 'Con agarre neutro.' }),
  ex('remo_maquina', 'Remo en máquina con apoyo de pecho', 'kg', 40, 5, 90, 3, 10, 12, { estimated: true }),
  ex('curl_polea', 'Curl en polea baja con barra', 'kg', 20, 5, 60, 3, 10, 12, { estimated: true }),
  ex('gemelos_prensa', 'Gemelos en prensa', 'kg', 80, 5, 60, 4, 12, 15, { estimated: true, note: LUMBAR }),
  ex('laterales_polea', 'Laterales en polea a una mano', 'kg', 5, 1, 60, 3, 12, 15, { estimated: true, maxWeight: 7, repCap: 20, note: 'Más ligero que con mancuernas.' }),
  ex('ext_cuadriceps', 'Extensión de cuádriceps', 'kg', 35, 5, 90, 3, 12, 15, { estimated: true }),
  ex('remo_trx', 'Remo en TRX', 'sin', 0, 0, 90, 3, 10, 12, { repCap: 20 }),
  ex('crunch_fitball', 'Encogimientos en fitball', 'sin', 0, 0, 60, 3, 12, 15, { repCap: 25 }),
]
export const EXERCISES: Record<string, Exercise> = Object.fromEntries(list.map(e => [e.id, e]))

const it = (exId: string, sets?: number, repMin?: number, repMax?: number, group?: string): RoutineItem => {
  const e = EXERCISES[exId]
  return { exId, sets: sets ?? e.sets, repMin: repMin ?? e.repMin, repMax: repMax ?? repMin ?? e.repMax, ...(group ? { group } : {}) }
}
const routines: Routine[] = [
  { id: 'torso_a', name: 'Torso A', zone: 'torso', minutes: '65-80 min', items: [
    it('remo_barra'), it('press_banca'), it('jalon', 3, 10, 10, 'S1'), it('laterales', 3, 15, 15, 'S1'), it('face_pull'), it('rueda')] },
  { id: 'pierna', name: 'Pierna', zone: 'pierna', minutes: '75-90 min', items: [
    it('sentadilla'), it('hip_thrust'), it('prensa'), it('curl_femoral'), it('gemelos'), it('cardio')] },
  { id: 'torso_b', name: 'Torso B', zone: 'torso', minutes: '65-80 min', items: [
    it('dominadas'), it('remo_polea'), it('press_inclinado'), it('curl_w', 3, 10, 12, 'S1'), it('triceps_polea', 3, 12, 12, 'S1'), it('crunch_polea')] },
  { id: 'expres', name: 'Exprés', zone: 'suave', minutes: '35-40 min', items: [
    it('cardio', 1, 20, 25), it('elev_piernas'), it('rueda'), it('laterales')] },
  { id: 'reentrada', name: 'Reentrada', zone: 'todo', minutes: '60-70 min', items: [
    it('sentadilla', 3, 8), it('press_banca', 3, 8), it('remo_polea', 3, 12), it('curl_femoral', 2, 12), it('face_pull', 2, 20), it('rueda', 2, 10), it('cardio', 1, 20)] },
  { id: 'full_a', name: 'Cuerpo completo 1', zone: 'todo', minutes: '65-80 min', items: [
    it('sentadilla', 3), it('press_banca', 3), it('remo_barra', 3), it('curl_femoral'), it('face_pull'), it('rueda')] },
  { id: 'full_b', name: 'Cuerpo completo 2', zone: 'todo', minutes: '65-80 min', items: [
    it('dominadas'), it('prensa'), it('press_inclinado'), it('hip_thrust'), it('remo_polea'), it('crunch_polea')] },
]
export const ROUTINES: Record<string, Routine> = Object.fromEntries(routines.map(r => [r.id, r]))

export const SETTINGS: Settings = {
  theme: 'auto', goalDate: '2027-08-01', phase2: '2027-04-01', phase3: '2027-07-16',
  goalWeight: 80, goalWeightMax: 81, goalWaist: 84, protein: 170, kcal: [2350, 2200, 2200], supersetRest: 80,
}
export const newState = (): State => structuredClone({
  app: 'rumbo-a-agosto', version: 1, exercises: EXERCISES, routines: ROUTINES, sessions: [], weeks: {}, measures: [],
  excess: [], mma: [], pains: [], settings: SETTINGS, draft: null, reentryRejected: null, onboarded: false,
})
