import { Activity, ArrowDownLeft, ArrowUpRight, CalendarDays, Check, CircleCheck, ClipboardList, FolderKanban, GraduationCap, GripVertical, Plus, SlidersHorizontal, Target, Wallet, type LucideIcon } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { api, errorText, localDay, money, niceDay, num, str, useData, type CalendarItem, type FinanceTotals, type Habit, type Row, type User } from '../../lib/api'
import { Button } from '../../components/ui/button'
import { Modal } from '../../components/ui/dialog'
import { Empty, Loading, Progress, QueryError } from '../../components/common'
import { useWorkspace } from '../workspace/context'
import { moduleKeys, recordPath, widgetLabels } from '../workspace/navigation'
import { label, schemas } from '../records/schema'
import { HabitCheckIn } from '../habits/HabitCheckIn'

type DashboardData = {
  date: string; local_hour: number; tasks: Row[]; task_count: number; tasks_done: number; habits: Habit[];
  habits_done: number; events: CalendarItem[]; event_count: number; projects: Row[]; project_count: number;
  deadlines: CalendarItem[]; goals: Row[]; activity: { resource: string; resource_id: number; action: string; title: string | null; created_at: string }[];
  finance: { monthly: FinanceTotals; previous: FinanceTotals; balances: Record<string, number> };
}
const widgets: Record<string, { icon: LucideIcon; to?: string; tone: string }> = {
  tasks: { icon: ClipboardList, to: '/tasks', tone: 'green' },
  habits: { icon: CircleCheck, to: '/habits', tone: 'violet' },
  calendar: { icon: CalendarDays, to: '/calendar', tone: 'blue' },
  finance: { icon: Wallet, to: '/finance', tone: 'amber' },
  projects: { icon: FolderKanban, to: '/projects', tone: 'teal' },
  education: { icon: GraduationCap, to: '/education', tone: 'blue' },
  goals: { icon: Target, to: '/goals', tone: 'violet' },
  activity: { icon: Activity, tone: 'green' },
}

