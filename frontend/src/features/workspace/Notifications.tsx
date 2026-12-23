import { Bell, Check, CheckCheck, Clock } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { api, errorText, niceDay, query, useList } from '../../lib/api'
import { Empty, Loading, PageHeading, Pagination, QueryError } from '../../components/common'
import { Button } from '../../components/ui/button'
import { useWorkspace } from './context'
import { recordPath } from './navigation'

type Notice = { id: string; created_at: string; read_at: string | null; snoozed_until: string | null; data: {
  title: string; source: string; record_id?: number; week_start?: string;
  summary?: { tasks: number; habits: number; logged_study: number; timed_study: number };
} }

export function Notifications() {
  const { user, t } = useWorkspace()
  const [page, setPage] = useState(1)
  const [view, setView] = useState<'inbox' | 'snoozed'>('inbox')
  const [busy, setBusy] = useState(false)
  const list = useList<Notice>(query('/notifications', { view, page }))
  const cache = useQueryClient()
  const dateTime = new Intl.DateTimeFormat(user.preference?.language, {
    dateStyle: 'medium', timeStyle: 'short', timeZone: user.preference?.timezone ?? 'UTC',
  })
  async function update(path: string, data?: { duration: string }) {
    setBusy(true)
    try {
      await api('/notifications' + path, 'PUT', data)
      await cache.invalidateQueries({ predicate: entry => entry.queryKey[0] === '/dashboard' || String(entry.queryKey[0]).startsWith('/notifications') })
    }
    catch (error) { toast.error(errorText(error)) } finally { setBusy(false) }
  }
  function switchView(next: typeof view) {
    setPage(1)
    setView(next)
  }
  return <><PageHeading title={t('Notifications')} description={t('Reminders for the things you want to keep track of.')} actions={view === 'inbox' && <Button variant="outline" disabled={busy || !list.data?.data.length} onClick={() => void update('/read')}><CheckCheck size={17} /> {t('Mark all as read')}</Button>} />
    <div className="segmented notification-views" role="group" aria-label={t('Notification view')}>
      <button type="button" aria-pressed={view === 'inbox'} onClick={() => switchView('inbox')}>{t('Inbox')}</button>
      <button type="button" aria-pressed={view === 'snoozed'} onClick={() => switchView('snoozed')}>{t('Snoozed')}</button>
    </div>
    <section className="panel">{list.isPending ? <Loading /> : list.isError ? <QueryError error={list.error} retry={() => void list.refetch()} /> : list.data.data.length ? <ul className="dashboard-list notification-list">{list.data.data.map(row => {
      const weekly = row.data.source === 'weekly-review' && row.data.week_start
      const path = weekly ? query('/planner/review', { date: row.data.week_start }) : row.data.record_id ? recordPath(row.data.source, row.data.record_id) : '/dashboard'
      const summary = weekly ? row.data.summary : undefined
      return <li key={row.id}>
        <span className={'tile-icon ' + (row.read_at ? '' : 'tone-clay')}><Bell size={17} /></span>
        <div className="item-title">
          <Link to={path} onClick={() => { if (view === 'inbox' && !row.read_at) void update('/' + row.id + '/read') }}>{weekly ? t(row.data.title) : row.data.title}</Link>
          <span className="record-meta">{niceDay(row.created_at, user.preference?.language)}</span>
          {summary && <span className="record-meta">{t('Completed tasks')} {summary.tasks} · {t('Habit check-ins completed')} {summary.habits} · {t('Logged study')} {summary.logged_study} {t('min')} · {t('Timed study')} {summary.timed_study} {t('min')}</span>}
          {view === 'snoozed' && row.snoozed_until && <span className="record-meta">{t('Snoozed until')} {dateTime.format(new Date(row.snoozed_until))}</span>}
        </div>
        <div className="notification-actions">
          {view === 'snoozed' ? <Button variant="outline" disabled={busy} onClick={() => void update('/' + row.id + '/snooze', { duration: 'clear' })}>{t('Return to inbox')}</Button>
            : !row.read_at && <>
              <label className="notification-snooze"><Clock size={16} aria-hidden="true" /><select aria-label={t('Snooze notification') + ' · ' + (weekly ? t(row.data.title) : row.data.title)} disabled={busy} value="" onChange={event => { if (event.target.value) void update('/' + row.id + '/snooze', { duration: event.target.value }) }}>
                <option value="">{t('Snooze')}</option><option value="hour">{t('1 hour')}</option><option value="day">{t('1 day')}</option><option value="week">{t('1 week')}</option>
              </select></label>
              <button type="button" className="icon-action" disabled={busy} aria-label={t('Mark as read')} onClick={() => void update('/' + row.id + '/read')}><Check size={17} /></button>
            </>}
        </div>
      </li>
    })}</ul> : <Empty icon={Bell} title={view === 'snoozed' ? 'No snoozed notifications' : 'You’re all caught up'} description={view === 'inbox' ? 'Reminders will appear here when they’re due.' : undefined} />}<Pagination result={list.data} onPage={setPage} /></section>
  </>
}
