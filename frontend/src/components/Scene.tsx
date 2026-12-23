import { memo, useEffect, useId, useState, type CSSProperties } from 'react'
import { landscape as view } from './landscape'
import './scene.css'

const parts = ['top', 'sky', 'low', 'far', 'shade', 'snow', 'mid', 'hill', 'wall', 'house', 'palm', 'ground'] as const
type Colours = Record<typeof parts[number], string>
type Stop = { minute: number; colours: Colours; lights: number; stars: number }
const named = (list: string) => Object.fromEntries(list.split(' ').map((value, index) => [parts[index], '#' + value])) as Colours

const night = named('0b1430 1a2754 37447a 2c3a66 1f2950 7c8cba 1d294e 151f3d 1c2346 232b52 0b1228 0f1731')
const early = named('22336b 5c5f9c c98f94 4d5a8c 3f4a7c b9b4cf 3a4574 2a3558 6a4a58 80606a 18213f 2e2b48')
const dawn = named('6d8fc4 f0b8a0 ffd9b0 8d92bd 7074a6 ffe6d8 6a6f9f 56627c b8735c cc8c70 2c3e4c 6d5560')
const day = named('64aee2 a5d3ee e9f4f5 8fb0cf 6f94ba ffffff 6c93b3 6a967c d98a66 e6a583 2b5a48 c0785a')
const gold = named('6f9bd0 e8bfa6 ffd59a 8f94b8 7479a4 ffeedd 6f7ba2 607a6e cb7450 dd9170 2c4c48 a5624f')
const dusk = named('46579a e58a7a ffc27d 7d6f9f 655a8a ffcdb6 5f5785 474a6d a4523f ba6a50 26294a 5c3a50')
const late = named('1d2a5a 6b4f86 d77f78 4c4a7c 3c3b69 b98ba6 373a66 262b50 583750 6d4659 161b38 2c2440')

/** The colours of the view through a day. Between two entries every colour blends into the next. */
const stops: Stop[] = [
  { minute: 0, colours: night, lights: 1, stars: 1 },
  { minute: 300, colours: night, lights: 1, stars: 1 },
  { minute: 360, colours: early, lights: .55, stars: .35 },
  { minute: 425, colours: dawn, lights: .1, stars: 0 },
  { minute: 540, colours: day, lights: 0, stars: 0 },
  { minute: 930, colours: day, lights: 0, stars: 0 },
  { minute: 1035, colours: gold, lights: 0, stars: 0 },
  { minute: 1095, colours: dusk, lights: .5, stars: .1 },
  { minute: 1155, colours: late, lights: 1, stars: .65 },
  { minute: 1230, colours: night, lights: 1, stars: 1 },
  { minute: 1440, colours: night, lights: 1, stars: 1 },
]

/** The scene at one minute of the day. A dark theme keeps the hour recognisable and turns its light down. */
export function sceneAt(minute: number, dim = false) {
  const next = Math.max(1, stops.findIndex(stop => stop.minute >= minute))
  const from = stops[next - 1], to = stops[next]
  const share = (minute - from.minute) / (to.minute - from.minute)
  const style: Record<string, string | number> = {}
  for (const part of parts) {
    const lit = `color-mix(in oklab, ${to.colours[part]} ${(share * 100).toFixed(1)}%, ${from.colours[part]})`
    style['--view-' + part] = dim ? `color-mix(in oklab, ${lit} 34%, ${night[part]})` : lit
  }
  const between = (a: number, b: number) => a + (b - a) * share
  style['--view-lights'] = dim ? Math.max(.7, between(from.lights, to.lights)) : between(from.lights, to.lights)
  style['--view-stars'] = dim ? Math.max(.45, between(from.stars, to.stars)) : between(from.stars, to.stars)
  return { style: style as CSSProperties, bright: !dim && minute > 410 && minute < 1050 }
}

export function minuteIn(zone: string, date = new Date()) {
  const [hour, minute] = new Intl.DateTimeFormat('en-GB', { timeZone: zone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(date).split(':')
  return Number(hour) * 60 + Number(minute)
}
export function useMinute(zone: string) {
  const [minute, setMinute] = useState(() => minuteIn(zone))
  useEffect(() => {
    const timer = window.setInterval(() => setMinute(minuteIn(zone)), 20_000)
    return () => window.clearInterval(timer)
  }, [zone])
  return minute
}

/** The drawing never changes; only the colours on its frame do. */
const Drawing = memo(function Drawing() {
  const id = useId()
  return <svg viewBox="0 0 1600 600" preserveAspectRatio="xMidYMax slice" focusable="false">
    <defs><linearGradient id={id} x2="0" y2="1"><stop className="view-top" /><stop className="view-sky" offset=".45" /><stop className="view-low" offset=".74" /></linearGradient></defs>
    <rect y="-600" width="1600" height="600" className="view-above" /><rect width="1600" height="600" fill={`url(#${id})`} />
    <path className="view-stars" d={view.stars} />
    <path className="view-far" d={view.far} /><path className="view-snow" d={view.snow} /><path className="view-shade" d={view.shade} />
    <path className="view-mid" d={view.mid} /><path className="view-hill" d={view.hill} /><path className="view-palm" d={view.grove} />
    <path className="view-house" d={view.houses} /><path className="view-wall" d={view.city} /><path className="view-lights" d={view.lights} />
    <path className="view-ground" d={view.ground} /><path className="view-palm" d={view.palms} />
  </svg>
})

export function Scene({ minute, dim, className = '' }: { minute: number; dim?: boolean; className?: string }) {
  return <div className={'scene ' + className} style={sceneAt(minute, dim).style} aria-hidden="true"><Drawing /></div>
}