export function Dashboard() {
  const { user, t, openEditor } = useWorkspace()
  const data = useData<DashboardData>('/dashboard')
  const cache = useQueryClient()
  const [customize, setCustomize] = useState(false)
  const [pending, setPending] = useState<string[]>([])
  const [habitEntry, setHabitEntry] = useState<Habit>()
  const enabled = user.preference?.modules ?? moduleKeys
  const visible = (user.preference?.widgets ?? Object.keys(widgets)).filter(key => key === 'activity' || enabled.includes(key))
  const name = (user.preference?.preferred_name || user.name).split(/\s+/)[0]
  const language = user.preference?.language ?? 'en'
  const currency = user.preference?.currency ?? 'MAD'
  const toggle = async (resource: 'tasks' | 'habits', row: Row) => {
    const key = resource + ':' + row.id
    setPending(values => [...values, key])
    try {
      if (resource === 'tasks') {
        await api('/tasks/bulk', 'POST', { ids: [row.id], action: 'move', status: row.status === 'completed' ? 'todo' : 'completed' })
      } else {
        await api('/habits/' + row.id + '/completion', 'PUT', { date: row.date, value: row.today_value == null ? row.target : null })
      }
      await cache.invalidateQueries({ predicate: entry => entry.queryKey[0] !== '/me' })
    } catch (error) { toast.error(errorText(error)) } finally { setPending(values => values.filter(value => value !== key)) }
  }
  if (data.isPending) return <Loading count={6} />
  if (data.isError) return <QueryError error={data.error} retry={() => void data.refetch()} />
  const d = data.data
  const greeting = t(d.local_hour < 12 ? 'Good morning' : d.local_hour < 18 ? 'Good afternoon' : 'Good evening')
  const stats = [
    { key: 'tasks', label: 'Today’s tasks', number: d.tasks_done + ' / ' + d.task_count, count: t('tasks completed'), to: '/tasks?view=today' },
    { key: 'calendar', label: 'Upcoming events', number: d.event_count, count: t('Over the next 14 days'), to: '/calendar' },
    { key: 'habits', label: 'Habit check-in', number: d.habits_done + ' / ' + d.habits.length, count: t('Scheduled today'), to: '/habits' },
    { key: 'projects', label: 'Active projects', number: d.project_count, count: t('Currently in progress'), to: '/projects' },
  ].filter(item => visible.includes(item.key))
  const actions = [
    { key: 'tasks', type: 'tasks', label: 'New task', icon: ClipboardList },
    { key: 'calendar', type: 'events', label: 'New event', icon: CalendarDays },
    { key: 'finance', type: 'transactions', label: 'Add expense', icon: Wallet },
    { key: 'habits', type: 'habits', label: 'New habit', icon: CircleCheck },
  ].filter(item => enabled.includes(item.key))
  const panels: Record<string, ReactNode> = {
    tasks: d.tasks.length ? <ul className="dashboard-list">{d.tasks.map(row => <li key={row.id}>
      <button type="button" className={'round-check' + (row.status === 'completed' ? ' checked' : '')} aria-label={t(row.status === 'completed' ? 'Reopen' : 'Complete') + ' ' + row.title} aria-pressed={row.status === 'completed'} disabled={pending.includes('tasks:' + row.id)} onClick={() => void toggle('tasks', row)}>{row.status === 'completed' && <Check size={14} />}</button>
      <button type="button" className={'item-title' + (row.status === 'completed' ? ' strike' : '')} onClick={() => openEditor({ resource: 'tasks', row })}>{str(row, 'title')}</button>
      <span className={'pill priority-' + row.priority}>{t(label(str(row, 'priority')))}</span>
    </li>)}</ul> : <Empty icon={ClipboardList} title={t('No tasks due today')} description={t('Add a task to plan your day.')} action={<Button variant="outline" size="sm" onClick={() => openEditor({ resource: 'tasks' })}><Plus size={15} /> {t('New task')}</Button>} />,
    habits: d.habits.length ? <ul className="dashboard-list">{d.habits.map(habit => {
      const numeric = habit.kind === 'numeric'
      const done = habit.today_done
      return <li key={habit.id}>
        <button type="button" className={'round-check' + (done ? ' checked' : '')} aria-label={t(numeric ? 'Log habit' : 'Toggle') + ' ' + habit.title} aria-pressed={numeric ? undefined : done} aria-haspopup={numeric ? 'dialog' : undefined} disabled={pending.includes('habits:' + habit.id)} onClick={() => numeric ? setHabitEntry(habit) : void toggle('habits', habit)}>{done ? <Check size={14} /> : numeric ? <Plus size={14} /> : null}</button>
        <span className="item-title">{habit.title}</span><span className="muted small">{numeric ? `${habit.today_value ?? 0} / ${habit.target} ${habit.unit ?? ''}` : `${habit.current_streak} ${t('days in a row')}`}</span>
      </li>
    })}</ul> : <Empty icon={CircleCheck} title={t('No habits scheduled')} description={t('Build a routine one check-in at a time.')} action={<Button variant="outline" size="sm" onClick={() => openEditor({ resource: 'habits' })}><Plus size={15} /> {t('New habit')}</Button>} />,
    calendar: d.events.length ? <EventList events={d.events} /> : <Empty icon={CalendarDays} title={t('Nothing on the calendar')} description={t('Your upcoming events and milestones will appear here.')} action={<Button variant="outline" size="sm" onClick={() => openEditor({ resource: 'events' })}><Plus size={15} /> {t('New event')}</Button>} />,
    finance: <FinanceTile monthly={d.finance.monthly} previous={d.finance.previous} currency={currency} />,
    projects: d.projects.length ? <ul className="dashboard-list progress-list">{d.projects.map(row => <li key={row.id}><div><Link className="item-title" to={'/projects/' + row.id}>{str(row, 'title')}</Link><Progress value={num(row, 'progress')} label={str(row, 'title')} /></div><span>{num(row, 'progress')}%</span></li>)}</ul> : <Empty icon={FolderKanban} title={t('No active projects')} />,
    education: d.deadlines.length ? <EventList events={d.deadlines} /> : <Empty icon={GraduationCap} title={t('No upcoming deadlines')} />,
    goals: d.goals.length ? <ul className="dashboard-list progress-list">{d.goals.map(row => <li key={row.id}><div><Link className="item-title" to={recordPath('goals', row.id)}>{str(row, 'title')}</Link><Progress value={100 * num(row, 'progress') / num(row, 'target')} label={str(row, 'title')} /></div><span>{Math.round(100 * num(row, 'progress') / num(row, 'target'))}%</span></li>)}</ul> : <Empty icon={Target} title={t('No active goals')} />,
    activity: d.activity.length ? <ul className="dashboard-list">{d.activity.map((row, index) => <li key={index}><span className="timeline-dot" /><span className="item-title">{t(label(row.action))} · {row.title ?? t(schemas[row.resource]?.plural ?? label(row.resource))}</span><span className="muted small">{niceDay(row.created_at, language)}</span></li>)}</ul> : <Empty icon={Activity} title={t('No recent activity')} description={t('Your updates will appear here.')} />,
  }
  return <div className="dashboard">
    <div className="dashboard-intro">
      <div><p className="date-label"><CalendarDays size={15} /> {niceDay(d.date, language, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })}</p><h1>{greeting}, {name}.</h1><p>{t('Here’s what’s happening in your life today.')}</p></div>
      <Button variant="outline" onClick={() => setCustomize(true)}><SlidersHorizontal size={16} /> {t('Customize')}</Button>
    </div>
    {!!actions.length && <section className="focus-banner" aria-label={t('Quick actions')}>
      <div className="banner-rings" aria-hidden="true" />
      <div className="banner-content"><h2>{t('Your day, in view.')}</h2>{visible.includes('tasks') && <p>{d.task_count ? d.tasks_done + ' / ' + d.task_count + ' ' + t('tasks completed') : t('Nothing scheduled today.')}</p>}
      <div className="banner-actions">{actions.map(item => <button type="button" key={item.key} onClick={() => openEditor({ resource: item.type })}><item.icon size={15} /> {t(item.label)}</button>)}</div></div>
      <div className="banner-mark" aria-hidden="true"><CircleCheck size={45} strokeWidth={1.1} /></div>
    </section>}
    {!!stats.length && <div className="stat-grid">{stats.map(item => { const Icon = widgets[item.key].icon; return <Link className="stat-card" to={item.to} key={item.key}><div className="stat-top"><span className={'tile-icon ' + widgets[item.key].tone}><Icon size={18} /></span><ArrowUpRight className="stat-arrow" size={16} /></div><span className="stat-label">{t(item.label)}</span><strong>{item.number}</strong><small>{item.count}</small></Link> })}</div>}
    {visible.length ? <div className="dashboard-grid">{visible.map(key => {
      const { icon: Icon, to, tone } = widgets[key]
      return <section className="panel dashboard-panel" key={key}><div className="panel-heading"><span className={'tile-icon ' + tone}><Icon size={17} /></span><h2>{t(widgetLabels[key])}</h2>{to && <Link to={to} className="panel-link">{t('View all')} <ArrowUpRight size={14} /></Link>}</div>{panels[key]}</section>
    })}</div> : <section className="panel"><Empty title={t('No widgets visible')} action={<Button variant="outline" onClick={() => setCustomize(true)}>{t('Customize')}</Button>} /></section>}
    {customize && <Customize onClose={() => setCustomize(false)} />}
    {habitEntry && <HabitCheckIn habit={habitEntry} date={habitEntry.date} close={() => setHabitEntry(undefined)} />}
  </div>
}

