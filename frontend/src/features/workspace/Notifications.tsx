import { Bell, Check, CheckCheck } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { api, errorText, niceDay, query, useList } from '../../lib/api'
import { Empty, Loading, PageHeading, Pagination, QueryError } from '../../components/common'
import { Button } from '../../components/ui/button'
import { useWorkspace } from './context'
import { recordPath } from './navigation'

type Notice = { id: string; created_at: string; read_at: string | null; data: {
  title: string; source: string; record_id?: number; week_start?: string;
  summary?: { tasks: number; habits: number; logged_study: number; timed_study: number };
} }

export function Notifications() {
  const { user, t } = useWorkspace()
  const [page, setPage] = useState(1)
  const [busy, setBusy] = useState(false)
  const list = useList<Notice>(query('/notifications', { page }))
  const cache = useQueryClient()
  async function read(id?: string) {
    setBusy(true)
    try {
      await api('/notifications' + (id ? '/' + id : '') + '/read', 'PUT')
      await cache.invalidateQueries({ predicate: entry => entry.queryKey[0] === '/dashboard' || String(entry.queryKey[0]).startsWith('/notifications') })
    }
    catch (error) { toast.error(errorText(error)) } finally { setBusy(false) }
  }
  return <><PageHeading title={t('Notifications')} description={t('Reminders for the things you want to keep track of.')} actions={<Button variant="outline" disabled={busy || !list.data?.data.length} onClick={() => void read()}><CheckCheck size={17} /> {t('Mark all as read')}</Button>} />
    <section className="panel">{list.isPending ? <Loading /> : list.isError ? <QueryError error={list.error} retry={() => void list.refetch()} /> : list.data.data.length ? <ul className="dashboard-list notification-list">{list.data.data.map(row => {
      const weekly = row.data.source === 'weekly-review' && row.data.week_start
      const path = weekly ? query('/planner/review', { date: row.data.week_start }) : row.data.record_id ? recordPath(row.data.source, row.data.record_id) : '/dashboard'
      const summary = weekly ? row.data.summary : undefined
      return <li key={row.id}>
        <span className={'tile-icon ' + (row.read_at ? '' : 'green')}><Bell size={17} /></span>
        <div className="item-title">
          <Link to={path} onClick={() => { if (!row.read_at) void read(row.id) }}>{weekly ? t(row.data.title) : row.data.title}</Link>
          <span className="record-meta">{niceDay(row.created_at, user.preference?.language)}</span>
          {summary && <span className="record-meta">{t('Completed tasks')} {summary.tasks} · {t('Habit check-ins completed')} {summary.habits} · {t('Logged study')} {summary.logged_study} {t('min')} · {t('Timed study')} {summary.timed_study} {t('min')}</span>}
        </div>
        {!row.read_at && <button type="button" className="icon-action" disabled={busy} aria-label={t('Mark as read')} onClick={() => void read(row.id)}><Check size={17} /></button>}
      </li>
    })}</ul> : <Empty icon={Bell} title={t('You’re all caught up')} description={t('Reminders will appear here when they’re due.')} />}<Pagination result={list.data} onPage={setPage} /></section>
  </>
}
