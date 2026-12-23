import { Component, lazy, Suspense, type ReactNode } from 'react'
import { Lock } from 'lucide-react'
import { Link, Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { Landing } from './features/account/Public'
import { ApiError, useData, type User } from './lib/api'
import { Brand, BrandMark, Empty, ErrorPage, Loading, QueryError } from './components/common'
import { Button } from './components/ui/button'
import { PwaStatus } from './components/PwaStatus'
import { useWorkspace } from './features/workspace/context'
import { moduleKeys } from './features/workspace/navigation'
import { AppearanceProvider } from './lib/appearance'

const Shell = lazy(() => import('./features/workspace/Shell').then(module => ({ default: module.Shell })))
const Onboarding = lazy(() => import('./features/account/Preferences').then(module => ({ default: module.Onboarding })))
const Profile = lazy(() => import('./features/account/Preferences').then(module => ({ default: module.Profile })))
const Settings = lazy(() => import('./features/account/Preferences').then(module => ({ default: module.Settings })))
const Notifications = lazy(() => import('./features/workspace/Notifications').then(module => ({ default: module.Notifications })))
const Tasks = lazy(() => import('./features/tasks/Tasks').then(module => ({ default: module.Tasks })))
const Dashboard = lazy(() => import('./features/dashboard/Dashboard').then(module => ({ default: module.Dashboard })))
const Focus = lazy(() => import('./features/focus/Focus').then(module => ({ default: module.Focus })))
const Planner = lazy(() => import('./features/planning/Planner').then(module => ({ default: module.Planner })))
const Notes = lazy(() => import('./features/notes/Notes').then(module => ({ default: module.Notes })))
const Calendar = lazy(() => import('./features/calendar/Calendar').then(module => ({ default: module.Calendar })))
const Projects = lazy(() => import('./features/projects/Projects').then(module => ({ default: module.Projects })))
const Project = lazy(() => import('./features/projects/Projects').then(module => ({ default: module.Project })))
const Finance = lazy(() => import('./features/finance/Finance').then(module => ({ default: module.Finance })))
const Habits = lazy(() => import('./features/habits/Habits').then(module => ({ default: module.Habits })))
const Education = lazy(() => import('./features/education/Education').then(module => ({ default: module.Education })))
const Goals = lazy(() => import('./features/goals/Goals').then(module => ({ default: module.Goals })))
const Journal = lazy(() => import('./features/journal/Journal').then(module => ({ default: module.Journal })))
const Analytics = lazy(() => import('./features/analytics/Analytics').then(module => ({ default: module.Analytics })))
const AuthPage = lazy(() => import('./features/account/AuthPage').then(module => ({ default: module.AuthPage })))

function RequireModule({ name, children }: { name: string; children: ReactNode }) {
  const { user, t } = useWorkspace()
  return (user.preference?.modules ?? moduleKeys).includes(name) ? <>{children}</> : <section className="panel"><Empty icon={Lock} title="Access unavailable" description="This page is unavailable for your account or the module is disabled." action={<Button asChild><Link to="/settings">{t('Settings')}</Link></Button>} /></section>
}
const modulePage = (name: string, view: ReactNode) => <RequireModule name={name}>{view}</RequireModule>

class ErrorBoundary extends Component<{ children: ReactNode; page: string }, { failed: boolean; page: string }> {
  state = { failed: false, page: this.props.page }
  static getDerivedStateFromError() { return { failed: true } }
  static getDerivedStateFromProps(props: { page: string }, state: { page: string }) {
    return props.page === state.page ? null : { failed: false, page: props.page }
  }
  render() { return this.state.failed ? <ErrorPage code={500} /> : this.props.children }
}

export function App() {
  const session = useData<User | null>('/me')
  const location = useLocation()
  const user = session.data
  const publicPath = ['/', '/login', '/register', '/forgot-password', '/reset-password'].includes(location.pathname)
  const broken = session.isError && !(session.error instanceof ApiError && session.error.status === 401)
  const protectedLayout = session.isPending ? <main className="startup" role="status">
    <span className="startup-mark" role="img" aria-label="LifeOS"><BrandMark /></span>
    <span className="startup-message">
      <span className="startup-dots" aria-hidden="true"><span /><span /><span /></span>
      <span lang="en">Opening LifeOS…</span><span lang="fr">Ouverture de LifeOS…</span>
    </span>
  </main>
    : broken ? <main className="session-state"><Brand /><QueryError error={session.error} retry={() => void session.refetch()} /></main>
    : !user ? <Navigate to="/login" replace /> : !user.preference?.onboarded ? <Navigate to="/onboarding" replace /> : <Shell key={user.id} user={user} />
  return <AppearanceProvider accountLanguage={user?.preference?.language}><PwaStatus /><ErrorBoundary page={location.pathname}><Suspense fallback={<main className="session-state"><Loading /></main>}><Routes>
    <Route path="/" element={<Landing signedIn={!!user} />} />
    {(['login', 'register', 'forgot-password', 'reset-password'] as const).map(mode => <Route key={mode} path={'/' + mode} element={<AuthPage key={mode} mode={mode} signedIn={!!user} />} />)}
    <Route path="/onboarding" element={user ? <Onboarding user={user} /> : session.isPending || broken ? protectedLayout : <Navigate to="/login" replace />} />
    <Route path="/unauthorized" element={<ErrorPage code={403} />} />
    <Route path="/error" element={<ErrorPage code={500} />} />
    {([400, 401, 403, 404, 408, 419, 422, 429, 500, 502, 503, 504] as const).map(status => <Route key={status} path={'/error/' + status} element={<ErrorPage code={status} />} />)}
    <Route element={protectedLayout}>
      <Route path="/dashboard" element={<Dashboard />} />
      <Route path="/today" element={<Dashboard todayOnly />} />
      <Route path="/focus" element={<Focus />} />
      <Route path="/planner" element={<Planner period="day" />} />
      <Route path="/planner/review" element={<Planner period="week" />} />
      <Route path="/notes" element={<Notes />} />
      <Route path="/tasks" element={modulePage('tasks', <Tasks />)} />
      <Route path="/calendar" element={modulePage('calendar', <Calendar />)} />
      <Route path="/projects" element={modulePage('projects', <Projects />)} />
      <Route path="/projects/:id" element={modulePage('projects', <Project />)} />
      {['', 'transactions', 'accounts', 'budgets', 'subscriptions', 'savings'].map(page => <Route key={page} path={'/finance' + (page ? '/' + page : '')} element={modulePage('finance', <Finance page={page} />)} />)}
      <Route path="/habits" element={modulePage('habits', <Habits />)} />
      {['', 'courses', 'exams', 'grades', 'classes', 'assignments', 'study-sessions', 'academic-years', 'semesters', 'professors'].map(page => <Route key={page} path={'/education' + (page ? '/' + page : '')} element={modulePage('education', <Education page={page} />)} />)}
      <Route path="/goals" element={modulePage('goals', <Goals />)} />
      <Route path="/journal" element={modulePage('journal', <Journal />)} />
      <Route path="/analytics" element={modulePage('analytics', <Analytics />)} />
      <Route path="/notifications" element={<Notifications />} />
      <Route path="/settings" element={<Settings />} />
      <Route path="/profile" element={<Profile />} />
    </Route>
    {!publicPath && <Route path="*" element={<ErrorPage />} />}
  </Routes></Suspense></ErrorBoundary></AppearanceProvider>
}
