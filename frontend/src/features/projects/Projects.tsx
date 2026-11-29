import { useAppearance } from '../../lib/appearance'
import { CalendarDays, Columns3, Edit3, FolderKanban, LayoutGrid, List, Plus, Search } from 'lucide-react'
import { useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { Empty, ErrorPage, Loading, PageHeading, Pagination, Progress, QueryError } from '../../components/common'
import { Button } from '../../components/ui/button'
import { api, ApiError, errorText, niceDay, num, query, str, useData, useList, type Row } from '../../lib/api'
import { useWorkspace } from '../workspace/context'
import { RecordList } from '../records/RecordList'
import { label } from '../records/schema'
import { TaskList } from '../tasks/Tasks'
import './projects.css'

const statuses = ['planned', 'active', 'completed', 'archived'] as const
type Status = typeof statuses[number]

export function Projects() {
  const { t, openEditor } = useWorkspace()
  const [params, setParams] = useSearchParams()
  const layout = params.get('layout') ?? ''
  const status = statuses.find(value => value === params.get('status')) ?? ''
  function filter(key: string, value: string) {
    const next = new URLSearchParams(params)
    if (value) next.set(key, value)
    else next.delete(key)
    setParams(next, { replace: true })
  }
  return <><PageHeading title={t('Projects')} description={t('Bring related tasks and milestones together.')} actions={<Button onClick={() => openEditor({ resource: 'projects' })}><Plus size={17} /> {t('New project')}</Button>} />
    <div className="project-filters"><label>{t('Status')} <select aria-label={t('Status')} value={status} onChange={event => filter('status', event.target.value)}><option value="">{t('All statuses')}</option>{statuses.map(value => <option key={value} value={value}>{t(label(value))}</option>)}</select></label>
      <div className="view-switch" role="group" aria-label={t('Project presentation')}>
        {([['', 'Grid view', LayoutGrid], ['list', 'List view', List], ['board', 'Kanban board', Columns3]] as const).map(([value, name, Icon]) =>
          <button type="button" key={name} className="icon-action" aria-label={t(name)} aria-pressed={layout === value} onClick={() => filter('layout', value)}><Icon size={17} /></button>)}
      </div>
    </div>
    {layout === 'board' ? <ProjectBoard status={status} search={params.get('q') ?? ''} setSearch={value => filter('q', value)} />
      : <RecordList key={status} resource="projects" title={t('Project library')} className={layout === 'list' ? 'project-list' : 'project-gallery'} fixed={{ status: status || undefined }} createDefaults={{ status: status || 'planned' }} rowContent={row => <ProjectCard row={row} />} />}
  </>
}

function ProjectCard({ row, showStatus = true }: { row: Row; showStatus?: boolean }) {
  const { t, user } = useWorkspace()
  const title = str(row, 'title')
  return <>
    {showStatus && <div className="project-glyph"><FolderKanban size={19} aria-hidden="true" /><span className={'pill project-state-' + str(row, 'status')}>{t(label(str(row, 'status')))}</span></div>}
    <Link className="record-title" to={'/projects/' + row.id}>{title}</Link>
    {row.description ? <p className="project-summary muted">{str(row, 'description')}</p> : null}
    <div className="project-progress-label"><span>{t('Project progress')}</span><strong>{num(row, 'progress')}%</strong></div>
    <Progress value={num(row, 'progress')} label={title} />
    {row.due_on ? <span className="project-deadline muted"><CalendarDays size={14} aria-hidden="true" /> {t('Due')} {niceDay(str(row, 'due_on'), user.preference?.language)}</span> : null}
  </>
}

function ProjectBoard({ status, search, setSearch }: { status: Status | ''; search: string; setSearch: (value: string) => void }) {
  const { t } = useWorkspace()
  const cache = useQueryClient()
  const [dragging, setDragging] = useState<Row>()
  const [pending, setPending] = useState<number[]>([])
  const visible = status ? [status] : statuses

  async function move(row: Row, target: Status) {
    if (row.status === target || pending.includes(row.id)) return
    setPending(ids => [...ids, row.id])
    try {
      await api('/projects/' + row.id, 'PUT', { status: target })
      await cache.invalidateQueries({ predicate: entry => entry.queryKey[0] !== '/me' })
      toast.success(t('Project moved.'))
    } catch (error) { toast.error(errorText(error)) }
    finally { setPending(ids => ids.filter(id => id !== row.id)) }
  }

  return <section className="projects-board" aria-label={t('Project board')}>
    <label className="inline-search project-board-search"><Search size={16} aria-hidden="true" /><input type="search" aria-label={t('Search projects')} placeholder={t('Search projects')} value={search} maxLength={120} onChange={event => setSearch(event.target.value)} /></label>
    <div className="project-columns">{visible.map(key => <ProjectColumn key={key + ':' + search} status={key} search={search} pending={pending} dragging={dragging} setDragging={setDragging} move={move} />)}</div>
  </section>
}

function ProjectColumn({ status, search, pending, dragging, setDragging, move }: {
  status: Status; search: string; pending: number[]; dragging?: Row; setDragging: (row?: Row) => void; move: (row: Row, status: Status) => Promise<void>;
}) {
  const { t, openEditor } = useWorkspace()
  const [page, setPage] = useState(1)
  const list = useList(query('/projects', { status, q: search, page, limit: 10 }))
  const title = t(label(status))
  const droppable = dragging && dragging.status !== status
  return <section className="panel project-column" aria-labelledby={'project-column-' + status} data-drop-ready={droppable ? true : undefined}
    onDragOver={event => { if (droppable) { event.preventDefault(); event.dataTransfer.dropEffect = 'move' } }}
    onDrop={event => { if (droppable) { event.preventDefault(); void move(dragging, status); setDragging(undefined) } }}>
    <div className="panel-heading"><h2 id={'project-column-' + status}>{title}</h2><Button variant="ghost" size="sm" aria-label={t('New project') + ' · ' + title} onClick={() => openEditor({ resource: 'projects', defaults: { status } })}><Plus size={16} /></Button></div>
    {list.isPending ? <Loading count={2} /> : list.isError ? <QueryError error={list.error} retry={() => void list.refetch()} /> : <>
      {list.data.data.length ? <ul className="project-cards">{list.data.data.map(row => <li key={row.id} className="project-board-card" draggable={!pending.includes(row.id)} onDragStart={event => {
        event.dataTransfer.setData('text/plain', String(row.id)); event.dataTransfer.effectAllowed = 'move'; setDragging(row)
      }} onDragEnd={() => setDragging(undefined)}>
        <ProjectCard row={row} showStatus={false} />
        <div className="project-card-actions">
          <select aria-label={t('Move project') + ' · ' + str(row, 'title')} disabled={pending.includes(row.id)} value={status} onChange={event => void move(row, event.target.value as Status)}>{statuses.map(key => <option key={key} value={key}>{t(label(key))}</option>)}</select>
          <button className="icon-action" type="button" aria-label={t('Edit') + ' ' + str(row, 'title')} onClick={() => openEditor({ resource: 'projects', row })}><Edit3 size={16} /></button>
        </div>
      </li>)}</ul> : <p className="muted small project-column-empty">{t(search ? 'No matching records' : 'No projects in this status')}</p>}
      <Pagination result={list.data} onPage={setPage} />
    </>}
  </section>
}
export function Project() {
  const { t } = useAppearance()

  const { id } = useParams()
  const { openEditor, user } = useWorkspace()
  const data = useData<Row>('/projects/' + id, /^\d+$/.test(id ?? ''))
  if (!/^\d+$/.test(id ?? '')) return <ErrorPage />
  if (data.isPending) return <Loading />
  if (data.isError) return data.error instanceof ApiError && data.error.status === 404 ? <ErrorPage /> : <QueryError error={data.error} retry={() => void data.refetch()} />
  const project = data.data
  return <><Link to="/projects" className="text-link">{t('All projects')}</Link><PageHeading title={str(project, 'title')} description={str(project, 'description')} actions={<Button variant="outline" onClick={() => openEditor({ resource: 'projects', row: project })}>{t('Edit project')}</Button>} />
    <section className="panel padded section-gap project-overview"><div><span className={'pill project-state-' + str(project, 'status')}>{t(label(str(project, 'status')))}</span><h2>{t('Project progress')}</h2><strong className="large-number">{num(project, 'progress')}%</strong><Progress value={num(project, 'progress')} label={t('Project progress')} /></div><dl>
      <div><dt>{t('Priority')}</dt><dd><span className={'pill priority-' + project.priority}>{t(label(str(project, 'priority')))}</span></dd></div>
      {project.start_on ? <div><dt>{t('Started')}</dt><dd>{niceDay(str(project, 'start_on'), user.preference?.language)}</dd></div> : null}
      {project.due_on ? <div><dt>{t('Due')}</dt><dd>{niceDay(str(project, 'due_on'), user.preference?.language)}</dd></div> : null}
    </dl>
    {Array.isArray(project.links) && <ul className="external-links">{project.links.map(link => <li key={link}><a href={link} target="_blank" rel="noreferrer">{link}</a></li>)}</ul>}</section>
    <div className="section-gap">{!user.preference?.modules || user.preference.modules.includes('tasks') ? <TaskList key={project.id} project={project.id} /> : <section className="panel"><Empty title={t('Tasks module is disabled')} action={<Button asChild variant="outline"><Link to="/settings">{t('Open settings')}</Link></Button>} /></section>}</div>
    <RecordList className="milestone-list" resource="milestones" title={t('Milestone timeline')} fixed={{ project_id: project.id }} search={false} rowContent={row => <><span className="record-title"><span className={'timeline-dot' + (row.completed ? ' complete' : '')} />{str(row, 'title')}</span><span className="record-meta">{[row.due_on && niceDay(str(row, 'due_on'), user.preference?.language), t(row.completed ? 'Completed' : 'Open')].filter(Boolean).join(' · ')}</span></>} />
  </>
}