function EventList({ events }: { events: CalendarItem[] }) {
  const { user, t } = useWorkspace()
  const language = user.preference?.language ?? 'en'
  const zone = user.preference?.timezone ?? 'UTC'
  return <ul className="dashboard-list">{events.map(event => <li key={event.uid}>
    <span className="date-chip">{niceDay(event.all_day ? event.local_date : localDay(zone, new Date(event.starts_at)), language)}</span>
    <Link className="item-title" to={recordPath(event.source, event.id)}>{event.title}</Link>
    <span className="muted small">{t(schemas[event.source]?.plural ?? label(event.source))}</span>
  </li>)}</ul>
}

function FinanceTile({ monthly, previous, currency }: { monthly: FinanceTotals; previous: FinanceTotals; currency: string }) {
  const { user, t } = useWorkspace()
  const language = user.preference?.language ?? 'en'
  const currencies = [...new Set([currency, ...Object.keys(monthly), ...Object.keys(previous)])]
  const [selected, setSelected] = useState(currency)
  const current = monthly[selected] ?? { income: 0, expense: 0 }
  const past = previous[selected] ?? { income: 0, expense: 0 }
  const hasValues = current.income || current.expense || past.income || past.expense
  return <div className="finance-tile">
    <div className="finance-summary"><div><span className="muted small">{t('Net this month')}</span><strong>{money(current.income - current.expense, selected, language)}</strong></div>{currencies.length > 1 && <select aria-label={t('Currency')} value={selected} onChange={e => setSelected(e.target.value)}>{currencies.map(code => <option key={code}>{code}</option>)}</select>}</div>
    <div className="finance-legend"><span><ArrowDownLeft size={15} className="positive" /> {t('Income')} <b>{money(current.income, selected, language)}</b></span><span><ArrowUpRight size={15} className="negative" /> {t('Expenses')} <b>{money(current.expense, selected, language)}</b></span></div>
    {hasValues ? <div className="mini-chart"><ResponsiveContainer width="100%" height="100%"><BarChart data={[{ name: t('Previous month'), ...past }, { name: t('Month to date'), ...current }]} margin={{ top: 5, right: 10, bottom: 0, left: 0 }}><CartesianGrid vertical={false} stroke="var(--border)" /><XAxis dataKey="name" tick={{ fill: 'var(--muted)' }} axisLine={false} tickLine={false} /><YAxis hide /><Tooltip formatter={value => money(Number(value), selected, language)} /><Bar name={t('Income')} dataKey="income" fill="var(--chart-green)" radius={[4, 4, 0, 0]} /><Bar name={t('Expenses')} dataKey="expense" fill="var(--chart-amber)" radius={[4, 4, 0, 0]} /></BarChart></ResponsiveContainer></div> : <p className="finance-zero muted small">{t('Add a transaction to see your monthly comparison.')}</p>}
  </div>
}

