# LifeOS REST API

The API prefix is `/api/v1`. Send `Accept: application/json`. Send `Accept-Language: fr` for French messages. The first-party app uses Sanctum sessions. Initialize a CSRF cookie with `GET /sanctum/csrf-cookie`, include credentials, and send the URL-decoded `XSRF-TOKEN` cookie as `X-XSRF-TOKEN` on writes. The browser supplies its origin or referrer. [Laravel Sanctum](https://laravel.com/docs/12.x/sanctum#spa-authentication)

A single record response has a `data` member. Collections return `data` and pagination information. A successful creation returns 201 and deletes return 204. Validation errors use 422 with an `errors` object keyed by field. Resources outside the authenticated owner’s workspace return 404. An unauthenticated request returns 401 and a stale CSRF token returns 419.

## Account and workspace

| Method | Path | Purpose |
|---|---|---|
| POST | `/auth/register`, `/auth/login`, `/auth/logout` | Manage the session |
| POST | `/auth/forgot-password`, `/auth/reset-password` | Request and redeem an email reset token |
| GET | `/me`, `/me/export` | Current account and private JSON export |
| PUT | `/me/preferences`, `/me/profile`, `/me/password` | Update preferences, identity, or password |
| DELETE | `/me` | Delete account and data with current password |
| GET | `/dashboard`, `/search?q=term` | Dashboard summaries and owner-scoped search |
| GET | `/notifications?view=inbox` | Paginated inbox. Use `view=snoozed` to see active snoozes and their return times. |
| PUT | `/notifications/read`, `/notifications/{id}/read` | Mark all or one as read |
| PUT | `/notifications/{id}/snooze` | Set `duration` to `hour`, `day`, `week`, or `clear` |

Workspace search returns up to five recently updated matches per enabled resource. It searches note and journal text as well as titles and returns only record IDs and titles. Knowledge notes remain searchable when optional modules are disabled.

`PUT /me/preferences` accepts `focus_goal_minutes` from 1 to 720 or null, and `widget_sizes` mapping supported dashboard widget keys to `wide`. Omit a key from that map for standard width. Layout and focus targets belong to the signed-in account.

## Personal records

Each resource below exposes `GET /{resource}`, `POST /{resource}`, and `GET`, `PUT`, or `DELETE /{resource}/{id}`. Resource queries support `page` and `limit` up to 100. Named records support `q`. Projects, academic years, and semesters accept partial `PUT` updates and validate the result against the stored dates. Other resources require fields marked required on creation. Omit `tag_ids` to preserve relationships, or send an empty array to clear them.

Relationship selectors can set `options=1` for a compact paginated response. Use `q` to search, `module` to filter categories, `ids` for up to 25 comma-separated selected IDs, and `exclude` to omit one candidate. All lookup results are owner scoped. `GET /journal` accepts `from` and `to` for month navigation. `GET /exams?upcoming=1` returns the earliest open exams first.

| Area | Resources |
|---|---|
| Organization | `tasks`, `events`, `projects`, `milestones`, `categories`, `tags` |
| Finance | `accounts`, `transactions`, `budgets`, `subscriptions`, `savings` |
| Habits | `habits` |
| Education | `academic-years`, `semesters`, `professors`, `courses`, `classes`, `assignments`, `exams`, `grades`, `study-sessions` |
| Goals and journal | `goals`, `goal-milestones`, `journal` |

Record dates use `YYYY-MM-DD`. Local wall-clock times use `HH:mm`. Calendar events accept an ISO 8601 timestamp or a wall-clock datetime paired with an IANA timezone. Money writes use integer minor units. A transfer requires two different accounts with the same currency.

```json
{
  "title": "Library groceries",
  "kind": "expense",
  "account_id": 1,
  "amount_minor": 2735,
  "occurred_on": "2026-11-27"
}
```

## Module actions and exports

| Method | Path | Details |
|---|---|---|
| GET | `/tasks?view=today` | Also supports all, upcoming, overdue, completed, archived, priority, tag, category, project, course, and goal filters |
| POST | `/tasks/bulk` | Up to 100 IDs with complete, archive, restore, delete, or move |
| PUT | `/tasks/order` | Ordered list of up to 100 task IDs |
| GET | `/calendar?from=YYYY-MM-DD&to=YYYY-MM-DD` | Unified calendar for a bounded date range. Supports `source` and title search `q`. Projected task occurrences have `projected: true` and retain their calendar UID when materialized. |
| PUT | `/calendar/events/{id}/schedule` | Move an owned non-recurring event with `date` and optionally set its timed duration using `minutes`. Quick scheduling uses the account time zone and rejects local times inside a DST gap. |
| GET | `/calendar/ics?from=YYYY-MM-DD&to=YYYY-MM-DD` | ICS download uses the same module, search, and source filtering as the calendar. |
| POST | `/calendar/ics` | Upload an iCalendar 2.0 file in the multipart `file` field. Returns counts for `imported`, `duplicates`, and `cancelled`. |
| GET | `/finance?month=YYYY-MM` | Current balances and scheduled expenses, plus monthly totals, category spending, budget status, pace forecasts, and six months of trends separated by currency |
| GET | `/transactions?kind=income` | Filter ledger rows by `income`, `expense`, or `transfer` together with the usual search and pagination |
| GET, POST | `/finance/csv` | Download or import CSV. Import uses a multipart `file` field |
| GET | `/habit-summary` | Habit schedule, check-ins, streaks, totals, and heatmap |
| PUT | `/habits/{id}/completion` | Upsert a scheduled check-in using `date` and `value`. Send null to clear |
| GET | `/grade-summary` | Weighted averages at the configured grading scale |
| GET | `/study-sessions?upcoming=1` | Incomplete study sessions due today or later, ordered by date in the account's time zone |
| GET, PUT | `/planning/study-objectives?date=YYYY-MM-DD` | Read study objectives for the local week, or upsert one with `course_id` and `target_minutes` between 1 and 10080. Progress separates completed manual sessions from timed study. |
| DELETE | `/planning/study-objectives/{course}?date=YYYY-MM-DD` | Remove an objective for the selected course and week |
| GET | `/goal-progress/{id}` | Goal progress ordered newest first. Optional `period=week|month|year` covers the last 7, 30, or 365 local dates inclusive of today. Use `page` to navigate the results. Timestamps are ISO 8601. |
| GET, POST | `/notes` | List or create notes. The list supports `q` across title and Markdown, plus `category_id`, `tag_id`, `course_id`, `project_id`, and `goal_id`. |
| GET, PUT, DELETE | `/notes/{id}` | Read, update, or delete an owned note. Write fields include `title`, `description` as Markdown, `pinned`, `tag_ids`, and optional owned category, course, project, and goal IDs. |
| GET | `/notes/{id}/markdown` | Private Markdown attachment for an owned note |
| GET | `/journal/export` | Private journal JSON download |
| DELETE | `/journal/all` | Delete all journal entries using the current password |
| GET | `/analytics`, `/analytics/csv` | Report or CSV with `period=week|month|year` and optional anchor `date`. CSV accepts `section=all|productivity|finance|budgets`. |
| GET | `/focus?page=1` | Server time, the current timer, paginated history, and today's and this week's focus and study seconds in the account time zone |
| POST | `/focus/sessions` | Start a `focus`, `short_break`, or `long_break` timer with a duration in `minutes`. Focus sessions accept optional owned `task_id`, `course_id`, and `study` fields. |
| PATCH | `/focus/sessions/{id}` | Pause, resume, or cancel your timer using `action`. An active timer remains available across browser reloads and devices. |
| GET | `/planning/day?date=YYYY-MM-DD` | Saved entry, timeline, due tasks, scheduled habits, deadlines over the following seven days, and today's suggested next tasks |
| PUT | `/planning/day?date=YYYY-MM-DD` | Replace the selected day's private entry with up to three `priorities`, `notes` and `reflection` |
| GET | `/planning/{week,month,year}?date=YYYY-MM-DD` | Period boundaries, reflection, tasks completed or finished late, habits, logged and timed study, currency-specific totals, goals, and suggestions |
| PUT | `/planning/{week,month,year}?date=YYYY-MM-DD` | Save a `reflection` to the period containing the selected date |

Finance CSV headers are `date,kind,title,amount,account,destination,category`. Use account titles that uniquely identify each account and finance category names that already exist. Import accepts up to 1,000 rows, applies the same rules as manual entry, and rejects the entire file if a row is invalid. The first successful upload returns `201` with `data.imported` and `data.duplicate: false`. An identical file returns `200` with `data.imported: 0` and `data.duplicate: true`. Transaction records include the source account’s `currency` and the linked account titles.

The monthly finance report defaults to the current local month through today. A past month uses its last calendar day. Budget indicators show the spending threshold. In an unfinished month with at least seven elapsed days and positive spending, `forecast` returns the month-end estimate rounded to the nearest minor unit, elapsed days including today, and total days in the month. Future ledger entries are excluded from the estimate. `GET /finance/csv?month=YYYY-MM` exports the period's ledger. The upcoming list shows up to 20 unpaid scheduled occurrences per currency in the next 30 days.

Set a subscription's `active` field to `false` to pause posting. Reactivating resumes the existing schedule on or after the account's local reactivation date. Charges that fell during the pause are skipped.

Analytics CSV uses a single header and section-specific rows. Summary rows contain interval totals, including habit and goal counts. Activity rows contain time-series values, finance rows contain per-currency integer minor units, and budget rows contain each budget and its actual spending.

Each account can have one running or paused timer. After its deadline, `GET /focus` displays the timer as completed at that deadline. The scheduler or the next timer write persists the completion. Breaks and cancelled sessions are excluded from focus totals. Timed study totals on the Focus page are separate from manually logged study sessions.

Planning dates default to today in the account's time zone. Past dates are supported. Planning summaries are calculated from available records and retained completion dates. Planner entries are included in the personal data export.

Daily suggestions select up to three open tasks due within two days or overdue, ordered by overdue status, priority, then due date. Weekly recommendations use saved tasks, habits, study sessions, currency-specific cash flow, and exact monthly budget utilization. These rules run locally in Laravel.

Categories for knowledge notes use `module=notes`. Note exports include Markdown, category and relationship IDs, and associated tag IDs. The browser renders Markdown with raw HTML and remote images disabled.

Calendar import accepts up to 250 events from a UTF-8 file of at most 1 MB. It supports all-day dates, UTC times, local times, IANA time zones, and simple daily, weekly, monthly, or yearly rules. It skips previously imported UIDs in the same account while those events exist. Cancelled events are skipped. Files containing unsupported features such as occurrence exceptions, counts, custom time zone IDs, or durations are rejected before saving any events. Embedded alarms and attachments are ignored. Exports represent occurrences within the selected date range. [iCalendar specification](https://www.rfc-editor.org/rfc/rfc5545.html)

The scheduler sends project reminders for active and planned deadlines. It makes the previous weekly review available from 09:00 local time after the account's quiet period, once per week when there is prior-week activity. Budget notifications use the existing per-budget 80 and 100 percent thresholds. A snoozed notice stays out of the inbox and the unread count until its return time. A day or week is measured in the user's timezone. When the inbox refreshes, the same notification returns unread. Snoozing does not send a second email.
