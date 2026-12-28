import { useState, type FormEvent } from 'react'
import { diffDays, shortDate, type ISO } from '../logic/dates'
import { phaseOf } from '../logic/phases'
import { byDate } from '../logic/progression'
import { consistency, pace, record, strength, waistReminder, weeklyWeight } from '../logic/stats'
import { getState, mutate, setState, useStore } from '../store'
import { Chart } from './Chart'
import { fmtWeight, num, parseNum, type Toast } from './common'

const LIFTS = ['sentadilla', 'press_banca', 'remo_barra', 'dominadas']

export function Progress({ date, toast }: { date: ISO; toast: (t: Toast) => void }) {
  const state = useStore()
  const s = state.settings
  const phase = phaseOf(date, s)
  const p = pace(state.measures, s, date)
  const days = Math.max(0, diffDays(date, s.goalDate))
  return (
    <>
      <section className="hero"><b>{days}</b><span>días para el {shortDate(s.goalDate)} de {s.goalDate.slice(0, 4)}</span></section>
      <section className="card"><h2>Fase {phase.n} · {phase.name}</h2><p>{phase.what}</p>
        <p className="muted">Hasta el {shortDate(phase.until)} · {num(phase.kcal)} kcal y {s.protein} g de proteína al día</p></section>
      <MeasureForm date={date} toast={toast} />
      <section className="card"><h2>Peso</h2>
        <p className={`pace ${p.status}`}>{p.text}</p>
        {p.needed !== null && <p className="muted">{p.rate !== null && `Tendencia: ${p.rate > 0 ? '+' : ''}${num(p.rate)} kg/semana. `}Necesitas bajar {num(p.needed)} kg/semana; más de 0,5 es demasiado.</p>}
        <Chart label="Peso, media semanal" unit="kg" points={weeklyWeight(state.measures)} goal={[s.goalWeight, s.goalWeightMax]} /></section>
      <section className="card"><h2>Cintura</h2><Chart label="Cintura" unit="cm" goal={[s.goalWaist, s.goalWaist]} points={byDate(state.measures.filter(m => m.waist)).map(m => ({ date: m.date, y: m.waist! }))} /></section>
      <section className="card"><h2>Fuerza</h2><p className="muted">Repetición máxima estimada (Epley). En dominadas se suma tu peso.</p>
        {LIFTS.map(id => { const ex = state.exercises[id]; const r = record(state.sessions, id); return (
          <div key={id} className="lift"><h3>{ex.name}</h3>{r && <p className="muted">Récord: {fmtWeight(ex, r.w)} × {r.r}, {shortDate(r.date)}</p>}
            <Chart label={`${ex.name}, repetición máxima estimada`} unit="kg" points={strength(state, id)} h={120} /></div>) })}</section>
      <section className="card"><h2>Constancia</h2><p className="muted">Sesiones por semana, últimas 12.</p><Chart bars label="Sesiones por semana" unit="sesiones" points={consistency(state.sessions, date)} h={120} /></section>
    </>
  )
}

function MeasureForm({ date, toast }: { date: ISO; toast: (t: Toast) => void }) {
  const state = useStore()
  const now = state.measures.find(m => m.date === date)
  const [w, setW] = useState('')
  const [c, setC] = useState('')
  const [err, setErr] = useState('')
  const excess = state.excess.includes(date)
  const save = (e: FormEvent) => {
    e.preventDefault()
    const weight = parseNum(w), waist = parseNum(c)
    if (!w.trim() && !c.trim()) return setErr('Escribe el peso o la cintura.')
    if (w.trim() && (weight === null || weight < 35 || weight > 250)) return setErr('Revisa el peso: tiene que estar entre 35 y 250 kg.')
    if (c.trim() && (waist === null || waist < 45 || waist > 200)) return setErr('Revisa la cintura: tiene que estar entre 45 y 200 cm.')
    const before = getState()
    mutate(s => {
      let m = s.measures.find(x => x.date === date)
      if (!m) s.measures.push((m = { date }))
      if (weight !== null) m.weight = weight
      if (waist !== null) m.waist = waist
    })
    setW(''); setC(''); setErr('')
    toast({ text: 'Medida guardada.', undo: () => setState(before) })
  }
  return (
    <form className="card" onSubmit={save}>
      <h2>Apuntar medidas</h2>
      <div className="row fields">
        <label className="field"><span>Peso (kg)</span><input inputMode="decimal" value={w} placeholder={now?.weight ? num(now.weight) : ''} onChange={e => setW(e.target.value)} /></label>
        <label className="field"><span>Cintura (cm)</span><input inputMode="decimal" value={c} placeholder={now?.waist ? num(now.waist) : ''} onChange={e => setC(e.target.value)} /></label>
      </div>
      {err && <p className="err" role="alert">{err}</p>}
      <div className="row"><button className="btn primary">Guardar</button>
        <button type="button" className="btn" aria-pressed={excess} onClick={() => mutate(s => { s.excess = excess ? s.excess.filter(d => d !== date) : [...s.excess, date] })}>Excesos ayer</button></div>
      <p className="muted">{excess ? 'Hoy y mañana no hace falta que te peses.' : 'Pésate 3-4 mañanas por semana.'}{waistReminder(state, date) && ' Toca medir la cintura, un poco por debajo del ombligo.'}</p>
    </form>
  )
}
