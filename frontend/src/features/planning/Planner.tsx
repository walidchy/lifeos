import { useState, type FormEvent } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { Link, useSearchParams } from 'react-router-dom'
import { Empty, Loading, PageHeading, QueryError } from '../../components/common'
import { Button } from '../../components/ui/button'
import { api, errorText, money, niceDay, query, useData, type CalendarItem, type FinanceTotals } from '../../lib/api'
import { useWorkspace } from '../workspace/context'
import { moduleKeys, recordPath } from '../workspace/navigation'
import { label } from '../records/schema'
import './planner.css'

type Entry = { priorities: string[]; notes: string | null; reflection: string | null }
type Day = { timeline: CalendarItem[]; tasks: CalendarItem[]; habits: CalendarItem[]; deadlines: CalendarItem[]; next_tasks: (Task & { due_on: string; priority: string })[] }
type Task = { id: number; title: string; due_on: string | null }
type Week = {
  completed: Task[]; completed_count: number; missed: Task[]; missed_count: number; habits_done: number; habits_scheduled: number;
  study_minutes: number; timed_study_minutes: number; finance: FinanceTotals; goals: { id: number; title: string; unit: string | null; value: string | number }[];
  suggestions: string[];
}
type Plan = { today: string; from: string; to: string; entry: Entry }
const periodTitles = { day: 'Daily planner', week: 'Weekly review', month: 'Monthly review', year: 'Yearly review' } as const
type Period = keyof typeof periodTitles
const dateOptions: Intl.DateTimeFormatOptions = { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }

export function Planner({ period: view }: { period: 'day' | 'week' }) {
  const { user, t } = useWorkspace()
  const [params, setParams] = useSearchParams()
  const selected = params.get('date') ?? ''
  const chosen = params.get('period')
  const period = view === 'day' ? 'day' : chosen === 'month' || chosen === 'year' ? chosen : 'week'
  const path = query('/planning/' + period, { date: selected })
  const result = useData<Plan & (Day | Week)>(path)
  const data = result.data
  const review = period !== 'day'
  const language = user.preference?.language

  return <>
    <PageHeading title={t(periodTitles[period])} description={t(review ? 'Review your progress and decide what to carry forward.' : 'Put your priorities, schedule, and notes in one place.')} />
    <div className="planner-toolbar">
      <nav className="tabs" aria-label={t('Planning views')}>
        {(Object.entries(periodTitles) as [Period, typeof periodTitles[Period]][]).map(([key, title]) => <Link key={key}
          className={key === period ? 'active' : undefined} aria-current={key === period ? 'page' : undefined}
          to={query(key === 'day' ? '/planner' : '/planner/review', { date: selected, period: key === 'month' || key === 'year' ? key : undefined })}>{t(title)}</Link>)}
      </nav>
      <label className="field">{t(period === 'week' ? 'Date in review week' : review ? 'Date in review period' : 'Plan date')}
        <input type="date" value={selected || data?.today || ''} max={data?.today} onChange={event => {
          const next = new URLSearchParams(params)
          if (event.target.value) next.set('date', event.target.value); else next.delete('date')
          setParams(next)
        }} />
      </label>
    </div>
    {result.isPending ? <Loading count={3} /> : result.isError || !data ? <QueryError error={result.error} retry={() => void result.refetch()} /> : <>
      <p className="muted planner-range">
        {niceDay(data.from, language, dateOptions)}{review && ' – ' + niceDay(data.to, language, dateOptions)}
      </p>
      <div className="dashboard-grid planner-grid">
        <PlanForm key={period + data.from} period={period} data={data} path={path} />
        {'timeline' in data ? <DailySchedule data={data} /> : <ReviewSummary data={data} weekly={period === 'week'} />}
      </div>
    </>}
  </>
}

