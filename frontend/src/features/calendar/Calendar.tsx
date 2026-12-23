import { CalendarDays, ChevronLeft, ChevronRight, Download, Plus, Search, TriangleAlert, Upload } from 'lucide-react'
import { useMemo, useState, type DragEvent, type FormEvent } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { api, errorText, localDay, niceDay, query, saveFile, shiftDay, startOfWeek, toDate, useData, type CalendarItem, type Row } from '../../lib/api'
import { Confirm, Empty, Loading, PageHeading, QueryError } from '../../components/common'
import { Button } from '../../components/ui/button'
import { Modal } from '../../components/ui/dialog'
import { useWorkspace } from '../workspace/context'
import { schemas } from '../records/schema'

const sourceTone: Record<string, string> = { events: 'sky', tasks: 'clay', exams: 'rose', assignments: 'fig', 'study-sessions': 'fig', habits: 'leaf', classes: 'fig', subscriptions: 'ochre', projects: 'clay', milestones: 'ochre', 'goal-milestones': 'rose' }
const getMonth = (day: string, offset = 0) => new Date(Date.UTC(toDate(day).getUTCFullYear(), toDate(day).getUTCMonth() + offset, 1, 12)).toISOString().slice(0, 10)
const emptyItems: CalendarItem[] = []
const calendarViews = ['day', 'week', 'month'] as const
type CalendarView = (typeof calendarViews)[number]
// Leave room for the preceding and following months in the calendar grid.
function isCalendarDate(day: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || day < '0101-01-01' || day > '9998-12-31') return false
  const date = toDate(day)
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === day
}

