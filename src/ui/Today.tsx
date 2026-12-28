import { useMemo, useRef, useState } from 'react'
import { dayName, monday, shortDate, type ISO } from '../logic/dates'
import { planFor } from '../logic/planner'
import { shouldDeload, weeksSinceDeload } from '../logic/phases'
import { byDate, historyOf, needsPhysio } from '../logic/progression'
import { acceptStall, buildDraft, setFlojo, summarize, swapExercise, toSession } from '../logic/session'
import { waistReminder, weighReminder } from '../logic/stats'
import type { Draft, DraftEntry, State } from '../logic/types'
import { getState, mutate, setState, useStore } from '../store'
import { fmtSets, fmtWeight, num, range, Sheet, Stepper, type Toast } from './common'
import { hasDone, PlanWeek } from './PlanWeek'
import type { Tab } from './App'

interface Props { date: ISO; rest: (end: number | null) => void; toast: (t: Toast) => void; go: (t: Tab) => void }

export function Today({ date, rest, toast, go }: Props) {
  const state = useStore()
  const start = monday(date)
  const week = state.weeks[start]
  const plan = useMemo(() => planFor(state, start, date), [state, start, date])
  const [picking, setPicking] = useState(false)
  const old = state.draft && state.draft.date !== date && hasDone(state.draft) ? state.draft : null
  const saved = state.sessions.find(s => s.date === date)
  const day = plan?.days[date]
  const draft = useMemo(() => {
    if (state.draft?.date === date) return state.draft
    return day && !saved ? buildDraft(state, day.routineId, date, day.extras) : null
  }, [state, day, date, saved])

  const pick = (id: string) => {
    if (hasDone(state.draft) && state.draft?.date === date && !confirm('Ya has marcado series hoy. ¿Cambiar de sesión y perderlas?')) return
    mutate(s => { (s.weeks[start] ??= { start, marked: [], overrides: {} }).overrides[date] = id; if (s.draft?.date === date) s.draft = null })
    rest(null)
    setPicking(false)
  }
  const picker = picking && (
    <Sheet title="Elegir sesión" onClose={() => setPicking(false)}>
      <div className="stack">{Object.values(state.routines).map(r => (
        <button key={r.id} className="btn pick" onClick={() => pick(r.id)}><b>{r.name}</b><small>{r.minutes}</small></button>))}</div>
    </Sheet>)

  if (old) return (
    <><h1>Sesión sin guardar</h1>
      <div className="card"><p>Tienes a medias <b>{old.name}</b> del {dayName(old.date)} {shortDate(old.date)}.</p>
        <div className="stack">
          <button className="btn primary big" onClick={() => mutate(s => { s.sessions.push(toSession(old, `${old.date}-${Date.now()}`)); s.draft = null })}>Guardar lo que hice</button>
          <button className="btn" onClick={() => confirm('¿Descartar esa sesión? No se puede recuperar.') && mutate(s => { s.draft = null })}>Descartar</button>
        </div></div></>)

  if (!week && !draft) return (
    <><h1>¿Qué días puedes ir?</h1><p className="muted">Semana del {shortDate(start)}. Si algo cambia, lo mueves con un toque.</p>
      <PlanWeek start={start} date={date} />{saved && <Done state={state} date={date} />}</>)

  const notices = plan?.notices ?? []
  const next = plan && Object.values(plan.days).filter(d => d.date > date).sort((a, b) => a.date.localeCompare(b.date))[0]
  const nextText = next ? `próxima: ${dayName(next.date)}, ${state.routines[next.routineId].name}` : 'nada más esta semana'
  return (
    <>
      {saved && !draft ? <Done state={state} date={date} next={nextText} />
        : draft ? <Workout key={`${draft.date}-${draft.routineId}`} {...{ state, draft, rest, toast, date }} change={() => setPicking(true)} auto={!week?.overrides[date]} />
        : <><h1>Descanso</h1><p className="lead">{nextText[0].toUpperCase() + nextText.slice(1)}</p>
            <button className="btn big" onClick={() => setPicking(true)}>Entrenar hoy igualmente</button></>}
      {notices.map(n => <p key={n} className="card note">{n}</p>)}
      {week && !week.deload && !week.deloadAsked && !hasDone(state.draft) && shouldDeload(state.sessions, state.weeks, date) && (
        <div className="card note"><p>Llevas {weeksSinceDeload(state.sessions, state.weeks, date)} semanas de entreno real. Toca descarga: mismo peso, 40 % menos de series.</p>
          <div className="row"><button className="btn primary" onClick={() => mutate(s => { s.weeks[start].deload = true; s.weeks[start].deloadAsked = true; s.draft = null })}>Hacer descarga</button>
            <button className="btn" onClick={() => mutate(s => { s.weeks[start].deloadAsked = true })}>Esta semana no</button></div></div>)}
      {(weighReminder(state, date) || waistReminder(state, date)) && !hasDone(draft) && (
        <button className="btn remind" onClick={() => go('progreso')}>{[weighReminder(state, date) && 'Apunta tu peso de hoy', waistReminder(state, date) && 'Toca medir la cintura'].filter(Boolean).join(' · ')}</button>)}
      {picker}
    </>
  )
}

