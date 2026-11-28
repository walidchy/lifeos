import { useState } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Empty, Loading, QueryError } from '../../components/common'
import { Button } from '../../components/ui/button'
import { localDay, niceDay, query, shiftDay, startOfWeek, useData, type CalendarItem } from '../../lib/api'
import { useWorkspace } from '../workspace/context'
import { recordPath } from '../workspace/navigation'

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
  const days = new Map<string, CalendarItem[]>()
  for (const item of result.data ?? []) {
    const entries = days.get(item.local_date) ?? []
    entries.push(item)
    days.set(item.local_date, entries)
  }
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
      !days.size ? <Empty title={t('No classes in this week.')} /> : <div className="agenda">
        {[...days].map(([date, classes]) => <section key={date}>
          <div className="agenda-day"><h3>{formatDay(date)}</h3></div>
          <ul className="dashboard-list">{classes.map(item => <li key={item.uid} className="timetable-row">
            <div className="item-title"><Link to={recordPath('classes', item.id)}>{item.title}</Link><span className="record-meta">{[item.course_title, item.location].filter(Boolean).join(' · ')}</span></div>
            <span className="muted">{format.format(new Date(item.starts_at))}{item.ends_at && ' – ' + format.format(new Date(item.ends_at))}</span>
          </li>)}</ul>
        </section>)}
      </div>}
  </section>
}
