import { useRef, useState } from 'react'
import { parseBackup } from '../logic/backup'
import type { ISO } from '../logic/dates'
import { workingWeight } from '../logic/progression'
import type { State } from '../logic/types'
import { getState, mutate, setState, useStore } from '../store'
import { NumField, range, Sheet, Stepper, type Toast } from './common'
import { hasDone } from './PlanWeek'

type T = (t: Toast) => void
/** Cambia rutinas o ejercicios y recalcula la sesión de hoy si aún no se ha empezado. */
const change = (fn: (s: State) => void) => mutate(s => { fn(s); if (!hasDone(s.draft)) s.draft = null })

export function ImportButton({ className, label, toast }: { className: string; label: string; toast: T }) {
  const ref = useRef<HTMLInputElement>(null)
  const load = async (f?: File) => {
    if (!f) return
    try {
      const next = parseBackup(await f.text())
      const cur = getState()
      if ((cur.sessions.length || cur.measures.length) && !confirm(`La copia trae ${next.sessions.length} sesiones y sustituye todo lo que hay ahora (${cur.sessions.length}). ¿Seguir?`)) return
      setState(next)
      toast({ text: `Importado: ${next.sessions.length} sesiones.`, undo: cur.onboarded ? () => setState(cur) : undefined })
    } catch (e) { toast({ text: (e as Error).message }) }
    if (ref.current) ref.current.value = ''
  }
  return <><button className={className} onClick={() => ref.current!.click()}>{label}</button>
    <input ref={ref} type="file" accept=".json,application/json" hidden onChange={e => load(e.target.files?.[0])} /></>
}

export function Settings({ date, toast }: { date: ISO; toast: T }) {
  const state = useStore()
  const [routine, setRoutine] = useState<string | null>(null)
  const [exId, setEx] = useState<string | null>(null)
  const s = state.settings
  const exportAll = () => {
    const url = URL.createObjectURL(new Blob([JSON.stringify(getState(), null, 1)], { type: 'application/json' }))
    const a = Object.assign(document.createElement('a'), { href: url, download: `rumbo-a-agosto-copia-${date}.json` })
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 10000)
    toast({ text: 'Copia descargada.' })
  }
  return (
    <>
      <h1>Ajustes</h1>
      <section className="card"><h2>Rutinas</h2><div className="stack">{Object.values(state.routines).map(r =>
        <button key={r.id} className="btn pick" onClick={() => setRoutine(r.id)}><b>{r.name}</b><small>{r.items.length} ejercicios</small></button>)}</div></section>
      <section className="card"><h2>Copia de seguridad</h2><p className="muted">Los datos solo están en este móvil. Descarga una copia de vez en cuando.</p>
        <div className="row"><button className="btn primary" onClick={exportAll}>Exportar</button><ImportButton className="btn" label="Importar" toast={toast} /></div></section>
      <section className="card"><h2>Objetivos</h2><div className="fields grid">
        <NumField label="Peso mínimo (kg)" value={s.goalWeight} min={40} max={s.goalWeightMax} onSave={n => mutate(x => { x.settings.goalWeight = n })} />
        <NumField label="Peso máximo (kg)" value={s.goalWeightMax} min={s.goalWeight} max={200} onSave={n => mutate(x => { x.settings.goalWeightMax = n })} />
        <NumField label="Cintura (cm)" value={s.goalWaist} min={50} max={150} onSave={n => mutate(x => { x.settings.goalWaist = n })} />
        <NumField label="Proteína (g)" value={s.protein} min={40} max={400} onSave={n => mutate(x => { x.settings.protein = n })} />
        {[0, 1, 2].map(i => <NumField key={i} label={`Kcal, fase ${i + 1}`} value={s.kcal[i]} min={1500} max={5000} onSave={n => mutate(x => { x.settings.kcal[i] = n })} />)}
        <NumField label="Descanso en superserie (s)" value={s.supersetRest} min={0} max={600} onSave={n => mutate(x => { x.settings.supersetRest = n })} />
      </div></section>
      <section className="card"><h2>Aspecto</h2><div className="row">{([['auto', 'Automático'], ['light', 'Claro'], ['dark', 'Oscuro']] as const).map(([id, n]) =>
        <button key={id} className="btn" aria-pressed={s.theme === id} onClick={() => mutate(x => { x.settings.theme = id })}>{n}</button>)}</div></section>
      <section className="card"><h2>Ejercicios</h2><p className="muted">Peso, paso, descanso y alternativa de cada uno.</p><div className="stack">{Object.values(state.exercises).map(e =>
        <button key={e.id} className="btn pick" onClick={() => setEx(e.id)}><b>{e.name}</b></button>)}</div></section>
      {routine && <RoutineEditor id={routine} close={() => setRoutine(null)} edit={setEx} toast={toast} />}
      {exId && <ExerciseEditor id={exId} date={date} close={() => setEx(null)} />}
    </>
  )
}

