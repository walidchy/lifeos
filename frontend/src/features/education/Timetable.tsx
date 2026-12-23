import { useState, type CSSProperties } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Empty, Loading, QueryError } from '../../components/common'
import { minuteIn } from '../../components/Scene'
import { Button } from '../../components/ui/button'
import { localDay, niceDay, query, shiftDay, startOfWeek, useData, type CalendarItem } from '../../lib/api'
import { useWorkspace } from '../workspace/context'
import { recordPath } from '../workspace/navigation'

const tones = ['fig', 'sky', 'leaf', 'ochre', 'clay', 'rose']

export function Timetable() {
  const { user, t } = useWorkspace()
  const zone = user.preference?.timezone ?? 'UTC'
  const language = user.preference?.language ?? 'en'
  const current = startOfWeek(localDay(zone))
  const [offset, setOffset] = useState(0)
  const from = shiftDay(current, offset * 7)
  const to = shiftDay(from, 6)
  const result = useData<CalendarItem[]>(query('/calendar', { from, to, source: 'classes' }))
  const format = new Intl.DateTimeFormat(language, { hour: 'numeric', minute: '2-digit', timeZone: zone })
  const classes = result.data ?? []
  const today = localDay(zone)
  const courses = [...new Set(classes.map(item => item.course_title ?? item.title))].sort()
  const minutes = (time: string) => minuteIn(zone, new Date(time))
  const lesson = (item: CalendarItem) => { const from = minutes(item.starts_at); return { from, to: Math.max(from + 30, item.ends_at ? minutes(item.ends_at) : from + 60) } }
  const opens = Math.floor(Math.min(...classes.map(item => lesson(item).from)) / 60)
  const closes = Math.ceil(Math.max(...classes.map(item => lesson(item).to)) / 60)
  const row = (minute: number) => Math.round((minute - opens * 60) / 15) + 2
  // Monday to Friday always have a column. The weekend has one when there is a class.
  const days = Array.from({ length: 7 }, (_, index) => shiftDay(from, index)).map(date => ({ date, classes: classes.filter(item => item.local_date === date) })).filter((day, index) => index < 5 || day.classes.length)
  const formatDay = (day: string) => niceDay(day, language, { weekday: 'short', month: 'short', day: 'numeric' })

  return <section className="panel section-gap" aria-labelledby="weekly-timetable">
    <div className="panel-heading">
      <h2 id="weekly-timetable">{t('Weekly timetable')}</h2>
      <div className="heading-actions">
        <button type="button" aria-label={t('Previous week')} className="icon-action" onClick={() => setOffset(offset - 1)}><ChevronLeft size={18} /></button>
        <Button size="sm" variant="outline" onClick={() => setOffset(0)}>{t('This week')}</Button>
        <button type="button" aria-label={t('Next week')} className="icon-action" onClick={() => setOffset(offset + 1)}><ChevronRight size={18} /></button>
      </div>
    </div>
    <div className="panel-heading"><span className="muted" aria-live="polite">{formatDay(from)} – {formatDay(to)}</span></div>
    {result.isPending ? <Loading count={2} /> : result.isError ? <QueryError error={result.error} retry={() => void result.refetch()} /> :
      !classes.length ? <Empty title={t('No classes in this week.')} /> : <div className="agenda timetable" style={{ '--days': days.length, '--rows': (closes - opens) * 4 } as CSSProperties}>
        <div className="timetable-hours" aria-hidden="true">{Array.from({ length: closes - opens }, (_, index) => <span key={index} style={{ gridRow: index * 4 + 2 }}>{String(opens + index).padStart(2, '0')}:00</span>)}</div>
        {days.map(day => <section key={day.date} className={(day.classes.length ? '' : 'is-free') + (day.date === today ? ' is-today' : '')}>
          <div className="agenda-day"><h3>{formatDay(day.date)}</h3></div>
          <ul className="dashboard-list">{day.classes.map(item => <li key={item.uid} className={'timetable-row tone-' + tones[courses.indexOf(item.course_title ?? item.title) % tones.length]} style={{ '--slot': `${row(lesson(item).from)} / ${row(lesson(item).to)}` } as CSSProperties}>
            <div className="item-title"><Link to={recordPath('classes', item.id)}>{item.title}</Link><span className="record-meta">{[item.course_title !== item.title && item.course_title, item.location].filter(Boolean).join(' · ')}</span></div>
            <span className="muted">{item.ends_at ? format.formatRange(new Date(item.starts_at), new Date(item.ends_at)) : format.format(new Date(item.starts_at))}</span>
          </li>)}</ul>
        </section>)}
      </div>}
  </section>
}
