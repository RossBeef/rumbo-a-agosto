import { addDays, diffDays, dayName, weekDays, type ISO } from './dates'
import type { Routine, Session, State, Week, Zone } from './types'

export interface DayPlan { date: ISO; routineId: string; extras: string[] }
export interface Plan { days: Record<ISO, DayPlan>; missed: ISO[]; notices: string[] }
export interface PlanInput {
  week: Week
  sessions: Session[]
  today: ISO
  routines: Record<string, Routine>
  /** ¿Qué ejercicios son básicos? Se salvan si no cabe todo. */
  isBasic: (exId: string) => boolean
  carry?: string[]
  rejectedFor?: ISO | null
}
const CORE = ['torso_a', 'pierna', 'torso_b']

const fourInARow = (marked: ISO[]) => marked.some(d => [1, 2, 3].every(i => marked.includes(addDays(d, i))))

/** Sesiones de la semana según cuántos días se marcan. */
export function pool(marked: ISO[]): string[] {
  switch (marked.length) {
    case 0: return []
    case 1: return ['full_a']
    case 2: return ['full_a', 'full_b']
    case 3: return [...CORE]
    case 4: return [...CORE, fourInARow([...marked].sort()) ? 'expres' : 'pierna']
    case 5: return [...CORE, 'pierna', 'expres']
    default: return ['torso_a', 'pierna', 'expres', 'torso_b', 'pierna', 'expres']
  }
}

const clash = (a?: Zone, b?: Zone) => !!a && !!b && a !== 'suave' && b !== 'suave' && (a === b || a === 'todo' || b === 'todo')

/** Prueba los órdenes posibles y elige el que no repite zona en días seguidos y menos altera el orden previsto. */
function arrange(ids: string[], days: ISO[], fixed: Record<ISO, string>, trained: Set<ISO>, routines: Record<string, Routine>): string[] {
  let best = ids
  let bestCost = Infinity
  const zone = (id?: string) => (id ? routines[id]?.zone : undefined)
  const walk = (order: number[], cost: number) => {
    if (cost >= bestCost) return
    if (order.length === ids.length) { bestCost = cost; best = order.map(i => ids[i]); return }
    const pos = order.length
    const day = days[pos]
    for (let i = 0; i < ids.length; i++) {
      if (order.includes(i)) continue
      const yesterday = addDays(day, -1)
      const prev = pos > 0 && days[pos - 1] === yesterday ? ids[order[pos - 1]] : fixed[yesterday]
      let c = cost + ids.filter((_, j) => j < i && !order.includes(j)).length
      if (clash(zone(prev), zone(ids[i]))) c += 10
      if (clash(zone(ids[i]), zone(fixed[addDays(day, 1)]))) c += 10
      const fourth = [1, 2, 3].every(k => trained.has(addDays(day, -k)) || days.includes(addDays(day, -k))) &&
        !(trained.has(addDays(day, -4)) || days.includes(addDays(day, -4)))
      if (fourth && ids.includes('expres') && ids[i] !== 'expres') c += 2
      walk([...order, i], c)
    }
  }
  walk([], 0)
  return best
}