function Customize({ onClose }: { onClose: () => void }) {
  const { user, t } = useWorkspace()
  const initial = user.preference?.widgets ?? Object.keys(widgets)
  const [order, setOrder] = useState([...initial, ...Object.keys(widgets).filter(key => !initial.includes(key))])
  const [shown, setShown] = useState(initial)
  const [dragging, setDragging] = useState<string>()
  const [busy, setBusy] = useState(false)
  const cache = useQueryClient()
  const move = (key: string, target: number) => setOrder(old => { const next = old.filter(item => item !== key); next.splice(target, 0, key); return next })
  return <Modal open onClose={onClose} title={t('Customize')} description={t('Choose which widgets are visible and set their order.')}>
    <div className="widget-settings">{order.map((key, index) => <div className="widget-setting" key={key} draggable onDragStart={() => setDragging(key)} onDragOver={e => e.preventDefault()} onDrop={() => { if (dragging) move(dragging, index); setDragging(undefined) }}>
      <GripVertical size={17} /><label><input type="checkbox" checked={shown.includes(key)} onChange={e => setShown(e.target.checked ? [...shown, key] : shown.filter(item => item !== key))} /> {t(widgetLabels[key])}</label>
      <div><button type="button" className="icon-action" aria-label={t('Move up') + ' · ' + t(widgetLabels[key])} disabled={index === 0} onClick={() => move(key, index - 1)}>↑</button><button type="button" className="icon-action" aria-label={t('Move down') + ' · ' + t(widgetLabels[key])} disabled={index === order.length - 1} onClick={() => move(key, index + 1)}>↓</button></div>
    </div>)}</div>
    <div className="form-footer"><Button variant="outline" onClick={onClose}>{t('Cancel')}</Button><Button disabled={busy} onClick={async () => {
      setBusy(true)
      try { const result = await api<{ data: User }>('/me/preferences', 'PUT', { widgets: order.filter(key => shown.includes(key)) }); cache.setQueryData(['/me'], result.data); onClose() }
      catch (error) { toast.error(errorText(error)) } finally { setBusy(false) }
    }}>{t('Save')}</Button></div>
  </Modal>
}
