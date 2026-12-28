import { useEffect, useState } from 'react'

const KEY = 'rumbo-descanso'
export const readTimer = () => { const n = Number(localStorage.getItem(KEY)); return n > Date.now() ? n : null }
export const saveTimer = (end: number | null) => { if (end) localStorage.setItem(KEY, String(end)); else localStorage.removeItem(KEY) }

export function Timer({ end, onChange }: { end: number; onChange: (end: number | null) => void }) {
  const [now, tick] = useState(Date.now())
  useEffect(() => {
    let done = false
    const f = () => {
      setTimeout(() => tick(Date.now()))
      if (Date.now() >= end && !done) { done = true; navigator.vibrate?.([300, 120, 300, 120, 500]) }
    }
    const t = setInterval(f, 250)
    return () => clearInterval(t)
  }, [end])
  const left = Math.max(0, Math.ceil((end - now) / 1000))
  useEffect(() => {
    if (left > 0) return
    const t = setTimeout(() => onChange(null), 6000)
    return () => clearTimeout(t)
  }, [left === 0])
  return (
    <div className={`timer${left ? '' : ' go'}`} role="timer" aria-label="Descanso">
      <div><small>{left ? 'Descanso' : 'Descanso terminado'}</small><b>{left ? `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}` : '¡A por la serie!'}</b></div>
      {left > 0 && <button className="btn" onClick={() => onChange(end + 30000)}>+30 s</button>}
      <button className="btn" onClick={() => onChange(null)}>{left ? 'Saltar' : 'Vale'}</button>
    </div>
  )
}

/** Mantiene la pantalla encendida mientras se entrena, para que el aviso de descanso sea fiable. */
export function useWakeLock(on: boolean) {
  useEffect(() => {
    if (!on || !('wakeLock' in navigator)) return
    let lock: WakeLockSentinel | null = null
    let alive = true
    const ask = () => {
      if (document.visibilityState !== 'visible') return
      navigator.wakeLock.request('screen').then(l => { if (alive) lock = l; else l.release() }).catch(() => {})
    }
    ask()
    document.addEventListener('visibilitychange', ask)
    return () => { alive = false; document.removeEventListener('visibilitychange', ask); lock?.release() }
  }, [on])
}
