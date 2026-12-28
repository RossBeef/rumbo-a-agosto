import { describe, expect, it } from 'vitest'
import { newState } from './catalog'
import { needsPhysio, propose, reduce, stallCount } from './progression'
import { acceptStall, buildDraft, setFlojo, summarize, swapExercise, toSession } from './session'
import type { Session, SessionKind } from './types'

const log = (date: string, exId: string, w: number, reps: number[], o: { flojo?: boolean; kind?: SessionKind; plan?: number } = {}): Session => ({
  id: date + exId, date, routineId: 'torso_a', name: '', kind: o.kind ?? 'normal', flojo: !!o.flojo,
  entries: [{ exId, planSets: o.plan ?? reps.length, repMax: 8, sets: reps.map(r => ({ w, r })) }],
})
const st = newState()
const next = (exId: string, sessions: Session[], sets = st.exercises[exId].sets) => {
  const e = st.exercises[exId]
  return propose(e, { sets, repMin: e.repMin, repMax: e.repMax }, sessions, '2027-01-20')
}
const reps = (p: { sets: { r: number }[] }) => p.sets.map(s => s.r)

describe('progresión doble', () => {
  it('4×8 en banca con 80 kg → 82,5 kg', () => {
    const p = next('press_banca', [log('2027-01-04', 'press_banca', 80, [8, 8, 8, 8])])
    expect(p.sets).toEqual(Array(4).fill({ w: 82.5, r: 6 }))
    expect(p.change).toBe('sube')
  })
  it('6-6-6-4 → busca 7-6-6-6 con el mismo peso', () => {
    const p = next('press_banca', [log('2027-01-04', 'press_banca', 80, [6, 6, 6, 4])])
    expect(reps(p)).toEqual([7, 6, 6, 6])
    expect(p.sets[0].w).toBe(80)
  })
  it('con la primera serie al máximo, sube la segunda', () => expect(reps(next('press_banca', [log('2027-01-04', 'press_banca', 80, [8, 7, 7, 7])]))).toEqual([8, 8, 7, 7]))
  it('no sube si faltaron series o bajó el peso en alguna', () => {
    expect(next('press_banca', [log('2027-01-04', 'press_banca', 80, [8, 8], { plan: 4 })]).sets[0].w).toBe(80)
    const s = log('2027-01-04', 'press_banca', 80, [8, 8, 8, 8]); s.entries[0].sets[3].w = 75
    expect(next('press_banca', [s]).sets[0].w).toBe(80)
  })
  it('las máquinas suben una placa', () => expect(next('remo_polea', [log('2027-01-04', 'remo_polea', 58, [12, 12, 12])]).sets[0].w).toBe(63))
  it('dominadas: 4×5 → 4×6 y 4×8 → lastre', () => {
    expect(reps(next('dominadas', [log('2027-01-04', 'dominadas', 0, [5, 5, 5, 5])]))).toEqual([6, 6, 6, 6])
    expect(next('dominadas', [log('2027-01-04', 'dominadas', 0, [8, 8, 8, 8])]).sets).toEqual(Array(4).fill({ w: 2.5, r: 5 }))
  })
  it('laterales y face pull nunca pasan de su tope', () => {
    const l = next('laterales', [log('2027-01-04', 'laterales', 9, [15, 15, 15])])
    expect(l.sets[0]).toEqual({ w: 9, r: 16 })
    expect(next('face_pull', [log('2027-01-04', 'face_pull', 30, [20, 20, 20])]).sets.every(s => s.w === 20 && s.r <= 20)).toBe(true)
  })
  it('ignora sesiones flojas, reentradas y descargas', () => {
    const base = log('2027-01-04', 'press_banca', 80, [7, 7, 7, 7])
    for (const o of [{ flojo: true }, { kind: 'reentrada' as const }, { kind: 'descarga' as const }])
      expect(next('press_banca', [base, log('2027-01-08', 'press_banca', 70, [8, 8, 8, 8], o)]).sets[0]).toEqual({ w: 80, r: 8 })
  })
  it('un peso fijado a mano manda hasta la siguiente sesión', () => {
    const e = { ...st.exercises.press_banca, manualWeight: 75, manualAt: '2027-01-05' }
    const item = { sets: 4, repMin: 6, repMax: 8 }
    expect(propose(e, item, [log('2027-01-04', 'press_banca', 80, [6, 6, 6, 6])], '2027-01-06').sets[0].w).toBe(75)
    expect(propose(e, item, [log('2027-01-05', 'press_banca', 77.5, [6, 6, 6, 6])], '2027-01-06').sets[0].w).toBe(77.5)
  })
})

describe('estancamiento', () => {
  const same = ['2027-01-01', '2027-01-04', '2027-01-08', '2027-01-12'].map(d => log(d, 'press_banca', 80, [6, 6, 6, 6]))
  it('3 sesiones sin mejorar → propone bajar 5-10 % con más repeticiones', () => {
    expect(next('press_banca', same.slice(0, 3)).stall).toBeUndefined()
    const p = next('press_banca', same)
    expect(p.stall).toEqual(Array(4).fill({ w: 75, r: 8 }))
    expect(p.sets[0].w).toBe(80)
  })
  it('tras bajar, la cuenta empieza de cero', () =>
    expect(stallCount([...same, log('2027-01-14', 'press_banca', 75, [8, 8, 8, 8])].map(s => s.entries[0]))).toBe(0))
  it('se acepta con un toque', () => {
    const s = { ...newState(), sessions: same }
    const d = buildDraft(s, 'torso_a', '2027-01-20')
    const k = d.entries.find(e => e.exId === 'press_banca')!.key
    expect(acceptStall(d, k).entries.find(e => e.key === k)!.sets[0]).toEqual({ w: 75, r: 8, done: false })
  })
})

