import { Check, CircleCheck, Edit3, Flame, Plus, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { useSearchParams } from 'react-router-dom'
import { toast } from 'sonner'
import { api, errorText, niceDay, query, shiftDay, useList, type Habit } from '../../lib/api'
import { Confirm, Empty, Loading, PageHeading, Pagination, QueryError } from '../../components/common'
import { Button } from '../../components/ui/button'
import { useWorkspace } from '../workspace/context'
import { label } from '../records/schema'
import { HabitCheckIn } from './HabitCheckIn'

export function Habits() {
  const { openEditor, t, user } = useWorkspace()
  const [params, setParams] = useSearchParams()
  const [page, setPage] = useState(1)
  const [state, setState] = useState('all')
  const list = useList<Habit>(query('/habit-summary', { page, status: state === 'all' ? undefined : state, q: params.get('q') ?? '' }))
  const [remove, setRemove] = useState<Habit>()
  const [edit, setEdit] = useState<{ habit: Habit; date: string }>()
  const [working, setWorking] = useState<number>()
  const cache = useQueryClient()
  const update = async (habit: Habit, date: string, value: number | null) => {
    setWorking(habit.id)
    try { await api('/habits/' + habit.id + '/completion', 'PUT', { date, value }); await cache.invalidateQueries({ predicate: entry => entry.queryKey[0] !== '/me' }); setEdit(undefined) }
    catch (error) { toast.error(errorText(error)) } finally { setWorking(undefined) }
  }
  const add = () => openEditor({ resource: 'habits' })
  return <><PageHeading title={t('Habits')} description={t('Track routines, find consistency, and review your streaks.')} actions={<Button onClick={add}><Plus size={17} /> {t('New habit')}</Button>} />
    <div className="filter-line habit-filters"><div className="tabs">{['all', 'active', 'paused', 'archived'].map(item => <button key={item} type="button" className={state === item ? 'active' : ''} onClick={() => { setState(item); setPage(1) }}>{t(label(item))}</button>)}</div>{params.has('q') && <Button variant="outline" size="sm" onClick={() => setParams({})}>{t('Clear search')}</Button>}</div>
    {list.isPending ? <Loading count={5} /> : list.isError ? <QueryError error={list.error} retry={() => void list.refetch()} /> : list.data.data.length ? <div className="dashboard-grid">{list.data.data.map(habit => {
      const done = habit.today_done
      const check = () => habit.kind === 'numeric' ? setEdit({ habit, date: habit.date }) : void update(habit, habit.date, done ? null : 1)
      return <section className="panel habit-card" key={habit.id}><div className="panel-heading"><span className="tile-icon tone-leaf"><CircleCheck size={18} /></span><div className="habit-title"><h2>{habit.title}</h2><span className="record-meta">{t(label(String(habit.frequency)))} · {t(label(String(habit.status)))}</span></div><div className="row-actions"><button className="icon-action" aria-label={t('Edit') + ' ' + habit.title} type="button" onClick={() => openEditor({ resource: 'habits', row: habit })}><Edit3 size={16} /></button><button className="icon-action" aria-label={t('Delete') + ' ' + habit.title} type="button" onClick={() => setRemove(habit)}><Trash2 size={16} /></button></div></div>
        <div className="habit-content"><div className="habit-metrics"><span><Flame size={17} /><strong>{habit.current_streak}</strong> {t('Current streak')}</span><span><strong>{habit.best_streak}</strong> {t('Best streak')}</span><span><strong>{habit.week.done}/{habit.week.scheduled}</strong> {t('This week')}</span><span><strong>{habit.month.done}/{habit.month.scheduled}</strong> {t('This month')}</span></div>
          <div className="heatmap" aria-label={t('Last 56 days of habit check-ins')}>{Array.from({ length: 56 }, (_, index) => {
            const date = shiftDay(habit.date, index - 55)
            const value = Number(habit.heatmap[date] ?? 0)
            const description = niceDay(date, user.preference?.language) + ' · ' + value
            return <button type="button" key={date} disabled={!habit.editable_dates.includes(date) && !value} className={habit.completed_dates.includes(date) ? 'hit' : value ? 'partial' : ''} title={description} aria-label={description} onClick={() => setEdit({ habit, date })} />
          })}</div>
          <div className="habit-actions"><span className="muted small">{habit.kind === 'numeric' ? (habit.today_value ?? 0) + ' / ' + habit.target + ' ' + (habit.unit ?? '') : habit.scheduled_today ? t('Scheduled today') : t('No check-in scheduled today')}</span><Button variant={done ? 'outline' : 'default'} size="sm" disabled={!habit.scheduled_today || working === habit.id} onClick={check}>{done && <Check size={15} />}{habit.kind === 'numeric' ? t('Log value') : done ? t('Undo check-in') : t('Check in')}</Button></div>
        </div>
      </section>
    })}</div> : <section className="panel"><Empty icon={CircleCheck} title={t('No habits in this view')} description={t('Create a routine you want to track.')} action={<Button variant="outline" onClick={add}><Plus size={16} /> {t('New habit')}</Button>} /></section>}
    <Pagination result={list.data} onPage={setPage} />
    {edit && <HabitCheckIn {...edit} close={() => setEdit(undefined)} />}
    {remove && <Confirm title={t('Delete habit?')} description={t('This deletes the habit and all its check-ins.')} close={() => setRemove(undefined)} action={async () => { await api('/habits/' + remove.id, 'DELETE'); setPage(1); void cache.invalidateQueries() }} />}
  </>
}
