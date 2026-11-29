import { expect, test, type Page } from '@playwright/test'

async function register(page: Page) {
  await page.goto('/register')
  await page.getByLabel('Full name').fill('LifeOS Tester')
  const email = 'lifeos-' + crypto.randomUUID() + '@example.test'
  await page.getByLabel('Email address').fill(email)
  await page.getByLabel('Password', { exact: true }).fill('local-test-password')
  await page.getByRole('button', { name: 'Create account' }).click()
  await expect(page).toHaveURL(/\/onboarding$/)
  await page.getByLabel('Timezone').selectOption('Africa/Casablanca')
  await page.getByRole('button', { name: 'Continue' }).click()
  await page.getByRole('button', { name: 'Open workspace' }).click()
  await expect(page).toHaveURL(/\/dashboard$/)
  await expect(page.getByRole('heading', { name: /LifeOS\./ })).toBeVisible()
  return email
}

async function workspaceHeaders(page: Page) {
  const token = (await page.context().cookies()).find(cookie => cookie.name === 'XSRF-TOKEN')
  if (!token) throw new Error('Registration did not establish a CSRF cookie.')
  return { Origin: new URL(page.url()).origin, 'X-XSRF-TOKEN': decodeURIComponent(token.value) }
}

async function expectPageFits(page: Page, soft = false) {
  const viewport = page.viewportSize()
  if (!viewport) throw new Error('The layout check needs a configured viewport.')
  const check = expect.configure({ soft })
  await check.poll(() => page.evaluate(() => Math.max(document.documentElement.scrollWidth, window.innerWidth)), {
    message: new URL(page.url()).pathname + ' fits the ' + viewport.width + 'px viewport',
    timeout: soft ? 2500 : 15000,
  }).toBeLessThanOrEqual(viewport.width + 1)
}

test('onboarding preserves details and the command palette creates and finds a note with the keyboard', async ({ page }) => {
  await page.goto('/register')
  await page.getByLabel('Full name').fill('Workspace Tester')
  await page.getByLabel('Email address').fill(`workspace-${crypto.randomUUID()}@example.test`)
  await page.getByLabel('Password', { exact: true }).fill('local-test-password')
  await page.getByRole('button', { name: 'Create account' }).click()
  await expect(page).toHaveURL(/\/onboarding$/)
  await page.getByLabel('Timezone').selectOption('Africa/Casablanca')
  await page.getByRole('button', { name: 'Continue' }).click()
  await expect(page.getByRole('heading', { name: 'Choose your modules' })).toBeFocused()
  await page.getByRole('checkbox', { name: 'Finance' }).uncheck()
  await page.getByRole('button', { name: 'Back' }).click()
  await expect(page.getByLabel('Timezone')).toHaveValue('Africa/Casablanca')
  await page.getByRole('button', { name: 'Continue' }).click()
  await expect(page.getByRole('checkbox', { name: 'Finance' })).not.toBeChecked()
  await page.getByRole('button', { name: 'Open workspace' }).click()
  await expect(page).toHaveURL(/\/dashboard$/)

  const trigger = page.getByRole('button', { name: 'Search', exact: true })
  await trigger.press('Control+k')
  const search = page.getByRole('searchbox', { name: 'Search your workspace' })
  await expect(search).toBeFocused()
  await expect(page.getByRole('button', { name: 'Add expense' })).toHaveCount(0)
  await search.fill('New note')
  await search.press('ArrowDown')
  await search.press('Enter')
  const editor = page.getByRole('dialog')
  await editor.getByLabel('Title').fill('Field research')
  await editor.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(editor).toHaveCount(0)
  await expect(trigger).toBeVisible()
  await trigger.press('Control+k')
  await expect(search).toBeFocused()
  await search.fill('Field research')
  await expect(page.getByRole('button', { name: /Field research/ })).toBeVisible()
  await search.press('ArrowDown')
  await search.press('Enter')
  await expect(editor.getByLabel('Title')).toHaveValue('Field research')
})

test('record editors protect drafts and generic lists sort owned records', async ({ page }) => {
  await register(page)
  await page.goto('/tasks')
  await page.getByRole('button', { name: 'New task', exact: true }).first().click()
  const editor = page.getByRole('dialog', { name: 'New task' })
  await expect(editor).toHaveClass(/record-editor/)
  await editor.getByLabel('Title').fill('Draft changes')
  await editor.getByRole('button', { name: 'Cancel' }).click()
  const discard = page.getByRole('dialog', { name: 'Discard changes?' })
  await discard.getByRole('button', { name: 'Keep editing' }).click()
  await expect(editor.getByLabel('Title')).toHaveValue('Draft changes')
  await editor.getByRole('button', { name: 'Cancel' }).click()
  await discard.getByRole('button', { name: 'Discard changes', exact: true }).click()
  await expect(editor).toHaveCount(0)
  await expect(page.getByText('Draft changes', { exact: true })).toHaveCount(0)

  const headers = await workspaceHeaders(page)
  for (const name of ['Zulu', 'alpha', 'Bravo']) {
    expect((await page.request.post('/api/v1/tags', { headers, data: { name } })).status()).toBe(201)
  }
  await page.goto('/settings')
  await page.getByRole('button', { name: 'Tags', exact: true }).click()
  await page.getByLabel('Sort records').selectOption('name')
  await expect(page.locator('.record-title')).toHaveText(['alpha', 'Bravo', 'Zulu'])
  await page.getByLabel('Sort records').selectOption('oldest')
  await expect(page.locator('.record-title')).toHaveText(['Zulu', 'alpha', 'Bravo'])
  await page.reload()
  await expect(page.locator('.record-title')).toHaveText(['Zulu', 'alpha', 'Bravo'])
  await page.getByRole('button', { name: 'Delete Bravo' }).click()
  await expect(page.getByRole('dialog', { name: 'Delete tag?' })).toContainText('Bravo')
})