describe('sesión', () => {
  it('voy flojo: −10 %, una serie menos, reversible y respeta lo hecho', () => {
    const d = buildDraft(newState(), 'torso_a', '2027-01-20')
    d.entries[1].sets[0].done = true
    const f = setFlojo(d, true, st.exercises)
    expect(f.entries[0].sets).toHaveLength(3)
    expect(f.entries[0].sets[0].w).toBe(62.5)
    expect(f.entries[1].sets.map(s => s.w)).toEqual([80, 72.5, 72.5])
    expect(setFlojo(f, false, st.exercises)).toEqual(d)
  })
  it('reentrada al 85-90 % en los básicos', () => {
    const d = buildDraft(newState(), 'reentrada', '2027-01-20')
    expect(d.kind).toBe('reentrada')
    expect(d.entries[0].sets).toEqual(Array(3).fill({ w: 87.5, r: 8, done: false }))
    expect(d.entries[1].sets[0].w).toBe(70)
  })
  it('descarga: −40 % de series con el mismo peso', () => {
    const s = newState(); s.weeks['2027-01-18'] = { start: '2027-01-18', marked: [], overrides: {}, deload: true }
    const d = buildDraft(s, 'pierna', '2027-01-20')
    expect(d.kind).toBe('descarga')
    expect(d.entries[0].sets.map(x => x.w)).toEqual([100, 100])
  })
  it('me molesta: usa la alternativa, conserva lo hecho y no duplica', () => {
    const s = newState()
    const d = buildDraft(s, 'pierna', '2027-01-20')
    d.entries[0].sets[0].done = true
    const r = swapExercise(s, d, d.entries[0].key)
    expect(r.entries.slice(0, 2).map(e => [e.exId, e.sets.length])).toEqual([['sentadilla', 1], ['prensa', 3]])
    expect(r.entries.filter(e => e.exId === 'prensa')).toHaveLength(1)
  })
  it('alternativas pedidas', () => {
    const want = { press_inclinado: 'press_maquina', press_banca: 'press_maquina', curl_w: 'curl_polea', remo_barra: 'remo_maquina', sentadilla: 'prensa', gemelos: 'gemelos_prensa', laterales: 'laterales_polea' }
    for (const [a, b] of Object.entries(want)) expect(st.exercises[a].alt).toBe(b)
    for (const e of Object.values(st.exercises)) if (e.alt) expect(st.exercises[e.alt]).toBeDefined()
  })
  it('básicos rescatados sustituyen a los últimos accesorios', () => {
    const d = buildDraft(newState(), 'pierna', '2027-01-20', ['dominadas'])
    expect(d.entries.map(e => e.exId)).toEqual(['sentadilla', 'dominadas', 'hip_thrust', 'prensa', 'curl_femoral', 'cardio'])
  })
  it('añade cardio en la fase de definición', () => {
    expect(buildDraft(newState(), 'torso_a', '2027-03-31').entries.some(e => e.exId === 'cardio')).toBe(false)
    expect(buildDraft(newState(), 'torso_a', '2027-04-01').entries.at(-1)!.exId).toBe('cardio')
  })
  it('resumen: solo cuentan las series marcadas', () => {
    const s = { ...newState(), sessions: [log('2027-01-04', 'press_banca', 80, [6, 6, 6, 4])] }
    const d = buildDraft(s, 'torso_a', '2027-01-20')
    expect(toSession(d, 'a').entries).toHaveLength(0)
    d.entries[1].sets.forEach(x => (x.done = true))
    expect(summarize(s, d)).toEqual([{ exId: 'press_banca', result: 'sube', record: true, topped: false }])
  })
  it('una sesión completa cuesta menos de 25 toques', () => {
    for (const r of Object.keys(st.routines)) expect(buildDraft(st, r, '2027-01-20').entries.reduce((a, e) => a + e.sets.length, 0) + 1).toBeLessThan(25)
  })
})

it('nunca hay press militar, curl con mancuernas ni peso muerto', () => {
  for (const e of Object.values(st.exercises)) expect(e.name).not.toMatch(/militar|muerto|curl.*mancuerna|inclinado.*mancuerna/i)
})
it('3 molestias en 4 semanas → aviso', () => {
  const p = (d: string) => ({ date: d, exId: 'curl_w' })
  expect(needsPhysio([p('2027-01-01'), p('2027-01-10'), p('2027-01-20')], 'curl_w', '2027-01-20')).toBe(true)
  expect(needsPhysio([p('2026-12-01'), p('2027-01-10'), p('2027-01-20')], 'curl_w', '2027-01-20')).toBe(false)
})
it('reducir baja al menos un paso y nunca de cero', () => {
  expect(reduce(9, 0.1, 1)).toBe(8)
  expect(reduce(0, 0.1, 2.5)).toBe(0)
})
