import { useEffect, useRef, useState, type ReactNode } from 'react'
import type { EntryLog, Exercise, SetLog } from '../logic/types'
import { today } from '../logic/dates'

export const num = (n: number, d = 2) => n.toLocaleString('es-ES', { maximumFractionDigits: d })
export function fmtWeight(ex: Exercise, w: number) {
  if (ex.unit === 'corporal') return w ? `+${num(w)} kg` : 'Peso corporal'
  if (ex.unit === 'sin' || ex.unit === 'min') return ''
  return `${num(w)} kg${ex.unit === 'lado' ? '/lado' : ''}`
}
export function fmtSets(ex: Exercise, sets: SetLog[]) {
  if (ex.unit === 'min') return `${sets.map(s => s.r).join('-')} min`
  const ws = [...new Set(sets.map(s => s.w))]
  const w = ws.length === 1 ? fmtWeight(ex, ws[0]) : `${sets.map(s => num(s.w)).join('/')} kg`
  return [w, sets.map(s => s.r).join('-')].filter(Boolean).join(' · ')
}
export const fmtLast = (ex: Exercise, e: EntryLog) => fmtSets(ex, e.sets)
export const range = (i: { sets: number; repMin: number; repMax: number }, ex: Exercise) =>
  `${ex.unit === 'min' ? '' : `${i.sets} × `}${i.repMin === i.repMax ? i.repMax : `${i.repMin}-${i.repMax}`}${ex.unit === 'min' ? ' min' : ''}`

/** Fecha de hoy, que se actualiza al volver a la app o al pasar la medianoche. */
export function useToday() {
  const [d, set] = useState(() => today())
  useEffect(() => {
    const f = () => set(today())
    const t = setInterval(f, 30000)
    document.addEventListener('visibilitychange', f)
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', f) }
  }, [])
  return d
}

export function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => { ref.current?.showModal() }, [])
  return (
    <dialog ref={ref} className="sheet" aria-label={title} onCancel={e => { e.preventDefault(); onClose() }} onClick={e => { if (e.target === ref.current) onClose() }}>
      <div className="sheet-in">
        <header className="row between"><h2>{title}</h2><button className="btn ghost" onClick={onClose}>Cerrar</button></header>
        {children}
      </div>
    </dialog>
  )
}

export function Stepper({ label, value, unit, onMinus, onPlus, small }: { label: string; value: string; unit?: string; onMinus: () => void; onPlus: () => void; small?: boolean }) {
  return (
    <div className={`stepper${small ? ' small' : ''}`} role="group" aria-label={label}>
      <button onClick={onMinus} aria-label={`Menos ${label}`}>−</button>
      <output><b>{value}</b>{unit && <small>{unit}</small>}</output>
      <button onClick={onPlus} aria-label={`Más ${label}`}>+</button>
    </div>
  )
}

/** Campo numérico que admite coma decimal y solo guarda valores válidos. */
export function NumField({ label, value, min, max, onSave }: { label: string; value: number; min: number; max: number; onSave: (n: number) => void }) {
  const [t, set] = useState(num(value))
  useEffect(() => set(num(value)), [value])
  const commit = () => {
    const n = parseNum(t)
    if (n !== null && n >= min && n <= max) { if (n !== value) onSave(n) } else set(num(value))
  }
  return <label className="field"><span>{label}</span><input inputMode="decimal" value={t} onChange={e => set(e.target.value)} onBlur={commit} onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur() }} /></label>
}
export const parseNum = (t: string) => {
  const s = t.trim().replace(',', '.')
  return /^\d+(\.\d+)?$/.test(s) ? Number(s) : null
}
export interface Toast { text: string; undo?: () => void }