test('today shows saved priorities and dashboard layout can be restored', async ({ page }, info) => {
  await register(page)
  await page.getByRole('link', { name: 'Open planner' }).click()
  await page.getByLabel('First priority').fill('Write the outline')
  await page.getByRole('button', { name: 'Save daily plan' }).click()
  await expect(page.getByRole('status')).toHaveText('Plan saved.')
  if (info.project.name === 'mobile') await page.getByRole('button', { name: 'Open menu' }).click()
  await page.getByRole('link', { name: 'Today', exact: true }).click()
  await expect(page).toHaveURL(/\/today$/)
  const priorities = page.getByRole('region', { name: 'Today’s priorities' })
  await expect(priorities.getByText('Write the outline')).toBeVisible()
  await expect(page.getByRole('link', { name: /Focus today.*0 min/ })).toBeVisible()
  await expect(page.getByRole('link', { name: /Unread notifications.*0/ })).toBeVisible()
  await page.getByRole('link', { name: 'Full dashboard' }).click()
  await expect(priorities.getByText('Write the outline')).toBeVisible()
  await page.getByRole('button', { name: 'Customize' }).click()
  const settings = page.getByRole('dialog', { name: 'Customize' })
  await settings.getByRole('checkbox', { name: 'Recent activity' }).uncheck()
  await settings.getByRole('button', { name: 'Save' }).click()
  await expect(page.getByRole('heading', { name: 'Recent activity' })).toHaveCount(0)
  await page.getByRole('button', { name: 'Customize' }).click()
  await settings.getByRole('button', { name: 'Reset layout' }).click()
  await settings.getByRole('button', { name: 'Save' }).click()
  await expect(page.getByRole('heading', { name: 'Recent activity' })).toBeVisible()
})