function RoutineEditor({ id, close, edit, toast }: { id: string; close: () => void; edit: (id: string) => void; toast: T }) {
  const state = useStore()
  const r = state.routines[id]
  const set = (fn: (r: State['routines'][string]) => void) => change(s => fn(s.routines[id]))
  const pickers = Object.values(state.exercises)
  return (
    <Sheet title={r.name} onClose={close}>
      {r.items.map((it, i) => {
        const ex = state.exercises[it.exId]
        return (
          <details key={`${i}-${it.exId}`} className="card item"><summary><b>{ex.name}</b><small>{range(it, ex)}{it.group && ' · superserie'}</small></summary>
            <label className="field"><span>Ejercicio</span><select value={it.exId} onChange={e => { const n = state.exercises[e.target.value]; set(x => { x.items[i] = { ...x.items[i], exId: n.id, sets: n.sets, repMin: n.repMin, repMax: n.repMax } }) }}>
              {pickers.map(e => <option key={e.id} value={e.id}>{e.name}</option>)}</select></label>
            {ex.unit !== 'min' && <Stepper small label="series" value={String(it.sets)} unit="series" onMinus={() => set(x => { x.items[i].sets = Math.max(1, it.sets - 1) })} onPlus={() => set(x => { x.items[i].sets = Math.min(10, it.sets + 1) })} />}
            <Stepper small label="mínimo" value={String(it.repMin)} unit="mínimo" onMinus={() => set(x => { x.items[i].repMin = Math.max(1, it.repMin - 1) })} onPlus={() => set(x => { x.items[i].repMin++; x.items[i].repMax = Math.max(it.repMax, it.repMin + 1) })} />
            <Stepper small label="máximo" value={String(it.repMax)} unit="máximo" onMinus={() => set(x => { x.items[i].repMax = Math.max(1, it.repMax - 1); x.items[i].repMin = Math.min(it.repMin, x.items[i].repMax) })} onPlus={() => set(x => { x.items[i].repMax++ })} />
            <div className="row wrap">
              <button className="btn" onClick={() => edit(it.exId)}>Peso y descanso</button>
              <button className="btn" disabled={i === 0} onClick={() => set(x => { x.items.splice(i - 1, 0, x.items.splice(i, 1)[0]) })}>Subir</button>
              <button className="btn" disabled={i === r.items.length - 1} onClick={() => set(x => { x.items.splice(i + 1, 0, x.items.splice(i, 1)[0]) })}>Bajar</button>
              <button className="btn" disabled={r.items.length === 1} onClick={() => { const before = getState(); set(x => { x.items.splice(i, 1) }); toast({ text: `${ex.name} quitado.`, undo: () => setState(before) }) }}>Quitar</button>
            </div>
          </details>)
      })}
      <label className="field"><span>Añadir ejercicio</span><select value="" onChange={e => { const n = state.exercises[e.target.value]; if (n) set(x => { x.items.push({ exId: n.id, sets: n.sets, repMin: n.repMin, repMax: n.repMax }) }) }}>
        <option value="">Elige uno</option>{pickers.map(e => <option key={e.id} value={e.id}>{e.name}</option>)}</select></label>
    </Sheet>
  )
}

function ExerciseEditor({ id, date, close }: { id: string; date: ISO; close: () => void }) {
  const state = useStore()
  const e = state.exercises[id]
  const set = (fn: (e: State['exercises'][string]) => void) => change(s => fn(s.exercises[id]))
  const loaded = e.unit !== 'sin' && e.unit !== 'min'
  return (
    <Sheet title={e.name} onClose={close}>
      <div className="fields grid">
        {loaded && <NumField label={e.unit === 'corporal' ? 'Lastre actual (kg)' : e.unit === 'lado' ? 'Peso por lado (kg)' : 'Peso actual (kg)'} value={workingWeight(e, state.sessions, date)} min={0} max={e.maxWeight ?? 500}
          onSave={n => set(x => { x.manualWeight = n; x.manualAt = date; x.weight = n; delete x.estimated })} />}
        {loaded && <NumField label="Paso de peso (kg)" value={e.step} min={0.25} max={50} onSave={n => set(x => { x.step = n })} />}
        {loaded && <NumField label="Peso máximo (0 = sin tope)" value={e.maxWeight ?? 0} min={0} max={500} onSave={n => set(x => { if (n) x.maxWeight = n; else delete x.maxWeight })} />}
        <NumField label="Descanso (s)" value={e.rest} min={0} max={600} onSave={n => set(x => { x.rest = n })} />
      </div>
      <label className="field"><span>Si molesta, cambiar por</span><select value={e.alt ?? ''} onChange={v => set(x => { if (v.target.value) x.alt = v.target.value; else delete x.alt })}>
        <option value="">Quitarlo ese día</option>{Object.values(state.exercises).filter(x => x.id !== id).map(x => <option key={x.id} value={x.id}>{x.name}</option>)}</select></label>
      {e.note && <p className="tip">{e.note}</p>}
    </Sheet>
  )
}
