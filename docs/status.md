# MVP coverage

| Area | Implemented |
|---|---|
| Account | Session registration, login, logout, Argon2id credentials, onboarding, module preferences, password changes, optional single-use email resets, data export and deletion |
| Dashboard | PostgreSQL summaries, module-aware widgets, quick actions, tag-preserving edits, numeric check-ins, and saved order and visibility |
| Tasks and projects | CRUD, subtasks, status and archive views, linked projects and milestones, bulk actions, and list and Kanban ordering by drag or buttons |
| Calendar | Day, week and month views, personal events, semester-bounded classes, projected tasks, recurring records, time zones and filtered ICS export |
| Finance | Multiple accounts and currencies, income, expenses, transfers, budgets, savings, scheduled expenses, retry-safe CSV import and export |
| Habits | Effective-dated schedules, numeric check-ins, streaks, and a heatmap |
| Studies | Academic structure, courses, instructors, classes, grades, assignments, exams, weekly study figures and a study planner |
| Goals and journal | Milestones, paginated progress and linked records, private Markdown entries, monthly calendar, tagging, export and deletion |
| Reminders and analytics | Scheduled in-app reminders with record links, optional SMTP, stable completion history, and selectable period CSV exports |
| Interface | Shared public and workspace themes, French UI and validation, accessible modal controls, and searchable, paginated relationship selectors |

## Known limitations

- Repeat rules support daily, weekly, monthly, and yearly schedules. Personal events are edited as a series. Recurring tasks and expenses materialize through the scheduler once their date is due. Edits affect future materialization. There is no per-occurrence exception editor for calendar events.
- Habit reconfiguration starts on the local day of the edit. Earlier recorded check-ins retain their qualification. The migration seeds legacy history with the last known schedule and target. Earlier schedule versions and previously overwritten completion dates cannot be reconstructed. Legacy completed goals use their last saved timestamp as the initial estimate.
- Reports count a task or goal’s first recorded completion, including after it is reopened or archived. Deleting the record intentionally removes its history. Task completion rate follows the current due-date cohort. Editing a due date can move a task into another cohort.
- Task ordering applies within the visible list page or Kanban column. The Kanban move dialog also changes a task’s column. Dashboard widgets can be reordered with up and down controls.
- Savings progress is recorded manually, separate from transactions. Different currencies remain distinct throughout the ledger.
- CSV import deduplicates exact file content per user after upgrade. Earlier imports have no receipt, and reformatting a file changes its checksum. Identical transactions within a single source file are preserved.
- Legacy bcrypt passwords shorter than 72 bytes upgrade after successful sign-in. Legacy passwords at or above 72 bytes need a reset because their original strings cannot be verified unambiguously. Use the optional reset email flow for affected accounts.
- Mail delivery requires configured SMTP. An optional queued email is attempted once. Legacy queued email payloads are purged on upgrade. New jobs contain encrypted notification IDs and resolve current recipient data at delivery time.
- Google Calendar sync, banking integrations, offline sync, and shared workspaces are outside this release.
- A managed deployment and live SMTP delivery were not exercised. Password reset was verified both with the broker regression tests and through the browser using Laravel’s local log mail transport. Mobile browser checks use Chromium emulation.

## Reliability pass regression coverage

- `DateRangesTest` verifies project partial updates and semester containment in both directions. `FinanceTest` adds exact-file reimport and currency lookup beyond the first account page. `TaskTest` covers tag preservation and deliberate tag removal.
- `AccountTest` covers full-length Argon2id hashes, compatible bcrypt migration, rejection of ambiguous legacy passwords, single-use reset tokens, session and token revocation, isolated reminder payloads, and French API validation. `RecordSecurityTest` checks ownership and server-managed fields across all 24 generic resources.
- `CalendarTest` checks semester bounds and matching ICS filters. `SchedulerTest` covers a stable projected task identity and reminder deduplication, including suppression for completed habits.
- `AnalyticsTest` verifies persisted completion history and JSON/CSV parity. `ModulesTest` asserts that the dashboard query count stays bounded as project and habit lists grow.
- `frontend/e2e/http-integration.mjs` exercises the live HTTP API. The expanded `workspace.spec.ts` checks the two dashboard issues, populated searches and journal navigation, focus restoration, linked-record errors and retry, and public theme and language behavior.