function PlanForm({ period, data, path }: { period: Period; data: Plan; path: string }) {
  const { t } = useWorkspace()
  const cache = useQueryClient()
  const [entry, setEntry] = useState(data.entry)
  const [busy, setBusy] = useState(false)
  const [feedback, setFeedback] = useState({ text: '', error: false })
  const review = period !== 'day'
  const titles = { day: 'Morning plan', week: 'Weekly reflection', month: 'Monthly reflection', year: 'Yearly reflection' } as const

  function edit(value: Partial<Entry>) {
    setEntry(current => ({ ...current, ...value }))
    setFeedback({ text: '', error: false })
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setBusy(true)
    setFeedback({ text: '', error: false })
    try {
      const route = query('/planning/' + period, { date: data.from })
      const reflection = entry.reflection?.trim() || null
      const body = review ? { reflection } : { reflection, notes: entry.notes?.trim() || null, priorities: entry.priorities.map(value => value.trim()).filter(Boolean) }
      const response = await api<{ data: Entry }>(route, 'PUT', body)
      cache.setQueryData<Plan>([path], current => current && { ...current, entry: response.data })
      if (!review) void cache.invalidateQueries({ queryKey: ['/dashboard'] })
      setEntry(response.data)
      setFeedback({ text: t('Plan saved.'), error: false })
    } catch (error) {
      setFeedback({ text: errorText(error), error: true })
    } finally {
      setBusy(false)
    }
  }

  return <section className="panel padded" aria-labelledby="planner-form-title">
    <h2 id="planner-form-title">{t(titles[period])}</h2>
    <form className="stack-form" onSubmit={save}>
      <fieldset className="planner-form-fields" disabled={busy}>
        {!review && <>
          {(['First priority', 'Second priority', 'Third priority'] as const).map((label, index) => <label className="field" key={label}>{t(label)}
            <input maxLength={160} value={entry.priorities[index] ?? ''} onChange={event => edit({
              priorities: Array.from({ length: 3 }, (_, position) => position === index ? event.target.value : entry.priorities[position] ?? ''),
            })} />
          </label>)}
          <label className="field">{t('Quick notes')}<textarea rows={4} maxLength={4000} value={entry.notes ?? ''} onChange={event => edit({ notes: event.target.value })} /></label>
          <h3 className="planner-reflection-title">{t('Evening reflection')}</h3>
        </>}
        <label className="field">{t(period === 'week' ? 'What will you do differently next week?' : review ? 'What will you carry into the next period?' : 'End-of-day review')}
          <textarea rows={5} maxLength={6000} value={entry.reflection ?? ''} onChange={event => edit({ reflection: event.target.value })} />
        </label>
        <Button>{t(busy ? 'Saving…' : review ? 'Save reflection' : 'Save daily plan')}</Button>
      </fieldset>
      {feedback.text && <p className={feedback.error ? 'form-error' : 'muted'} role={feedback.error ? 'alert' : 'status'}>{feedback.text}</p>}
    </form>
  </section>
}

function DailySchedule({ data }: { data: Day }) {
  const { user, t } = useWorkspace()
  const locale = user.preference?.language
  const time = new Intl.DateTimeFormat(locale, { hour: 'numeric', minute: '2-digit', timeZone: user.preference?.timezone ?? 'UTC' })
  const groups = [
    { title: 'Daily timeline', data: data.timeline, empty: 'Nothing on the timeline.', format: (item: CalendarItem) => item.all_day ? t('All day') : time.format(new Date(item.starts_at)) },
    { title: 'Tasks due', data: data.tasks, empty: 'No tasks due on this date.' },
    { title: 'Scheduled habits', data: data.habits, empty: 'No habits scheduled on this date.' },
    { title: 'Deadlines in the next 7 days', data: data.deadlines, empty: 'No upcoming deadlines.', format: (item: CalendarItem) => niceDay(item.local_date, locale) },
  ]
  return <div className="planner-stack">
    {data.next_tasks.length > 0 && <section className="panel" aria-label={t('Suggested task priorities')}>
      <div className="panel-heading"><h2>{t('Suggested task priorities')}</h2></div>
      <ul className="dashboard-list planner-list">{data.next_tasks.map(task => <li key={task.id}>
        <Link className="item-title" to={recordPath('tasks', task.id)}>{task.title}</Link>
        <span className="muted">{niceDay(task.due_on, locale)} · {t(label(task.priority))}</span>
      </li>)}</ul>
    </section>}
    {groups.map(group => <section className="panel" key={group.title} aria-label={t(group.title)}>
    <div className="panel-heading"><h2>{t(group.title)}</h2></div>
    {group.data.length ? <ul className="dashboard-list planner-list">{group.data.map(item => <li key={item.uid}>
      <div className="item-title">{item.projected ? item.title : <Link to={recordPath(item.source, item.id)}>{item.title}</Link>}</div>
      <div className="planner-badges">
        {item.completed && <span className="pill">{t('Completed')}</span>}
        {item.projected && <span className="pill">{t('Expected')}</span>}
        {group.format && <span className="muted">{group.format(item)}</span>}
      </div>
    </li>)}</ul> : <Empty title={t(group.empty)} />}
  </section>)}</div>
}

