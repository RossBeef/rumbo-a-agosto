import { isISO } from './dates'
import { newState } from './catalog'
import type { State } from './types'

const obj = (x: unknown): x is Record<string, any> => typeof x === 'object' && x !== null && !Array.isArray(x)
const nn = (x: unknown) => typeof x === 'number' && Number.isFinite(x) && x >= 0

/** Valida una copia de seguridad entera antes de sustituir nada. Lanza un error legible si algo no cuadra. */
export function parseBackup(text: string): State {
  let d: any
  try { d = JSON.parse(text) } catch { throw new Error('El archivo no es un JSON válido.') }
  if (!obj(d) || d.app !== 'rumbo-a-agosto') throw new Error('Este archivo no es una copia de esta app.')
  if (d.version !== 1) throw new Error('La copia es de una versión que no conozco.')
  const base = newState()
  const s: State = { ...base, ...d, settings: { ...base.settings, ...(obj(d.settings) ? d.settings : {}) },
    exercises: { ...base.exercises, ...(obj(d.exercises) ? d.exercises : {}) }, routines: { ...base.routines, ...(obj(d.routines) ? d.routines : {}) } } as State
  const bad = (what: string) => { throw new Error(`La copia está dañada (${what}).`) }
  for (const k of ['sessions', 'measures', 'excess', 'mma', 'pains'] as const) if (!Array.isArray(s[k])) bad(k)
  if (!obj(s.weeks)) bad('semanas')
  for (const e of Object.values(s.exercises))
    if (!obj(e) || typeof e.name !== 'string' || ![e.weight, e.step, e.rest, e.sets, e.repMin, e.repMax].every(nn)) bad('ejercicios')
  const known = (id: unknown) => typeof id === 'string' && Object.hasOwn(s.exercises, id)
  for (const r of Object.values(s.routines))
    if (!obj(r) || !Array.isArray(r.items) || !r.items.every(i => obj(i) && known(i.exId) && [i.sets, i.repMin, i.repMax].every(nn))) bad('rutinas')
  for (const x of s.sessions)
    if (!obj(x) || !isISO(x.date) || !Array.isArray(x.entries) || !x.entries.every(e => obj(e) && known(e.exId) && nn(e.planSets) &&
      Array.isArray(e.sets) && e.sets.every(t => obj(t) && nn(t.w) && nn(t.r)))) bad('sesiones')
  for (const m of s.measures) if (!obj(m) || !isISO(m.date) || (m.weight !== undefined && !nn(m.weight)) || (m.waist !== undefined && !nn(m.waist))) bad('medidas')
  for (const [k, w] of Object.entries(s.weeks)) if (!isISO(k) || !obj(w) || !Array.isArray(w.marked) || !w.marked.every(isISO) || !obj(w.overrides)) bad('semanas')
  if (![...s.excess, ...s.mma].every(isISO) || !s.pains.every(p => obj(p) && isISO(p.date))) bad('fechas')
  if (s.draft && !(obj(s.draft) && isISO(s.draft.date) && Array.isArray(s.draft.entries) && s.draft.entries.every(e => obj(e) && known(e.exId) && Array.isArray(e.sets) && Array.isArray(e.base)))) s.draft = null
  s.onboarded = true
  return s
}
