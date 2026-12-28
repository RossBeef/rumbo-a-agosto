import type { EntryLog, Exercise, RoutineItem, Session, SetLog } from './types'
import { diffDays, type ISO } from './dates'

export type Change = 'nuevo' | 'sube' | 'repite'
export interface Proposal { sets: SetLog[]; change: Change; last: EntryLog | null; stall?: SetLog[] }

/** Las sesiones flojas, de reentrada y de descarga no cuentan para progresar ni para estancarse. */
export const counts = (s: Session) => s.kind === 'normal' && !s.flojo

export const byDate = <T extends { date: ISO }>(list: T[]) => [...list].sort((a, b) => a.date.localeCompare(b.date))

export const historyOf = (sessions: Session[], exId: string, before?: ISO) =>
  byDate(sessions).filter(s => counts(s) && (!before || s.date < before))
    .flatMap(s => s.entries.filter(e => e.exId === exId && e.sets.length).map(e => ({ date: s.date, entry: e })))

const top = (e: EntryLog) => Math.max(...e.sets.map(s => s.w))
const total = (e: EntryLog) => e.sets.reduce((a, s) => a + s.r, 0)
const round = (n: number) => Math.round(n * 100) / 100

/** Baja un porcentaje, en pasos reales de disco o placa (como mínimo uno). */
export const reduce = (w: number, pct: number, step: number) =>
  w <= 0 || step <= 0 ? w : Math.max(0, round(w - step * Math.max(1, Math.round((w * pct) / step))))

/** ¿Hizo todas las series previstas, con el peso de trabajo, al máximo del rango? */
export const topped = (e: EntryLog, repMax: number, sets = e.planSets) =>
  e.sets.length >= sets && e.sets.every(s => s.w >= top(e) && s.r >= repMax)

export const improved = (prev: EntryLog, cur: EntryLog) => {
  if (top(cur) !== top(prev)) return top(cur) > top(prev)
  // La media evita castigar una sesión que tenía menos series previstas.
  return total(cur) > total(prev) || total(cur) / cur.sets.length > total(prev) / prev.sets.length
}

/** Sesiones seguidas sin mejorar. Bajar peso a propósito reinicia la cuenta. */
export const stallCount = (h: EntryLog[]) => {
  let n = 0
  for (let i = h.length - 1; i > 0; i--) {
    if (improved(h[i - 1], h[i]) || top(h[i]) < top(h[i - 1])) break
    n++
  }
  return n
}

const fill = (n: number, w: number, r: number): SetLog[] => Array.from({ length: n }, () => ({ w, r }))

export function propose(ex: Exercise, item: Pick<RoutineItem, 'sets' | 'repMin' | 'repMax'>, sessions: Session[], date: ISO): Proposal {
  const { sets: n, repMin, repMax } = item
  const cap = (w: number) => (ex.maxWeight === undefined ? w : Math.min(w, ex.maxWeight))
  const hist = historyOf(sessions, ex.id, date)
  const lastH = hist.at(-1)
  const last = lastH?.entry ?? null
  if (ex.unit === 'min') return { sets: fill(n, 0, repMax), change: last ? 'repite' : 'nuevo', last }

  const manual = ex.manualWeight !== undefined && (!lastH || (ex.manualAt ?? '') > lastH.date) ? ex.manualWeight : undefined
  if (!last) return { sets: fill(n, cap(manual ?? ex.weight), repMin), change: 'nuevo', last }
  const lastW = top(last)
  if (manual !== undefined && manual !== lastW)
    return { sets: fill(n, cap(manual), repMin), change: manual > lastW ? 'sube' : 'repite', last }

  const w = cap(lastW)
  const done = topped(last, repMax)
  const canLoad = ex.step > 0 && cap(w + ex.step) > w
  if (done && canLoad) return { sets: fill(n, cap(round(w + ex.step)), repMin), change: 'sube', last }

  const stalled = stallCount(hist.map(h => h.entry)) >= 3 && !done
  const stall = stalled && ex.unit !== 'sin'
    ? fill(n, reduce(w, 0.075, ex.step), w > 0 ? repMax : Math.max(1, Math.min(...last.sets.map(s => s.r)) - 1)) : undefined

  // Dominadas: 4×5 → 4×6 → 4×7 → 4×8 → lastre
  if (ex.unit === 'corporal') {
    const min = last.sets.length >= last.planSets ? Math.min(...last.sets.map(s => s.r)) + 1 : repMin
    return { sets: fill(n, w, Math.min(repMax, Math.max(repMin, min))), change: 'repite', last, stall }
  }
  // Mismo peso y una repetición más en la primera serie que aún tenga margen.
  const limit = canLoad ? repMax : Math.max(repMax, ex.repCap ?? repMax)
  const reps = Array.from({ length: n }, (_, i) => Math.min(limit, Math.max(repMin, last.sets[i]?.r ?? repMin)))
  const i = reps.findIndex(r => r < limit)
  if (i >= 0 && last.sets[i] && reps[i] === last.sets[i].r) reps[i]++
  return { sets: reps.map(r => ({ w, r })), change: 'repite', last, stall }
}

/** Peso de trabajo actual, sin subir nada: base para reentrada y descarga. */
export const workingWeight = (ex: Exercise, sessions: Session[], date: ISO) => {
  const last = historyOf(sessions, ex.id, date).at(-1)
  const manual = ex.manualWeight !== undefined && (!last || (ex.manualAt ?? '') > last.date) ? ex.manualWeight : undefined
  return Math.min(manual ?? (last ? top(last.entry) : ex.weight), ex.maxWeight ?? Infinity)
}

export const needsPhysio = (pains: { date: ISO; exId: string }[], exId: string, date: ISO) =>
  pains.filter(p => p.exId === exId && diffDays(p.date, date) >= 0 && diffDays(p.date, date) <= 28).length >= 3
