import { Activity, Bell, CalendarDays, CalendarRange, CircleCheck, ClipboardList, FileText, FolderKanban, GraduationCap, LayoutDashboard, NotebookPen, Settings, Target, Timer, Wallet, type LucideIcon } from 'lucide-react'

export type NavItem = { key: string; label: string; to: string; icon: LucideIcon; description: string }
export const nav: NavItem[] = [
  { key: 'dashboard', label: 'Dashboard', to: '/dashboard', icon: LayoutDashboard, description: 'Your day at a glance' },
  { key: 'today', label: 'Today', to: '/today', icon: CircleCheck, description: 'See today’s priorities and schedule' },
  { key: 'planner', label: 'Daily planner', to: '/planner', icon: CalendarRange, description: 'Put your priorities, schedule, and notes in one place.' },
  { key: 'tasks', label: 'Tasks', to: '/tasks', icon: ClipboardList, description: 'Make space for your priorities' },
  { key: 'calendar', label: 'Calendar', to: '/calendar', icon: CalendarDays, description: 'See what’s on your schedule' },
  { key: 'focus', label: 'Focus timer', to: '/focus', icon: Timer, description: 'Make time for one task at a time.' },
  { key: 'notes', label: 'Knowledge notes', to: '/notes', icon: FileText, description: 'Capture ideas, reading notes, and material for your courses or projects.' },
  { key: 'projects', label: 'Projects', to: '/projects', icon: FolderKanban, description: 'Move your projects forward' },
  { key: 'finance', label: 'Finance', to: '/finance', icon: Wallet, description: 'Keep track of where your money goes' },
  { key: 'habits', label: 'Habits', to: '/habits', icon: CircleCheck, description: 'Build routines that stick' },
  { key: 'education', label: 'Education', to: '/education', icon: GraduationCap, description: 'Organize your studies' },
  { key: 'goals', label: 'Goals', to: '/goals', icon: Target, description: 'Keep longer-term plans in sight' },
  { key: 'journal', label: 'Journal', to: '/journal', icon: NotebookPen, description: 'Make time to reflect' },
  { key: 'analytics', label: 'Analytics', to: '/analytics', icon: Activity, description: 'Review your progress over time' },
]
export const settings = { key: 'settings', label: 'Settings', to: '/settings', icon: Settings, description: 'Make LifeOS work for you' }
export const inbox = { key: 'notifications', label: 'Notifications', to: '/notifications', icon: Bell, description: 'View your reminders' }
export const navGroups = [
  { title: 'Workspace', items: ['dashboard', 'today', 'planner', 'calendar'] },
  { title: 'Productivity', items: ['tasks', 'projects', 'focus'] },
  { title: 'Personal', items: ['habits', 'goals', 'journal', 'notes'] },
  { title: 'Management', items: ['finance', 'education', 'analytics'] },
  { title: 'System', items: ['notifications', 'settings'] },
]
export const moduleKeys = nav.filter(item => !['dashboard', 'today', 'focus', 'planner', 'notes'].includes(item.key)).map(item => item.key)
export const widgetLabels: Record<string, string> = { tasks: 'Today’s tasks', habits: 'Habit check-in', calendar: 'Upcoming events', finance: 'Monthly finances', projects: 'Active projects', education: 'Academic deadlines', goals: 'Long-term goals', activity: 'Recent activity' }
export const searchLinks: Record<string, string> = { tasks: '/tasks', events: '/calendar', projects: '/projects', transactions: '/finance/transactions', habits: '/habits', courses: '/education/courses', goals: '/goals', journal: '/journal', exams: '/education/exams', assignments: '/education/assignments', subscriptions: '/finance/subscriptions', budgets: '/finance/budgets', 'goal-milestones': '/goals', milestones: '/projects', classes: '/education/classes', 'study-sessions': '/education/study-sessions' }

export function recordPath(resource: string, id: number) {
  if (resource === 'projects') return '/projects/' + id
  if (!Object.hasOwn(searchLinks, resource)) return '/dashboard'
  const params = new URLSearchParams({ resource, record: String(id) })
  return searchLinks[resource] + '?' + params
}
