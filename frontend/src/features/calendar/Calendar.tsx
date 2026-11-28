import { CalendarDays, ChevronLeft, ChevronRight, Download, Plus } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { api, errorText, localDay, niceDay, query, saveFile, shiftDay, toDate, useData, type CalendarItem, type Row } from '../../lib/api'
import { Confirm, Empty, Loading, PageHeading, QueryError } from '../../components/common'
import { Button } from '../../components/ui/button'
import { Modal } from '../../components/ui/dialog'
import { useWorkspace } from '../workspace/context'
import { schemas } from '../records/schema'

const sourceTone: Record<string, string> = { events: 'blue', tasks: 'green', exams: 'violet', assignments: 'violet', 'study-sessions': 'violet', habits: 'teal', classes: 'blue', subscriptions: 'amber', milestones: 'green', 'goal-milestones': 'teal' }
const monday = (day: string) => shiftDay(day, -((toDate(day).getUTCDay() + 6) % 7))
const getMonth = (day: string, offset = 0) => new Date(Date.UTC(toDate(day).getUTCFullYear(), toDate(day).getUTCMonth() + offset, 1, 12)).toISOString().slice(0, 10)
const emptyItems: CalendarItem[] = []

export function Calendar() {
  const { user, t, openEditor } = useWorkspace()
  const zone = user.preference?.timezone ?? 'UTC'
  const locale = user.preference?.language ?? 'en'
  const today = localDay(zone)
  const [selected, setSelected] = useState(today)
  const [mode, setMode] = useState('month')
  const [detail, setDetail] = useState<CalendarItem>()
  const [remove, setRemove] = useState<CalendarItem>()
  const cache = useQueryClient()
  const [params, setParams] = useSearchParams()
  const month = getMonth(selected)
  const from = mode === 'month' ? monday(month) : mode === 'week' ? monday(selected) : selected
  const to = mode === 'month' ? shiftDay(monday(shiftDay(getMonth(month, 1), -1)), 6) : mode === 'week' ? shiftDay(from, 6) : selected
  const q = params.get('q') ?? ''
  const source = params.get('source') ?? undefined
  const range = { from, to, q, source }
  const exportRange = mode === 'month' ? { ...range, from: month, to: shiftDay(getMonth(month, 1), -1) } : range
  const list = useData<CalendarItem[]>(query('/calendar', range))
  const total = Math.round((toDate(to).getTime() - toDate(from).getTime()) / 86400000) + 1
  const days = Array.from({ length: total }, (_, index) => shiftDay(from, index))
  const items = list.data ?? emptyItems
  const entriesByDay = useMemo(() => {
    const grouped = new Map<string, CalendarItem[]>()
    for (const event of items) {
      const start = event.all_day ? event.local_date : localDay(zone, new Date(event.starts_at))
      const end = event.ends_at ? event.all_day ? event.local_end : localDay(zone, new Date(event.ends_at)) : null
      for (let day = start > from ? start : from; day <= to && day <= (end ?? start); day = shiftDay(day, 1)) {
        const list = grouped.get(day) ?? []
        list.push(event)
        grouped.set(day, list)
      }
    }
    return grouped
  }, [items, from, to, zone])
  const onDay = (day: string) => entriesByDay.get(day) ?? emptyItems
  const time = (item: CalendarItem) => item.all_day ? t('All day') : new Intl.DateTimeFormat(locale, { timeZone: zone, hour: 'numeric', minute: '2-digit' }).format(new Date(item.starts_at))
  const step = (amount: number) => setSelected(value => mode === 'month' ? getMonth(value, amount) : shiftDay(value, amount * (mode === 'week' ? 7 : 1)))
  const create = (day = selected) => openEditor({ resource: 'events', defaults: { starts_at: day + 'T09:00' } })
  return <>
    <PageHeading title={t('Calendar')} description={t('Your events, deadlines, and routines in one place.')} actions={<><Button variant="outline" onClick={() => void saveFile(query('/calendar/ics', exportRange), 'lifeos.ics').catch(error => toast.error(errorText(error)))}><Download size={17} /> {t('Export ICS')}</Button><Button onClick={() => create()}><Plus size={17} /> {t('New event')}</Button></>} />
    <section className="panel calendar-panel"><div className="record-toolbar"><div className="calendar-controls"><button type="button" aria-label={t('Previous period')} className="icon-action" onClick={() => step(-1)}><ChevronLeft size={19} /></button><h2>{niceDay(mode === 'month' ? month : selected, locale, { month: 'long', year: 'numeric', ...(mode === 'day' ? { day: 'numeric' } : {}) })}</h2><button type="button" aria-label={t('Next period')} className="icon-action" onClick={() => step(1)}><ChevronRight size={19} /></button><Button variant="outline" size="sm" onClick={() => setSelected(today)}>{t('Today')}</Button></div>
      <div className="heading-actions"><select aria-label={t('Calendar source')} value={source ?? ''} onChange={event => {
        const next = new URLSearchParams(params)
        if (event.target.value) next.set('source', event.target.value); else next.delete('source')
        setParams(next, { replace: true })
      }}><option value="">{t('All sources')}</option>{Object.keys(sourceTone).map(resource => <option key={resource} value={resource}>{t(schemas[resource]?.plural ?? resource)}</option>)}</select>
        <div className="segmented">{['day', 'week', 'month'].map(view => <button type="button" key={view} aria-pressed={mode === view} onClick={() => setMode(view)}>{t(view)}</button>)}</div></div></div>
      {list.isPending ? <Loading count={5} /> : list.isError ? <QueryError error={list.error} retry={() => void list.refetch()} /> : mode === 'month' ? <div className="month-grid">
        {days.slice(0, 7).map(day => <div className="weekday" key={day}>{niceDay(day, locale, { weekday: 'short' })}</div>)}
        {days.map(day => <div className={'calendar-cell' + (day === today ? ' is-today' : '') + (day.slice(0, 7) !== month.slice(0, 7) ? ' outside' : '')} key={day}>
          <div className="day-cell-top"><button className="day-number" type="button" aria-label={niceDay(day, locale, { dateStyle: 'long' })} onClick={() => { setSelected(day); setMode('day') }}>{Number(day.slice(8))}</button><button className="icon-action cell-add" type="button" aria-label={'Add event on ' + day} onClick={() => create(day)}><Plus size={14} /></button></div>
          {onDay(day).slice(0, 3).map(item => <button type="button" className={'calendar-item ' + (sourceTone[item.source] ?? 'green')} style={item.color ? { borderInlineStart: '3px solid ' + item.color } : undefined} key={item.uid} onClick={() => setDetail(item)}>{item.title}</button>)}
          {onDay(day).length > 3 && <button type="button" className="more-events" onClick={() => { setSelected(day); setMode('day') }}>+{onDay(day).length - 3} {t('more')}</button>}
        </div>)}
      </div> : <div className="agenda">{days.map(day => <section key={day}><div className="agenda-day"><h3>{niceDay(day, locale, { weekday: 'long', month: 'short', day: 'numeric' })}</h3><button type="button" className="icon-action" aria-label={'Add event on ' + day} onClick={() => create(day)}><Plus size={17} /></button></div>{onDay(day).length ? <ul className="dashboard-list">{onDay(day).map(item => <li key={item.uid}><span className={'tile-icon ' + (sourceTone[item.source] ?? 'green')}><CalendarDays size={16} /></span><button type="button" className="item-title" onClick={() => setDetail(item)}>{item.title}</button><span className="muted small">{time(item)}</span></li>)}</ul> : <p className="muted agenda-empty">{t('Nothing scheduled.')}</p>}</section>)}</div>}
    </section>
    {q && !items.length && <Empty title={t('No matching records')} />}
    {detail && <Modal open title={detail.title} description={time(detail) + ' · ' + (detail.projected ? t('Projected recurring task') : t(schemas[detail.source]?.plural ?? detail.source))} onClose={() => setDetail(undefined)}>
      <div className="form-footer">{detail.source === 'events' && <Button variant="danger" onClick={() => { setRemove(detail); setDetail(undefined) }}>{t('Delete event')}</Button>}<Button variant="outline" onClick={() => setDetail(undefined)}>{t('Close')}</Button>{schemas[detail.source] && <Button onClick={async () => {
        try { const response = await api<{ data: Row }>('/' + detail.source + '/' + detail.id); setDetail(undefined); openEditor({ resource: detail.source, row: response.data }) } catch (error) { toast.error(errorText(error)) }
      }}>{detail.projected ? t('Edit task series') : t('Edit ' + schemas[detail.source].singular)}</Button>}</div>
    </Modal>}
    {remove && <Confirm title={t('Delete event?')} description={t('This removes the event and any occurrences on your calendar.')} close={() => setRemove(undefined)} action={async () => { await api('/events/' + remove.id, 'DELETE'); void cache.invalidateQueries(); toast.success('Event deleted.') }} />}
  </>
}