function ReviewSummary({ data, weekly }: { data: Week; weekly: boolean }) {
  const { user, t } = useWorkspace()
  const language = user.preference?.language ?? 'en'
  const modules = user.preference?.modules ?? moduleKeys
  const sections = [
    { title: 'Completed tasks', count: data.completed_count, rows: data.completed, empty: weekly ? 'No tasks completed this week.' : 'No tasks completed in this period.' },
    { title: 'Missed task deadlines', count: data.missed_count, rows: data.missed, empty: weekly ? 'No task deadlines missed this week.' : 'No task deadlines missed in this period.' },
  ]
  return <div className="planner-stack">
    {modules.includes('tasks') && sections.map(section => <section className="panel" key={section.title} aria-label={t(section.title)}>
      <div className="panel-heading"><h2>{t(section.title)}</h2><span className="pill">{section.count}</span></div>
      {section.rows.length ? <ul className="dashboard-list planner-list">{section.rows.map(task => <li key={task.id}>
        <Link className="item-title" to={recordPath('tasks', task.id)}>{task.title}</Link>
        {task.due_on && <span className="muted">{niceDay(task.due_on, language)}</span>}
      </li>)}</ul> : <Empty title={t(section.empty)} />}
      {section.count > section.rows.length && <div className="panel-heading"><Link to="/tasks">{t('View all tasks')}</Link></div>}
    </section>)}
    {(modules.includes('habits') || modules.includes('education')) && <section className="panel padded" aria-label={t('Habits and study')}>
      <h2>{t('Habits and study')}</h2>
      <dl className="planner-totals">
        {modules.includes('habits') && <div><dt>{t('Habit check-ins completed')}</dt><dd>{data.habits_done} / {data.habits_scheduled}</dd></div>}
        {modules.includes('education') && <>
          <div><dt>{t('Logged study')}</dt><dd>{data.study_minutes} {t('min')}</dd></div>
          <div><dt>{t('Timed study')}</dt><dd>{data.timed_study_minutes} {t('min')}</dd></div>
        </>}
      </dl>
    </section>}
    {modules.includes('finance') && <section className="panel padded" aria-label={t('Financial summary')}>
      <h2>{t('Financial summary')}</h2>
      {Object.entries(data.finance).length ? <dl className="planner-totals">
        {Object.entries(data.finance).map(([currency, totals]) => <div key={currency}>
          <dt>{currency}</dt><dd>{t('Income')} {money(totals.income, currency, language)} · {t('Expenses')} {money(totals.expense, currency, language)}</dd>
        </div>)}
      </dl> : <p className="muted">{t('No transactions in this period')}</p>}
    </section>}
    {modules.includes('goals') && <section className="panel" aria-label={t(weekly ? 'Goal progress this week' : 'Goal progress in this period')}>
      <div className="panel-heading"><h2>{t(weekly ? 'Goal progress this week' : 'Goal progress in this period')}</h2></div>
      {data.goals.length ? <ul className="dashboard-list planner-list">{data.goals.map(goal => <li key={goal.id}>
        <Link className="item-title" to={recordPath('goals', goal.id)}>{goal.title}</Link>
        <span className="muted">{new Intl.NumberFormat(language).format(Number(goal.value))}{goal.unit && ' ' + goal.unit}</span>
      </li>)}</ul> : <Empty title={t(weekly ? 'No goal progress recorded this week.' : 'No goal progress recorded in this period.')} />}
    </section>}
    <section className="panel padded" aria-label={t(weekly ? 'Suggestions for next week' : 'Suggestions for the next period')}>
      <h2>{t(weekly ? 'Suggestions for next week' : 'Suggestions for the next period')}</h2>
      {data.suggestions.length ? <ul className="planner-suggestions">{data.suggestions.map(item => <li key={item}>{t(item)}</li>)}</ul> : <p className="muted">{t(weekly ? 'Use your reflection to choose a priority for next week.' : 'Use your reflection to choose a priority for the next period.')}</p>}
    </section>
  </div>
}
