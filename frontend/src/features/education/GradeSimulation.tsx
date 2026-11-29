import { Calculator } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Button } from '../../components/ui/button'
import { useWorkspace } from '../workspace/context'
import './grade-simulation.css'

export type SimulationCourse = { id: number; title: string; weight: number; points: number }

export function GradeSimulation({ courses, scale }: { courses: SimulationCourse[]; scale: number }) {
  const { t, user } = useWorkspace()
  const [selected, setSelected] = useState<number>()
  const [score, setScore] = useState('')
  const [maximum, setMaximum] = useState(String(scale))
  const [weight, setWeight] = useState('1')
  const course = courses.find(item => item.id === selected) ?? courses[0]
  const earned = Number(score)
  const max = Number(maximum)
  const coefficient = Number(weight)
  const valid = score !== '' && Number.isFinite(earned) && Number.isFinite(max) && Number.isFinite(coefficient)
    && max > 0 && earned >= 0 && earned <= max && coefficient > 0
  const predicted = course && valid ? (course.points + earned / max * coefficient) / (course.weight + coefficient) * scale : null
  const format = new Intl.NumberFormat(user.preference?.language, { maximumFractionDigits: 2 })
  return <section className="panel padded grade-simulation" aria-labelledby="grade-simulation-heading">
    <h2 id="grade-simulation-heading"><Calculator size={19} /> {t('Grade simulator')}</h2>
    {course ? <>
      <p className="muted">{t('See how a future assessment could change your course average.')}</p>
      <div className="grade-simulation-fields">
        <label className="field field-full">{t('Course')}<select aria-label={t('Course')} value={course.id} onChange={event => setSelected(Number(event.target.value))}>{courses.map(item => <option key={item.id} value={item.id}>{item.title}</option>)}</select></label>
        <label className="field">{t('Expected score')}<input type="number" step="any" min={0} max={max > 0 ? max : undefined} value={score} onChange={event => setScore(event.target.value)} /></label>
        <label className="field">{t('Maximum score')}<input type="number" step="any" min={0.01} value={maximum} onChange={event => setMaximum(event.target.value)} /></label>
        <label className="field">{t('Assessment weight')}<input type="number" step="any" min={0.01} value={weight} onChange={event => setWeight(event.target.value)} /></label>
      </div>
      <dl className="grade-simulation-result" aria-live="polite">
        <div><dt>{t('Current course average')}</dt><dd>{course.weight ? `${format.format(course.points / course.weight * scale)} / ${format.format(scale)}` : t('No grades recorded')}</dd></div>
        <div><dt>{t('Projected course average')}</dt><dd>{predicted === null ? '—' : `${format.format(predicted)} / ${format.format(scale)}`}</dd></div>
      </dl>
      {score !== '' && !valid && <p className="form-error" role="status">{t('Enter a score between zero and the maximum, with a positive assessment weight.')}</p>}
    </> : <><p className="muted">{t('Add a course to calculate a projected average.')}</p><Button variant="outline" size="sm" asChild><Link to="/education/courses">{t('Courses')}</Link></Button></>}
  </section>
}
