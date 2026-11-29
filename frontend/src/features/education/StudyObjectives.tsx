import { useRef, useState, type FormEvent } from 'react'
import { ChevronLeft, ChevronRight, Edit3, Target, Trash2 } from 'lucide-react'
import { useQueryClient } from '@tanstack/react-query'
import { Confirm, Empty, Loading, Progress, QueryError } from '../../components/common'
import { Button } from '../../components/ui/button'
import { api, errorText, niceDay, query, toDate, useData } from '../../lib/api'
import { RelationPicker } from '../records/RelationPicker'
import { useWorkspace } from '../workspace/context'

type Objective = { course_id: number; title: string; target_minutes: number; logged_minutes: number; timed_minutes: number }
type Week = { from: string; to: string; current: boolean; objectives: Objective[] }
const endpoint = '/planning/study-objectives'

export function StudyObjectives() {
  const { user, t } = useWorkspace()
  const [date, setDate] = useState('')
  const [course, setCourse] = useState('')
  const [minutes, setMinutes] = useState('120')
  const [removing, setRemoving] = useState<Objective>()
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState({ text: '', error: false })
  const input = useRef<HTMLInputElement>(null)
  const path = query(endpoint, { date })
  const week = useData<Week>(path)
  const cache = useQueryClient()
  const locale = user.preference?.language

  function shift(days: number) {
    if (!week.data) return
    const day = toDate(week.data.from)
    day.setUTCDate(day.getUTCDate() + days)
    setDate(day.toISOString().slice(0, 10))
    setMessage({ text: '', error: false })
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!course || !week.data || busy) return
    setBusy(true)
    setMessage({ text: '', error: false })
    try {
      await api(path, 'PUT', { course_id: Number(course), target_minutes: Number(minutes) })
      await cache.invalidateQueries({ queryKey: [path] })
      setMessage({ text: t('Study objective saved.'), error: false })
    } catch (error) { setMessage({ text: errorText(error), error: true }) } finally { setBusy(false) }
  }

  return <section className="panel padded" aria-labelledby="study-objectives-title">
    <h2 id="study-objectives-title"><Target size={19} aria-hidden="true" /> {t('Weekly study objectives')}</h2>
    {week.isPending ? <Loading count={2} /> : week.isError ? <QueryError error={week.error} retry={() => void week.refetch()} /> : <>
      <div className="study-week">
        <button className="icon-action" type="button" disabled={busy} aria-label={t('Previous week')} onClick={() => shift(-7)}><ChevronLeft size={18} /></button>
        <span className="muted">{niceDay(week.data.from, locale)} – {niceDay(week.data.to, locale)}</span>
        <button className="icon-action" type="button" disabled={busy || week.data.current} aria-label={t('Next week')} onClick={() => shift(7)}><ChevronRight size={18} /></button>
      </div>
      {week.data.objectives.length ? <ul className="dashboard-list progress-list study-objective-list">{week.data.objectives.map(row => {
        const total = row.logged_minutes + row.timed_minutes
        return <li key={row.course_id}>
          <div><strong>{row.title}</strong><span className="record-meta">{t('Logged study')} {row.logged_minutes} {t('min')} · {t('Timed study')} {row.timed_minutes} {t('min')}</span>
            <Progress value={100 * total / row.target_minutes} label={row.title} /><span className="record-meta">{total} / {row.target_minutes} {t('min')}</span>
          </div>
          <span className="row-actions">
            <button type="button" className="icon-action" disabled={busy} aria-label={t('Edit study objective') + ' · ' + row.title} onClick={() => { setCourse(String(row.course_id)); setMinutes(String(row.target_minutes)); input.current?.focus() }}><Edit3 size={16} /></button>
            <button type="button" className="icon-action" disabled={busy} aria-label={t('Delete study objective') + ' · ' + row.title} onClick={() => setRemoving(row)}><Trash2 size={16} /></button>
          </span>
        </li>
      })}</ul> : <Empty title={t('No study objectives for this week')} />}
      <form onSubmit={save}>
        <fieldset className="study-objective-form" disabled={busy}>
          <RelationPicker resource="courses" label="Objective course" emptyLabel="Choose a course" value={course} change={setCourse} />
          <label className="field">{t('Target minutes per week')}<input ref={input} type="number" value={minutes} min={1} max={10080} required onChange={event => setMinutes(event.target.value)} /></label>
          <Button busy={busy} disabled={!course}>{t('Save objective')}</Button>
        </fieldset>
      </form>
      {message.text && <p className={message.error ? 'form-error' : 'muted small'} role={message.error ? 'alert' : 'status'}>{message.text}</p>}
    </>}
    {removing && <Confirm title={t('Delete study objective?')} description={removing.title} close={() => setRemoving(undefined)} action={async () => {
      await api(query(endpoint + '/' + removing.course_id, { date }), 'DELETE')
      await cache.invalidateQueries({ queryKey: [path] })
    }} />}
  </section>
}