### Verification on Windows

| Check | Result |
|---|---|
| Laravel | 31 tests and 606 assertions passed |
| Vitest | 3 tests passed |
| Live HTTP | 55 checks passed across all 24 generic resources |
| Playwright with the production build | 13 passed. The desktop copy of the mobile-only goal-history test was skipped by design. |
| Password reset | Browser reset link redemption and sign-in with the new password passed using local log mail |
| PostgreSQL migrations | All 10 applied, rolled back, and reapplied on a disposable database. A separate upgrade retained synthetic records from the earlier schema. |
| Lint, type checking and build | Frontend ESLint, TypeScript, PHP syntax lint across 68 files, and the production build passed. The main bundle was 155.85 kB gzipped, down from 193.97 kB in the review. |

## Files changed in the reliability pass

Paths in each row are relative to the given directory.

| Directory | Files |
|---|---|
| Root and CI | `README.md`, `.github/workflows/ci.yml` |
| `docs/` | `api.md`, `status.md` |
| `backend/` | `.env.example`, `bootstrap/app.php`, `config/database.php`, `config/hashing.php`, `phpunit.xml` |
| `backend/app/Http/` | `Controllers/AccountController.php`, `Controllers/RecordController.php`, `Controllers/WorkspaceController.php`, `Middleware/SetLocale.php`, `Requests/RecordRequest.php` |
| `backend/app/` | `Jobs/SendReminderEmail.php`, `Models/PersonalRecord.php`, `Providers/AppServiceProvider.php`, `Services/Calendar.php`, `Services/DispatchScheduledWork.php`, `Services/Finance.php`, `Services/Habits.php`, `Services/Overview.php`, `Services/Records.php`, `Support/PasswordHasher.php`, `Support/Resources.php` |
| `backend/database/migrations/` | `2026_01_01_000000_create_lifeos_tables.php`, `2026_01_01_000400_create_financial_imports_table.php`, `2026_01_01_000500_remove_legacy_reminder_payloads.php`, `2026_01_01_000600_preserve_completion_history.php` |
| `backend/lang/` | `fr.json`, `fr/passwords.php`, `fr/validation.php` |
| `backend/tests/Feature/` | `AccountTest.php`, `AnalyticsTest.php`, `CalendarTest.php`, `DateRangesTest.php`, `FinanceTest.php`, `ModulesTest.php`, `RecordSecurityTest.php`, `SchedulerTest.php`, `TaskTest.php` |
| `frontend/` | `package.json`, `e2e/http-integration.mjs`, `e2e/workspace.spec.ts` |
| `frontend/src/` | `App.tsx`, `components/common.tsx`, `components/ui/dialog.tsx`, `features.css`, `public.css`, `lib/api.ts`, `lib/appearance.tsx`, `lib/i18n.ts` |
| `frontend/src/features/` | `account/AuthPage.tsx`, `account/Preferences.tsx`, `account/Public.tsx`, `analytics/Analytics.tsx`, `calendar/Calendar.tsx`, `dashboard/Dashboard.tsx`, `education/Education.tsx`, `finance/Finance.tsx`, `goals/Goals.tsx`, `habits/HabitCheckIn.tsx`, `habits/Habits.tsx`, `journal/Journal.tsx`, `projects/Projects.tsx`, `records/RecordEditor.tsx`, `records/RecordList.tsx`, `records/RelationPicker.tsx`, `tasks/Tasks.tsx`, `workspace/navigation.ts`, `workspace/Notifications.tsx`, `workspace/Shell.tsx` |
