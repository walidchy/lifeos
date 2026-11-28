import { useAppearance } from '../../lib/appearance'
import { FolderKanban, Plus } from 'lucide-react'
import { Link, useParams } from 'react-router-dom'
import { Empty, ErrorPage, Loading, PageHeading, Progress, QueryError } from '../../components/common'
import { Button } from '../../components/ui/button'
import { ApiError, niceDay, num, str, useData, type Row } from '../../lib/api'
import { useWorkspace } from '../workspace/context'
import { RecordList } from '../records/RecordList'
import { label } from '../records/schema'
import { TaskList } from '../tasks/Tasks'

export function Projects() {
  const { t, openEditor } = useWorkspace()
  return <><PageHeading title={t('Projects')} description={t('Bring related tasks and milestones together.')} actions={<Button onClick={() => openEditor({ resource: 'projects' })}><Plus size={17} /> {t('New project')}</Button>} />
    <RecordList resource="projects" rowContent={row => <><Link className="record-title" to={'/projects/' + row.id}><FolderKanban size={16} /> {str(row, 'title')}</Link><span className="record-meta">{t(label(str(row, 'status')))} · {num(row, 'progress')}{t('% complete')}</span><Progress value={num(row, 'progress')} label={str(row, 'title')} /></>} />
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
    <section className="panel padded section-gap"><div className="filter-line"><span className="pill">{t(label(str(project, 'status')))}</span><span className={'pill priority-' + project.priority}>{t(label(str(project, 'priority')))}</span>{project.start_on ? <span>{t('Started')} {niceDay(str(project, 'start_on'), user.preference?.language)}</span> : null}{project.due_on ? <span>{t('Due')} {niceDay(str(project, 'due_on'), user.preference?.language)}</span> : null}<strong>{num(project, 'progress')}{t('% complete')}</strong></div><Progress value={num(project, 'progress')} label={t('Project progress')} />
    {Array.isArray(project.links) && <ul className="external-links">{project.links.map(link => <li key={link}><a href={link} target="_blank" rel="noreferrer">{link}</a></li>)}</ul>}</section>
    <div className="section-gap">{!user.preference?.modules || user.preference.modules.includes('tasks') ? <TaskList project={project.id} /> : <section className="panel"><Empty title={t('Tasks module is disabled')} action={<Button asChild variant="outline"><Link to="/settings">{t('Open settings')}</Link></Button>} /></section>}</div>
    <RecordList resource="milestones" title={t('Milestone timeline')} fixed={{ project_id: project.id }} search={false} rowContent={row => <><span className="record-title"><span className={'timeline-dot' + (row.completed ? ' complete' : '')} />{str(row, 'title')}</span><span className="record-meta">{[row.due_on && niceDay(str(row, 'due_on'), user.preference?.language), t(row.completed ? 'Completed' : 'Open')].filter(Boolean).join(' · ')}</span></>} />
  </>
}
