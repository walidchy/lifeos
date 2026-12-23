import { CheckCheck, GraduationCap, ListChecks, Mountain, MoveHorizontal, NotebookPen, Presentation, Timer, Utensils, type LucideIcon } from 'lucide-react'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { clock, DayArc } from '../../components/DayArc'
import { Progress } from '../../components/common'
import { Scene, sceneAt } from '../../components/Scene'
import { useAppearance } from '../../lib/appearance'

type Moment = { minute: number; icon: LucideIcon; tone: string; title: string; detail: string } & (
  | { list: string[]; done?: number }
  | { facts: [string, string][]; share?: number }
  | { week: boolean[]; note: string }
  | { quote: string; note: string }
)

/** An ordinary day with invented records. Each hour shows the part of LifeOS that belongs to it. */
const moments: Moment[] = [
  { minute: 420, icon: ListChecks, tone: 'ochre', title: 'Plan the day', detail: 'Daily planner', list: ['Finish the case study', 'Prepare the project review', 'Book the guest house'] },
  { minute: 510, icon: GraduationCap, tone: 'fig', title: 'Mobile development', detail: 'Education', facts: [['Room', 'B12'], ['Course average', '15.5 / 20']], share: 77.5 },
  { minute: 630, icon: Timer, tone: 'clay', title: 'Focus session', detail: 'Focus timer', facts: [['Finish the case study', '25 min'], ['Focus today', '50 / 90 min']], share: 55.5 },
  { minute: 780, icon: Utensils, tone: 'ochre', title: 'Lunch at the medina', detail: 'Finance', facts: [['Eating out', 'MAD 64'], ['Left in this budget', 'MAD 241']], share: 60 },
  { minute: 960, icon: Presentation, tone: 'sky', title: 'Project review', detail: 'Projects', list: ['Draw the invoice layout', 'Clean the repository', 'Index the orders table'], done: 2 },
  { minute: 1110, icon: Mountain, tone: 'leaf', title: 'Climbing', detail: 'Habits', week: [true, true, false, true, true, false, true], note: '5 of the last 7 days' },
  { minute: 1260, icon: NotebookPen, tone: 'rose', title: 'A line before sleep', detail: 'Journal', quote: 'The case study finally reads well.', note: 'Good' },
]
const morning = 640
const evening = 1265

function useSun(dark: boolean) {
  const [minute, setMinute] = useState(dark ? 1010 : 345)
  const reached = useRef(minute)
  const frame = useRef(0)
  const place = (value: number) => { reached.current = value; setMinute(value) }
  useEffect(() => {
    const from = reached.current
    const to = dark ? evening : morning
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    let began = 0
    const step = (time: number) => {
      began ||= time
      const share = still ? 1 : Math.min(1, (time - began) / 2600)
      const value = from + (to - from) * (1 - (1 - share) ** 3)
      reached.current = value
      setMinute(value)
      if (share < 1) frame.current = requestAnimationFrame(step)
    }
    frame.current = requestAnimationFrame(step)
    return () => cancelAnimationFrame(frame.current)
  }, [dark])
  return [minute, (value: number) => { cancelAnimationFrame(frame.current); place(value) }] as const
}

export function LandingDay({ children }: { children: ReactNode }) {
  const { dark, t } = useAppearance()
  const [minute, move] = useSun(dark)
  const moment = [...moments].reverse().find(item => item.minute <= minute + 4) ?? moments[0]
  return <section className="landing-hero" aria-labelledby="landing-title" data-light={sceneAt(minute, dark).bright || undefined}>
    <Scene minute={minute} dim={dark} />
    <div className="landing-hero-grid landing-wrap">
      <div className="landing-copy">{children}</div>
      <div className={'landing-moment tone-' + moment.tone} key={moment.title}>
        <header><span className="moment-icon" aria-hidden="true"><moment.icon size={20} /></span><div><span>{clock(moment.minute)} · {t(moment.detail)}</span><strong>{t(moment.title)}</strong></div></header>
        {'list' in moment && <ol className={moment.done === undefined ? 'is-numbered' : ''}>{moment.list.map((item, index) => <li key={item} className={index < (moment.done ?? 0) ? 'done' : ''}><i aria-hidden="true">{moment.done === undefined ? index + 1 : index < moment.done && <CheckCheck size={12} />}</i>{t(item)}</li>)}</ol>}
        {'facts' in moment && <><dl>{moment.facts.map(([name, value]) => <div key={name}><dt>{t(name)}</dt><dd>{value}</dd></div>)}</dl>{moment.share && <Progress value={moment.share} label={t(moment.facts[1][0])} />}</>}
        {'week' in moment && <><div className="moment-week" aria-hidden="true">{moment.week.map((hit, index) => <i key={index} className={hit ? 'hit' : ''} />)}</div><p>{t(moment.note)}</p></>}
        {'quote' in moment && <><blockquote>{t(moment.quote)}</blockquote><p><i className="moment-mood" aria-hidden="true" /> {t(moment.note)}</p></>}
      </div>
      <div className="landing-arc">
        <DayArc minute={minute} label={t('A sample day in LifeOS')} items={moments.map(item => ({ id: item.title, minute: item.minute, title: t(item.title), icon: item.icon, tone: item.tone }))}
          move={{ label: t('Move the sun through a sample day'), value: `${clock(minute)}, ${t(moment.title)}`, onChange: move }} />
      </div>
    </div>
    <p className="landing-hint" aria-hidden="true"><MoveHorizontal size={16} /> {t('Drag the sun through a sample day')}</p>
  </section>
}
