import { BookOpen, Clock3, GraduationCap } from 'lucide-react'
import { Link, NavLink } from 'react-router-dom'
import { Empty, Loading, PageHeading, Progress, QueryError } from '../../components/common'
import { localDay, niceDay, num, str, toDate, useData, useList } from '../../lib/api'
import { Button } from '../../components/ui/button'
import { useWorkspace } from '../workspace/context'
import { recordPath } from '../workspace/navigation'
import { RecordList } from '../records/RecordList'
import { dayNames } from '../records/schema'
import { Timetable } from './Timetable'
import { GradeSimulation, type SimulationCourse } from './GradeSimulation'
import { StudyObjectives } from './StudyObjectives'

const sections = [['Overview', ''], ['Courses', 'courses'], ['Classes', 'classes'], ['Exams', 'exams'], ['Assignments', 'assignments'], ['Grades', 'grades'], ['Study planner', 'study-sessions'], ['Academic years', 'academic-years'], ['Semesters', 'semesters'], ['Professors', 'professors']]
type GradeSummary = { average: number | null; scale: number; courses: { id: number; title: string; average: number }[]; simulation_courses: SimulationCourse[] }
export function Education({ page = '' }: { page?: string }) {
  const { user, t, openEditor } = useWorkspace()
  const grades = useData<GradeSummary>('/grade-summary', page === '' || page === 'grades')
  const study = useData<{ study_minutes: number; series: { date: string; study_minutes: number }[] }>('/analytics?period=week', page === '' || page === 'study-sessions')
  const exams = useList('/exams?upcoming=1&limit=6', page === '')
  const planned = useList('/study-sessions?upcoming=1&limit=8', page === 'study-sessions')
  const locale = user.preference?.language ?? 'en'
  const today = localDay(user.preference?.timezone ?? 'UTC')
  const countdown = (date: string) => Math.round((toDate(date).getTime() - toDate(today).getTime()) / 86400000)
  const summary = grades.data
  const upcoming = exams.data?.data ?? []
  const studyPanel = <section className="panel padded"><h2><Clock3 size={18} /> {t('Weekly study')}</h2>{study.isPending ? <Loading count={2} /> : study.isError ? <QueryError error={study.error} retry={() => void study.refetch()} /> : <><p className="large-number">{new Intl.NumberFormat(locale, { minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(study.data.study_minutes / 60)} h</p><ol className="week-bars">{study.data.series.map(row => <li key={row.date} aria-current={row.date === today ? 'date' : undefined}><b>{row.study_minutes || ''}</b><i style={{ height: 100 * row.study_minutes / Math.max(60, ...study.data.series.map(item => item.study_minutes)) + '%' }} aria-hidden="true" /><span>{niceDay(row.date, locale, { weekday: 'short' })}<small className="sr-only"> {row.study_minutes} min</small></span></li>)}</ol></>}</section>
  const gradePanel = <section className="panel padded"><h2><GraduationCap size={19} /> {t('Weighted average')}</h2>{grades.isPending ? <Loading count={2} /> : grades.isError ? <QueryError error={grades.error} retry={() => void grades.refetch()} /> : summary?.average != null ? <><p className="large-number">{summary.average} / {summary.scale}</p><ul className="dashboard-list progress-list course-bars">{summary.courses.map(course => <li key={course.id}><div><span>{course.title}</span><Progress value={100 * course.average / summary.scale} label={course.title} /></div><strong>{course.average}</strong></li>)}</ul></> : <Empty icon={GraduationCap} title={t('No grades recorded')} description={t('Course coefficients are included when calculating your weighted average.')} />}</section>
  return <><PageHeading title={t('Education')} description={t('Plan revision, track your courses, and review your results.')} />
    <nav className="tabs subnav" aria-label={t('Education')}>{sections.map(([name, slug]) => <NavLink end to={'/education' + (slug ? '/' + slug : '')} key={slug}>{t(name)}</NavLink>)}</nav>
    {page === '' ? <div className="dashboard-grid education-overview">
      {gradePanel}{studyPanel}
      <section className="panel padded"><h2><BookOpen size={19} /> {t('Upcoming exams')}</h2>{exams.isPending ? <Loading count={2} /> : exams.isError ? <QueryError error={exams.error} retry={() => void exams.refetch()} /> : upcoming.length ? <ul className="dashboard-list">{upcoming.map(row => <li key={row.id}><span className="date-chip">{niceDay(str(row, 'due_on'), locale)}</span><span className="item-title">{str(row, 'title')}</span><span className="pill">{countdown(str(row, 'due_on'))} {t('days')}</span></li>)}</ul> : <Empty title={t('No upcoming exams')} />}</section>
    </div> : <>
      {page === 'grades' && <div className="section-gap dashboard-grid">{gradePanel}{summary && <GradeSimulation courses={summary.simulation_courses} scale={summary.scale} />}</div>}
      {page === 'classes' && <Timetable />}
      {page === 'study-sessions' && <div className="dashboard-grid section-gap">{studyPanel}
        <StudyObjectives />
        <section className="panel padded" aria-label={t('Upcoming study sessions')}>
          <h2>{t('Upcoming study sessions')}</h2>
          {planned.isPending ? <Loading count={2} /> : planned.isError ? <QueryError error={planned.error} retry={() => void planned.refetch()} /> :
            planned.data.data.length ? <ul className="dashboard-list">{planned.data.data.map(row => <li key={row.id} className="timetable-row">
              <div className="item-title"><Link to={recordPath('study-sessions', row.id)}>{str(row, 'title')}</Link><span className="record-meta">{str(row, 'course_title')}</span></div>
              <span className="muted">{niceDay(str(row, 'due_on'), locale)} · {num(row, 'minutes')} {t('min')}</span>
            </li>)}</ul> : <Empty title={t('No study sessions planned.')} />}
        </section>
      </div>}
      <RecordList key={page} resource={page} rowContent={row => {
        const day = str(row, 'due_on')
        const bits = [str(row, 'course_title'), day && niceDay(day, locale), row.completed != null ? t(row.completed ? 'Completed' : 'Planned') : '', page === 'exams' && day && !row.completed && countdown(day) >= 0 && countdown(day) + ' ' + t('days to go'), page === 'classes' && t(dayNames[num(row, 'weekday') - 1]) + ' ' + str(row, 'starts_time').slice(0, 5) + '–' + str(row, 'ends_time').slice(0, 5), page === 'grades' && str(row, 'score') + ' / ' + str(row, 'maximum'), row.minutes && row.minutes + ' min', row.location]
        return <>
          <span className="record-title">{str(row, 'title')}</span><span className="record-meta">{bits.filter(Boolean).join(' · ')}</span>
          {row.description && <p className="record-note">{String(row.description)}</p>}
          {Array.isArray(row.links) && <ul className="external-links">{row.links.map(link => <li key={link}><a href={link} target="_blank" rel="noreferrer">{link}</a></li>)}</ul>}
          {page === 'courses' && <Link className="text-link" to={'/notes?course_id=' + row.id}>{t('Course notes')}</Link>}
          {page === 'exams' && !row.completed && day >= today && <Button size="sm" variant="outline" onClick={() => openEditor({
            resource: 'study-sessions', defaults: { title: str(row, 'title'), course_id: num(row, 'course_id'), completed: false },
          })}>{t('Plan revision')}</Button>}
        </>
      }} />
    </>}
  </>
}
