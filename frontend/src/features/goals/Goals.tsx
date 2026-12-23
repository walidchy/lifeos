import { useAppearance } from '../../lib/appearance'
import { Plus } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Button } from '../../components/ui/button'
import { Modal } from '../../components/ui/dialog'
import { Empty, Loading, PageHeading, Pagination, QueryError, Ring } from '../../components/common'
import { niceDay, num, query, str, useList, type Row } from '../../lib/api'
import { useWorkspace } from '../workspace/context'
import { RecordList } from '../records/RecordList'
import { label } from '../records/schema'
import { recordPath } from '../workspace/navigation'

export function Goals() {
  const { t, openEditor, user } = useWorkspace()
  const [goal, setGoal] = useState<Row>()
  const [period, setPeriod] = useState('month')
  return <><PageHeading title={t('Goals')} description={t('Set measurable targets and review your progress over time.')} actions={<Button onClick={() => openEditor({ resource: 'goals' })}><Plus size={17} /> {t('New goal')}</Button>} />
    <RecordList resource="goals" cards rowContent={row => <div className="goal-card">
      <Ring value={100 * num(row, 'progress') / num(row, 'target')} label={str(row, 'title')}>{Math.round(100 * num(row, 'progress') / num(row, 'target'))}%</Ring>
      <div><button type="button" className="record-title item-title" onClick={() => setGoal(row)}>{str(row, 'title')}</button>
        <p className="goal-amount"><strong>{num(row, 'progress')}</strong> / {num(row, 'target')} {str(row, 'unit')}</p>
        <span className="record-meta">{[t(label(str(row, 'horizon'))), t(label(str(row, 'status'))), row.due_on && niceDay(str(row, 'due_on'), user.preference?.language)].filter(Boolean).join(' · ')}</span></div>
    </div>} />
    {goal && <Modal open title={str(goal, 'title')} description={str(goal, 'description')} onClose={() => setGoal(undefined)}>
      <div className="form-footer"><Button size="sm" variant="outline" onClick={() => { setGoal(undefined); openEditor({ resource: 'goals', row: goal }) }}>{t('Update progress')}</Button></div>
      <GoalHistory key={goal.id} goal={goal} period={period} onPeriodChange={setPeriod} />
      <RecordList resource="goal-milestones" fixed={{ goal_id: goal.id }} search={false} />
      <GoalLinks goal={goal.id} />
    </Modal>}
  </>
}

function GoalHistory({ goal, period, onPeriodChange }: { goal: Row; period: string; onPeriodChange: (period: string) => void }) {
  const { t } = useAppearance()

  const { user } = useWorkspace()
  const [page, setPage] = useState(1)
  const history = useList<{ id: number; value: string; created_at: string }>(query('/goal-progress/' + goal.id, { period, page }))
  const date = new Intl.DateTimeFormat(user.preference?.language, {
    timeZone: user.preference?.timezone ?? 'UTC',
    dateStyle: 'medium',
  })
  return <>
    <div className="filter-line">
      <h3>{t('Progress history')}</h3>
      <select aria-label={t('Review period')} value={period} onChange={event => { onPeriodChange(event.target.value); setPage(1) }}>
        <option value="week">{t('Last 7 days')}</option><option value="month">{t('Last 30 days')}</option><option value="year">{t('Last 365 days')}</option>
      </select>
    </div>
    {history.isPending ? <Loading count={2} />
      : history.isError ? <QueryError error={history.error} retry={() => void history.refetch()} />
        : history.data.data.length ? <>
          <ul className="dashboard-list">{history.data.data.map(row => <li key={row.id}><time className="item-title" dateTime={row.created_at}>{date.format(new Date(row.created_at))}</time><strong>{row.value} {str(goal, 'unit')}</strong></li>)}</ul>
          <Pagination result={history.data} onPage={setPage} />
        </> : <Empty title={t('No progress recorded in this period')} />}
  </>
}
function GoalLinks({ goal }: { goal: number }) {
  const { user } = useWorkspace()
  const modules = user.preference?.modules
  return <div className="goal-links">
    {(!modules || modules.includes('tasks')) && <GoalRecordList goal={goal} resource="tasks" title="Related tasks" />}
    {(!modules || modules.includes('habits')) && <GoalRecordList goal={goal} resource="habits" title="Related habits" />}
  </div>
}

function GoalRecordList({ goal, resource, title }: { goal: number; resource: 'tasks' | 'habits'; title: string }) {
  const { t } = useWorkspace()
  const [page, setPage] = useState(1)
  const list = useList(query('/' + resource, { goal_id: goal, limit: 10, page }))
  return <div>
    <h3>{t(title)}</h3>
    {list.isPending ? <Loading count={1} /> : list.isError ? <QueryError error={list.error} retry={() => void list.refetch()} /> : list.data.data.length ? <>
      <ul>{list.data.data.map(row => <li key={row.id}><Link className="text-link small" to={recordPath(resource, row.id)}>{str(row, 'title')}</Link></li>)}</ul>
      <Pagination result={list.data} onPage={setPage} />
    </> : <p className="muted small">{t('None linked')}</p>}
  </div>
}
