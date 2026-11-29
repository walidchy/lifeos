import { useAppearance } from '../../lib/appearance'
import { CalendarDays, FolderKanban, LayoutGrid, List, Plus } from 'lucide-react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { Empty, ErrorPage, Loading, PageHeading, Progress, QueryError } from '../../components/common'
import { Button } from '../../components/ui/button'
import { ApiError, niceDay, num, str, useData, type Row } from '../../lib/api'
import { useWorkspace } from '../workspace/context'
import { RecordList } from '../records/RecordList'
import { label } from '../records/schema'
import { TaskList } from '../tasks/Tasks'
import './projects.css'

const statuses = ['planned', 'active', 'completed', 'archived']

export function Projects() {
  const { t, user, openEditor } = useWorkspace()
  const [params, setParams] = useSearchParams()
  const isList = params.get('layout') === 'list'
  const status = statuses.find(value => value === params.get('status')) ?? ''
  function filter(key: string, value: string) {
    const next = new URLSearchParams(params)
    if (value) next.set(key, value)
    else next.delete(key)
    setParams(next, { replace: true })
  }
  return <><PageHeading title={t('Projects')} description={t('Bring related tasks and milestones together.')} actions={<Button onClick={() => openEditor({ resource: 'projects' })}><Plus size={17} /> {t('New project')}</Button>} />
    <div className="project-filters"><label>{t('Status')} <select aria-label={t('Status')} value={status} onChange={event => filter('status', event.target.value)}><option value="">{t('All statuses')}</option>{statuses.map(value => <option key={value} value={value}>{t(label(value))}</option>)}</select></label>
      <div className="view-switch" role="group" aria-label={t('Project presentation')}><button type="button" className="icon-action" aria-label={t('Grid view')} aria-pressed={!isList} onClick={() => filter('layout', '')}><LayoutGrid size={17} /></button><button type="button" className="icon-action" aria-label={t('List view')} aria-pressed={isList} onClick={() => filter('layout', 'list')}><List size={17} /></button></div>
    </div>
    <RecordList key={status} resource="projects" title={t('Project library')} className={isList ? 'project-list' : 'project-gallery'} fixed={{ status: status || undefined }} createDefaults={{ status: 'planned' }} rowContent={row => <>
      <div className="project-glyph"><FolderKanban size={19} aria-hidden="true" /><span className={'pill project-state-' + str(row, 'status')}>{t(label(str(row, 'status')))}</span></div>
      <Link className="record-title" to={'/projects/' + row.id}>{str(row, 'title')}</Link>
      {row.description ? <p className="project-summary muted">{str(row, 'description')}</p> : null}
      <div className="project-progress-label"><span>{t('Project progress')}</span><strong>{num(row, 'progress')}%</strong></div>
      <Progress value={num(row, 'progress')} label={str(row, 'title')} />
      {row.due_on ? <span className="project-deadline muted"><CalendarDays size={14} aria-hidden="true" /> {t('Due')} {niceDay(str(row, 'due_on'), user.preference?.language)}</span> : null}
    </>} />
  </>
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
