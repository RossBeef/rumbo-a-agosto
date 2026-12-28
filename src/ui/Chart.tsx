import { useState } from 'react'
import { diffDays, shortDate } from '../logic/dates'
import type { Point } from '../logic/stats'
import { num } from './common'

interface Props { points: Point[]; unit: string; label: string; goal?: [number, number]; bars?: boolean; h?: number }
const W = 320

export function Chart({ points, unit, label, goal, bars, h = 150 }: Props) {
  const [sel, setSel] = useState<number | null>(null)
  if (!points.length) return <p className="muted">Aún no hay datos.</p>
  const L = 34, R = 12, T = 10, B = 22
  const ys = [...points.map(p => p.y), ...(goal ?? [])]
  let lo = bars ? 0 : Math.floor(Math.min(...ys) - 1)
  let hi = bars ? Math.max(4, ...ys) : Math.ceil(Math.max(...ys) + 1)
  const span = Math.max(1, diffDays(points[0].date, points.at(-1)!.date))
  const slot = (W - L - R) / points.length
  const x = (i: number) => (bars ? L + slot * (i + 0.5) : points.length === 1 ? (L + W - R) / 2 : L + 5 + (diffDays(points[0].date, points[i].date) / span) * (W - L - R - 10))
  const y = (v: number) => T + (1 - (v - lo) / (hi - lo)) * (h - T - B)
  const ticks = bars ? [0, Math.round(hi / 2), hi] : [lo, Math.round((lo + hi) / 2), hi]
  const cur = sel !== null && points[sel] ? sel : points.length - 1
  const move = (ev: React.PointerEvent<SVGSVGElement>) => {
    const r = ev.currentTarget.getBoundingClientRect()
    const px = ((ev.clientX - r.left) / r.width) * W
    setSel(points.reduce((b, _, i) => (Math.abs(x(i) - px) < Math.abs(x(b) - px) ? i : b), 0))
  }
  return (
    <figure className="chart">
      <figcaption><b>{num(points[cur].y, 1)} {unit}</b><span className="muted">{bars ? 'semana del ' : ''}{shortDate(points[cur].date)}</span></figcaption>
      <svg viewBox={`0 0 ${W} ${h}`} role="img" aria-label={`${label}: ${num(points.at(-1)!.y, 1)} ${unit} el ${shortDate(points.at(-1)!.date)}`}
        onPointerDown={move} onPointerMove={move} onPointerLeave={() => setSel(null)}>
        {goal && <><rect className="goal" x={L} width={W - L - R} y={y(goal[1]) - (goal[0] === goal[1] ? 1 : 0)} height={Math.max(2, y(goal[0]) - y(goal[1]))} />
          <text x={W - R} y={y(goal[1]) - 5} textAnchor="end">objetivo</text></>}
        {[...new Set(ticks)].map(t => <g key={t}><line className="grid" x1={L} x2={W - R} y1={y(t)} y2={y(t)} /><text x={L - 6} y={y(t) + 4} textAnchor="end">{t}</text></g>)}
        {bars ? points.map((p, i) => { const bw = Math.min(18, slot - 3); const top = y(p.y); return p.y > 0 &&
            <path key={p.date} className={`bar${i === cur ? ' sel' : ''}`} d={`M${x(i) - bw / 2} ${y(0)}V${top + 4}q0-4 4-4h${bw - 8}q4 0 4 4V${y(0)}z`} /> })
          : <><line className="cross" x1={x(cur)} x2={x(cur)} y1={T} y2={h - B} />
              <polyline className="line" points={points.map((p, i) => `${x(i)},${y(p.y)}`).join(' ')} />
              {points.map((p, i) => <circle key={p.date} className="dot" cx={x(i)} cy={y(p.y)} r={i === cur ? 5 : 4} />)}</>}
        <text x={L} y={h - 5}>{shortDate(points[0].date)}</text>
        {points.length > 1 && <text x={W - R} y={h - 5} textAnchor="end">{shortDate(points.at(-1)!.date)}</text>}
      </svg>
      <details><summary>Ver datos</summary><table><tbody>{points.map(p => <tr key={p.date}><td>{shortDate(p.date)}</td><td>{num(p.y, 1)} {unit}</td></tr>)}</tbody></table></details>
    </figure>
  )
}