export function planWeek({ week, sessions, today, routines, isBasic, carry = [], rejectedFor }: PlanInput): Plan {
  const all = weekDays(week.start)
  const marked = all.filter(d => week.marked.includes(d))
  const done = sessions.filter(s => all.includes(s.date))
  const doneDates = new Set(done.map(s => s.date))
  const overrides = Object.entries(week.overrides).filter(([d]) => d >= today && !doneDates.has(d) && all.includes(d))
  const free = marked.filter(d => d >= today && !doneDates.has(d) && !overrides.some(([o]) => o === d))
  const missed = marked.filter(d => d < today && !doneDates.has(d))
  const days: Record<ISO, DayPlan> = {}
  const notices: string[] = []

  // 1. Qué toca esta semana, con lo pendiente de la anterior por delante.
  let ids = pool(marked)
  if (ids.length < 3 && ids.length && done.some(s => CORE.includes(s.routineId))) ids = [...CORE]
  if (ids.length >= 3) ids = [...carry.filter(c => ids.includes(c)), ...ids.filter((id, i) => !(carry.includes(id) && ids.indexOf(id) === i))]

  // 2. Quitar lo ya hecho. Una sesión distinta de lo previsto ocupa un hueco.
  let used = 0
  for (const id of [...done.map(s => s.routineId), ...overrides.map(([, id]) => id)]) {
    const i = ids.indexOf(id)
    if (i >= 0) ids.splice(i, 1)
    else used++
  }
  for (const [date, routineId] of overrides) days[date] = { date, routineId, extras: [] }

  // 3. Reentrada: más de 7 días sin registrar nada.
  const last = sessions.map(s => s.date).filter(d => d <= today).sort().at(-1)
  let slots = free
  if (last && rejectedFor !== last && free.length && diffDays(last, free[0]) > 7 && !overrides.some(([d]) => d < free[0])) {
    days[free[0]] = { date: free[0], routineId: 'reentrada', extras: [] }
    slots = free.slice(1)
    used++
  }
  // Lo que sobra por sustituciones se recorta del final, sin tratarlo como sesión caída.
  const spare = Math.max(0, ids.length - slots.length)
  ids = ids.slice(0, ids.length - Math.min(used, spare))

  // 4. Repartir. Si no cabe todo, primero las sesiones distintas y luego los básicos de las que caen.
  const unique = [...new Set(ids)]
  const ordered = [...unique, ...ids.filter((id, i) => ids.indexOf(id) !== i)]
  const fits = ordered.length > slots.length ? ordered.slice(0, slots.length) : ids
  const fallen = ordered.length > slots.length ? ordered.slice(slots.length) : []
  const fixed: Record<ISO, string> = Object.fromEntries([
    ...sessions.filter(s => diffDays(s.date, week.start) <= 1).map(s => [s.date, s.routineId]), ...Object.values(days).map(d => [d.date, d.routineId])])
  arrange(fits, slots, fixed, new Set(Object.keys(fixed)), routines).forEach((routineId, i) => {
    days[slots[i]] = { date: slots[i], routineId, extras: [] }
  })

  if (missed.length && slots.length && fits.length)
    notices.push(`No pasa nada por el ${missed.map(dayName).join(' y el ')}: he recolocado la semana.`)
  if (fallen.length) {
    const names = [...new Set(fallen)].map(id => routines[id].name).join(' y ')
    const target = slots.at(-1)
    const inPlan = new Set([...Object.values(days).map(d => d.routineId), ...done.map(s => s.routineId)]
      .flatMap(id => routines[id]?.items.map(i => i.exId) ?? []))
    const extras = target ? [...new Set(fallen.flatMap(id => routines[id].items.map(i => i.exId)))].filter(e => isBasic(e) && !inPlan.has(e)).slice(0, 2) : []
    if (target && extras.length) days[target].extras = extras
    const next = fallen.some(id => CORE.includes(id) && !done.some(s => s.routineId === id))
    notices.push(`No cabe esta semana: ${names}.` + (extras.length ? ` Salvo sus básicos el ${dayName(target!)}.` : '') +
      (next ? ' Lo pendiente pasa al siguiente día que marques.' : ''))
  }
  return { days, missed, notices }
}

/** Sesiones principales que quedaron pendientes la semana anterior. */
export function carryFrom(prev: Week | undefined, sessions: Session[]): string[] {
  if (!prev || prev.marked.length < 3) return []
  const end = addDays(prev.start, 6)
  const done = sessions.filter(s => s.date >= prev.start && s.date <= end).map(s => s.routineId)
  return done.length ? CORE.filter(id => !done.includes(id)) : []
}

export function planFor(state: State, start: ISO, today: ISO): Plan | null {
  const week = state.weeks[start]
  if (!week) return null
  return planWeek({
    week, sessions: state.sessions, today, routines: state.routines, isBasic: id => !!state.exercises[id]?.basic,
    carry: carryFrom(state.weeks[addDays(start, -7)], state.sessions), rejectedFor: state.reentryRejected,
  })
}
