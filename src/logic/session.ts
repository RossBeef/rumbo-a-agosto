import type { ISO } from './dates'
import { monday } from './dates'
import { phaseOf } from './phases'
import { historyOf, propose, reduce, workingWeight, topped, improved } from './progression'
import type { Draft, DraftEntry, EntryLog, Exercise, RoutineItem, Session, SessionKind, SetLog, State } from './types'

const undone = (sets: SetLog[]) => sets.map(s => ({ ...s, done: false }))

function makeEntry(state: State, item: RoutineItem, kind: SessionKind, date: ISO, key: string): DraftEntry {
  const ex = state.exercises[item.exId]
  let base: SetLog[]
  let stall: SetLog[] | undefined
  if (kind === 'normal') {
    const p = propose(ex, item, state.sessions, date)
    base = p.sets
    stall = p.stall
  } else {
    const w = workingWeight(ex, state.sessions, date)
    const n = kind === 'descarga' ? Math.max(1, Math.round(item.sets * 0.6)) : item.sets
    const r = kind === 'reentrada' || ex.unit === 'min' ? item.repMax : item.repMin
    base = Array.from({ length: n }, () => ({ w: kind === 'reentrada' ? reduce(w, 0.125, ex.step) : w, r }))
  }
  return { key, exId: item.exId, group: item.group, repMin: item.repMin, repMax: item.repMax, base, sets: undone(base), ...(stall ? { stall } : {}) }
}

export function buildDraft(state: State, routineId: string, date: ISO, extras: string[] = []): Draft {
  const routine = state.routines[routineId]
  const kind: SessionKind = routineId === 'reentrada' ? 'reentrada' : state.weeks[monday(date)]?.deload ? 'descarga' : 'normal'
  let items = [...routine.items]
  // Los básicos rescatados ocupan el sitio de los últimos accesorios.
  for (const exId of extras) {
    const drop = items.findLastIndex(i => !state.exercises[i.exId].basic && state.exercises[i.exId].unit !== 'min')
    if (drop >= 0) items.splice(drop, 1)
    const e = state.exercises[exId]
    const at = items.findLastIndex(i => state.exercises[i.exId].basic) + 1
    items.splice(at, 0, { exId, sets: e.sets, repMin: e.repMin, repMax: e.repMax })
  }
  if (phaseOf(date, state.settings).cardio && kind !== 'descarga' && !items.some(i => i.exId === 'cardio') && state.exercises.cardio)
    items.push({ exId: 'cardio', sets: 1, repMin: 20, repMax: 25 })
  items = items.map(i => (i.group && items.filter(x => x.group === i.group).length < 2 ? { ...i, group: undefined } : i))
  return { date, routineId, name: routine.name, kind, flojo: false, entries: items.map((it, i) => makeEntry(state, it, kind, date, `${i}-${it.exId}`)) }
}

/** "Voy flojo": −10 % de peso y una serie menos. Nunca toca las series ya hechas. */
export function setFlojo(draft: Draft, on: boolean, exercises: Record<string, Exercise>): Draft {
  return { ...draft, flojo: on, entries: draft.entries.map(e => {
    const ex = exercises[e.exId]
    const n = on ? Math.max(1, e.base.length - 1) : e.base.length
    const plan = e.base.slice(0, n).map(s => ({ w: on ? reduce(s.w, 0.1, ex.step) : s.w, r: s.r, done: false }))
    const len = Math.max(plan.length, e.sets.findLastIndex(s => s.done) + 1)
    return { ...e, sets: Array.from({ length: len }, (_, i) => (e.sets[i]?.done ? e.sets[i] : plan[i] ?? e.sets[i])) }
  }) }
}

/** "Me molesta": cambia el ejercicio por su alternativa y conserva lo ya hecho. Sin alternativa, lo quita. */
export function swapExercise(state: State, draft: Draft, key: string): Draft {
  const i = draft.entries.findIndex(e => e.key === key)
  if (i < 0) return draft
  const old = draft.entries[i]
  const alt = state.exercises[state.exercises[old.exId].alt ?? '']
  const doneSets = old.sets.filter(s => s.done)
  const left = old.sets.length - doneSets.length
  const out: DraftEntry[] = []
  if (doneSets.length) out.push({ ...old, base: old.base.slice(0, doneSets.length), sets: doneSets, stall: undefined })
  let rest = draft.entries.slice(i + 1)
  if (alt && left > 0) {
    let e = makeEntry(state, { exId: alt.id, sets: left, repMin: alt.repMin, repMax: alt.repMax, group: old.group }, draft.kind === 'reentrada' ? 'reentrada' : 'normal', draft.date, `${old.key}>${alt.id}`)
    if (draft.flojo) e = { ...e, sets: undone(e.base.map(s => ({ ...s, w: reduce(s.w, 0.1, alt.step) }))) }
    out.push(e)
    // Si la alternativa ya venía más tarde y no se ha empezado, no se repite.
    rest = rest.filter(x => x.exId !== alt.id || x.sets.some(s => s.done))
  }
  return { ...draft, entries: [...draft.entries.slice(0, i), ...out, ...rest] }
}

export const acceptStall = (draft: Draft, key: string): Draft => ({ ...draft, entries: draft.entries.map(e =>
  e.key === key && e.stall ? { ...e, base: e.stall, sets: e.sets.map((s, i) => (s.done ? s : { ...(e.stall![i] ?? s), done: false })), stall: undefined } : e) })

export function toSession(draft: Draft, id: string): Session {
  return {
    id, date: draft.date, routineId: draft.routineId, name: draft.name, kind: draft.kind, flojo: draft.flojo,
    entries: draft.entries.map(e => ({ exId: e.exId, planSets: e.base.length, repMax: e.repMax, sets: e.sets.filter(s => s.done).map(({ w, r }) => ({ w, r })) }))
      .filter(e => e.sets.length),
  }
}

export const epley = (w: number, r: number) => (r <= 0 ? 0 : r === 1 ? w : w * (1 + r / 30))
export const bestE1rm = (e: EntryLog, body = 0) => Math.max(0, ...e.sets.map(s => epley(s.w + body, s.r)))

export interface SummaryRow { exId: string; result: 'sube' | 'igual' | 'baja' | 'nuevo'; record: boolean; topped: boolean }
export function summarize(state: State, draft: Draft): SummaryRow[] {
  return toSession(draft, 'x').entries.filter(e => state.exercises[e.exId].unit !== 'min').map(e => {
    const prev = historyOf(state.sessions, e.exId, draft.date).map(h => h.entry)
    const last = prev.at(-1)
    const score = (x: EntryLog) => (x.sets.some(s => s.w > 0) ? bestE1rm(x) : Math.max(...x.sets.map(s => s.r)) / 1000)
    return {
      exId: e.exId,
      result: !last ? 'nuevo' : improved(last, e) ? 'sube' : improved(e, last) ? 'baja' : 'igual',
      record: prev.length > 0 && score(e) > Math.max(...prev.map(score)) + 1e-9,
      topped: topped(e, e.repMax),
    }
  })
}
