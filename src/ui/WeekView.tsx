import { useState } from 'react'
import { addDays, dayName, monday, shortDate, weekDays, type ISO } from '../logic/dates'
import { planFor } from '../logic/planner'
import { mutate, useStore } from '../store'
import { PlanWeek } from './PlanWeek'
import { Sheet } from './common'

export function WeekView({ date }: { date: ISO }) {
  const state = useStore()
  const [offset, setOffset] = useState(0)
  const [editing, setEditing] = useState(false)
  const start = addDays(monday(date), offset * 7)
  const plan = planFor(state, start, date)
  const past = offset < 0
  return (
    <>
      <div className="row between"><button className="btn" aria-label="Semana anterior" onClick={() => setOffset(offset - 1)}>‹</button>
        <h1 className="center">{offset === 0 ? 'Esta semana' : `Semana del ${shortDate(start)}`}</h1>
        <button className="btn" aria-label="Semana siguiente" disabled={offset >= 1} onClick={() => setOffset(offset + 1)}>›</button></div>
      <ul className="plain week">{weekDays(start).map(d => {
        const done = state.sessions.filter(s => s.date === d)
        const p = plan?.days[d]
        const missed = plan?.missed.includes(d)
        const mma = state.mma.includes(d)
        return (
          <li key={d} className={`card row between${d === date ? ' current' : ''}`}>
            <div><small className="muted">{dayName(d)} {shortDate(d)}</small>
              <b className={done.length ? 'ok' : ''}>{done.length ? `✓ ${done.map(s => s.name).join(' + ')}` : p ? state.routines[p.routineId].name : missed ? 'No fuiste' : 'Descanso'}</b>
              {!!p?.extras.length && !done.length && <small>con {p.extras.map(e => state.exercises[e].name).join(' y ')}</small>}</div>
            <button className="btn mma" aria-pressed={mma} aria-label={`MMA el ${dayName(d)}`} onClick={() => mutate(s => { s.mma = mma ? s.mma.filter(x => x !== d) : [...s.mma, d] })}>MMA</button>
          </li>)
      })}</ul>
      {plan?.notices.map(n => <p key={n} className="card note">{n}</p>)}
      {!past && <button className="btn primary big" onClick={() => setEditing(true)}>{plan ? 'Cambiar días' : 'Planificar'}</button>}
      {editing && <Sheet title="¿Qué días puedes ir?" onClose={() => setEditing(false)}><PlanWeek start={start} date={date} onDone={() => setEditing(false)} /></Sheet>}
    </>
  )
}
