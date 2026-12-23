import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';

const origin = process.env.LIFEOS_E2E_URL ?? 'http://127.0.0.1:5173';
class Client {
  cookies = new Map();
  async request(path, method = 'GET', data, csrf = true) {
    const headers = { Accept: 'application/json', Origin: origin };
    if (this.cookies.size) headers.Cookie = [...this.cookies].map(([name, value]) => name + '=' + value).join('; ');
    if (csrf && this.cookies.has('XSRF-TOKEN')) headers['X-XSRF-TOKEN'] = decodeURIComponent(this.cookies.get('XSRF-TOKEN'));
    if (data !== undefined && !(data instanceof FormData)) headers['Content-Type'] = 'application/json';
    const body = data === undefined || data instanceof FormData ? data : JSON.stringify(data);
    const res = await fetch(origin + path, { method, headers, body, signal: AbortSignal.timeout(45000) });
    for (const header of res.headers.getSetCookie()) {
      const pair = header.split(';')[0];
      const at = pair.indexOf('=');
      this.cookies.set(pair.slice(0, at), pair.slice(at + 1));
    }
    const raw = await res.text();
    let value = raw;
    if (raw && res.headers.get('content-type')?.includes('json')) {
      try { value = JSON.parse(raw); }
      catch { throw new Error(method + ' ' + path + ' returned malformed JSON. Check PHP startup errors and upload_tmp_dir.'); }
    }
    return { status: res.status, value, headers: res.headers };
  }
}
const checks = [];
async function check(label, fn) {
  try { await fn(); checks.push({ label, pass: true }); }
  catch (error) { checks.push({ label, pass: false, reason: error.message }); }
}
async function api(client, method, path, data, expected = 200, csrf = true) {
  let { status, value, headers } = await client.request('/api/v1' + path, method, data, csrf);
  // Account changes are limited to a few each minute. The checks wait as long as the server asks, once.
  if (status === 429 && expected !== 429) {
    await new Promise((resolve) => setTimeout(resolve, (Number(headers.get('retry-after')) || 60) * 1000 + 500));
    ({ status, value, headers } = await client.request('/api/v1' + path, method, data, csrf));
  }
  assert.equal(status, expected, method + ' ' + path + (value?.message ? ' ' + value.message : ''));
  return value;
}
const owner = new Client();
const outsider = new Client();
const anon = new Client();
const password = 'fixture-password-20';
const email = 'fixture-' + randomUUID() + '@example.test';
await check('Anonymous API rejection and CSRF on signup', async () => {
  await api(anon, 'GET', '/me', undefined, 401);
  assert.equal((await owner.request('/sanctum/csrf-cookie')).status, 204);
  await api(owner, 'POST', '/auth/register', { name: 'Review Owner', email, password }, 419, false);
  await api(owner, 'POST', '/auth/register', { name: 'Review Owner', email, password }, 201);
  assert.equal((await outsider.request('/sanctum/csrf-cookie')).status, 204);
  await api(outsider, 'POST', '/auth/register', { name: 'Review Second Owner', email: 'fixture-' + randomUUID() + '@example.test', password }, 201);
});
await check('Local mail-disabled contract and persisted settings', async () => {
  const pref = await api(owner, 'PUT', '/me/preferences', { timezone: 'Africa/Casablanca', currency: 'MAD', preferred_name: 'Review', language: 'fr', onboarded: true });
  assert.equal(pref.data.preference.language, 'fr');
  const me = await api(owner, 'GET', '/me');
  assert.equal(me.data.preference.timezone, 'Africa/Casablanca');
  await api(owner, 'POST', '/auth/forgot-password', { email }, 503);
});
const dateAtOwner = (await api(owner, 'GET', '/dashboard')).data.date;
const date = dateAtOwner;
const month = date.slice(0, 7) + '-01';
const ids = {};
const data = {};
const name = title => ({ title });
const dates = { start_on: '2026-09-01', due_on: '2026-10-31' };
const factories = {
  categories: () => ({ name: 'Review finance category', module: 'finance', color: '#287555' }),
  tags: () => ({ name: 'Fixture tag' }),
  projects: () => ({ ...name('Fixture Project'), ...dates }),
  goals: () => ({ ...name('Fixture Goal'), target: '100.00', progress: '15.00' }),
  'academic-years': () => ({ ...name('Fixture Year'), start_on: '2026-09-01', due_on: '2027-08-31' }),
  semesters: () => ({ ...name('Fixture Semester'), academic_year_id: ids['academic-years'], ...dates }),
  professors: () => ({ ...name('Fixture Professor'), email: 'professor@example.test' }),
  courses: () => ({ ...name('Fixture Course'), semester_id: ids.semesters, professor_id: ids.professors, weight: 2 }),
  accounts: () => ({ ...name('Fixture Account'), kind: 'cash', currency: 'MAD', opening_minor: 100 }),
  tasks: () => ({ ...name('Fixture Task'), due_on: dateAtOwner, project_id: ids.projects, goal_id: ids.goals, course_id: ids.courses, tag_ids: [ids.tags] }),
  events: () => ({ ...name('Fixture Event'), starts_at: date + 'T09:00', ends_at: date + 'T10:00', timezone: 'Africa/Casablanca' }),
  milestones: () => ({ ...name('Fixture Milestone'), project_id: ids.projects, due_on: date }),
  'goal-milestones': () => ({ ...name('Fixture Goal Milestone'), goal_id: ids.goals, due_on: date }),
  transactions: () => ({ ...name('Fixture Expense'), account_id: ids.accounts, category_id: ids.categories, kind: 'expense', amount_minor: 257, occurred_on: date }),
  budgets: () => ({ category_id: ids.categories, currency: 'MAD', month_on: month, amount_minor: 1000 }),
  subscriptions: () => ({ ...name('Fixture Subscription'), account_id: ids.accounts, category_id: ids.categories, amount_minor: 257, due_on: date, recurrence: 'monthly' }),
  savings: () => ({ ...name('Fixture Savings'), currency: 'MAD', target_minor: 1000, saved_minor: 600 }),
  habits: () => ({ ...name('Fixture Habit'), start_on: date, frequency: 'daily', goal_id: ids.goals }),
  classes: () => ({ ...name('Fixture Class'), course_id: ids.courses, weekday: 1, starts_time: '09:00', ends_time: '10:00' }),
  assignments: () => ({ ...name('Fixture Assignment'), course_id: ids.courses, due_on: date }),
  exams: () => ({ ...name('Fixture Exam'), course_id: ids.courses, due_on: date }),
  grades: () => ({ ...name('Fixture Grade'), course_id: ids.courses, score: 16, maximum: 20 }),
  'study-sessions': () => ({ ...name('Fixture Study'), course_id: ids.courses, minutes: 45, due_on: date }),
  journal: () => ({ ...name('Fixture Journal'), entry_on: date, tag_ids: [ids.tags], description: '**Private test reflection**', mood: 'good' }),
  notes: () => ({ ...name('Fixture Note'), description: '## Reading', tag_ids: [ids.tags], course_id: ids.courses, project_id: ids.projects, goal_id: ids.goals }),
};
const created = [];
for (const [kind, fields] of Object.entries(factories)) {
  await check(kind + ' create, list, read, edit', async () => {
    const body = fields();
    const path = '/' + kind;
    const row = (await api(owner, 'POST', path, body, 201)).data;
    ids[kind] = row.id;
    created.push(kind);
    const listed = await api(owner, 'GET', path);
    assert(listed.data.some(item => item.id === row.id), 'Created record appears in list');
    assert.equal((await api(owner, 'GET', path + '/' + row.id)).data.id, row.id);
    const key = 'name' in body ? 'name' : 'title' in body ? 'title' : 'amount_minor';
    data[kind] = { ...body, [key]: typeof body[key] === 'number' ? body[key] + 1 : body[key] + ' edited' };
    assert.equal((await api(owner, 'PUT', path + '/' + row.id, data[kind])).data[key], data[kind][key]);
  });
}
await check('Each private resource rejects another owner', async () => {
  for (const kind of created) {
    const path = '/' + kind + '/' + ids[kind];
    await api(outsider, 'GET', path, undefined, 404);
    await api(outsider, 'PUT', path, data[kind], 404);
    await api(outsider, 'DELETE', path, undefined, 404);
  }
  await api(outsider, 'POST', '/tasks', { title: 'Fixture forbidden relation', project_id: ids.projects }, 422);
});
await check('Database dashboard, finance, budget, grade, habit and exports', async () => {
  const dashboard = (await api(owner, 'GET', '/dashboard')).data;
  assert(dashboard.tasks.some(row => row.id === ids.tasks));
  const summary = (await api(owner, 'GET', '/finance')).data;
  assert.equal(summary.monthly.MAD.expense, 257);
  assert.equal(summary.budgets[0].spent_minor, 257);
  assert.equal(Number(summary.savings.MAD), 600);
  assert.equal((await api(owner, 'GET', '/grade-summary')).data.average, 16);
  await api(owner, 'PUT', '/habits/' + ids.habits + '/completion', { date: dateAtOwner, value: 1 });
  assert.equal((await api(owner, 'GET', '/dashboard')).data.habits_done, 1);
  assert.match(await api(owner, 'GET', '/calendar/ics?from=' + date + '&to=' + date), /BEGIN:VCALENDAR/);
  assert.match(await api(owner, 'GET', '/finance/csv'), /Fixture Expense/);
  assert.match(await api(owner, 'GET', '/analytics/csv'), /study_minutes/);
  assert.equal((await api(owner, 'GET', '/journal/export')).length, 1);
  const exported = await api(owner, 'GET', '/me/export');
  assert.equal(exported.account.password, undefined);
  assert.equal(exported.journal.length, 1);
});
await check('Previously reproduced dashboard, semester, project and analytics issues', async () => {
  const onDash = (await api(owner, 'GET', '/dashboard')).data.tasks.find(row => row.id === ids.tasks);
  assert.deepEqual(onDash.tag_ids, [ids.tags]);
  const afterTerm = (await api(owner, 'GET', '/calendar?from=2026-11-30&to=2026-11-30')).data;
  assert(!afterTerm.some(event => event.source === 'classes' && event.id === ids.classes));
  await api(owner, 'PUT', '/projects/' + ids.projects, { start_on: '2026-11-30' }, 422);
  await api(owner, 'PUT', '/semesters/' + ids.semesters, { due_on: '2027-09-01' }, 422);
  const report = (await api(owner, 'GET', '/analytics?period=month&date=' + date)).data;
  assert.equal(report.habits_done, 1);
  const csv = await api(owner, 'GET', '/analytics/csv?period=month&date=' + date);
  assert(csv.split('\n')[0].includes('habits_done'));
  assert(csv.includes('budget,' + month));
});
await check('Identical CSV imports are idempotent', async () => {
  const file = new Blob(['date,kind,title,amount,account,destination,category\n' + date + ',expense,Ticket,1.23,' + data.accounts.title + ',,\n'], { type: 'text/csv' });
  function upload(name) {
    const form = new FormData();
    form.append('file', file, name);
    return form;
  }
  assert.equal((await api(owner, 'POST', '/finance/csv', upload('original.csv'), 201)).data.imported, 1);
  assert.deepEqual((await api(owner, 'POST', '/finance/csv', upload('renamed.csv'))).data, { imported: 0, duplicate: true });
  const rows = (await api(owner, 'GET', '/transactions?q=Ticket')).data;
  assert.equal(rows.length, 1);
  assert.equal(rows[0].currency, 'MAD');
  assert.equal(rows[0].amount_minor, 123);
  await api(owner, 'DELETE', '/transactions/' + rows[0].id, undefined, 204);
});
await check('Focus timer is persisted and scoped to the signed-in account', async () => {
  const { data: session } = await api(owner, 'POST', '/focus/sessions', { kind: 'focus', minutes: 5, task_id: ids.tasks, study: true }, 201);
  await api(outsider, 'PATCH', '/focus/sessions/' + session.id, { action: 'cancel' }, 404);
  const { data: paused } = await api(owner, 'PATCH', '/focus/sessions/' + session.id, { action: 'pause' });
  assert.equal(paused.state, 'paused');
  assert(paused.remaining_seconds > 0);
  assert.equal((await api(owner, 'GET', '/focus')).data.active.id, session.id);
  await api(owner, 'PATCH', '/focus/sessions/' + session.id, { action: 'cancel' });
  assert.equal((await api(owner, 'GET', '/focus')).data.active, null);
});
await check('Daily plans and weekly reflections are persisted per account', async () => {
  const plan = { priorities: ['Complete the reading'], notes: 'Private plan', reflection: 'Review the chapter' };
  const day = '/planning/day?date=' + date;
  const week = '/planning/week?date=' + date;
  await api(owner, 'PUT', day, plan);
  assert.deepEqual((await api(owner, 'GET', day)).data.entry, plan);
  await api(outsider, 'PUT', '/me/preferences', { timezone: 'Africa/Casablanca' });
  assert.equal((await api(outsider, 'GET', day)).data.entry.notes, null);
  await api(owner, 'PUT', week, { reflection: 'Start on Monday' });
  assert.equal((await api(owner, 'GET', week)).data.entry.reflection, 'Start on Monday');
});
await check('Month and year reflections remain separate and owner-scoped', async () => {
  const monthReview = '/planning/month?date=' + date;
  const yearReview = '/planning/year?date=' + date;
  await api(owner, 'PUT', monthReview, { reflection: 'Monthly check-in' });
  await api(owner, 'PUT', yearReview, { reflection: 'Annual review' });
  assert.equal((await api(owner, 'GET', monthReview)).data.entry.reflection, 'Monthly check-in');
  assert.equal((await api(owner, 'GET', yearReview)).data.entry.reflection, 'Annual review');
  assert.equal((await api(outsider, 'GET', yearReview)).data.entry.reflection, null);
});
await check('Study objectives require an owned course and can be removed', async () => {
  const path = '/planning/study-objectives';
  const body = { course_id: ids.courses, target_minutes: 120 };
  await api(outsider, 'PUT', path, body, 422);
  await api(owner, 'PUT', path, body, 204);
  const [objective] = (await api(owner, 'GET', path)).data.objectives;
  assert.equal(objective.course_id, ids.courses);
  assert.equal(objective.target_minutes, 120);
  await api(outsider, 'DELETE', path + '/' + ids.courses, undefined, 404);
  await api(owner, 'DELETE', path + '/' + ids.courses, undefined, 204);
  assert.deepEqual((await api(owner, 'GET', path)).data.objectives, []);
});
await check('Markdown export is private and includes the saved note', async () => {
  const path = '/notes/' + ids.notes + '/markdown';
  const response = await owner.request('/api/v1' + path);
  assert.equal(response.status, 200);
  assert.match(response.headers.get('content-type'), /^text\/markdown/);
  assert.match(response.headers.get('cache-control'), /\bno-store\b/);
  assert.match(response.value, /## Reading/);
  await api(outsider, 'GET', path, undefined, 404);
});
await check('Calendar upload validates and deduplicates ICS events', async () => {
  const calendar = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'BEGIN:VEVENT', 'UID:ics-api@example.test',
    'SUMMARY:API study event', 'DTSTART;VALUE=DATE:' + date.replaceAll('-', ''), 'END:VEVENT', 'END:VCALENDAR'].join('\r\n');
  const upload = new FormData();
  upload.append('file', new Blob([calendar], { type: 'text/calendar' }), 'lifeos-synthetic.ics');
  assert.equal((await api(owner, 'POST', '/calendar/ics', upload, 201)).data.imported, 1);
  assert.equal((await api(owner, 'POST', '/calendar/ics', upload)).data.duplicates, 1);
  assert.equal((await api(outsider, 'GET', '/events?q=API%20study%20event')).data.length, 0);
});
await check('Monthly finance trends match the filtered ledger export', async () => {
  const selected = month.slice(0, 7);
  const report = (await api(owner, 'GET', '/finance?month=' + selected)).data;
  assert.equal(report.report_month, selected);
  assert.equal(report.series.length, 6);
  assert.equal(report.series.at(-1).totals.MAD.expense, report.monthly.MAD.expense);
  assert((await api(owner, 'GET', '/finance/csv?month=' + selected)).includes('Fixture Expense'));
});
await check('Private responses opt out of caching and oversized record IDs return 404', async () => {
  for (const path of ['/me', '/dashboard', '/journal', '/finance/csv']) {
    const response = await owner.request('/api/v1' + path);
    assert.equal(response.status, 200);
    assert.match(response.headers.get('cache-control'), /\bno-store\b/);
  }
  await api(owner, 'GET', '/tasks/92233720368547758070', undefined, 404);
});
for (const kind of [...created].reverse()) {
  await check(kind + ' delete', async () => {
    const path = '/' + kind + '/' + ids[kind];
    await api(owner, 'DELETE', path, undefined, 204);
    await api(owner, 'GET', path, undefined, 404);
  });
}
await check('Profile, password, and session lifecycle', async () => {
  const next = 'fixture-password-after-change';
  const otherSession = new Client();
  await otherSession.request('/sanctum/csrf-cookie');
  await api(otherSession, 'POST', '/auth/login', { email, password });
  const profile = await api(owner, 'PUT', '/me/profile', { name: 'Review Owner Updated', email });
  assert.equal(profile.data.name, 'Review Owner Updated');
  await api(owner, 'PUT', '/me/password', { current_password: password, password: next, password_confirmation: next }, 204);
  await api(otherSession, 'GET', '/me', undefined, 401);
  await api(owner, 'POST', '/auth/logout', undefined, 204);
  await api(owner, 'GET', '/me', undefined, 401);
  await owner.request('/sanctum/csrf-cookie');
  await api(owner, 'POST', '/auth/login', { email, password: next });
  await api(owner, 'DELETE', '/me', { password: next }, 204);
  await api(owner, 'GET', '/me', undefined, 401);
});
console.log(JSON.stringify({ total: checks.length, passed: checks.filter(c => c.pass).length, failed: checks.filter(c => !c.pass), resources: created.length }, null, 2));
if (checks.some(c => !c.pass)) process.exitCode = 1;
