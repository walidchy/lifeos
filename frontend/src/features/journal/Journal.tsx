import { ChevronLeft, ChevronRight, Download, LockKeyhole, Plus, Trophy } from 'lucide-react'
import { useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import ReactMarkdown from 'react-markdown'
import { Confirm, PageHeading, QueryError } from '../../components/common'
import { Button } from '../../components/ui/button'
import { Modal } from '../../components/ui/dialog'
import { api, errorText, localDay, niceDay, query, saveFile, shiftDay, str, toDate, useList, type Row } from '../../lib/api'
import { useWorkspace } from '../workspace/context'
import { RecordList } from '../records/RecordList'
import { label } from '../records/schema'
import { RelationPicker } from '../records/RelationPicker'

function startMonth(day: string, offset = 0) {
  const date = toDate(day)
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + offset, 1, 12)).toISOString().slice(0, 10)
}

const moods = ['great', 'good', 'neutral', 'low', 'difficult']

export function Journal() {
  const { user, t, openEditor } = useWorkspace()
  const today = localDay(user.preference?.timezone ?? 'UTC')
  const [month, setMonth] = useState(() => startMonth(today))
  const [allDates, setAllDates] = useState(false)
  const [date, setDate] = useState('')
  const [tag, setTag] = useState('')
  const [open, setOpen] = useState<Row>()
  const [erase, setErase] = useState(false)
  const cache = useQueryClient()
  const locale = user.preference?.language ?? 'en'
  const last = shiftDay(startMonth(month, 1), -1)
  const dates = Array.from({ length: Number(last.slice(8)) }, (_, index) => shiftDay(month, index))
  const offset = (toDate(month).getUTCDay() + 6) % 7
  const monthly = useList(query('/journal', { from: month, to: last, tag_id: tag || undefined, limit: 31 }))
  const logged = new Map((monthly.data?.data ?? []).map(row => [str(row, 'entry_on'), str(row, 'mood') || 'neutral']))
  const create = () => openEditor({ resource: 'journal', defaults: { entry_on: date || undefined } })
  const switchMonth = (amount: number) => { setDate(''); setAllDates(false); setMonth(startMonth(month, amount)) }
  const selectedDate = (day: string) => { setDate(day); setAllDates(false); if (day) setMonth(startMonth(day)) }
  return <><PageHeading title={t('Journal')} description={t('Keep a private record of your days, achievements, and reflections.')} actions={<><Button variant="outline" onClick={() => void saveFile('/journal/export', 'journal.json').catch(error => toast.error(errorText(error)))}><Download size={16} /> {t('Export journal')}</Button><Button onClick={create}><Plus size={17} /> {t('New entry')}</Button></>} />
    <div className="journal-layout"><div>
    <section className="panel padded journal-calendar" aria-label={t('Journal calendar')} aria-busy={monthly.isFetching}>
      <div className="filter-line">
        <button className="icon-action" type="button" aria-label={t('Previous month')} onClick={() => switchMonth(-1)}><ChevronLeft size={18} /></button>
        <h2 aria-live="polite">{niceDay(month, locale, { month: 'long', year: 'numeric' })}</h2>
        <button className="icon-action" type="button" aria-label={t('Next month')} onClick={() => switchMonth(1)}><ChevronRight size={18} /></button>
        <Button variant="outline" size="sm" onClick={() => selectedDate(today)}>{t('Today')}</Button>
        <Button variant="ghost" size="sm" aria-pressed={allDates} onClick={() => { setDate(''); setAllDates(!allDates) }}>{t('All dates')}</Button>
      </div>
      {monthly.isError ? <QueryError error={monthly.error} retry={() => void monthly.refetch()} /> : <div className="journal-month">
        {Array.from({ length: 7 }, (_, i) => <span key={i} className="muted small">{niceDay(shiftDay('2026-01-05', i), locale, { weekday: 'short' })}</span>)}
        {dates.map((day, i) => <button className={'journal-date' + (logged.has(day) ? ' has-entry mood-' + logged.get(day) : '')} type="button" key={day} style={i === 0 ? { gridColumnStart: offset + 1 } : undefined}
          aria-pressed={day === date} aria-current={day === today ? 'date' : undefined} aria-label={niceDay(day, locale, { dateStyle: 'full' }) + (logged.has(day) ? ' · ' + t('Journal entry') + ' · ' + t(label(logged.get(day) ?? '')) : '')}
          onClick={() => selectedDate(day === date ? '' : day)}>{Number(day.slice(8))}</button>)}
      </div>}
      <p className="mood-key" aria-hidden="true">{moods.map(mood => <span key={mood}><i className={'mood-' + mood} />{t(label(mood))}</span>)}</p>
    </section>
    <div className="filter-line journal-filters"><span><LockKeyhole size={15} /> {t('Only visible to you')}</span><label>{t('Entry date')} <input type="date" value={date} onChange={e => selectedDate(e.target.value)} /></label><RelationPicker resource="tags" label="Filter by tag" emptyLabel="All tags" value={tag} change={setTag} />{(date || tag) && <Button variant="ghost" size="sm" onClick={() => { setDate(''); setTag('') }}>{t('Clear filters')}</Button>}</div>
    </div>
    <RecordList key={month + ':' + allDates + ':' + date + ':' + tag} resource="journal" cards fixed={{ entry_on: date || undefined, from: allDates ? undefined : month, to: allDates ? undefined : last, tag_id: tag || undefined }} rowContent={row => <><span className="record-meta journal-day">{row.mood ? <i className={'mood-' + str(row, 'mood')} aria-hidden="true" /> : null}{[niceDay(str(row, 'entry_on'), locale, { weekday: 'long', day: 'numeric', month: 'short' }), row.mood ? t(label(str(row, 'mood'))) : ''].filter(Boolean).join(' · ')}</span><button type="button" className="record-title item-title" onClick={() => setOpen(row)}>{str(row, 'title')}</button><p className="note-excerpt">{str(row, 'description')}</p>{row.achievements ? <p className="journal-win"><Trophy size={14} aria-hidden="true" /> {str(row, 'achievements')}</p> : null}</>} />
    </div>
    <div className="form-footer"><Button variant="outline" onClick={() => setErase(true)}>{t('Delete all journal entries')}</Button></div>
    {open && <Modal open title={str(open, 'title')} description={niceDay(str(open, 'entry_on'), locale)} onClose={() => setOpen(undefined)}><div className="markdown"><ReactMarkdown skipHtml disallowedElements={['img']}>{str(open, 'description')}</ReactMarkdown></div>{open.achievements ? <div className="journal-achievements"><h3>{t('Achievements')}</h3><p>{str(open, 'achievements')}</p></div> : null}<div className="form-footer"><Button variant="outline" onClick={() => { setOpen(undefined); openEditor({ resource: 'journal', row: open }) }}>{t('Edit entry')}</Button></div></Modal>}
    {erase && <Confirm password title={t('Delete all journal entries?')} description={t('This permanently deletes your journal records.')} close={() => setErase(false)} action={async password => { await api('/journal/all', 'DELETE', { password }); void cache.invalidateQueries(); toast.success(t('Journal entries deleted.')) }} />}
  </>
}
