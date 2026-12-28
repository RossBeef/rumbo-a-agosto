import { useSyncExternalStore } from 'react'
import { newState } from './logic/catalog'
import { parseBackup } from './logic/backup'
import type { State } from './logic/types'

const open = () => new Promise<IDBDatabase>((ok, ko) => {
  const r = indexedDB.open('rumbo-a-agosto', 1)
  r.onupgradeneeded = () => r.result.createObjectStore('kv')
  r.onsuccess = () => ok(r.result)
  r.onerror = () => ko(r.error)
})
let db: IDBDatabase
let state: State = newState()
let saveError = false
const subs = new Set<() => void>()
const emit = () => subs.forEach(f => f())

export async function load() {
  db = await open()
  const text = await new Promise<string | undefined>((ok, ko) => {
    const r = db.transaction('kv').objectStore('kv').get('state')
    r.onsuccess = () => ok(r.result)
    r.onerror = () => ko(r.error)
  })
  if (text) state = parseBackup(text)
  navigator.storage?.persist?.().catch(() => {})
}
function save() {
  const failed = (bad: boolean) => { if (saveError !== bad) { saveError = bad; emit() } }
  try {
    const t = db.transaction('kv', 'readwrite')
    t.objectStore('kv').put(JSON.stringify(state), 'state')
    t.oncomplete = () => failed(false)
    t.onerror = t.onabort = () => failed(true)
  } catch { failed(true) }
}
export const getState = () => state
export function setState(next: State) { state = next; save(); emit() }
/** Modifica una copia del estado y la guarda al momento en el móvil. */
export function mutate(fn: (s: State) => void) {
  const next = structuredClone(state)
  fn(next)
  setState(next)
}
const subscribe = (f: () => void) => { subs.add(f); return () => { subs.delete(f) } }
export const useStore = () => useSyncExternalStore(subscribe, () => state)
export const useSaveError = () => useSyncExternalStore(subscribe, () => saveError)
