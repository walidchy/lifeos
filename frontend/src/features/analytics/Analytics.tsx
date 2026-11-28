import { Activity, CheckCircle2, ChevronLeft, ChevronRight, Clock3, Download, Target } from 'lucide-react'
import { useState } from 'react'
import { Area, AreaChart, Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { toast } from 'sonner'
import { errorText, localDay, money, niceDay, query, saveFile, shiftDay, useData, type FinanceTotals } from '../../lib/api'
import { Empty, Loading, PageHeading, Progress, QueryError } from '../../components/common'
import { Button } from '../../components/ui/button'
import { useWorkspace } from '../workspace/context'

type Report = { from: string; to: string; tasks_due: number; tasks_done: number; study_minutes: number; habits_done: number; habits_scheduled: number; goals_completed: number; budgets: { id: number; category: string; currency: string; amount_minor: number; spent_minor: number }[]; series: { date: string; tasks: number; study_minutes: number; finance: FinanceTotals; activity: number }[] }
export function Analytics() {
  const { user, t } = useWorkspace()
  const [period, setPeriod] = useState('month')
  const [date, setDate] = useState('')
  const [section, setSection] = useState('all')
  const [currency, setCurrency] = useState(user.preference?.currency ?? 'MAD')
  const options = { period, date }
  const result = useData<Report>(query('/analytics', options))
  const lang = user.preference?.language ?? 'en'
  const data = result.data
  const today = localDay(user.preference?.timezone ?? 'UTC')
  const stats = data ? [
    { icon: CheckCircle2, label: 'Task completion', value: data.tasks_due ? Math.round(data.tasks_done / data.tasks_due * 100) + '%' : '0%', detail: `${data.tasks_done} ${t('of')} ${data.tasks_due} ${t('due')}`, tone: 'green' },
    { icon: Clock3, label: 'Study hours', value: new Intl.NumberFormat(lang, { minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(data.study_minutes / 60) + ' h', detail: t('Completed sessions'), tone: 'blue' },
    { icon: Activity, label: 'Habit consistency', value: data.habits_scheduled ? Math.round(data.habits_done / data.habits_scheduled * 100) + '%' : '0%', detail: `${data.habits_done} ${t('of')} ${data.habits_scheduled} ${t('check-ins')}`, tone: 'violet' },
    { icon: Target, label: 'Goals completed', value: data.goals_completed, detail: t('In this period'), tone: 'amber' },
  ] : []
  const currencies = [...new Set([user.preference?.currency ?? 'MAD', ...data?.series.flatMap(row => Object.keys(row.finance)) ?? []])]
  const series = data?.series.map(row => ({ ...row, name: niceDay(row.date, lang, period === 'year' ? { month: 'short' } : { day: 'numeric', month: 'short' }), income: row.finance[currency]?.income ?? 0, expense: row.finance[currency]?.expense ?? 0 })) ?? []
  return <><PageHeading title={t('Analytics')} description={t('Review the records behind your progress.')} actions={<>
    <select aria-label={t('Report to export')} value={section} onChange={event => setSection(event.target.value)}>
      {Object.entries({ all: 'All reports', productivity: 'Productivity', finance: 'Finance', budgets: 'Budgets' }).map(([key, label]) => <option key={key} value={key}>{t(label)}</option>)}
    </select>
    <Button variant="outline" onClick={() => void saveFile(query('/analytics/csv', { ...options, section }), 'lifeos-analytics.csv').catch(error => toast.error(errorText(error)))}><Download size={16} /> {t('Export CSV')}</Button>
  </>} />
    <div className="filter-line analytics-filters"><div className="segmented">{['week', 'month', 'year'].map(item => <button type="button" key={item} aria-pressed={item === period} onClick={() => setPeriod(item)}>{t(item)}</button>)}</div>
      <label>{t('Review date')} <input type="date" value={date || today} max={today} onChange={e => setDate(e.target.value)} /></label>
      <button type="button" className="icon-action" aria-label={t('Previous period')} disabled={!data} onClick={() => data && setDate(shiftDay(data.from, -1))}><ChevronLeft size={18} /></button>
      <button type="button" className="icon-action" aria-label={t('Next period')} disabled={!data || data.to >= today} onClick={() => data && setDate(shiftDay(data.to, 1))}><ChevronRight size={18} /></button>
      <Button type="button" variant="outline" size="sm" onClick={() => setDate('')}>{t('Today')}</Button>
      {data && <span className="muted">{niceDay(data.from, lang)} – {niceDay(data.to, lang)}</span>}</div>
    {result.isPending ? <Loading count={5} /> : result.isError ? <QueryError error={result.error} retry={() => void result.refetch()} /> : <><div className="stat-grid finance-stats">{stats.map(stat => <article key={stat.label} className="stat-card"><span className={'tile-icon ' + stat.tone}><stat.icon size={18} /></span><span className="stat-label">{t(stat.label)}</span><strong>{stat.value}</strong><small>{stat.detail}</small></article>)}</div>
      <div className="dashboard-grid"><section className="panel padded"><h2>{t('Productivity and activity')}</h2>{series.some(row => row.tasks || row.activity) ? <div className="chart"><ResponsiveContainer width="100%" height="100%"><AreaChart data={series}><CartesianGrid stroke="var(--border)" vertical={false} /><XAxis dataKey="name" /><YAxis allowDecimals={false} width={30} /><Tooltip /><Area dataKey="activity" name={t('Activity')} stroke="var(--chart-green)" fill="var(--chart-green)" fillOpacity={0.15} /><Area dataKey="tasks" name={t('Tasks completed')} stroke="var(--chart-blue)" fill="var(--chart-blue)" fillOpacity={0.15} /></AreaChart></ResponsiveContainer></div> : <Empty title={t('No activity in this period')} />}</section>
      <section className="panel padded"><h2>{t('Income and expenses')} <select aria-label={t('Chart currency')} value={currency} onChange={e => setCurrency(e.target.value)}>{currencies.map(code => <option key={code}>{code}</option>)}</select></h2>{series.some(row => row.income || row.expense) ? <div className="chart"><ResponsiveContainer width="100%" height="100%"><BarChart data={series}><CartesianGrid stroke="var(--border)" vertical={false} /><XAxis dataKey="name" /><YAxis width={55} tickFormatter={value => String(Number(value) / 100)} /><Tooltip formatter={value => money(Number(value), currency, lang)} /><Bar name={t('Income')} dataKey="income" fill="var(--chart-green)" /><Bar name={t('Expenses')} dataKey="expense" fill="var(--chart-amber)" /></BarChart></ResponsiveContainer></div> : <Empty title={t('No transactions in this period')} />}</section>
      <section className="panel padded"><h2>{t('Budget performance')}</h2>{data?.budgets.length ? <ul className="dashboard-list progress-list">{data.budgets.map(row => <li key={row.id}><div><strong>{row.category}</strong><Progress label={row.category} value={100 * row.spent_minor / row.amount_minor} /></div><small>{money(row.spent_minor, row.currency, lang)} / {money(row.amount_minor, row.currency, lang)}</small></li>)}</ul> : <Empty title={t('No budgets in this period')} />}</section>
      <section className="panel padded"><h2>{t('Study time')}</h2>{series.some(row => row.study_minutes > 0) ? <div className="chart"><ResponsiveContainer width="100%" height="100%"><BarChart data={series}><CartesianGrid stroke="var(--border)" vertical={false} /><XAxis dataKey="name" /><YAxis width={45} /><Tooltip /><Bar name={t('Study minutes')} dataKey="study_minutes" fill="var(--chart-blue)" radius={[4, 4, 0, 0]} /></BarChart></ResponsiveContainer></div> : <Empty title={t('No study sessions in this period')} />}</section></div>
    </>}
  </>
}
