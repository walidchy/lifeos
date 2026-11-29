# LifeOS progress

## Repository cleanup

- Simplified the shared button and removed three direct npm dependencies used only for its classes. Removed a scaffolding configuration, a duplicate backend README, and a stale CSS selector. Moved the security policy to `SECURITY.md` and kept the gallery in its own index.

## Premium redesign

- Renamed the isolated demo profile to Walid and recaptured the dashboard, homepage, and portfolio screens that show the demo name.
- Tasks now have a date-grouped timeline, a task-filtered calendar shortcut, and a browser preference for the workspace and each project. Projects have a grid, a list, a status filter, and a clearer progress detail. Finance category figures open the transactions behind the selected amount, and the income and expenses chart has a readable data table. Education's grade simulator uses recorded assessment weights and shows a projected course average without editing grades.
- Calendar can jump to a specific date and remember its selected view. Timed events that end exactly at midnight stay on the day they occupy. Submitting a form shows a shared progress indicator. The Laravel maintenance view preserves HTTP 503 and follows browser language and color scheme.
- The module pass verified populated Tasks, Projects, Finance, and grade simulation at desktop, tablet, and mobile sizes. Laravel passed 59 tests and 1,147 assertions. Frontend lint, five tests, TypeScript, and the production build passed. Desktop and mobile Chromium passed the final checks for record drafts and saved sorting, the calendar midnight boundary, and private offline fallback. Settings now keep the selected tab and sort across reloads.
- The homepage workflow now updates a sticky phone preview through the planner, focus timer, and habit check-in. Each screen is a capture of the synthetic PostgreSQL demo account. The keyboard controls stay available on narrow screens, and the interface respects reduced-motion settings. Looply’s licensed checkmark is adapted to SVG and CSS to avoid a runtime animation dependency. Onboarding shows a real preview on larger screens, and the command palette surfaces pages recently visited in the current workspace session.
- The startup frame reads the stored theme before React loads. Error screens and inline recovery are bilingual. Read requests have cancellation, time limits, and a bounded retry policy. The interrupted backend production-preparation draft is preserved locally for the later production phase.
- The dashboard now emphasizes real planner priorities and provides a compact summary with focus time and unread notifications. **Today** limits agenda items to the account's current day. Tests cover the user's local midnight, another owner's planner data, and an elapsed focus session. Layout customization can restore the default widget order. An expanded portfolio uses the redesigned app with synthetic records from `lifeos_demo`.
- Shared record lists gained a validated server-side sort, resettable search, and confirmations that name the selected record. Complex edit forms use a scrollable side panel and keep the title and save controls visible. A discard confirmation preserves unsaved input if editing continues. Laravel passed 55 tests and 1,095 assertions. Desktop and mobile Chromium verified both discard choices and sorting of persisted records.
- The authenticated shell groups navigation into Workspace, Productivity, Personal, Management, and System. The mobile menu confines keyboard focus and its account menu and quick-create controls close with Escape. Onboarding preserves profile details and selected modules across its two steps. The command palette uses the private search API and supports navigating results or opening enabled pages and quick actions with the keyboard. Desktop and mobile Chromium exercised onboarding, real note creation and lookup, and populated French layouts.
- The public site and authentication now share self-hosted Geist, an original SVG mark, a restrained light and dark palette, and responsive layouts. The homepage has keyboard-accessible product categories, independent preview theme controls, a mobile navigation menu, and an editorial overview. Its screenshots show the application running with synthetic PostgreSQL records.
- The public milestone passed desktop and mobile Chromium interaction checks and a homepage overflow check at 320, 375, 390, 430, 768, 1024, and 1440 px in English light and French dark. Frontend lint, TypeScript, five component and localization tests, and the production build passed. The demo seed script created synthetic records, rejected a different disposable database, and preserved the existing demo account on rerun.

## Local daily-use pass

The application is the current priority. Verify real workflows with synthetic accounts on disposable PostgreSQL, starting with search, finance, and the dashboard. The native Windows PostgreSQL service on port 5432 remains the primary setup.

- The completed local walkthrough passed 31 Chromium checks across desktop and mobile, with one mobile-only check skipped on desktop. The finance regression covers preserving a draft while adding a first account and recovering from an unavailable balance request.
- An upgrade rehearsal on PostgreSQL 18.3 backed up and restored a synthetic installation at migration 10. All five remaining migrations applied, and every existing row and value in the 45 original tables matched its pre-upgrade fingerprint. A second migration run preserved the same data.
- `Start-LifeOS.ps1` passed a check-only run, rejected pending migrations, and launched Laravel, Vite, and the scheduler on alternate test ports. The scheduler posted the synthetic subscription charge exactly once. The README documents start, stop, and upgrade steps, and `docs/user-guide.md` explains each module.

