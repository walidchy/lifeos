import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { Link } from 'react-router-dom'
import type { LucideIcon } from 'lucide-react'

export type ArcItem = { id: string; minute: number; title: string; icon: LucideIcon; tone?: string; to?: string; done?: boolean }
export const first = 300
export const last = 1320
const share = (minute: number) => Math.max(0, Math.min(1, (minute - first) / (last - first)))
/** Where a minute lies on the path of the sun, in percent of the scene. */
const position = (minute: number) => { const x = share(minute); return { x: 3 + x * 94, y: 90 - 46 * Math.sin(Math.PI * x) } }
const path = Array.from({ length: 61 }, (_, i) => { const { x, y } = position(first + i * (last - first) / 60); return `${i ? 'L' : 'M'}${x.toFixed(2)} ${y.toFixed(2)}` }).join('')
export const clock = (minute: number) => String(Math.floor(minute / 60) % 24).padStart(2, '0') + ':' + String(Math.floor(minute % 60)).padStart(2, '0')

const labelHeight = 33
const clockReach = 28

/** The day as the path of the sun: what is planned lies where the sun stands at that hour. */
export function DayArc({ minute, items, label, move }: { minute: number; items: ArcItem[]; label: string; move?: { label: string; value: string; onChange: (minute: number) => void } }) {
  const frame = useRef<HTMLDivElement>(null)
  const [{ width, height }, setSize] = useState({ width: 0, height: 0 })
  useEffect(() => {
    if (!frame.current) return
    const observer = new ResizeObserver(entries => setSize(entries[0].contentRect))
    observer.observe(frame.current)
    return () => observer.disconnect()
  }, [])
  const now = position(minute)
  const night = minute < 375 || minute > 1110
  // Early and late the sun stands at the edge, so its time moves back inside the scene.
  const middle = width * now.x / 100
  const lean = width ? Math.max(clockReach - middle, Math.min(0, width - clockReach - middle)) : 0
  const sorted = [...items].sort((a, b) => a.minute - b.minute).map(item => ({ ...item, ...position(item.minute) }))
  // A label takes the first free place under its pin. Pins and the sun are never covered.
  const taken = [...sorted.map(item => ({ x: width * item.x / 100 - 15, y: height * item.y / 100 - 15, w: 30, h: 30 })), { x: width * now.x / 100 - 28, y: height * now.y / 100 - 62, w: 56, h: 90 }]
  const placed = sorted.map(item => {
    const w = Math.min(232, 72 + item.title.length * 7)
    const h = labelHeight
    const x = Math.max(0, Math.min(width - w, width * item.x / 100 - 15))
    let y = height * item.y / 100 + 21
    while (y < height && taken.some(box => x < box.x + box.w + 5 && box.x < x + w + 5 && y < box.y + box.h + 5 && box.y < y + h + 5)) y += 6
    const shown = width > 620 && y + h < height - 16
    if (shown) taken.push({ x, y, w, h })
    return { ...item, shown, dx: x - width * item.x / 100, dy: y - height * item.y / 100 }
  })
  return <div className="day-arc" ref={frame}>
    <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><path className="arc-rest" d={path} /></svg>
    <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true" style={{ clipPath: `inset(0 ${100 - now.x}% 0 0)` }}><path className="arc-done" d={path} /></svg>
    {[6, 9, 12, 15, 18, 21].map(hour => { const { x, y } = position(hour * 60); return Math.abs(hour * 60 - minute) > 45 && <span className="arc-hour" key={hour} style={{ left: x + '%', top: y + '%' }} aria-hidden="true">{String(hour).padStart(2, '0')}</span> })}
    <ol aria-label={label}>{placed.map(item => {
      const content = <><time>{clock(item.minute)}</time><span>{item.title}</span></>
      return <li key={item.id} className={(item.minute < minute ? 'past' : '') + (item.shown ? '' : ' quiet')} style={{ left: item.x + '%', top: item.y + '%', '--dx': item.dx + 'px', '--dy': item.dy + 'px' } as CSSProperties}>
        <i className={'tone-' + (item.tone ?? 'sky')} aria-hidden="true"><item.icon size={13} strokeWidth={2.2} /></i>
        {item.to ? <Link to={item.to}>{content}</Link> : <b>{content}</b>}
      </li>
    })}</ol>
    {move && <input className="arc-move" type="range" min={first} max={last} step={5} value={Math.round(minute)} aria-label={move.label} aria-valuetext={move.value} onChange={event => move.onChange(event.target.valueAsNumber)} />}
    <span className={'arc-now' + (night ? ' is-moon' : '')} style={{ left: now.x + '%', top: now.y + '%' }}><span className="arc-disc" aria-hidden="true" /><time style={{ marginLeft: lean }}>{clock(minute)}</time></span>
  </div>
}
