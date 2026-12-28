import type { ISO } from './dates'

/** kg: peso total · lado: kg por lado · corporal: el peso es lastre · sin: sin peso · min: minutos */
export type Unit = 'kg' | 'lado' | 'corporal' | 'sin' | 'min'

export interface Exercise {
  id: string
  name: string
  unit: Unit
  basic?: boolean
  /** Peso de partida, usado mientras no haya historial. */
  weight: number
  step: number
  /** Tope de seguridad: nunca se propone más. */
  maxWeight?: number
  /** Si no se puede subir peso, hasta cuántas repeticiones se progresa. */
  repCap?: number
  rest: number
  alt?: string
  note?: string
  /** El peso de partida es una estimación. */
  estimated?: boolean
  /** Valores por defecto al añadirlo a una rutina o usarlo como alternativa. */
  sets: number
  repMin: number
  repMax: number
  /** Peso fijado a mano; manda hasta que se registre una sesión posterior. */
  manualWeight?: number
  manualAt?: ISO
}

export interface RoutineItem { exId: string; sets: number; repMin: number; repMax: number; group?: string }
export type Zone = 'torso' | 'pierna' | 'todo' | 'suave'
export interface Routine { id: string; name: string; zone: Zone; minutes: string; items: RoutineItem[] }

export interface SetLog { w: number; r: number }
export interface EntryLog { exId: string; planSets: number; repMax: number; sets: SetLog[] }
export type SessionKind = 'normal' | 'reentrada' | 'descarga'
export interface Session {
  id: string
  date: ISO
  routineId: string
  name: string
  kind: SessionKind
  flojo: boolean
  entries: EntryLog[]
  note?: string
}

export interface DraftSet extends SetLog { done: boolean }
export interface DraftEntry {
  key: string
  exId: string
  group?: string
  repMin: number
  repMax: number
  /** Plan completo, para poder activar y desactivar "Voy flojo". */
  base: SetLog[]
  sets: DraftSet[]
  /** Peso propuesto si se acepta reconstruir tras un estancamiento. */
  stall?: SetLog[]
}
export interface Draft { date: ISO; routineId: string; name: string; kind: SessionKind; flojo: boolean; entries: DraftEntry[] }

export interface Week {
  start: ISO
  marked: ISO[]
  /** Rutina elegida a mano para un día. */
  overrides: Record<ISO, string>
  deload?: boolean
  deloadAsked?: boolean
}
export interface Measure { date: ISO; weight?: number; waist?: number }
export interface Pain { date: ISO; exId: string }
export interface Settings {
  theme: 'auto' | 'light' | 'dark'
  goalDate: ISO
  phase2: ISO
  phase3: ISO
  goalWeight: number
  goalWeightMax: number
  goalWaist: number
  protein: number
  kcal: [number, number, number]
  supersetRest: number
}
export interface State {
  app: 'rumbo-a-agosto'
  version: 1
  exercises: Record<string, Exercise>
  routines: Record<string, Routine>
  sessions: Session[]
  weeks: Record<ISO, Week>
  measures: Measure[]
  excess: ISO[]
  mma: ISO[]
  pains: Pain[]
  settings: Settings
  draft: Draft | null
  /** Fecha de la última sesión para la que se rechazó la reentrada. */
  reentryRejected: ISO | null
  onboarded: boolean
}
