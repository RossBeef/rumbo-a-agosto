import { addDays, diffDays, monday, type ISO } from './dates'
import type { Session, Settings, Week } from './types'

export interface Phase { n: 1 | 2 | 3; name: string; until: ISO; what: string; kcal: number; cardio: boolean }
export function phaseOf(date: ISO, s: Settings): Phase {
  if (date < s.phase2) return { n: 1, name: 'Fuerza y recomposición', until: addDays(s.phase2, -1), kcal: s.kcal[0], cardio: false,
    what: 'Déficit ligero. La prioridad es subir cargas en los básicos.' }
  if (date < s.phase3) return { n: 2, name: 'Definición', until: addDays(s.phase3, -1), kcal: s.kcal[1], cardio: true,
    what: 'Déficit algo mayor, mantener las cargas y 3 sesiones de cardio de 20-30 min.' }
  return { n: 3, name: 'Puesta a punto', until: s.goalDate, kcal: s.kcal[2], cardio: true,
    what: 'Últimos retoques: mantén fuerza y cardio, sin inventos.' }
}

/** Semanas de entreno real desde la última descarga o semana parada. */
export function weeksSinceDeload(sessions: Session[], weeks: Record<ISO, Week>, date: ISO) {
  let n = 0
  for (let w = addDays(monday(date), -7); ; w = addDays(w, -7)) {
    const inWeek = sessions.filter(s => diffDays(w, s.date) >= 0 && diffDays(w, s.date) < 7)
    if (weeks[w]?.deload || inWeek.length === 0) return n
    if (inWeek.length >= 2) n++
  }
}
export const shouldDeload = (sessions: Session[], weeks: Record<ISO, Week>, date: ISO) => weeksSinceDeload(sessions, weeks, date) >= 6