test('calendar keeps the chosen view and excludes an event that ended at midnight', async ({ page }) => {
  await register(page)
  const headers = await workspaceHeaders(page)
  const event = await page.request.post('/api/v1/events', { headers, data: { title: 'Ends at midnight',
    starts_at: '2026-02-13T23:30:00+01:00', ends_at: '2026-02-14T00:00:00+01:00', timezone: 'Africa/Casablanca' } })
  expect(event.status()).toBe(201)
  await page.goto('/calendar')
  await page.getByRole('button', { name: 'day', exact: true }).click()
  const date = page.getByLabel('Jump to date')
  await date.fill('2026-02-13')
  await expect(page.getByRole('button', { name: 'Ends at midnight' })).toBeVisible()
  await date.fill('2026-02-14')
  await expect(page.getByText('Nothing scheduled.', { exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Ends at midnight' })).toHaveCount(0)
  await page.reload()
  await expect(page.getByRole('button', { name: 'day', exact: true })).toHaveAttribute('aria-pressed', 'true')
  await expectPageFits(page)
})

test('registration, tasks, events, finance and habits update the real dashboard', async ({ page }, info) => {
  test.setTimeout(180_000)
  await page.goto('/tasks')
  await expect(page).toHaveURL(/\/login$/)
  const email = await register(page)
  await expect(page.getByText('No tasks due today')).toBeVisible()

  await page.goto('/tasks')
  await page.getByRole('button', { name: 'New task' }).first().click()
  let dialog = page.getByRole('dialog')
  await dialog.getByLabel('Title').fill('Finish the project outline')
  await dialog.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(dialog).toHaveCount(0)
  await page.getByRole('button', { name: 'Complete Finish the project outline', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Reopen Finish the project outline', exact: true })).toBeVisible()

  await page.goto('/calendar')
  await page.getByRole('button', { name: 'New event', exact: true }).click()
  dialog = page.getByRole('dialog')
  await dialog.getByLabel('Title').fill('Library appointment')
  await dialog.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(dialog).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Library appointment', exact: true })).toBeVisible()

  await page.goto('/finance/accounts')
  await page.getByRole('button', { name: 'New account' }).first().click()
  dialog = page.getByRole('dialog')
  await dialog.getByLabel('Title').fill('Everyday cash')
  await dialog.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(dialog).toHaveCount(0)
  await expect(page.getByText('Everyday cash', { exact: false })).toBeVisible()
  await page.goto('/finance/transactions')
  await page.getByRole('button', { name: 'New transaction' }).first().click()
  dialog = page.getByRole('dialog')
  await dialog.getByLabel('Title').fill('Weekly groceries')
  await dialog.getByLabel('Amount').fill('27.35')
  await dialog.getByLabel('Account').selectOption({ label: 'Everyday cash · MAD' })
  await dialog.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(dialog).toHaveCount(0)
  await expect(page.getByText('Weekly groceries', { exact: false })).toBeVisible()

  await page.goto('/habits')
  await page.getByRole('button', { name: 'New habit' }).first().click()
  dialog = page.getByRole('dialog')
  await dialog.getByLabel('Title').fill('Read a chapter')
  await dialog.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(dialog).toHaveCount(0)
  await page.getByRole('button', { name: 'Check in', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Undo check-in', exact: true })).toBeVisible()

  await page.goto('/dashboard')
  await expect(page.getByRole('button', { name: 'Finish the project outline', exact: true })).toBeVisible()
  await expect(page.getByText('Library appointment', { exact: true })).toBeVisible()
  await expect(page.getByText('Read a chapter', { exact: true })).toBeVisible()
  await expect(page.getByText(/27\.35/).first()).toBeVisible()

  await page.getByRole('button', { name: 'Customize', exact: true }).click()
  dialog = page.getByRole('dialog')
  await dialog.getByRole('checkbox', { name: 'Recent activity', exact: true }).uncheck()
  await dialog.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Recent activity', exact: true })).toHaveCount(0)

  await page.getByRole('button', { name: 'Search', exact: true }).click()
  dialog = page.getByRole('dialog')
  await dialog.getByRole('searchbox').fill('project outline')
  await dialog.getByRole('button', { name: /Finish the project outline/ }).click()
  await expect(dialog.getByRole('heading', { name: 'Edit task' })).toBeVisible()
  await dialog.getByRole('button', { name: 'Close', exact: true }).click()
  await page.getByRole('button', { name: 'Dark mode' }).click()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
  if (info.project.name === 'mobile') await page.getByRole('button', { name: 'Open menu' }).click()
  await page.getByRole('button', { name: 'Account menu' }).click()
  await page.getByRole('button', { name: 'Sign out' }).click()
  await expect(page).toHaveURL(/\/login$/)
  await page.getByLabel('Email address').fill(email)
  await page.getByLabel('Password', { exact: true }).fill('local-test-password')
  await page.getByRole('button', { name: 'Log in', exact: true }).click()
  await expect(page).toHaveURL(/\/dashboard$/)
  await expect(page.getByRole('button', { name: 'Finish the project outline', exact: true })).toBeVisible()
})

test('goal history can be paged and filtered on a narrow screen', async ({ page }, info) => {
  test.skip(info.project.name !== 'mobile', 'The narrow viewport is covered by the mobile project.')
  await page.setViewportSize({ width: 320, height: 720 })
  await register(page)
  const headers = await workspaceHeaders(page)
  const title = 'Reading progress'
  const created = await page.request.post('/api/v1/goals', { headers, data: { title, target: 100, progress: 1 } })
  expect(created.status()).toBe(201)
  const { data } = await created.json()
  for (let progress = 2; progress <= 31; progress++) {
    const saved = await page.request.put('/api/v1/goals/' + data.id, { headers, data: { title, progress } })
    expect(saved.ok()).toBeTruthy()
  }

  await page.goto('/goals')
  await page.getByRole('button', { name: title, exact: true }).click()
  const dialog = page.getByRole('dialog')
  await expect(dialog.getByText('Page 1 of 2')).toBeVisible()
  await dialog.getByRole('button', { name: 'Next', exact: true }).click()
  await expect(dialog.getByText('Page 2 of 2')).toBeVisible()
  await expect(dialog.locator('time')).toHaveCount(1)
  await dialog.getByLabel('Review period').selectOption('week')
  await expect(dialog.getByText('Page 1 of 2')).toBeVisible()
  await expect.poll(() => dialog.evaluate(node => node.scrollWidth - node.clientWidth)).toBeLessThanOrEqual(1)
})

test('task order and board status can be changed by buttons', async ({ page }, info) => {
  const mobile = info.project.name === 'mobile'
  if (mobile) await page.setViewportSize({ width: 320, height: 720 })
  await register(page)
  const headers = await workspaceHeaders(page)
  for (const title of ['Read notes', 'Outline chapter', 'Take a break']) {
    const response = await page.request.post('/api/v1/tasks', { headers, data: { title } })
    expect(response.status()).toBe(201)
  }
  await page.goto('/tasks')
  const ordered = page.locator('.task-list .item-title')
  await expect(ordered).toHaveText(['Take a break', 'Outline chapter', 'Read notes'])
  const moveTask = page.getByRole('button', { name: 'Move Outline chapter', exact: true })
  if (mobile) await moveTask.tap(); else await moveTask.press('Enter')
  const dialog = page.getByRole('dialog')
  await expect(dialog.getByText('Position 2 of 3 on this page')).toBeVisible()
  const moveUp = dialog.getByRole('button', { name: 'Move up', exact: true })
  if (mobile) await moveUp.tap(); else await moveUp.press('Enter')
  await expect(dialog.getByText('Position 1 of 3 on this page')).toBeVisible()
  await dialog.getByRole('button', { name: 'Close', exact: true }).click()
  await page.reload()
  await expect(ordered).toHaveText(['Outline chapter', 'Take a break', 'Read notes'])
  await page.getByRole('button', { name: 'Kanban board', exact: true }).click()
  await page.getByRole('button', { name: 'Move Outline chapter', exact: true }).click()
  await dialog.getByLabel('Move to column').selectOption('in_progress')
  await expect(dialog).toHaveCount(0)
  const inProgress = page.locator('.kanban-column').filter({ has: page.getByRole('heading', { name: /^In progress/ }) })
  await expect(inProgress.getByRole('button', { name: 'Outline chapter', exact: true })).toBeVisible()
  await expectPageFits(page)
})

test('creating a first account preserves the expense draft and balance failures stay visible', async ({ page }) => {
  await register(page)
  await page.getByRole('button', { name: 'Add expense', exact: true }).click()
  const expense = page.getByRole('dialog', { name: 'New transaction' })
  await expense.getByLabel('Title').fill('Weekly shopping')
  await expense.getByLabel('Amount').fill('24,37')
  const createAccount = expense.getByRole('button', { name: 'Create an account first' })
  await createAccount.click()
  const account = page.getByRole('dialog', { name: 'New account' })
  await account.getByRole('button', { name: 'Cancel' }).click()
  await expect(expense.getByLabel('Title')).toHaveValue('Weekly shopping')

  await createAccount.click()
  await account.getByLabel('Title').fill('Daily cash')
  await account.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(expense.getByLabel('Title')).toHaveValue('Weekly shopping')
  await expect(expense.getByLabel('Amount')).toHaveValue('24,37')
  await expect(expense.getByLabel('Account').locator('option:checked')).toHaveText('Daily cash · MAD')
  await expense.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(expense).toHaveCount(0)

  const summary = '**/api/v1/finance'
  await page.route(summary, route => route.fulfill({ status: 503, json: { message: 'Temporary test error' } }))
  await page.goto('/finance/accounts')
  const accountRow = page.locator('.record-row').filter({ hasText: 'Daily cash' })
  await expect(accountRow.getByText('Balance unavailable')).toBeVisible()
  await expect(accountRow.getByText(/0\.00/)).toHaveCount(0)
  await page.unroute(summary)
  await page.getByRole('button', { name: 'Try again', exact: true }).click()
  await expect(accountRow.getByText(/24\.37/)).toBeVisible()
  await expectPageFits(page)
})

test('workspace routes load without horizontal page overflow', async ({ page }, info) => {
  test.setTimeout(360_000)
  const mobile = info.project.name === 'mobile'
  const widths = mobile ? [320, 375, 390, 430, 768] : [1024, 1440]
  const initialViewport = { width: widths[0], height: 900 }
  await page.setViewportSize(initialViewport)
  const checkWidths = async () => {
    for (const width of widths) {
      await page.setViewportSize({ width, height: 900 })
      await expectPageFits(page, true)
    }
    await page.setViewportSize(initialViewport)
  }
  for (const [path, title] of [
    ['/', 'Your life, in sync.'], ['/login', 'Welcome back'], ['/register', 'Create an account'],
    ['/forgot-password', 'Reset your password'], ['/reset-password', 'Choose a new password'],
  ]) {
    await page.goto(path)
    await expect(page.getByRole('heading', { name: title, exact: true, level: 1 })).toBeVisible()
    await checkWidths()
  }
  await register(page)
  if (mobile) {
    await page.getByRole('button', { name: 'Open menu' }).click()
    await page.getByRole('link', { name: 'Tasks', exact: true }).click()
    await expect(page).toHaveURL(/\/tasks$/)
  }
  const headers = await workspaceHeaders(page)
  const dashboard = await page.request.get('/api/v1/dashboard', { headers })
  expect(dashboard.ok()).toBeTruthy()
  const { data: { date } } = await dashboard.json()
  const create = async (resource: string, data: Record<string, unknown>) => {
    const response = await page.request.post('/api/v1/' + resource, { headers, data })
    expect(response.status(), resource).toBe(201)
    return (await response.json()).data.id as number
  }
  const projectTitle = 'LongProjectTitle'.repeat(5)
  const project = await create('projects', { title: projectTitle })
  const course = await create('courses', { title: 'ComparativeLiterature'.repeat(4) })
  const account = await create('accounts', { title: 'LongAccountReference'.repeat(4), kind: 'cash', currency: 'MAD' })
  await create('transactions', { title: 'LongTransactionReference'.repeat(3), kind: 'expense', amount_minor: 125000, account_id: account, occurred_on: date })
  await create('tasks', { title: 'LongTaskReference'.repeat(4), project_id: project, due_on: date })
  await create('events', { title: 'LongEventReference'.repeat(4), starts_at: date + 'T12:00:00', timezone: 'Africa/Casablanca' })
  await create('habits', { title: 'LongHabitReference'.repeat(4), start_on: date, frequency: 'daily' })
  await create('exams', { title: 'LongExamReference'.repeat(4), course_id: course, due_on: date })
  await create('classes', { title: 'LongTimetableReference'.repeat(4), course_id: course, weekday: new Date(date + 'T12:00:00Z').getUTCDay() || 7, starts_time: '09:00', ends_time: '10:00' })
  await create('study-sessions', { title: 'Exam preparation', course_id: course, due_on: date, minutes: 45 })
  await create('goals', { title: 'LongGoalReference'.repeat(4) })
  await create('journal', { title: 'LongJournalReference'.repeat(4), entry_on: date })
  await create('notes', { title: 'LongKnowledgeNoteReference'.repeat(4), course_id: course, description: '**Practice reading**' })
  for (const [path, label] of [
    ['/dashboard', /LifeOS\./], ['/tasks', 'Tasks'], ['/tasks?layout=board', 'Tasks'], ['/calendar', 'Calendar'], ['/focus', 'Focus timer'],
    ['/today', 'Today'], ['/planner', 'Daily planner'], ['/planner/review', 'Weekly review'], ['/notes', 'Knowledge notes'],
    ['/projects', 'Projects'], ['/projects/' + project, projectTitle], ['/finance', 'Finance'], ['/habits', 'Habits'],
    ['/finance/transactions', 'Finance'], ['/finance/accounts', 'Finance'], ['/finance/budgets', 'Finance'],
    ['/finance/subscriptions', 'Finance'], ['/finance/savings', 'Finance'],
    ['/education', 'Education'], ['/education/courses', 'Education'], ['/education/exams', 'Education'], ['/education/grades', 'Education'],
    ['/education/classes', 'Education'], ['/education/assignments', 'Education'], ['/education/study-sessions', 'Education'],
    ['/education/academic-years', 'Education'], ['/education/semesters', 'Education'], ['/education/professors', 'Education'],
    ['/goals', 'Goals'], ['/journal', 'Journal'], ['/analytics', 'Analytics'],
    ['/notifications', 'Notifications'], ['/settings', 'Settings'], ['/profile', 'Profile'],
  ] as const) {
    await page.goto(path)
    await expect(page.getByRole('heading', { name: label, exact: true, level: 1 })).toBeVisible()
    await expect(page.getByRole('status', { name: 'Loading' })).toHaveCount(0)
    await expect(page.getByText('Could not load this page', { exact: true })).toHaveCount(0)
    await checkWidths()
  }
})

test('dashboard edits preserve tags and partial numeric check-ins', async ({ page }, info) => {
  if (info.project.name === 'mobile') await page.setViewportSize({ width: 320, height: 720 })
  await register(page)
  const headers = await workspaceHeaders(page)
  const { data: dashboard } = await (await page.request.get('/api/v1/dashboard', { headers })).json()
  async function create(resource: string, data: object) {
    const response = await page.request.post('/api/v1/' + resource, { headers, data })
    expect(response.status()).toBe(201)
    return (await response.json()).data.id as number
  }
  const tag = await create('tags', { name: 'Read and review' })
  const task = await create('tasks', { title: 'Study today', due_on: dashboard.date, tag_ids: [tag] })
  const habit = await create('habits', { title: 'Read pages', start_on: dashboard.date, frequency: 'daily', kind: 'numeric', target: 8 })
  expect((await page.request.put(`/api/v1/habits/${habit}/completion`, { headers, data: { date: dashboard.date, value: 3 } })).ok()).toBeTruthy()

  await page.reload()
  const edit = page.getByRole('button', { name: 'Study today', exact: true })
  await edit.press('Enter')
  const dialog = page.getByRole('dialog')
  await expect(dialog.getByRole('button', { name: 'Read and review' })).toHaveAttribute('aria-pressed', 'true')
  await dialog.getByLabel('Title').fill('Study today and review notes')
  await dialog.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(dialog).toHaveCount(0)
  const { data: updated } = await (await page.request.get(`/api/v1/tasks/${task}`, { headers })).json()
  expect(updated.tag_ids).toEqual([tag])

  const checkIn = page.getByRole('button', { name: 'Log habit Read pages' })
  await checkIn.press('Enter')
  await expect(dialog.getByLabel('Value')).toHaveValue(/^3(?:\.00)?$/)
  await page.keyboard.press('Escape')
  await expect(dialog).toHaveCount(0)
  await expect(checkIn).toBeFocused()
  const { data: current } = await (await page.request.get('/api/v1/dashboard', { headers })).json()
  expect(Number(current.habits.find((row: { id: number }) => row.id === habit).today_value)).toBe(3)
  await expectPageFits(page)

  const detailUrl = `/api/v1/tasks/${task}`
  await page.route('**' + detailUrl, route => route.fulfill({ status: 500, json: { message: 'Temporary test error' } }), { times: 2 })
  await page.goto(`/tasks?resource=tasks&record=${task}`)
  await expect(dialog.getByText('Could not load this page')).toBeVisible()
  await dialog.getByRole('button', { name: 'Try again' }).click()
  await expect(dialog.getByRole('heading', { name: 'Study today and review notes' })).toBeVisible()
})

test('searchable relationships and the journal calendar work with populated data', async ({ page }, info) => {
  if (info.project.name === 'mobile') await page.setViewportSize({ width: 320, height: 720 })
  await register(page)
  const headers = await workspaceHeaders(page)
  const { data: dashboard } = await (await page.request.get('/api/v1/dashboard', { headers })).json()
  const special = 'Early account ' + 'X'.repeat(45)
  for (const [index, title] of [special, ...Array.from({ length: 13 }, (_, i) => 'Newer account ' + i)].entries()) {
    const response = await page.request.post('/api/v1/accounts', { headers, data: { title, kind: 'cash', currency: index ? 'MAD' : 'EUR' } })
    expect(response.status()).toBe(201)
  }
  const journal = await page.request.post('/api/v1/journal', { headers, data: { title: 'A private entry', entry_on: dashboard.date, description: '**A reflection**' } })
  expect(journal.status()).toBe(201)
  await page.goto('/finance/transactions')
  await page.getByRole('button', { name: 'New transaction', exact: true }).first().click()
  const dialog = page.getByRole('dialog')
  const account = dialog.getByLabel('Account', { exact: true })
  await expect(account.locator('option').filter({ hasText: special })).toHaveCount(0)
  await dialog.getByRole('button', { name: 'Search options', exact: true }).first().click()
  await dialog.getByRole('searchbox', { name: /Search options · Account/ }).fill('Early account')
  await account.selectOption({ label: special + ' · EUR' })
  await dialog.getByLabel('Title').fill('A euro expense ' + 'longword'.repeat(9))
  await dialog.getByLabel('Amount').fill('12.34')
  await dialog.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(dialog).toHaveCount(0)
  await expect(page.getByText(/€12\.34/)).toBeVisible()
  await expectPageFits(page)

  await page.goto('/journal')
  const calendar = page.getByRole('region', { name: 'Journal calendar' })
  await calendar.getByRole('button', { name: /Journal entry/ }).click()
  await page.getByRole('button', { name: 'A private entry', exact: true }).click()
  await expect(dialog.getByText('A reflection')).toBeVisible()
  await expectPageFits(page)
})

test('language and theme work on public and sign-in routes', async ({ page }, info) => {
  if (info.project.name === 'mobile') await page.setViewportSize({ width: 320, height: 720 })
  await page.goto('/')
  await page.getByLabel('Language', { exact: true }).selectOption('fr')
  await page.getByRole('button', { name: 'Mode sombre' }).click()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
  await expect(page.locator('html')).toHaveAttribute('lang', 'fr')
  await expect(page.getByRole('heading', { name: 'Votre vie, en harmonie.' })).toBeVisible()
  await expectPageFits(page)
  await page.goto('/login')
  await expect(page.getByRole('heading', { name: 'Bon retour' })).toBeVisible()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
  await page.getByRole('button', { name: 'Mode clair' }).click()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light')
  await expectPageFits(page)
})

test('focus timer keeps its paused state across reloads and can be resumed and cancelled', async ({ page }, info) => {
  if (info.project.name === 'mobile') await page.setViewportSize({ width: 320, height: 720 })
  await register(page)
  await page.goto('/focus')
  await expect(page.getByRole('heading', { name: 'Focus timer' })).toBeVisible()
  await page.getByLabel('Duration in minutes').fill('2')
  await page.getByLabel('Count as study time').check()
  await page.getByRole('button', { name: 'Start timer' }).click()
  const timer = page.getByRole('timer', { name: 'Time remaining' })
  await expect(timer).toHaveText(/^(02:00|01:[0-5]\d)$/)
  await page.getByRole('button', { name: 'Pause timer' }).click()
  await expect(page.getByRole('button', { name: 'Resume timer' })).toBeVisible()
  const paused = await timer.textContent()
  await page.reload()
  await expect(page.getByRole('button', { name: 'Resume timer' })).toBeVisible()
  await expect(timer).toHaveText(paused ?? '')
  await page.getByRole('button', { name: 'Resume timer' }).click()
  await expect(page.getByRole('button', { name: 'Pause timer' })).toBeVisible()
  await expectPageFits(page)
  await page.getByRole('button', { name: 'Cancel timer' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Cancel timer' }).click()
  await expect(page.getByRole('region', { name: 'Session history' }).getByText('Cancelled')).toBeVisible()
  await page.getByRole('button', { name: 'Short break' }).click()
  await expect(page.getByLabel('Duration in minutes')).toHaveValue('5')
  await expect(page.getByLabel('Count as study time')).toHaveCount(0)
  await expectPageFits(page)
})

test('daily plans and weekly reflections reload with real schedule and review records', async ({ page }, info) => {
  if (info.project.name === 'mobile') await page.setViewportSize({ width: 320, height: 820 })
  await register(page)
  const headers = await workspaceHeaders(page)
  const { data: { date } } = await (await page.request.get('/api/v1/dashboard', { headers })).json()
  const longTitle = 'StudyTopicWithoutBreak'.repeat(4)
  const task = await page.request.post('/api/v1/tasks', { headers, data: { title: longTitle, due_on: date, status: 'completed' } })
  expect(task.status()).toBe(201)
  const create = async (resource: string, data: object) => {
    const response = await page.request.post('/api/v1/' + resource, { headers, data })
    expect(response.status()).toBe(201)
    return (await response.json()).data.id
  }
  await create('tasks', { title: 'Submit urgent reading notes', due_on: date, priority: 'urgent' })
  const category = await create('categories', { name: 'Course supplies', module: 'finance' })
  const account = await create('accounts', { title: 'Reading account', kind: 'cash', currency: 'EUR' })
  await create('budgets', { category_id: category, currency: 'EUR', month_on: date.slice(0, 7) + '-01', amount_minor: 1000 })
  await create('transactions', { title: 'Course supplies', category_id: category, account_id: account, kind: 'expense', amount_minor: 800, occurred_on: date })

  await page.goto('/planner')
  await expect(page.getByRole('region', { name: 'Tasks due' }).getByRole('link', { name: longTitle })).toBeVisible()
  await expect(page.getByRole('region', { name: 'Suggested task priorities' }).getByRole('link', { name: 'Submit urgent reading notes' })).toBeVisible()
  await expectPageFits(page)
  await page.getByLabel('First priority').fill('Review the annotated chapter')
  await page.getByLabel('Quick notes').fill('Bring the library book.')
  await page.getByLabel('End-of-day review').fill('Read the first half.')
  await page.getByRole('button', { name: 'Save daily plan' }).click()
  await expect(page.getByText('Plan saved.', { exact: true })).toBeVisible()
  await page.reload()
  await expect(page.getByLabel('First priority')).toHaveValue('Review the annotated chapter')
  await expect(page.getByLabel('Quick notes')).toHaveValue('Bring the library book.')
  await expect(page.getByLabel('End-of-day review')).toHaveValue('Read the first half.')

  await page.getByRole('link', { name: 'Weekly review', exact: true }).click()
  await expect(page.getByRole('region', { name: 'Completed tasks' }).getByRole('link', { name: longTitle })).toBeVisible()
  await expect(page.getByText('Check monthly budgets that reached at least 80 percent of their limit.', { exact: true })).toBeVisible()
  await page.getByLabel('What will you do differently next week?').fill('Start reading on Monday.')
  await page.getByRole('button', { name: 'Save reflection' }).click()
  await expect(page.getByText('Plan saved.', { exact: true })).toBeVisible()
  await page.reload()
  await expect(page.getByLabel('What will you do differently next week?')).toHaveValue('Start reading on Monday.')
  await expectPageFits(page)
})

test('knowledge notes save, search, render Markdown and link to a course', async ({ page }, info) => {
  if (info.project.name === 'mobile') await page.setViewportSize({ width: 320, height: 820 })
  await register(page)
  const headers = await workspaceHeaders(page)
  const newCourse = await page.request.post('/api/v1/courses', { headers, data: { title: 'Literature seminar' } })
  expect(newCourse.status()).toBe(201)
  const { data: { id: course } } = await newCourse.json()
  await page.goto('/education/courses')
  await page.getByRole('link', { name: 'Course notes' }).click()
  await expect(page).toHaveURL(new RegExp('/notes\\?course_id=' + course + '$'))
  await page.getByRole('button', { name: 'New note' }).first().click()
  const editor = page.getByRole('dialog', { name: 'New note' })
  await editor.getByLabel('Title').fill('Chapter review')
  await editor.getByLabel('Note (Markdown)').fill('## Narrative structure\n\nA **different viewpoint**.\n\n![Outside image](https://example.test/pixel.png)')
  await expect(editor.getByLabel('Course', { exact: true })).toHaveValue(String(course))
  await editor.getByRole('button', { name: 'Save' }).click()
  await expect(editor).not.toBeVisible()
  await page.reload()
  await page.getByRole('searchbox', { name: 'Search notes' }).fill('different viewpoint')
  await page.getByRole('button', { name: 'Chapter review', exact: true }).click()
  const detail = page.getByRole('dialog', { name: 'Chapter review' })
  await expect(detail.getByRole('heading', { name: 'Narrative structure' })).toBeVisible()
  await expect(detail.locator('strong')).toHaveText('different viewpoint')
  await expect(detail.locator('img')).toHaveCount(0)
  await expect(detail.getByRole('link', { name: 'Literature seminar' })).toHaveAttribute('href', '/education/courses?resource=courses&record=' + course)
  await expectPageFits(page)
})

test('calendar imports a local ICS file and skips a repeat upload', async ({ page }, info) => {
  if (info.project.name === 'mobile') await page.setViewportSize({ width: 320, height: 820 })
  await register(page)
  const headers = await workspaceHeaders(page)
  const { data: { date } } = await (await page.request.get('/api/v1/dashboard', { headers })).json()
  await page.goto('/calendar')
  await page.getByRole('button', { name: 'Import ICS' }).click()
  const dialog = page.getByRole('dialog', { name: 'Import calendar events' })
  const calendar = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'BEGIN:VEVENT', 'UID:e2e-class@example.test',
    'SUMMARY:Imported study session', 'DTSTART;VALUE=DATE:' + date.replaceAll('-', ''), 'END:VEVENT', 'END:VCALENDAR'].join('\r\n')
  await dialog.getByLabel('Calendar file').setInputFiles({ name: 'study.ics', mimeType: 'text/calendar', buffer: Buffer.from(calendar) })
  await dialog.getByRole('button', { name: 'Import events' }).click()
  await expect(dialog.getByRole('status')).toHaveText(/Imported 1 · Duplicates skipped 0/)
  await dialog.getByRole('button', { name: 'Import events' }).click()
  await expect(dialog.getByRole('status')).toHaveText(/Imported 0 · Duplicates skipped 1/)
  await dialog.getByRole('button', { name: 'Close', exact: true }).last().click()
  await page.getByRole('searchbox', { name: 'Search calendar' }).fill('Imported study session')
  await expect(page.getByRole('button', { name: 'Imported study session', exact: true })).toHaveCount(1)
  await expectPageFits(page)
})

test('finance reports and downloads the selected month and currency', async ({ page }, info) => {
  if (info.project.name === 'mobile') await page.setViewportSize({ width: 320, height: 820 })
  await register(page)
  const headers = await workspaceHeaders(page)
  const { data: { date } } = await (await page.request.get('/api/v1/dashboard', { headers })).json()
  const month = new Date(Date.UTC(Number(date.slice(0, 4)), Number(date.slice(5, 7)) - 2, 1)).toISOString().slice(0, 7)
  const create = async (resource: string, data: object) => {
    const response = await page.request.post('/api/v1/' + resource, { headers, data })
    expect(response.status(), resource).toBe(201)
    return (await response.json()).data.id
  }
  const account = await create('accounts', { title: 'European wallet', kind: 'cash', currency: 'EUR' })
  const category = await create('categories', { name: 'Course supplies', module: 'finance' })
  await create('budgets', { category_id: category, currency: 'EUR', month_on: month + '-01', amount_minor: 1000 })
  await create('transactions', { title: 'Course notebook', account_id: account, category_id: category, kind: 'expense', amount_minor: 840, occurred_on: month + '-07' })
  await create('transactions', { title: 'Current month ticket', account_id: account, kind: 'expense', amount_minor: 200, occurred_on: date })
  await page.goto('/finance')
  await page.getByLabel('Report month').fill(month)
  await page.getByLabel('Currency').selectOption('EUR')
  await expect(page.getByText('Near budget limit', { exact: true })).toBeVisible()
  await expect(page.getByText('€8.40', { exact: true }).first()).toBeVisible()
  const downloadPromise = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Export month CSV' }).click()
  const download = await downloadPromise
  expect(download.suggestedFilename()).toBe('lifeos-finance-' + month + '.csv')
  let csv = ''
  for await (const chunk of await download.createReadStream()) csv += chunk.toString()
  expect(csv).toContain('Course notebook')
  expect(csv).not.toContain('Current month ticket')
  await expectPageFits(page)
})

test('education renders the timetable and plans exam revision for an owned course', async ({ page }, info) => {
  if (info.project.name === 'mobile') await page.setViewportSize({ width: 320, height: 820 })
  await register(page)
  const headers = await workspaceHeaders(page)
  const { data: { date } } = await (await page.request.get('/api/v1/dashboard', { headers })).json()
  const create = async (resource: string, data: object) => {
    const response = await page.request.post('/api/v1/' + resource, { headers, data })
    expect(response.status(), resource).toBe(201)
    return (await response.json()).data.id
  }
  const course = await create('courses', { title: 'Chemistry' })
  await create('classes', { title: 'Kinetics tutorial', course_id: course, weekday: new Date(date + 'T12:00:00Z').getUTCDay() || 7,
    starts_time: '09:00', ends_time: '10:00', location: 'Room 4' })
  await create('exams', { title: 'Chemical kinetics exam', course_id: course, due_on: date })
  await page.goto('/education/classes')
  const timetable = page.getByRole('region', { name: 'Weekly timetable' })
  await expect(timetable.getByRole('link', { name: 'Kinetics tutorial' })).toBeVisible()
  await expect(timetable.getByText('Chemistry · Room 4')).toBeVisible()
  await timetable.getByRole('button', { name: 'Next week' }).click()
  await expect(timetable.getByRole('link', { name: 'Kinetics tutorial' })).toBeVisible()
  await expectPageFits(page)

  await page.getByRole('link', { name: 'Exams', exact: true }).click()
  await page.getByRole('button', { name: 'Plan revision' }).click()
  const editor = page.getByRole('dialog', { name: 'New study session' })
  await expect(editor.getByLabel('Course', { exact: true })).toHaveValue(String(course))
  await expect(editor.getByLabel('Completed', { exact: true })).not.toBeChecked()
  await editor.getByRole('button', { name: 'Save' }).click()
  await expect(editor).not.toBeVisible()
  await page.getByRole('link', { name: 'Study planner', exact: true }).click()
  await expect(page.getByRole('region', { name: 'Upcoming study sessions' }).getByRole('link', { name: 'Chemical kinetics exam' })).toBeVisible()
  await expectPageFits(page)
})

test('production PWA caches its public assets and gives a private offline fallback', async ({ page, context }, info) => {
  test.skip(process.env.LIFEOS_E2E_PWA !== '1', 'Serve the production build and set LIFEOS_E2E_PWA=1.')
  if (info.project.name === 'mobile') await page.setViewportSize({ width: 320, height: 820 })
  await register(page)
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true)
  const manifest = await page.request.get('/manifest.webmanifest')
  expect(manifest.ok()).toBeTruthy()
  expect(await manifest.json()).toMatchObject({ name: 'LifeOS', scope: '/', display: 'standalone',
    icons: [{ sizes: '192x192' }, { sizes: '512x512' }] })
  for (const [path, size] of [['/pwa-192.png', 192], ['/pwa-512.png', 512]] as const) {
    const icon = await page.request.get(path)
    const png = await icon.body()
    expect(png.readUInt32BE(16)).toBe(size)
    expect(png.readUInt32BE(20)).toBe(size)
  }
  await page.goto('/finance')
  await expect(page.getByRole('heading', { name: 'Finance', exact: true, level: 1 })).toBeVisible()
  const privateReads = await page.evaluate(async () => {
    return Promise.all(['/api/v1/me', '/api/v1/finance', '/api/v1/journal'].map(async path => {
      const response = await fetch(path, { headers: { Accept: 'application/json' } })
      return response.status
    }))
  })
  expect(privateReads).toEqual([200, 200, 200])
  const cached = await page.evaluate(async () => {
    const names = await caches.keys()
    const files = await Promise.all(names.map(async name => (await (await caches.open(name)).keys()).map(request => new URL(request.url).pathname)))
    return files.flat()
  })
  expect(cached).toContain('/offline.html')
  expect(cached.some(path => /^\/assets\/.*\.js$/.test(path))).toBeTruthy()
  expect(cached).toEqual(expect.arrayContaining(['/appearance-init.js', '/fonts/geist.woff2']))
  expect(cached.every(path => /^\/(?:assets\/[^/]+|offline\.html|manifest\.webmanifest|lifeos\.svg|apple-touch-icon\.png|pwa-(?:192|512)\.png|appearance-init\.js|fonts\/geist\.woff2)$/.test(path))).toBeTruthy()

  await context.setOffline(true)
  try {
    await expect(page.getByText('Offline. Reconnect to load and save records.')).toBeVisible()
    expect(await page.evaluate(() => fetch('/api/v1/finance').then(() => true, () => false))).toBe(false)
    await page.goto('/finance')
    await expect(page.getByRole('heading', { name: 'LifeOS is offline' })).toBeVisible()
    await expect(page.getByRole('heading', { name: 'Finance', exact: true })).toHaveCount(0)
    await expectPageFits(page)
  } finally {
    await context.setOffline(false)
  }
  await page.getByRole('link', { name: 'Try again' }).click()
  await expect(page.getByRole('heading', { name: 'Finance', exact: true, level: 1 })).toBeVisible()
})

test('populated French views and mirrored layouts remain navigable', async ({ page, context }, info) => {
  const mobile = info.project.name === 'mobile'
  await page.setViewportSize({ width: mobile ? 320 : 1440, height: 850 })
  await register(page)
  const headers = await workspaceHeaders(page)
  const response = await page.request.post('/api/v1/notes', { headers, data: { title: 'Équations du cours' } })
  expect(response.status()).toBe(201)
  await page.goto('/settings')
  await page.getByLabel('Language').selectOption('fr')
  await page.getByRole('button', { name: 'Enregistrer les paramètres' }).click()
  await expect(page.getByText('Paramètres enregistrés.', { exact: true })).toBeVisible()
  await page.goto('/notes')
  await expect(page.locator('html')).toHaveAttribute('lang', 'fr')
  await expect(page.locator('html')).toHaveAttribute('dir', 'ltr')
  await expect(page.getByRole('heading', { name: 'Carnet de notes', exact: true, level: 1 })).toBeVisible()
  await page.getByRole('searchbox', { name: 'Rechercher des notes' }).fill('Équations')
  await expect(page.getByRole('button', { name: 'Équations du cours', exact: true })).toBeVisible()
  await expectPageFits(page)

  await page.evaluate(() => { document.documentElement.dir = 'rtl' })
  if (mobile) await page.getByRole('button', { name: 'Ouvrir le menu' }).click()
  await expect.poll(() => page.locator('.sidebar').evaluate(node => Math.abs(node.getBoundingClientRect().right - document.documentElement.clientWidth))).toBeLessThanOrEqual(1)
  if (mobile) {
    await page.keyboard.press('Escape')
    await expect(page.getByRole('button', { name: 'Ouvrir le menu' })).toBeFocused()
  }
  await expectPageFits(page)
  await page.goto('/education/classes')
  const nextWeek = page.getByRole('button', { name: 'Semaine suivante' })
  await expect(nextWeek).toBeVisible()
  await page.evaluate(() => { document.documentElement.dir = 'rtl' })
  await expect(nextWeek.locator('svg')).toHaveCSS('transform', 'matrix(-1, 0, 0, 1, 0, 0)')
  await nextWeek.press('Enter')
  await expectPageFits(page)
  if (process.env.LIFEOS_E2E_PWA === '1') {
    await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true)
    await context.setOffline(true)
    try {
      await page.goto('/notes')
      await expect(page.getByRole('heading', { name: 'LifeOS est hors ligne' })).toBeVisible()
    } finally {
      await context.setOffline(false)
    }
  }
})
