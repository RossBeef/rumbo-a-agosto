import { useState } from 'react'
import { addDays, DAY_NAMES, DAY_SHORT, weekDays, type ISO } from '../logic/dates'
import { mutate, useStore } from '../store'

const hasDone = (d: { entries: { sets: { done: boolean }[] }[] } | null) => !!d?.entries.some(e => e.sets.some(s => s.done))
export { hasDone }

export function PlanWeek({ start, date, onDone }: { start: ISO; date: ISO; onDone?: () => void }) {
  const state = useStore()
  const days = weekDays(start)
  const [marked, set] = useState<ISO[]>(() => state.weeks[start]?.marked ??
    (state.weeks[addDays(start, -7)]?.marked ?? []).map(d => addDays(d, 7)).filter(d => d >= date))
  const save = () => {
    mutate(s => {
      const old = s.weeks[start]
      const gone = (old?.marked ?? []).filter(d => !marked.includes(d))
      const overrides = Object.fromEntries(Object.entries(old?.overrides ?? {}).filter(([d]) => !gone.includes(d)))
      s.weeks[start] = { ...old, start, marked: [...marked].sort(), overrides }
      if (!hasDone(s.draft)) s.draft = null
    })
    onDone?.()
  }
  return (
    <div className="plan">
      <div className="days">{days.map((d, i) => {
        const locked = d < date
        return <button key={d} disabled={locked} aria-label={DAY_NAMES[i]} aria-pressed={marked.includes(d)}
          onClick={() => set(m => (m.includes(d) ? m.filter(x => x !== d) : [...m, d]))}><b>{DAY_SHORT[i]}</b><small>{Number(d.slice(8))}</small></button>
      })}</div>
      <button className="btn primary big" onClick={save}>{marked.length ? `Listo, ${marked.length} ${marked.length === 1 ? 'día' : 'días'}` : 'Esta semana no puedo'}</button>
    </div>
  )
}
