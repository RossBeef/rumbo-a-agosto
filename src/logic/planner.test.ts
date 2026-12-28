import { describe, expect, it } from 'vitest'
import { EXERCISES, newState, ROUTINES } from './catalog'
import { addDays, weekDays, weekday } from './dates'
import { carryFrom, planWeek, pool } from './planner'
import type { Session, Week } from './types'

const START = '2027-01-11'
const D = weekDays(START)
const s = (date: string, routineId: string): Session => ({ id: date, date, routineId, name: '', kind: 'normal', flojo: false, entries: [] })
const PREV = s('2027-01-08', 'expres')
const plan = (idx: number[], today: number, sessions: Session[] = [], extra: Partial<Parameters<typeof planWeek>[0]> = {}, overrides: Week['overrides'] = {}) =>
  planWeek({ week: { start: START, marked: idx.map(i => D[i]), overrides }, sessions: [PREV, ...sessions], today: D[today], routines: ROUTINES, isBasic: id => !!EXERCISES[id].basic, ...extra })
const ids = (p: ReturnType<typeof plan>) => Object.fromEntries(Object.values(p.days).map(d => [D.indexOf(d.date), d.routineId]))

describe('reparto semanal', () => {
  it('según los días marcados', () => {
    expect(ids(plan([2], 0))).toEqual({ 2: 'full_a' })
    expect(ids(plan([0, 3], 0))).toEqual({ 0: 'full_a', 3: 'full_b' })
    expect(ids(plan([0, 2, 4], 0))).toEqual({ 0: 'torso_a', 2: 'pierna', 4: 'torso_b' })
    expect(ids(plan([0, 1, 3, 4], 0))).toEqual({ 0: 'torso_a', 1: 'pierna', 3: 'torso_b', 4: 'pierna' })
    expect(ids(plan([0, 1, 2, 3], 0))).toEqual({ 0: 'torso_a', 1: 'pierna', 2: 'torso_b', 3: 'expres' })
    expect(Object.values(ids(plan([0, 1, 2, 3, 4], 0))).sort()).toEqual(['expres', 'pierna', 'pierna', 'torso_a', 'torso_b'])
  })
  it('nunca repite zona dos días seguidos, con cualquier combinación de 3 o más días', () => {
    for (let m = 0; m < 128; m++) {
      const idx = D.map((_, i) => i).filter(i => m & (1 << i))
      if (idx.length < 3) continue
      const p = ids(plan(idx, 0))
      for (let i = 0; i < 6; i++) if (p[i] && p[i + 1]) {
        const [a, b] = [ROUTINES[p[i]].zone, ROUTINES[p[i + 1]].zone]
        expect(a !== b || a === 'suave', `${idx}: ${JSON.stringify(p)}`).toBe(true)
      }
    }
  })
})

describe('faltar un día', () => {
  it('marco 3 y fallo el miércoles: Pierna pasa al viernes con el básico de Torso B, que abre la semana siguiente', () => {
    const p = plan([0, 2, 4], 3, [s(D[0], 'torso_a')])
    expect(ids(p)).toEqual({ 4: 'pierna' })
    expect(p.missed).toEqual([D[2]])
    expect(p.days[D[4]].extras).toEqual(['dominadas'])
    expect(p.notices.join(' ')).toMatch(/Torso B/)
    const week: Week = { start: START, marked: [D[0], D[2], D[4]], overrides: {} }
    const sessions = [s(D[0], 'torso_a'), s(D[4], 'pierna')]
    expect(carryFrom(week, sessions)).toEqual(['torso_b'])
    const n = planWeek({ week: { start: addDays(START, 7), marked: [0, 2, 4].map(i => addDays(START, 7 + i)), overrides: {} }, sessions, today: addDays(START, 7), routines: ROUTINES, isBasic: () => false, carry: ['torso_b'] })
    expect(n.days[addDays(START, 7)].routineId).toBe('torso_b')
  })
  it('si el miércoles tocaba Torso B, pasa al siguiente día marcado', () =>
    expect(ids(plan([0, 2, 4], 3, [s(D[0], 'torso_a'), s(D[1], 'pierna')]))).toEqual({ 4: 'torso_b' }))
  it('si añado otro día, caben las dos', () =>
    expect(ids(plan([0, 2, 4, 5], 3, [s(D[0], 'torso_a')]))).toEqual({ 4: 'pierna', 5: 'torso_b' }))
  it('quitar un día a mitad de semana no reinicia el plan', () =>
    expect(ids(plan([0, 2], 1, [s(D[0], 'torso_a')]))).toEqual({ 2: 'pierna' }))
  it('el día de hoy sigue pendiente hasta que acaba', () => expect(plan([2], 2).missed).toEqual([]))
  it('cambiar la sesión de hoy recoloca el resto', () =>
    expect(ids(plan([0, 2, 4], 0, [], {}, { [D[0]]: 'torso_b' }))).toEqual({ 0: 'torso_b', 2: 'torso_a', 4: 'pierna' }))
})

describe('reentrada', () => {
  const last = (n: number) => ({ sessions: [s(addDays(D[0], -n), 'pierna')] })
  it('a los 8 días sí, a los 7 no', () => {
    expect(ids(plan([0, 2, 4], 0, [], last(8)))[0]).toBe('reentrada')
    expect(ids(plan([0, 2, 4], 0, [], last(7)))[0]).toBe('torso_a')
  })
  it('se puede rechazar', () => expect(ids(plan([0, 2, 4], 0, [], { ...last(8), rejectedFor: addDays(D[0], -8) }))[0]).toBe('torso_a'))
  it('solo la primera, y no avisa de sesiones caídas', () => {
    const p = plan([0, 2, 4], 0, [], last(12))
    expect(ids(p)).toEqual({ 0: 'reentrada', 2: 'torso_a', 4: 'pierna' })
    expect(p.notices).toEqual([])
  })
  it('sin historial no hay reentrada', () => expect(ids(plan([0], 0, [], { sessions: [] }))).toEqual({ 0: 'full_a' }))
})
it('4 días pegados llevan Exprés', () => expect(pool([D[1], D[2], D[3], D[4]])).toContain('expres'))
it('los lunes son lunes y el catálogo es coherente', () => {
  expect(weekday('2026-12-28')).toBe(0)
  const st = newState()
  for (const r of Object.values(st.routines)) for (const i of r.items) expect(st.exercises[i.exId]).toBeDefined()
})
