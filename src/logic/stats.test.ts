import { describe, expect, it } from 'vitest'
import { newState, SETTINGS } from './catalog'
import { addDays, today } from './dates'
import { phaseOf, shouldDeload } from './phases'
import { consistency, pace, weeklyWeight, weighReminder } from './stats'
import { parseBackup } from './backup'
import type { Session } from './types'

const line = (from: number, perWeek: number) => Array.from({ length: 12 }, (_, i) => ({ date: addDays('2027-01-04', i * 3), weight: from + (perWeek * i * 3) / 7 }))
const T = addDays('2027-01-04', 33)

describe('ritmo', () => {
  it('distingue en ritmo, lento, rápido y objetivo', () => {
    expect(pace(line(84, -0.3), SETTINGS, T).status).toBe('ritmo')
    expect(pace(line(84, 0), SETTINGS, T).status).toBe('lento')
    expect(pace(line(86, -0.8), SETTINGS, T).status).toBe('rapido')
    expect(pace(line(80.5, 0), SETTINGS, T).status).toBe('objetivo')
  })
  it('no inventa una tendencia con pocos datos', () => expect(pace(line(84, -1).slice(0, 3), SETTINGS, T).status).toBe('sin-datos'))
  it('media semanal', () => expect(weeklyWeight([{ date: '2027-01-04', weight: 84 }, { date: '2027-01-10', weight: 85 }, { date: '2027-01-11', weight: 83 }]).map(p => p.y)).toEqual([84.5, 83]))
})
describe('fases y descarga', () => {
  it('cambia en las fechas pedidas', () => {
    expect(['2027-03-31', '2027-04-01', '2027-07-15', '2027-07-16'].map(d => phaseOf(d, SETTINGS).n)).toEqual([1, 2, 2, 3])
  })
  const s = (date: string): Session => ({ id: date, date, routineId: 'pierna', name: '', kind: 'normal', flojo: false, entries: [] })
  const weeks = (n: number) => Array.from({ length: n }, (_, i) => [s(addDays('2027-03-01', -7 * (i + 1))), s(addDays('2027-03-03', -7 * (i + 1)))]).flat()
  it('propone descarga tras 6 semanas reales', () => {
    expect(shouldDeload(weeks(5), {}, '2027-03-01')).toBe(false)
    expect(shouldDeload(weeks(6), {}, '2027-03-01')).toBe(true)
    expect(shouldDeload(weeks(6), { '2027-02-15': { start: '2027-02-15', marked: [], overrides: {}, deload: true } }, '2027-03-01')).toBe(false)
  })
  it('constancia de 12 semanas', () => expect(consistency(weeks(2), '2027-03-01').map(p => p.y).slice(-3)).toEqual([2, 2, 0]))
})
it('no pide pesarse tras excesos', () => {
  const st = newState()
  expect(weighReminder(st, '2027-01-05')).toBe(true)
  st.excess = ['2027-01-04']
  expect(weighReminder(st, '2027-01-05')).toBe(false)
})
describe('copia de seguridad', () => {
  it('ida y vuelta', () => {
    const st = { ...newState(), onboarded: true }
    expect(parseBackup(JSON.stringify(st))).toEqual(st)
  })
  it('rechaza archivos ajenos o dañados', () => {
    expect(() => parseBackup('hola')).toThrow(/JSON/)
    expect(() => parseBackup('{}')).toThrow(/no es una copia/)
    expect(() => parseBackup(JSON.stringify({ ...newState(), sessions: [{ date: 'ayer' }] }))).toThrow(/dañada/)
  })
})
it('la fecha es la local', () => expect(today(new Date(2027, 0, 5, 0, 30))).toBe('2027-01-05'))