export function Calendar() {
  const { user, t, openEditor } = useWorkspace()
  const zone = user.preference?.timezone ?? 'UTC'
  const locale = user.preference?.language ?? 'en'
  const today = localDay(zone)
  const modeKey = `lifeos.calendar-view.${user.id}`
  const [mode, setMode] = useState<CalendarView>(() => {
    try { return calendarViews.find(view => view === localStorage.getItem(modeKey)) ?? 'month' } catch { return 'month' }
  })
  const [detail, setDetail] = useState<CalendarItem>()
  const [remove, setRemove] = useState<CalendarItem>()
  const [importOpen, setImportOpen] = useState(false)
  const [dragging, setDragging] = useState<CalendarItem>()
  const [saving, setSaving] = useState(false)
  const cache = useQueryClient()
  const [params, setParams] = useSearchParams()
  const date = params.get('date') ?? ''
  const selected = isCalendarDate(date) ? date : today
  const month = getMonth(selected)
  const from = mode === 'month' ? startOfWeek(month) : mode === 'week' ? startOfWeek(selected) : selected
  const to = mode === 'month' ? shiftDay(startOfWeek(shiftDay(getMonth(month, 1), -1)), 6) : mode === 'week' ? shiftDay(from, 6) : selected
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
      const endTime = event.ends_at ? Date.parse(event.ends_at) : NaN
      const startTime = Date.parse(event.starts_at)
      // A timed appointment that ends at midnight does not occupy the following day.
      const end = event.all_day ? event.local_end : endTime > startTime ? localDay(zone, new Date(endTime - 1)) : null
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
  function chooseDate(day: string) {
    if (day === selected || !isCalendarDate(day)) return
    const next = new URLSearchParams(params)
    next.set('date', day)
    setParams(next, { preventScrollReset: true })
  }
  const step = (amount: number) => chooseDate(mode === 'month' ? getMonth(selected, amount) : shiftDay(selected, amount * (mode === 'week' ? 7 : 1)))
  function chooseMode(view: CalendarView) {
    setMode(view)
    try { localStorage.setItem(modeKey, view) } catch { /* The selected view still applies to this visit. */ }
  }
  const create = (day = selected) => openEditor({ resource: 'events', defaults: { starts_at: day + 'T09:00' } })
  const createLabel = (day: string) => t('Add event on') + ' ' + niceDay(day, locale, { dateStyle: 'long' })
  const itemDate = (item: CalendarItem) => item.all_day ? item.local_date : localDay(zone, new Date(item.starts_at))
  const movable = (item: CalendarItem) => item.can_reschedule && !saving
  const dragProps = (item: CalendarItem) => ({
    draggable: !!movable(item),
    'aria-description': item.conflict ? t('Scheduling conflict') : undefined,
    onDragStart: (event: DragEvent) => {
      event.dataTransfer.effectAllowed = 'move'; event.dataTransfer.setData('text/plain', item.uid)
      setDragging(item)
    },
    onDragEnd: () => setDragging(undefined),
  })
  const dropProps = (day: string) => ({
    'data-drop-day': dragging && day !== itemDate(dragging) ? true : undefined,
    onDragOver: (event: DragEvent) => {
      if (dragging && day !== itemDate(dragging)) { event.preventDefault(); event.dataTransfer.dropEffect = 'move' }
    },
    onDrop: (event: DragEvent) => {
      if (!dragging || day === itemDate(dragging)) return
      event.preventDefault()
      void reschedule(dragging, { date: day }).catch(error => toast.error(errorText(error)))
      setDragging(undefined)
    },
  })
  async function reschedule(item: CalendarItem, input: { date?: string; minutes?: number }) {
    setSaving(true)
    try {
      await api('/calendar/events/' + item.id + '/schedule', 'PUT', input)
      setDetail(undefined)
      await cache.invalidateQueries({ predicate: entry => /^\/(?:calendar|events|dashboard|planning)(?:$|[/?])/.test(String(entry.queryKey[0])) })
      toast.success(t('Event schedule updated.'))
    } finally { setSaving(false) }
  }
  const warning = (item: CalendarItem) => item.conflict && <TriangleAlert className="calendar-conflict" size={13} aria-hidden="true" />
  const countFormat = new Intl.NumberFormat(locale)
  const matchingDays = q.trim() ? days.filter(day => onDay(day).length > 0) : [selected]

  function agendaDay(day: string) {
    const entries = onDay(day)
    return <section key={day} {...dropProps(day)}>
      <div className="agenda-day">
        <h3>{niceDay(day, locale, { weekday: 'long', month: 'short', day: 'numeric' })}</h3>
        <button type="button" className="icon-action" aria-label={createLabel(day)} onClick={() => create(day)}><Plus size={17} /></button>
      </div>
      {entries.length ? <ul className="dashboard-list">
        {entries.map(item => <li key={item.uid}>
          <span className={'tile-icon tone-' + (sourceTone[item.source] ?? 'clay')}><CalendarDays size={16} /></span>
          <button type="button" className="item-title" onClick={() => setDetail(item)} {...dragProps(item)}>{warning(item)}{item.title}</button>
          <span className="muted small">{time(item)}</span>
        </li>)}
      </ul> : <p className="muted agenda-empty">{t('Nothing scheduled.')}</p>}
    </section>
  }

  return <>
    <PageHeading title={t('Calendar')} description={t('Your events, deadlines, and routines in one place.')} actions={<>
      <Button variant="outline" onClick={() => setImportOpen(true)}><Upload size={17} /> {t('Import ICS')}</Button>
      <Button variant="outline" onClick={() => void saveFile(query('/calendar/ics', exportRange), 'lifeos.ics').catch(error => toast.error(errorText(error)))}><Download size={17} /> {t('Export ICS')}</Button>
      <Button onClick={() => create()}><Plus size={17} /> {t('New event')}</Button>
    </>} />
    <section className="panel calendar-panel"><div className="record-toolbar"><div className="calendar-controls"><button type="button" aria-label={t('Previous period')} className="icon-action" onClick={() => step(-1)}><ChevronLeft size={19} /></button><h2>{niceDay(mode === 'month' ? month : selected, locale, { month: 'long', year: 'numeric', ...(mode === 'day' ? { day: 'numeric' } : {}) })}</h2><button type="button" aria-label={t('Next period')} className="icon-action" onClick={() => step(1)}><ChevronRight size={19} /></button><Button variant="outline" size="sm" onClick={() => chooseDate(today)}>{t('Today')}</Button></div>
      <div className="heading-actions"><label className="inline-search"><Search size={16} /><input
        type="search" aria-label={t('Search calendar')} placeholder={t('Search')} value={q} maxLength={120} onChange={event => {
          const next = new URLSearchParams(params)
          if (event.target.value) next.set('q', event.target.value); else next.delete('q')
          setParams(next, { replace: true })
        }} /></label><select aria-label={t('Calendar source')} value={source ?? ''} onChange={event => {
        const next = new URLSearchParams(params)
        if (event.target.value) next.set('source', event.target.value); else next.delete('source')
        setParams(next, { replace: true })
      }}><option value="">{t('All sources')}</option>{Object.keys(sourceTone).map(resource => <option key={resource} value={resource}>{t(schemas[resource]?.plural ?? resource)}</option>)}</select>
        <input type="date" className="calendar-jump" aria-label={t('Jump to date')} value={selected} min="0101-01-01" max="9998-12-31" onChange={event => chooseDate(event.target.value)} />
        <div className="segmented">{calendarViews.map(view => <button type="button" key={view} aria-pressed={mode === view} onClick={() => chooseMode(view)}>{t(view)}</button>)}</div></div></div>
      {list.isPending ? <Loading count={5} /> : list.isError ? <QueryError error={list.error} retry={() => void list.refetch()} /> : mode === 'month' ? <>
        <div className="month-grid">
          {days.slice(0, 7).map(day => <div className="weekday" key={day}>{niceDay(day, locale, { weekday: 'short' })}</div>)}
          {days.map(day => {
            const entries = onDay(day)
            // Daily routines become dots, so that they never hide an appointment.
            const routines = source === 'habits' ? [] : entries.filter(item => item.source === 'habits')
            const plans = entries.filter(item => !routines.includes(item))
            const room = routines.length ? 2 : 3
            const dateLabel = niceDay(day, locale, { dateStyle: 'long' })
            const dayNumber = countFormat.format(Number(day.slice(8)))
            return <div className={'calendar-cell' + (day === today ? ' is-today' : '') + (day.slice(0, 7) !== month.slice(0, 7) ? ' outside' : '')} key={day} {...dropProps(day)}>
              <button
                type="button"
                className="calendar-date-select"
                aria-label={dateLabel}
                aria-description={entries.length ? t('Calendar items') + ' ' + countFormat.format(entries.length) : undefined}
                aria-current={day === today ? 'date' : undefined}
                aria-pressed={day === selected}
                onClick={() => chooseDate(day)}
              >
                <span>{dayNumber}</span>
                {entries.length > 0 && <small aria-hidden="true">{countFormat.format(entries.length)}</small>}
              </button>
              <div className="day-cell-top">
                <button className="day-number" type="button" aria-label={dateLabel} onClick={() => { chooseDate(day); setMode('day') }}>{dayNumber}</button>
                <button className="icon-action cell-add" type="button" aria-label={createLabel(day)} onClick={() => create(day)}><Plus size={14} /></button>
              </div>
              {plans.slice(0, room).map(item => <button type="button" className={'calendar-item tone-' + (sourceTone[item.source] ?? 'clay')} style={item.color ? { borderInlineStart: '3px solid ' + item.color } : undefined} key={item.uid} onClick={() => setDetail(item)} {...dragProps(item)}>{warning(item)}{item.title}</button>)}
              {plans.length > room && <button type="button" className="more-events" onClick={() => { chooseDate(day); setMode('day') }}>+{plans.length - room} {t('more')}</button>}
              {!!routines.length && <button type="button" className="routine-dots" aria-label={dateLabel + ' · ' + t('Habits') + ' ' + countFormat.format(routines.filter(item => item.completed).length) + ' / ' + countFormat.format(routines.length)} title={routines.map(item => item.title).join(' · ')} onClick={() => { chooseDate(day); setMode('day') }}>{routines.slice(0, 8).map(item => <i key={item.uid} className={item.completed ? 'done' : undefined} />)}</button>}
            </div>
          })}
        </div>
        <div className="agenda month-agenda">{matchingDays.map(agendaDay)}</div>
      </> : <div className="agenda">{days.map(agendaDay)}</div>}
    </section>
    {importOpen && <CalendarImport close={() => setImportOpen(false)} />}
    {list.isSuccess && q && !items.length && <Empty title={t('No matching records')} />}
    {detail && <Modal open title={detail.title} description={time(detail) + ' · ' + (detail.projected ? t('Projected recurring task') : t(schemas[detail.source]?.plural ?? detail.source))} onClose={() => setDetail(undefined)}>
      {detail.conflict && <p className="calendar-conflict-note"><TriangleAlert size={16} aria-hidden="true" /> {t('Overlaps another timed entry in this calendar view.')}</p>}
      {detail.can_reschedule && <ScheduleForm item={detail} date={itemDate(detail)} busy={saving} save={input => reschedule(detail, input)} />}
      <div className="form-footer">{detail.source === 'events' && <Button variant="danger" onClick={() => { setRemove(detail); setDetail(undefined) }}>{t('Delete event')}</Button>}<Button variant="outline" onClick={() => setDetail(undefined)}>{t('Close')}</Button>{schemas[detail.source] && <Button onClick={async () => {
        try { const response = await api<{ data: Row }>('/' + detail.source + '/' + detail.id); setDetail(undefined); openEditor({ resource: detail.source, row: response.data }) } catch (error) { toast.error(errorText(error)) }
      }}>{detail.projected ? t('Edit task series') : t('Edit ' + schemas[detail.source].singular)}</Button>}</div>
    </Modal>}
    {remove && <Confirm title={t('Delete event?')} description={t('This removes the event and any occurrences on your calendar.')} close={() => setRemove(undefined)} action={async () => { await api('/events/' + remove.id, 'DELETE'); void cache.invalidateQueries(); toast.success('Event deleted.') }} />}
  </>
}

