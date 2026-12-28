/** Fechas como texto "AAAA-MM-DD": sin horas ni zonas horarias que den sustos. */
export type ISO = string

const pad = (n: number) => String(n).padStart(2, '0')
export const today = (d = new Date()): ISO => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
const num = (iso: ISO) => {
  const [y, m, d] = iso.split('-').map(Number)
  return Date.UTC(y, m - 1, d) / 86400000
}
export const addDays = (iso: ISO, n: number): ISO => new Date((num(iso) + n) * 86400000).toISOString().slice(0, 10)
/** Días de a hasta b (positivo si b es posterior). */
export const diffDays = (a: ISO, b: ISO) => num(b) - num(a)
/** 0 = lunes … 6 = domingo */
export const weekday = (iso: ISO) => (((num(iso) + 3) % 7) + 7) % 7
export const monday = (iso: ISO): ISO => addDays(iso, -weekday(iso))
export const weekDays = (start: ISO): ISO[] => Array.from({ length: 7 }, (_, i) => addDays(start, i))
export const isISO = (s: unknown): s is ISO =>
  typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && addDays(s, 0) === s

export const DAY_NAMES = ['lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo']
export const DAY_SHORT = ['L', 'M', 'X', 'J', 'V', 'S', 'D']
const MONTHS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic']
export const dayName = (iso: ISO) => DAY_NAMES[weekday(iso)]
export const shortDate = (iso: ISO) => `${Number(iso.slice(8))} ${MONTHS[Number(iso.slice(5, 7)) - 1]}`