function Done({ state, date, next }: { state: State; date: ISO; next?: string }) {
  const s = state.sessions.find(x => x.date === date)!
  const reopen = () => mutate(st => {
    st.sessions = st.sessions.filter(x => x.id !== s.id)
    let d = buildDraft(st, st.routines[s.routineId] ? s.routineId : 'torso_a', date)
    if (s.flojo) d = setFlojo(d, true, st.exercises)
    const left = [...s.entries]
    for (const e of d.entries) {
      const i = left.findIndex(x => x.exId === e.exId)
      if (i < 0) { e.sets = []; continue }
      const [log] = left.splice(i, 1)
      e.sets = Array.from({ length: Math.max(e.sets.length, log.sets.length) }, (_, k) => (log.sets[k] ? { ...log.sets[k], done: true } : e.sets[k]))
    }
    d.entries = [...d.entries.filter(e => e.sets.length), ...left.map((x, i): DraftEntry => ({ key: `r${i}-${x.exId}`, exId: x.exId, repMin: x.repMax, repMax: x.repMax, base: x.sets, sets: x.sets.map(t => ({ ...t, done: true })) }))]
    st.draft = d
  })
  return (
    <><h1>Hecho · {s.name}</h1>{next && <p className="lead">{next[0].toUpperCase() + next.slice(1)}</p>}
      <div className="card"><ul className="plain">{s.entries.map((e, i) => <li key={i} className="row between"><span>{state.exercises[e.exId].name}</span><b>{fmtSets(state.exercises[e.exId], e.sets)}</b></li>)}</ul></div>
      <button className="btn" onClick={reopen}>Corregir esta sesión</button></>)
}

