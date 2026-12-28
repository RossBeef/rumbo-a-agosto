import { addDays, diffDays, monday, type ISO } from './dates'
import type { Measure, Session, Settings, State } from './types'
import { bestE1rm } from './session'
import { byDate } from './progression'

export interface Point { date: ISO; y: number }

export function weeklyWeight(measures: Measure[]): Point[] {
  const weeks = new Map<ISO, number[]>()
  for (const m of byDate(measures)) if (m.weight) weeks.set(monday(m.date), [...(weeks.get(monday(m.date)) ?? []), m.weight])
  return [...weeks].map(([date, v]) => ({ date, y: v.reduce((a, b) => a + b, 0) / v.length }))
}

/** Pendiente en kg/semana de los últimos 35 días. null si no hay datos suficientes para fiarse. */
export function weightTrend(measures: Measure[], today: ISO): number | null {
  const pts = measures.filter(m => m.weight && diffDays(m.date, today) >= 0 && diffDays(m.date, today) <= 35)
    .map(m => ({ x: diffDays(today, m.date) / 7, y: m.weight! }))
  if (pts.length < 4 || Math.max(...pts.map(p => p.x)) - Math.min(...pts.map(p => p.x)) < 2) return null
  const mx = pts.reduce((a, p) => a + p.x, 0) / pts.length
  const my = pts.reduce((a, p) => a + p.y, 0) / pts.length
  return pts.reduce((a, p) => a + (p.x - mx) * (p.y - my), 0) / pts.reduce((a, p) => a + (p.x - mx) ** 2, 0)
}

export interface Pace { status: 'sin-datos' | 'objetivo' | 'ritmo' | 'lento' | 'rapido'; text: string; rate: number | null; needed: number | null }
export function pace(measures: Measure[], s: Settings, today: ISO): Pace {
  const current = weeklyWeight(measures).at(-1)?.y
  const rate = weightTrend(measures, today)
  const weeks = Math.max(1, diffDays(today, s.goalDate) / 7)
  const needed = current === undefined ? null : Math.max(0, (current - s.goalWeightMax) / weeks)
  if (current === undefined || rate === null)
    return { status: 'sin-datos', rate, needed, text: 'Faltan pesajes recientes: pésate 3-4 mañanas por semana durante un par de semanas y te digo el ritmo.' }
  if (-rate > 0.5) return { status: 'rapido', rate, needed, text: 'Bajas demasiado rápido: sube 150 kcal.' }
  if (current <= s.goalWeightMax) return { status: 'objetivo', rate, needed, text: 'Ya estás en tu peso objetivo: toca mantener.' }
  if (-rate >= needed! * 0.9) return { status: 'ritmo', rate, needed, text: 'Vas en ritmo.' }
  return { status: 'lento', rate, needed, text: 'Vas lento: revisa la dieta.' }
}

export function strength(state: State, exId: string): Point[] {
  const weights = byDate(state.measures.filter(m => m.weight))
  const bodyAt = (d: ISO) => (weights.filter(m => m.date <= d).at(-1) ?? weights[0])?.weight ?? 0
  const bodyweight = state.exercises[exId]?.unit === 'corporal'
  if (bodyweight && !weights.length) return []
  const best = new Map<ISO, number>()
  for (const s of byDate(state.sessions)) for (const e of s.entries) if (e.exId === exId && e.sets.length && !(s.flojo || s.kind !== 'normal'))
    best.set(s.date, Math.max(best.get(s.date) ?? 0, bestE1rm(e, bodyweight ? bodyAt(s.date) : 0)))
  return [...best].map(([date, y]) => ({ date, y }))
}

export interface Rec { w: number; r: number; date: ISO }
export function record(sessions: Session[], exId: string): Rec | null {
  let best: Rec | null = null
  for (const s of byDate(sessions)) for (const e of s.entries) if (e.exId === exId) for (const x of e.sets)
    if (!best || x.w > best.w || (x.w === best.w && x.r > best.r)) best = { ...x, date: s.date }
  return best
}

export const consistency = (sessions: Session[], today: ISO, n = 12): Point[] =>
  Array.from({ length: n }, (_, i) => {
    const date = addDays(monday(today), -7 * (n - 1 - i))
    return { date, y: new Set(sessions.filter(s => s.date >= date && s.date <= addDays(date, 6)).map(s => s.date)).size }
  })

export function weighReminder(state: State, today: ISO): boolean {
  if ([today, addDays(today, -1)].some(d => state.excess.includes(d))) return false
  const week = state.measures.filter(m => m.weight && m.date >= monday(today) && m.date <= today)
  return week.length < 4 && !week.some(m => m.date === today)
}
export function waistReminder(state: State, today: ISO): boolean {
  const last = byDate(state.measures.filter(m => m.waist)).at(-1)
  return !last || diffDays(last.date, today) >= 14
}
