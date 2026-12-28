import { useCallback, useEffect, useState } from 'react'
import { useSaveError, useStore } from '../store'
import { useToday, type Toast } from './common'
import { Today } from './Today'
import { WeekView } from './WeekView'
import { Progress } from './Progress'
import { ImportButton, Settings } from './Settings'
import { mutate } from '../store'
import { readTimer, saveTimer, Timer, useWakeLock } from './Timer'

const TABS = [['hoy', 'Hoy', 'M4 9v6M7 6v12M17 6v12M20 9v6M7 12h10'], ['semana', 'Semana', 'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4'],
  ['progreso', 'Progreso', 'M4 19h16M5 15l5-5 3 3 6-7'], ['ajustes', 'Ajustes', 'M4 7h10M18 7h2M4 17h2M10 17h10M16 5v4M8 15v4']] as const
export type Tab = (typeof TABS)[number][0]

export function App() {
  const state = useStore()
  const saveError = useSaveError()
  const date = useToday()
  const [tab, setTab] = useState<Tab>('hoy')
  const [end, setEndRaw] = useState(readTimer)
  const [toast, setToast] = useState<Toast | null>(null)
  const setEnd = useCallback((e: number | null) => { saveTimer(e); setEndRaw(e) }, [])
  const theme = state.settings.theme
  useEffect(() => { document.documentElement.dataset.theme = theme }, [theme])
  useEffect(() => { if (!toast) return; const t = setTimeout(() => setToast(null), 7000); return () => clearTimeout(t) }, [toast])
  useEffect(() => { window.scrollTo(0, 0) }, [tab])
  useWakeLock(state.draft?.date === date && state.draft.entries.some(e => e.sets.some(s => s.done)))

  if (!state.onboarded) return (
    <main className="page welcome">
      <h1>Rumbo a agosto</h1>
      <p>Tus rutinas ya están cargadas. Trae tu historial para que los pesos de hoy salgan de lo que hiciste la última vez.</p>
      <ImportButton className="btn primary big" label="Importar mi historial" toast={setToast} />
      <button className="btn big" onClick={() => mutate(s => { s.onboarded = true })}>Empezar sin historial</button>
      <p className="muted">Todo se guarda solo en este móvil.</p>
      {toast && <div className="toast inline" role="status">{toast.text}</div>}
    </main>
  )
  return (
    <>
      <main className={`page${end ? ' with-timer' : ''}`}>
        {saveError && <div className="card warn" role="alert">No se están guardando los datos en el móvil. Libera espacio y exporta una copia desde Ajustes.</div>}
        {tab === 'hoy' && <Today date={date} rest={setEnd} toast={setToast} go={setTab} />}
        {tab === 'semana' && <WeekView date={date} />}
        {tab === 'progreso' && <Progress date={date} toast={setToast} />}
        {tab === 'ajustes' && <Settings date={date} toast={setToast} />}
      </main>
      <div className="dock">
        {toast && <div className="toast" role="status"><span>{toast.text}</span>{toast.undo && <button className="btn ghost" onClick={() => { toast.undo!(); setToast(null) }}>Deshacer</button>}</div>}
        {end && <Timer end={end} onChange={setEnd} />}
        <nav>{TABS.map(([id, name, d]) => (
          <button key={id} aria-current={tab === id ? 'page' : undefined} onClick={() => setTab(id)}>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d={d} /></svg>{name}
          </button>))}</nav>
      </div>
    </>
  )
}