- Workspace search now finds note and journal text, savings goals, subscriptions, accounts, milestones, and academic deadlines. Settings still control which optional modules contribute results.
- Chromium at 320 px verified registration and onboarding, quick note creation, French language persistence, accent-aware search by Markdown content, keyboard selection, and a saved note edit after navigating away. Laravel passed 51 tests and 1,039 assertions. Frontend lint, five component and localization checks, TypeScript, and the production build passed.
- Finance now accepts comma and period decimal input, offers separate income and expense entry, and filters transactions by type. Subscription rows show cadence and activation state. Upcoming charges exclude posted occurrences and show up to 20 items per currency. At 390 px, Chromium verified account creation, income and expense entry, exact cash flow and balance, both transaction filters, a budget, a savings goal, and pausing a subscription. Laravel passed 52 tests and 1,058 assertions. Frontend lint, component checks, TypeScript, and the production build passed.
- Reactivating a subscription previously posted every occurrence missed during the pause. The scheduler now starts on or after the account's local reactivation date while retaining the original recurrence. The regression reproduced three extra charges and now verifies two valid charges across two scheduler runs. All 15 migrations applied, rolled back, and reapplied on disposable PostgreSQL. The full Laravel suite passed 54 tests and 1,083 assertions.
- Dashboard counts now follow active modules, and upcoming events, deadlines, and goals open their own records. Daily navigation stays grouped when modules change. The mobile drawer keeps focus inside the sidebar and restores it on Escape. Project and goal labels, search fields, and analytics chart labels use the selected language. Journal previews suppress remote images and raw HTML.
- Local Chromium walkthroughs verified project and milestone creation, task creation/editing/deletion, dashboard totals, goals, calendar links, habits, daily plans and weekly reflection, academic records and computed grades, journal Markdown, scheduler-to-inbox delivery, analytics CSV, a persistent focus timer, profile editing, French, dark mode, and mobile focus restoration. The [module readiness report](docs/status.md#local-verification) records coverage and limitations.
- The resolved database guard refused a connection outside the test database naming convention before attempting to contact PostgreSQL. Both original timezone failures were reproduced verbatim on Windows with PHP timezonedb 2026.6, and the corrected suite passed again. The normal Artisan development server stored a November Casablanca event at the correct UTC instant. Chromium signed out and back in after the event was saved.
- The 430 px education walkthrough also passed creating an academic year, editing a semester, linking a professor and semester to a course, rendering its document link and classroom, and creating and deleting an assignment.
- Hosted CI investigation is paused. The last hosted browser run showed a PHP segmentation fault and subsequent API connection refusals. The French mobile test failed at registration before its language or navigation checks ran. Local populated browser coverage had already passed with 14 desktop and 15 mobile passes.

## Verified milestone

The reliability pass addressed dashboard data loss, finance import duplication and currency display, project and semester date validation, rollback order, password hashing, reminder privacy, calendar recurrence, and historical analytics. It also added searchable relationship selectors and journal month navigation, expanded French and theme support, and made native Windows PostgreSQL on port 5432 the default. The main JavaScript bundle measured 155.85 kB gzipped, down from 193.97 kB in the audit.

| Check | Latest verified result |
|---|---|
| Laravel | 54 tests and 1,083 assertions passed, including timezone, subscription, search ownership, and dashboard module regressions |
| Live REST API | 62 checks passed across 25 generic resources against the updated application on disposable PostgreSQL. |
| Frontend components and localization | 5 tests passed |
| Desktop and mobile Chromium | The private-API production suite passed 27 tests with one desktop duplicate skipped by design. The populated layout suite covers all seven requested widths. The French and planning insight workflows subsequently passed on both browser projects. |
| Password reset | Browser request, link redemption, and login passed with isolated log mail |
| Migration cycle | All 15 migrations applied, rolled back, and reapplied on disposable PostgreSQL 18.3. The earlier synthetic backup and restore covered the 14-migration schema. |
| Lint, type check, build | Passed. The production build reported Zod annotation warnings. The entry was 479 kB before gzip. Node syntax checking passed for the generated service worker. |
| Dependency audits | Composer and npm reported zero known advisories in the locked dependencies. |
| Backup and restore | Native PostgreSQL 18.3 tools restored a synthetic task, exact account minor units, and all 14 tracked migrations. A bad checksum was rejected before a recovery database was created. |
| PWA | The Chromium manifest and installability checks passed in an isolated browser profile. An updated worker prompted for reload, activated, and removed the previous cache. Both browser projects verified that private API responses were absent from Cache Storage and that reconnection opens the workspace again. |

The regression inventory and list of reliability-pass files are in [docs/status.md](docs/status.md). Database tests used disposable databases. The native development service was checked for readiness.

## CI timezone correction

The two failed fixtures encoded Casablanca wall times as fixed UTC+1 timestamps in November 2026. Windows XAMPP PHP reported tzdata 2023.3. IANA 2026c moved Morocco to UTC effective September 20, 2026. Replaying the original tests with the new offset reproduced both counts, 31 goal entries instead of 32 and zero notices instead of three. The production date filter and quiet-hours checks already used the account's timezone.

The tests now create instants from explicit local dates and times. They exercise both ends of the history range and both ends of overnight quiet hours in Casablanca, UTC and Kathmandu. Repeated scheduler runs must still persist exactly three delivery receipts. Hosted Laravel and React checks passed. [IANA tzdata 2026c announcement](https://lists.iana.org/hyperkitty/list/tz-announce%40iana.org/thread/NVHSX2PAQIT44U5FCCEVNJJYXQMMTJSA/)

The browser stage exposed a separate server failure. Its Vite log reported a disconnected calendar request, followed by connection refusals from the PHP port. CI now runs the PHP server directly with Laravel's router and captures the raw server log. On Windows, both browser projects passed against independent disposable databases and server processes with 14 desktop passes, 15 mobile passes, and the existing mobile-only check skipped on desktop.

## Current checkpoint

- [x] Verify the existing Desktop Git repository and its unrelated remote.
- [x] Inspect the authorized LifeOS GitHub remote. The initial read returned no refs.
- [x] Initialize LifeOS as an independent Git repository on `main` and configure the authorized `origin`.
- [x] Verify the ignore rules and scan the index for configured local secrets, common credential formats, and private artifacts.
- [x] Scan the five milestone commits and push `main` to the authorized LifeOS GitHub remote. The initial GitHub tip was `08a95e7`.

## Remaining mission work

1. Prioritize feedback from everyday local use. Recheck mobile touch interactions on a physical phone and expand the browser walkthrough to the remaining secondary record forms.
2. Keep optional mail and installation scenarios separate from the core offline-capable static shell and local workspace. Record observed gaps before expanding the feature set.
3. Resume hosted PHP crash investigation and optional delivery infrastructure after local application work. The original PHP test and browser artifacts remain available through the failure runs. The unfinished hosted CI and browser diagnostics are preserved in the local Git stash named `Deferred LifeOS hosted CI and browser diagnostics`.

## Active development plan

| Phase | Next verification or deliverable |
|---|---|
| 1–2 · Stability and existing modules | The existing Laravel suite passed again with 31 tests and 606 assertions. The prior CRUD, isolation, finance and recurrence results remain the baseline. |
| 3 · UI and accessibility | Both browser projects passed the production layout matrix after fixing long habit names. Covered public and populated workspace routes at 320, 375, 390, 430, 768, 1024 and 1440 px. |
| 4 · Productivity | Focus controls, history, and study totals passed. Daily planning and weekly review passed desktop and mobile save/reload tests. The review lists up to 12 recent completed tasks, missed task deadlines, and goal updates while retaining full task counts. Knowledge notes passed creation, Markdown rendering, search and course links on desktop and mobile. Calendar imports preserve timed and all-day events, skip repeated UIDs, and reject unsupported recurrence atomically. Both calendar import browser tests passed. |
| 5 · Finance | Monthly selection, six-month per-currency trends, budget limit indicators and selected-month ledger export passed backend and desktop/mobile workflows. Account balances, savings, and upcoming payments remain current. The scheduler's budget threshold notifications passed under Phase 9. |
| 6 · Education | Course notes link to linked notes. The weekly timetable shows semester-bounded classes and their rooms. Upcoming exams can prefill an incomplete study session, which appears in the study queue until marked complete. Both browser projects and the backend scheduling regressions passed. |
| 7 · Recovery | The PHP CLI utility works from Windows PowerShell under the existing script execution policy. Backup and recovery passed with synthetic records, matching values and invalid-checksum rejection. |
| 8 · PWA | Production builds include standalone installation, static-only caching, an offline fallback, and manual update activation. Chromium passed diagnostic and browser checks. Physical installs on phones remain unverified. |
| 9 · Automation | Project deadlines and previous weekly reviews now generate owner-scoped reminders. The scheduler tests cover quiet hours, repeated runs, project state, budget thresholds, recurring records and completed habits. In-app links passed on both narrow and wide screens with real notices. |
| 10 · Performance | With 50 synthetic recurring tasks and 20 expenses, a scheduler pass dropped from 78 SQL queries to 9 and from 34.01 ms to 19.21 ms median over five runs. An uncached landing visit loaded 479,441 decoded JavaScript bytes, down from 512,013. The standard setup uses PostgreSQL for cache and queues. |
| 11 · Engineering | Calendar, Planner, and the scheduler share source visibility rules. The generic record policy, form request, and API resource stay in place. The affected calendar, planning, finance, and scheduler suite passed 16 tests with 288 assertions. |
| 12 · Security | Reproduced missing no-store headers and a 500 response for an oversized integer ID. Both are fixed and covered by regression tests. Audits, Sanctum isolation, and account lifecycle checks are documented. Optional TOTP remains open. |
| 13 · Localization | Populated French search, signed-in navigation, and the French offline page passed on desktop and mobile. PostgreSQL now searches accented letters without case dependence. RTL layout verification covered sidebar placement, keyboard dismissal and mirrored arrows. The Arabic translation catalog remains open. |
| 14 · Insights | The planner ranks overdue and upcoming tasks. Weekly reviews flag negative cash flow per currency and budgets at or above 80 percent. The rules use local records and passed application and browser tests. External AI integration remains optional roadmap work. |
| 15–17 · Delivery and final verification | Keep CI, setup and portfolio documentation current. Run the final suite and document measured coverage and remaining configuration. |
