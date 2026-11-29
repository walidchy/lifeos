import { Archive, ArrowDown, ArrowUp, CalendarDays, CalendarRange, Check, ClipboardList, Edit3, GripVertical, LayoutGrid, List, Plus, Search, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { api, errorText, niceDay, query, str, useList, type Row } from '../../lib/api'
import { Empty, Loading, PageHeading, Pagination, QueryError, Confirm } from '../../components/common'
import { Button } from '../../components/ui/button'
import { Modal } from '../../components/ui/dialog'
import { useWorkspace } from '../workspace/context'
import { label, taskStatuses } from '../records/schema'
import { RelationPicker } from '../records/RelationPicker'
import { SuccessMark } from '../../components/SuccessMark'
import './tasks.css'

const views = ['all', 'today', 'upcoming', 'overdue', 'completed', 'archived']
const layouts = [{ name: 'list', label: 'List view', icon: List }, { name: 'board', label: 'Kanban board', icon: LayoutGrid }, { name: 'timeline', label: 'Timeline view', icon: CalendarRange }] as const
type TaskLayout = (typeof layouts)[number]['name']
function taskLayout(value: string | null): TaskLayout | undefined {
  return layouts.find(layout => layout.name === value)?.name
}
export function Tasks() {
  const { t, openEditor } = useWorkspace()
  return <><PageHeading title={t('Tasks')} description={t('Plan, prioritize, and organize your next steps.')} actions={<Button onClick={() => openEditor({ resource: 'tasks' })}><Plus size={17} /> {t('New task')}</Button>} /><TaskList /></>
}

export function TaskList({ project }: { project?: number }) {
  const { user, t, openEditor } = useWorkspace()
  const [params, setParams] = useSearchParams()
  const [page, setPage] = useState(1)
  const [selected, setSelected] = useState<number[]>([])
  const [dragging, setDragging] = useState<number>()
  const [moving, setMoving] = useState<number>()
  const [deleting, setDeleting] = useState<number[]>([])
  const [working, setWorking] = useState(false)
  const [recentCompletion, setRecentCompletion] = useState<number>()
  const layoutKey = `lifeos.task-layout.${user.id}.${project ?? 'workspace'}`
  const [preferredLayout, setPreferredLayout] = useState<TaskLayout>(() => {
    try { return taskLayout(localStorage.getItem(layoutKey)) ?? 'list' } catch { return 'list' }
  })
  const cache = useQueryClient()
  const view = views.includes(params.get('view') ?? '') ? params.get('view')! : 'all'
  const layout = taskLayout(params.get('layout')) ?? preferredLayout
  const board = layout === 'board'
  const timeline = layout === 'timeline'
  const canReorder = view !== 'archived' && !timeline
  const q = params.get('q') ?? ''
  const list = useList(query('/tasks', { page, view, q, project_id: project, priority: params.get('priority') ?? undefined, category_id: params.get('category') ?? undefined, tag_id: params.get('tag') ?? undefined, limit: board ? 100 : 30, sort: timeline ? 'due' : undefined }))
  const rows = list.data?.data ?? []
  const byDate = new Map<string, Row[]>()
  if (timeline) for (const row of rows) {
    const day = str(row, 'due_on')
    const group = byDate.get(day) ?? []
    group.push(row)
    byDate.set(day, group)
  }
  const movingTask = rows.find(row => row.id === moving)
  const moveGroup = board ? rows.filter(row => row.status === movingTask?.status) : rows
  const moveIndex = moveGroup.findIndex(row => row.id === moving)
  const change = (key: string, value: string) => {
    const next = new URLSearchParams(params)
    if (value) next.set(key, value); else next.delete(key)
    setPage(1); setSelected([]); setMoving(undefined); setParams(next, { replace: true })
  }
  function changeLayout(next: TaskLayout) {
    setPreferredLayout(next)
    try { localStorage.setItem(layoutKey, next) } catch { /* The selected view remains available in the URL. */ }
    change('layout', next)
  }
  async function bulk(ids: number[], action: string, status?: string, positions?: Record<string, number>) {
    setWorking(true)
    try {
      await api('/tasks/bulk', 'POST', { ids, action, status, positions })
      if (ids.length === 1 && action === 'move' && status === 'completed') setRecentCompletion(ids[0])
      setSelected([])
      if (action === 'delete') setPage(1)
      await cache.invalidateQueries({ predicate: entry => entry.queryKey[0] !== '/me' })
    } finally { setWorking(false) }
  }
  const perform = (ids: number[], action: string, status?: string, positions?: Record<string, number>) => void bulk(ids, action, status, positions).catch(error => toast.error(errorText(error)))
  async function saveOrder(ids: number[]) {
    setWorking(true)
    try {
      await api('/tasks/order', 'PUT', { ids })
      await cache.invalidateQueries({ predicate: entry => entry.queryKey[0] !== '/me' })
    } catch (error) { toast.error(errorText(error)) } finally { setWorking(false) }
  }
  function moveAdjacent(direction: -1 | 1) {
    const adjacent = moveGroup[moveIndex + direction]
    if (!movingTask || !adjacent) return
    void saveOrder(direction === -1 ? [movingTask.id, adjacent.id] : [adjacent.id, movingTask.id])
  }
  const drop = (status: string, before?: Row, order?: Row[]) => {
    if (!dragging) return
    if (dragging === before?.id) { setDragging(undefined); return }
    if (order && before) {
      const ids = order.filter(row => row.id !== dragging).map(row => row.id)
      ids.splice(ids.indexOf(before.id), 0, dragging)
      if (board && rows.find(row => row.id === dragging)?.status !== status) {
        perform(ids, 'move', status, Object.fromEntries(ids.map((id, i) => [id, i])))
      } else {
        void saveOrder(ids)
      }
    } else perform([dragging], 'move', status)
    setDragging(undefined)
  }
  const renderRow = (row: Row, order: Row[]) => {
    const completed = row.status === 'completed'
    const title = str(row, 'title')
    const due = str(row, 'due_on')
    return <li className={'task-row' + (dragging === row.id ? ' dragging' : '')} key={row.id} draggable={!working && canReorder} onDragStart={event => { setDragging(row.id); event.dataTransfer.effectAllowed = 'move'; event.dataTransfer.setData('text/plain', String(row.id)) }} onDragEnd={() => setDragging(undefined)} onDragOver={canReorder ? event => event.preventDefault() : undefined} onDrop={canReorder ? event => { event.preventDefault(); event.stopPropagation(); drop(str(row, 'status'), row, order) } : undefined}>
      {canReorder && <button type="button" className="icon-action task-move" aria-label={t('Move') + ' ' + title} title={t('Move task')} disabled={working || (!board && order.length < 2)} onClick={() => setMoving(row.id)}><GripVertical size={17} /></button>}
      {!board && <input type="checkbox" aria-label={t('Select') + ' ' + title} checked={selected.includes(row.id)} onChange={event => setSelected(event.target.checked ? [...selected, row.id] : selected.filter(id => id !== row.id))} />}
      <button className={'round-check' + (completed ? ' checked' : '')} type="button" aria-label={t(completed ? 'Reopen' : 'Complete') + ' ' + title} aria-pressed={completed} disabled={working || view === 'archived'} onClick={() => perform([row.id], 'move', completed ? 'todo' : 'completed')}>{completed && (recentCompletion === row.id ? <SuccessMark size={16} /> : <Check size={14} />)}</button>
      <div className="task-details"><button type="button" className={'item-title' + (completed ? ' strike' : '')} onClick={() => openEditor({ resource: 'tasks', row })}>{row.parent_id ? '↳ ' : ''}{title}</button><span className="record-meta">{due ? niceDay(due, user.preference?.language) : t('No due date')}{row.recurrence ? ' · ' + t(label(str(row, 'recurrence'))) : ''}</span></div>
      <span className={'pill priority-' + row.priority}>{t(label(str(row, 'priority')))}</span>
      {!board && <span className="task-status">{t(label(str(row, 'status')))}</span>}
      <div className="row-actions"><button className="icon-action" type="button" aria-label={t('Edit') + ' ' + title} onClick={() => openEditor({ resource: 'tasks', row })}><Edit3 size={15} /></button><button className="icon-action" type="button" title={t(view === 'archived' ? 'Restore' : 'Archive')} aria-label={t(view === 'archived' ? 'Restore' : 'Archive') + ' ' + title} onClick={() => perform([row.id], view === 'archived' ? 'restore' : 'archive')}><Archive size={15} /></button><button className="icon-action" type="button" aria-label={t('Delete') + ' ' + title} onClick={() => setDeleting([row.id])}><Trash2 size={15} /></button></div>
    </li>
  }
  return <section className="panel tasks-panel">
    <div className="task-toolbar"><div className="tabs task-tabs">{views.map(item => <button type="button" key={item} className={view === item ? 'active' : ''} onClick={() => change('view', item)}>{t(label(item))}</button>)}</div><div className="view-switch" role="group" aria-label={t('Task presentation')}>
      {layouts.map(({ name, label, icon: Icon }) => <button type="button" key={name} className="icon-action" aria-pressed={layout === name} aria-label={t(label)} title={t(label)} onClick={() => changeLayout(name)}><Icon size={17} /></button>)}
      {!project && (!user.preference?.modules || user.preference.modules.includes('calendar')) && <Link className="icon-action" to="/calendar?source=tasks" aria-label={t('Tasks on calendar')} title={t('Tasks on calendar')}><CalendarDays size={17} /></Link>}
    </div></div>
    <div className="record-toolbar task-filters"><div className="heading-actions"><label className="inline-search"><Search size={16} /><input type="search" aria-label={t('Search tasks')} value={q} onChange={e => change('q', e.target.value)} placeholder={t('Search') + '…'} /></label>
      <select aria-label={t('Priority')} value={params.get('priority') ?? ''} onChange={e => change('priority', e.target.value)}><option value="">{t('All priorities')}</option>{['low', 'medium', 'high', 'urgent'].map(value => <option key={value} value={value}>{t(label(value))}</option>)}</select>
      <RelationPicker resource="categories" module="tasks" label="Category" emptyLabel="All categories" value={params.get('category') ?? ''} change={value => change('category', value)} />
      <RelationPicker resource="tags" label="Tag" emptyLabel="All tags" value={params.get('tag') ?? ''} change={value => change('tag', value)} />
    </div>{project && <Button size="sm" onClick={() => openEditor({ resource: 'tasks', defaults: { project_id: project } })}><Plus size={16} /> {t('New task')}</Button>}</div>
    {selected.length > 0 && <div className="bulk-bar"><span>{selected.length} {t('selected')}</span>{view !== 'archived' && <Button variant="outline" size="sm" onClick={() => perform(selected, 'complete')} disabled={working}>{t('Complete')}</Button>}<Button variant="outline" size="sm" onClick={() => perform(selected, view === 'archived' ? 'restore' : 'archive')} disabled={working}>{view === 'archived' ? t('Restore') : t('Archive')}</Button><Button variant="danger" size="sm" onClick={() => setDeleting(selected)}>{t('Delete')}</Button></div>}
    {list.isPending ? <Loading /> : list.isError ? <QueryError error={list.error} retry={() => void list.refetch()} /> : board ? <div className="kanban">{taskStatuses.map(status => {
      const group = rows.filter(row => row.status === status)
      return <section className="kanban-column" key={status} onDragOver={event => event.preventDefault()} onDrop={event => { event.preventDefault(); if (view !== 'archived') drop(status) }}><h3>{t(label(status))} <span>{group.length}</span></h3><ul>{group.map(row => renderRow(row, group))}</ul>{!group.length && <p className="kanban-empty">{t('No tasks')}</p>}</section>
    })}</div> : rows.length ? timeline ? <div className="task-timeline">{[...byDate].map(([day, group]) => <section className="task-timeline-group" key={day}>
      <h3>{day ? niceDay(day, user.preference?.language, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' }) : t('No due date')}</h3>
      <ul className="task-list">{group.map(row => renderRow(row, group))}</ul>
    </section>)}</div> : <ul className="task-list">{rows.map(row => renderRow(row, rows))}</ul> : <Empty icon={ClipboardList} title={q ? t('No matching records') : view === 'today' ? t('No tasks due today') : t('No tasks in this view')} action={view !== 'archived' && <Button size="sm" variant="outline" onClick={() => openEditor({ resource: 'tasks', defaults: { project_id: project } })}><Plus size={15} /> {t('New task')}</Button>} />}
    <Pagination result={list.data} onPage={value => { setPage(value); setSelected([]) }} />
    {movingTask && <Modal open title={t('Move') + ' ' + str(movingTask, 'title')} onClose={() => setMoving(undefined)}>
      <p className="muted small" role="status">{t('Position')} {moveIndex + 1} {t('of')} {moveGroup.length} {board ? t('in this column') : t('on this page')}</p>
      {board && <label className="field task-move-status">{t('Move to column')}
        <select value={str(movingTask, 'status')} disabled={working} onChange={event => {
          void bulk([movingTask.id], 'move', event.target.value).then(() => setMoving(undefined)).catch(error => toast.error(errorText(error)))
        }}>{taskStatuses.map(status => <option key={status} value={status}>{t(label(status))}</option>)}</select>
      </label>}
      <div className="form-footer">
        <Button size="sm" variant="outline" disabled={working || moveIndex <= 0} onClick={() => moveAdjacent(-1)}><ArrowUp size={16} /> {t('Move up')}</Button>
        <Button size="sm" variant="outline" disabled={working || moveIndex >= moveGroup.length - 1} onClick={() => moveAdjacent(1)}><ArrowDown size={16} /> {t('Move down')}</Button>
      </div>
    </Modal>}
    {!!deleting.length && <Confirm title={`${t('Delete')} ${deleting.length} ${t(deleting.length === 1 ? 'task?' : 'tasks?')}`} description={t('This permanently removes the selected tasks.')} close={() => setDeleting([])} action={() => bulk(deleting, 'delete')} />}
  </section>
}