function Workout({ state, draft, rest, toast, change, auto, date }: { state: State; draft: Draft; rest: Props['rest']; toast: Props['toast']; change: () => void; auto: boolean; date: ISO }) {
  const groups = useMemo(() => {
    const out: DraftEntry[][] = []
    for (const e of draft.entries) {
      const g = out.at(-1)
      if (e.group && g?.[0].group === e.group) g.push(e)
      else out.push([e])
    }
    return out
  }, [draft])
  const isDone = (g: DraftEntry[]) => g.every(e => e.sets.every(s => s.done))
  const current = groups.findIndex(g => !isDone(g))
  const [chosen, setChosen] = useState<string | null | undefined>(undefined)
  const [edit, setEdit] = useState<string | null>(null)
  const [finish, setFinish] = useState(false)
  const lastTap = useRef(0)
  const open = chosen === undefined ? groups[current]?.[0].key : chosen
  const all = draft.entries.length > 0 && current < 0
  const total = draft.entries.reduce((a, e) => a + e.sets.length, 0)
  const done = draft.entries.reduce((a, e) => a + e.sets.filter(s => s.done).length, 0)
  const put = (d: Draft) => mutate(s => { s.draft = d })
  const patch = (fn: (d: Draft) => void) => { const d = structuredClone(draft); fn(d); put(d); return d }

  const check = (key: string, i: number) => {
    // Un doble toque con el dedo sudado no debe marcar dos series.
    if (Date.now() - lastTap.current < 350) return
    lastTap.current = Date.now()
    const d = patch(d => { const s = d.entries.find(e => e.key === key)!.sets[i]; s.done = !s.done })
    setEdit(null)
    const e = d.entries.find(x => x.key === key)!
    if (!e.sets[i].done) return
    const group = groups.find(g => g.some(x => x.key === key))!.map(x => d.entries.find(y => y.key === x.key)!)
    if (isDone(group)) setChosen(undefined)
    const sec = group.length > 1 ? state.settings.supersetRest : state.exercises[e.exId].rest
    const roundOpen = group.some(x => x.sets.some((s, k) => k <= i && !s.done))
    if (d.entries.every(x => x.sets.every(s => s.done))) rest(null)
    else if (sec > 0 && !roundOpen) rest(Date.now() + sec * 1000)
  }
  const adjust = (key: string, i: number, dw: number, dr: number) => patch(d => {
    const e = d.entries.find(x => x.key === key)!
    const ex = state.exercises[e.exId]
    if (dw) {
      const w = Math.min(ex.maxWeight ?? Infinity, Math.max(0, Math.round((e.sets[i].w + dw) * 100) / 100))
      // El cambio de peso vale también para las series que quedan.
      e.sets.forEach((s, k) => { if (k === i || (k > i && !s.done)) s.w = w })
    }
    if (dr) e.sets[i].r = Math.max(ex.unit === 'min' ? 5 : 1, e.sets[i].r + dr)
  })
  const hurt = (e: DraftEntry) => {
    const before = getState()
    const ex = state.exercises[e.exId]
    const alt = state.exercises[ex.alt ?? '']
    mutate(s => { s.pains.push({ date, exId: e.exId }); s.draft = swapExercise(s, draft, e.key) })
    setChosen(undefined)
    toast({ text: alt ? `Anotado. Cambiado por ${alt.name}.` : `Anotado. Hoy quitamos ${ex.name}.`, undo: () => setState(before) })
  }
  const save = () => {
    mutate(s => { s.sessions.push(toSession(draft, `${date}-${Date.now()}`)); s.draft = null })
    rest(null)
    toast({ text: 'Sesión guardada.' })
    window.scrollTo(0, 0)
  }
  const lastDate = byDate(state.sessions).at(-1)?.date ?? null

  return (
    <>
      <header className="today-head">
        <h1>Hoy · {draft.name}</h1>
        <p className="muted">{done ? `${done} de ${total} series` : state.routines[draft.routineId]?.minutes}{draft.kind === 'descarga' && ' · semana de descarga'}</p>
        <progress value={done} max={total || 1} aria-label="Series hechas" />
      </header>
      <div className="row tools">
        <button className="btn" aria-pressed={draft.flojo} onClick={() => put(setFlojo(draft, !draft.flojo, state.exercises))}>Voy flojo</button>
        <button className="btn" onClick={change}>Cambiar sesión</button>
      </div>
      {draft.flojo && <p className="card note">Hoy, 10 % menos de peso y una serie menos. No cuenta para el estancamiento.</p>}
      {draft.kind === 'reentrada' && auto && !done && <div className="card note"><p>Más de una semana sin entrenar: volvemos con el cuerpo completo al 85-90 %.</p>
        <button className="btn" onClick={() => mutate(s => { s.reentryRejected = lastDate; s.draft = null })}>Prefiero la sesión normal</button></div>}
      {draft.kind !== 'reentrada' && !done && state.excess.includes(date) && <div className="card note"><p>Ayer hubo excesos. ¿Prefieres una Reentrada suave?</p>
        <button className="btn" onClick={() => mutate(s => { s.weeks[monday(date)].overrides[date] = 'reentrada'; s.draft = null })}>Hacer Reentrada</button></div>}

      {groups.map((g, gi) => {
        const isOpen = open === g[0].key
        const complete = isDone(g)
        // En superserie se alternan los ejercicios ronda a ronda.
        const rows = Array.from({ length: Math.max(...g.map(e => e.sets.length)) }, (_, i) => g.filter(e => e.sets[i]).map(e => ({ e, i }))).flat()
        const active = edit ?? (() => { const r = rows.find(({ e, i }) => !e.sets[i].done); return r ? `${r.e.key}/${r.i}` : null })()
        return (
          <section key={g[0].key} className={`card ex${isOpen ? ' open' : ''}${complete ? ' done' : ''}${gi === current ? ' current' : ''}`}>
            <button className="ex-head" aria-expanded={isOpen} onClick={() => { setChosen(isOpen ? null : g[0].key); setEdit(null) }}>
              {g.length > 1 && <span className="tag">Superserie</span>}
              {g.map(e => {
                const ex = state.exercises[e.exId]
                const last = historyOf(state.sessions, e.exId, date).at(-1)
                const w = fmtWeight(ex, e.sets.find(s => !s.done)?.w ?? e.sets.at(-1)!.w)
                return (
                  <span key={e.key} className="ex-title">
                    <span className="row between"><b>{ex.name}</b>{complete && g[0] === e && <span className="ok">✓ Hecho</span>}</span>
                    <span className="plan-line">{range({ ...e, sets: e.sets.length }, ex)}{w && <> · <strong>{w}</strong></>}</span>
                    {!complete && <><span className="muted">{last ? `Última vez: ${fmtSets(ex, last.entry.sets)}` : ex.estimated ? 'Peso orientativo: ajústalo hoy' : 'Primera vez aquí'}</span>
                      {last && ex.unit !== 'min' && <span className="muted">Hoy: busca {e.sets.map(s => s.r).join('-')}</span>}</>}
                  </span>)
              })}
            </button>
            {isOpen && <div className="ex-body">
              {g.map(e => { const ex = state.exercises[e.exId]; return (
                <div key={e.key}>
                  {ex.note && <p className="tip">{g.length > 1 && `${ex.name}: `}{ex.note}</p>}
                  {needsPhysio(state.pains, e.exId, date) && <p className="tip">{ex.name}: si sigue molestando, que te lo mire un fisio.</p>}
                  {e.stall && !draft.flojo && <div className="stall"><p>3 sesiones sin avanzar en {ex.name}. Prueba {fmtSets(ex, e.stall)} y reconstruye.</p><button className="btn" onClick={() => put(acceptStall(draft, e.key))}>Aplicar</button></div>}
                </div>) })}
              {rows.map(({ e, i }) => {
                const ex = state.exercises[e.exId]
                const s = e.sets[i]
                const id = `${e.key}/${i}`
                const on = id === active
                const text = [fmtWeight(ex, s.w), ex.unit === 'min' ? `${s.r} min` : `${s.r} rep`].filter(Boolean).join(' × ')
                const label = `${ex.name}, serie ${i + 1}`
                return (
                  <div key={id} className={`set${on ? ' on' : ''}${s.done ? ' done' : ''}`}>
                    <div className="set-main">
                      <button className="set-text" aria-expanded={on} aria-label={`Ajustar ${label}`} onClick={() => setEdit(on ? null : id)}><small>{g.length > 1 ? `${ex.name} · ${i + 1}` : `Serie ${i + 1}`}</small><b>{text}</b></button>
                      <button className="check" aria-pressed={s.done} aria-label={`Hecha: ${label}`} onClick={() => check(e.key, i)}>✓</button>
                    </div>
                    {on && <div className="set-edit">
                      {ex.unit !== 'sin' && ex.unit !== 'min' && <Stepper label="peso" value={num(s.w)} unit="kg" onMinus={() => adjust(e.key, i, -ex.step, 0)} onPlus={() => adjust(e.key, i, ex.step, 0)} />}
                      <Stepper label={ex.unit === 'min' ? 'minutos' : 'repeticiones'} value={String(s.r)} unit={ex.unit === 'min' ? 'min' : 'rep'} onMinus={() => adjust(e.key, i, 0, ex.unit === 'min' ? -5 : -1)} onPlus={() => adjust(e.key, i, 0, ex.unit === 'min' ? 5 : 1)} />
                    </div>}
                  </div>)
              })}
              {!complete && g.filter(e => e.sets.some(s => !s.done) && state.exercises[e.exId].unit !== 'min').map(e =>
                <button key={e.key} className="btn ghost hurt" onClick={() => hurt(e)}>Me molesta{g.length > 1 && `: ${state.exercises[e.exId].name}`}</button>)}
            </div>}
          </section>)
      })}
      {all ? <Summary {...{ state, draft, save }} /> : done > 0 && <button className="btn big" onClick={() => setFinish(true)}>Terminar ya</button>}
      {finish && !all && <Sheet title="Terminar la sesión" onClose={() => setFinish(false)}><p>Te quedan {total - done} series. Guardo solo las hechas.</p><Summary {...{ state, draft, save }} /></Sheet>}
    </>
  )
}

const WORD = { sube: 'Mejora', igual: 'Se mantiene', baja: 'Algo menos', nuevo: 'Primera vez' }
function Summary({ state, draft, save }: { state: State; draft: Draft; save: () => void }) {
  const rows = summarize(state, draft)
  return (
    <section className="card summary" aria-label="Resumen">
      <h2>Resumen</h2>
      <ul className="plain">{rows.map((r, i) => (
        <li key={i} className="row between"><span>{state.exercises[r.exId].name}</span><b className={r.result}>{r.record ? 'Récord' : WORD[r.result]}</b></li>))}</ul>
      <button className="btn primary big" onClick={save}>Guardar sesión</button>
    </section>
  )
}
