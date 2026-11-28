export type FieldType = 'text' | 'textarea' | 'date' | 'datetime-local' | 'time' | 'number' | 'money' | 'select' | 'relation' | 'boolean' | 'days' | 'links' | 'tags' | 'color' | 'month'
export type Field = { key: string; label: string; type: FieldType; required?: boolean; options?: string[]; resource?: string; filter?: string; default?: string | boolean; when?: [string, string]; min?: number }
export type Schema = { singular: string; plural: string; fields: Field[] }
const field = (key: string, label: string, type: FieldType = 'text', required = false, extra: Partial<Field> = {}): Field => ({ key, label, type, required, ...extra })
const select = (key: string, label: string, options: string[], value?: string) => field(key, label, 'select', Boolean(value), { options, default: value })
const relation = (key: string, label: string, resource: string, required = false, filter?: string): Field => field(key, label, 'relation', required, { resource, filter })
const title = field('title', 'Title', 'text', true)
const notes = field('description', 'Notes', 'textarea')
const due = field('due_on', 'Due date', 'date')
const start = field('start_on', 'Start date', 'date')
const dueTime = field('due_time', 'Due time', 'time')
const priority = select('priority', 'Priority', ['low', 'medium', 'high', 'urgent'], 'medium')
const recurrence = select('recurrence', 'Repeats', ['daily', 'weekly', 'monthly', 'yearly'])
const reminder = field('remind_minutes', 'Remind me (minutes before)', 'number', false, { min: 0 })
const done = field('completed', 'Completed', 'boolean')
const currency = select('currency', 'Currency', ['MAD', 'EUR', 'USD'], 'MAD')
const category = (module: string, required = false) => relation('category_id', 'Category', 'categories', required, module)
const amount = field('amount_minor', 'Amount', 'money', true, { min: 0.01 })
const account = relation('account_id', 'Account', 'accounts', true)
const links = field('links', 'Links (one URL per line)', 'links')
const tags = field('tag_ids', 'Tags', 'tags')
const course = relation('course_id', 'Course', 'courses', true)
const deadline = [title, course, { ...due, required: true, default: 'today' }, dueTime, reminder, done, notes]
const milestone = (parent: string, resource: string): Field[] => [title, relation(parent + '_id', parent === 'goal' ? 'Goal' : 'Project', resource, true), due, done, notes]
export const taskStatuses = ['todo', 'in_progress', 'completed', 'cancelled']
export const schemas: Record<string, Schema> = {
  tasks: { singular: 'task', plural: 'Tasks', fields: [title, { ...due, default: 'today' }, dueTime, priority, select('status', 'Status', taskStatuses, 'todo'), category('tasks'), tags, recurrence, reminder, relation('parent_id', 'Parent task', 'tasks'), relation('project_id', 'Project', 'projects'), relation('course_id', 'Course', 'courses'), relation('goal_id', 'Goal', 'goals'), notes] },
  events: { singular: 'event', plural: 'Events', fields: [title, field('starts_at', 'Starts', 'datetime-local', true, { default: 'todayT09:00' }), field('ends_at', 'Ends', 'datetime-local'), field('all_day', 'All day', 'boolean'), category('calendar'), recurrence, reminder, notes] },
  projects: { singular: 'project', plural: 'Projects', fields: [title, category('projects'), start, due, select('status', 'Status', ['planned', 'active', 'completed', 'archived'], 'active'), priority, links, notes] },
  milestones: { singular: 'milestone', plural: 'Milestones', fields: milestone('project', 'projects') },
  accounts: { singular: 'account', plural: 'Accounts', fields: [title, select('kind', 'Account type', ['cash', 'bank'], 'cash'), currency, field('opening_minor', 'Opening balance', 'money', true, { default: '0' }), notes] },
  transactions: { singular: 'transaction', plural: 'Transactions', fields: [title, select('kind', 'Type', ['expense', 'income', 'transfer'], 'expense'), amount, account, { ...relation('destination_id', 'Destination account', 'accounts', true), when: ['kind', 'transfer'] }, category('finance'), field('occurred_on', 'Date', 'date', true, { default: 'today' }), notes] },
  budgets: { singular: 'budget', plural: 'Budgets', fields: [category('finance', true), amount, currency, field('month_on', 'Month', 'month', true, { default: 'month' })] },
  subscriptions: { singular: 'recurring expense', plural: 'Recurring expenses', fields: [title, amount, account, category('finance'), { ...due, label: 'First charge', required: true, default: 'today' }, { ...recurrence, required: true, default: 'monthly' }, field('active', 'Active', 'boolean', false, { default: true }), notes] },
  savings: { singular: 'savings goal', plural: 'Savings goals', fields: [title, currency, { ...amount, key: 'target_minor', label: 'Target amount' }, field('saved_minor', 'Saved amount', 'money', true, { default: '0', min: 0 }), due, notes] },
  habits: { singular: 'habit', plural: 'Habits', fields: [title, select('frequency', 'Frequency', ['daily', 'weekly', 'custom'], 'daily'), field('weekdays', 'Scheduled days', 'days', true, { when: ['frequency', 'custom'] }), select('kind', 'Target type', ['boolean', 'numeric'], 'boolean'), field('target', 'Daily target', 'number', true, { default: '1', min: 0.01, when: ['kind', 'numeric'] }), field('unit', 'Unit', 'text', false, { when: ['kind', 'numeric'] }), { ...start, required: true, default: 'today' }, field('remind_time', 'Reminder time', 'time'), category('habits'), relation('goal_id', 'Goal', 'goals'), select('status', 'Status', ['active', 'paused', 'archived'], 'active'), notes] },
  'academic-years': { singular: 'academic year', plural: 'Academic years', fields: [title, { ...start, required: true, default: 'today' }, { ...due, label: 'End date', required: true }, notes] },
  semesters: { singular: 'semester', plural: 'Semesters', fields: [title, relation('academic_year_id', 'Academic year', 'academic-years', true), { ...start, required: true }, { ...due, label: 'End date', required: true }, notes] },
  professors: { singular: 'professor', plural: 'Professors', fields: [title, field('email', 'Email address'), notes] },
  courses: { singular: 'course', plural: 'Courses', fields: [title, relation('semester_id', 'Semester', 'semesters'), relation('professor_id', 'Professor', 'professors'), field('weight', 'Coefficient', 'number', true, { default: '1', min: 0.01 }), links, notes] },
  classes: { singular: 'class', plural: 'Class schedule', fields: [title, course, field('weekday', 'Weekday', 'select', true, { options: ['1', '2', '3', '4', '5', '6', '7'], default: '1' }), field('starts_time', 'Starts', 'time', true), field('ends_time', 'Ends', 'time', true), field('location', 'Location'), notes] },
  assignments: { singular: 'assignment', plural: 'Assignments', fields: deadline },
  exams: { singular: 'exam', plural: 'Exams', fields: deadline },
  grades: { singular: 'grade', plural: 'Grades', fields: [title, course, field('score', 'Score', 'number', true, { min: 0 }), field('maximum', 'Maximum', 'number', true, { default: 'scale', min: 0.01 }), field('weight', 'Weight', 'number', true, { default: '1', min: 0.01 }), notes] },
  'study-sessions': { singular: 'study session', plural: 'Study sessions', fields: [title, course, { ...due, label: 'Session date', default: 'today', required: true }, field('minutes', 'Minutes', 'number', true, { default: '45', min: 1 }), { ...done, default: true }, notes] },
  goals: { singular: 'goal', plural: 'Goals', fields: [title, due, category('goals'), select('horizon', 'Horizon', ['short', 'long'], 'long'), field('target', 'Target', 'number', true, { default: '100', min: 0.01 }), field('progress', 'Current progress', 'number', true, { default: '0', min: 0 }), field('unit', 'Unit'), select('status', 'Status', ['active', 'completed', 'archived'], 'active'), notes] },
  'goal-milestones': { singular: 'goal milestone', plural: 'Goal milestones', fields: milestone('goal', 'goals') },
  journal: { singular: 'journal entry', plural: 'Journal entries', fields: [title, field('entry_on', 'Entry date', 'date', true, { default: 'today' }), select('mood', 'Mood', ['great', 'good', 'neutral', 'low', 'difficult']), tags, field('achievements', 'Achievements', 'textarea'), { ...notes, label: 'Reflection (Markdown)' }] },
  notes: { singular: 'note', plural: 'Notes', fields: [title, { ...notes, label: 'Note (Markdown)' }, category('notes'), tags, relation('course_id', 'Course', 'courses'), relation('project_id', 'Project', 'projects'), relation('goal_id', 'Goal', 'goals')] },
  categories: { singular: 'category', plural: 'Categories', fields: [field('name', 'Name', 'text', true), select('module', 'Module', ['tasks', 'calendar', 'projects', 'finance', 'habits', 'goals', 'notes'], 'tasks'), field('color', 'Color', 'color', false, { default: '#267551' })] },
  tags: { singular: 'tag', plural: 'Tags', fields: [field('name', 'Name', 'text', true), field('color', 'Color', 'color', false, { default: '#267551' })] },
}
export const dayNames = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']
export function label(value: string) {
  return ({ todo: 'To do', in_progress: 'In progress', boolean: 'Check-off', numeric: 'Numeric', short: 'Short-term', long: 'Long-term' } as Record<string, string>)[value] ?? value.charAt(0).toUpperCase() + value.slice(1).replaceAll('-', ' ')
}