function ScheduleForm({ item, date, busy, save }: { item: CalendarItem; date: string; busy: boolean; save: (input: { date: string; minutes?: number }) => Promise<void> }) {
  const { t } = useWorkspace()
  const [failure, setFailure] = useState('')
  const duration = item.ends_at ? (Date.parse(item.ends_at) - Date.parse(item.starts_at)) / 60000 : 0
  return <form className="calendar-schedule-form" onSubmit={event => {
    event.preventDefault()
    const fields = new FormData(event.currentTarget)
    const minutes = fields.get('minutes')
    setFailure('')
    void save({ date: String(fields.get('date')), ...(minutes ? { minutes: Number(minutes) } : {}) }).catch(error => setFailure(errorText(error)))
  }}>
    <label className="field">{t('Move to date')}<input name="date" type="date" defaultValue={date} required /></label>
    {!item.all_day && <label className="field">{t('Duration in minutes')}<input name="minutes" type="number" min={1} max={10080} defaultValue={Number.isInteger(duration) && duration > 0 && duration <= 10080 ? duration : ''} /></label>}
    <Button type="submit" variant="outline" size="sm" busy={busy}>{t('Save schedule')}</Button>
    {failure && <p className="form-error" role="alert">{failure}</p>}
  </form>
}

function CalendarImport({ close }: { close: () => void }) {
  const { t } = useWorkspace()
  const cache = useQueryClient()
  const [file, setFile] = useState<File>()
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState('')
  const [result, setResult] = useState<{ imported: number; duplicates: number; cancelled: number }>()

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!file) return
    setBusy(true); setFailure(''); setResult(undefined)
    try {
      const body = new FormData()
      body.append('file', file)
      const response = await api<{ data: NonNullable<typeof result> }>('/calendar/ics', 'POST', body)
      setResult(response.data)
      await cache.invalidateQueries({ predicate: entry => typeof entry.queryKey[0] === 'string' && /^\/(?:calendar|events|dashboard|planning)(?:$|[/?])/.test(entry.queryKey[0]) })
    } catch (error) {
      setFailure(errorText(error))
    } finally {
      setBusy(false)
    }
  }

  return <Modal open title={t('Import calendar events')} description={t('Choose an .ics file up to 1 MB. Existing event IDs are skipped.')} onClose={() => { if (!busy) close() }}>
    <form className="stack-form" onSubmit={submit}>
      <label className="field">{t('Calendar file')}<input type="file" accept=".ics,text/calendar" required disabled={busy} onChange={event => {
        setFile(event.target.files?.[0]); setResult(undefined); setFailure('')
      }} /></label>
      {failure && <p role="alert" className="form-error">{failure}</p>}
      {result && <p role="status" className="muted">{t('Imported')} {result.imported} · {t('Duplicates skipped')} {result.duplicates} · {t('Cancelled skipped')} {result.cancelled}</p>}
      <div className="form-footer"><Button variant="outline" type="button" onClick={close} disabled={busy}>{t('Close')}</Button><Button disabled={busy || !file}>{t(busy ? 'Importing…' : 'Import events')}</Button></div>
    </form>
  </Modal>
}
