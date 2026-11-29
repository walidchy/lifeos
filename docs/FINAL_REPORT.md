# LifeOS final project report

Reviewed on 29 November 2026 in Africa/Casablanca. Scope includes the original specification, redesign and advanced features 1–46, and production readiness 47–86. Verification used synthetic accounts on a separate PostgreSQL instance. The Windows instructions below use the normal PostgreSQL service on port 5432.

## A. Executive summary

LifeOS is suitable for everyday personal use on a private Windows computer and for a portfolio demonstration. The main workflows run on a single Laravel API and PostgreSQL database. The redesign covers the public website, authentication, navigation, dashboard, record editors, and mobile workspace. The latest interface adds device-based theming, compact lists, a bilingual homepage footer crediting Walid Chyboub, and two locally played Lottie animations. Staging has a build and deployment notes, with a hosted rehearsal still pending. Public deployment is blocked on production security and release verification.

| Scope | Estimate | Calculated coverage |
| --- | ---: | --- |
| Overall | **72%** | 50% × 81.82% + 35% × 67.78% + 15% × 48.72% |
| Original MVP | **82%** | 18 points across 22 applicable sections |
| Redesign 1–46 | **68%** | 30.5 points across 45 applicable sections |
| Production readiness 47–86 | **49%** | 19 points across 39 applicable sections |

Each applicable numbered requirement has equal weight within its scope. The statuses below score 1 for **Completed and verified**, 0.75 for **Implemented but not fully verified**, 0.5 for **Partially implemented**, and 0 for **Not implemented** or **Deferred**. **Not applicable** is excluded. Mixed sections are scored once, with the evidence and remaining gaps listed in the requirement tables. Overall weights are 50% original MVP, 35% redesign and 15% production readiness, reflecting the priority on daily local use. Percentages are estimates of scope coverage rather than measures of defect probability.

## B. Project overview

| Area | Current implementation |
| --- | --- |
| Purpose | Keep projects, tasks, money, studies, habits, goals, journal entries and notes together in a private workspace. |
| Backend | PHP 8.2+, Laravel 12, Sanctum 4 and PostgreSQL. Controllers handle the HTTP contract, form requests reject invalid input, policies enforce ownership, and services manage recurrence, reports, finance, focus and planning. |
| Frontend | React 19, TypeScript, Vite 6, React Router, TanStack Query, React Hook Form, Zod, Tailwind, Radix Dialog and Slot, Lucide, Recharts, Sonner, React Markdown and a lazy Lottie SVG renderer. Feature modules share a record editor, paginated picker and reusable list. |
| Authentication | Database-backed Laravel sessions with Sanctum, CSRF for browser writes, Argon2id for new passwords and migration of eligible bcrypt hashes on login. Auth and protected API requests have their own limits. |
| Data | PostgreSQL keeps domain data, database sessions, notifications and optional mail jobs. User-owned relationships use owner-scoped queries and database constraints. Monetary amounts are stored as integer minor units. Date boundaries use the account timezone and timestamps are stored in UTC. |
| API | Versioned REST endpoints under `/api/v1`, accessed through a same-origin Vite proxy in local development. Generic CRUD is allowed for 25 named resource types. Reporting, authentication, search, planner and scheduler workflows have explicit entry points. |
| Automation | Laravel Scheduler runs one workspace command. Database occurrence and delivery keys make repeated runs safe. Optional email jobs use the database queue. |

[Architecture and relationship diagram](architecture.md) · [API reference](api.md)

## C. Detailed module inventory

“Completed and verified” here describes the named local workflow in the evidence column. Optional integrations and remaining tests are called out individually.

| Module | Available and verified | Remaining functionality or known limits | Status |
| --- | --- | --- | --- |
| Authentication and onboarding | Register, sign in/out, reset a password using Laravel’s log mail transport, protect routes, and save the two-step setup. PHPUnit covers reset expiry/reuse, session invalidation and legacy hashes. | Live SMTP, MFA and a device-session list were outside local verification. Legacy bcrypt passwords that may have been truncated require a reset. | Completed and verified |
| Profile, preferences and organization | Update details, export and delete account data, change password, choose language, timezone, currency, grading scale and modules. Categories and tags use owner-scoped validated CRUD. | Theme and density settings are browser-local. No device or active-session management screen. | Completed and verified |
| Dashboard and Today | Real current-day agenda, saved priorities, task actions, habit progress, finance totals, focus time and unread reminders. Reorder, hide or restore dashboard panels. | No widget resizing or pointer drag-and-drop dashboard editor. | Completed and verified |
| Tasks | CRUD, statuses, subtasks, recurrence, tags, filters, board, timeline, search, bulk actions, archive/restore and linked goals/projects/courses. Browser verifies editing preserves tags and keyboard alternatives to dragging. | Manual order applies to visible rows. Archive and trash remain separate actions. | Completed and verified |
| Calendar | Day/week/month/agenda, date jump, timezone-aware events and occurrences, linked records, filters, ICS export and repeat-safe import. Browser and API cover imported and filtered events. | Recurring edits affect the series. No per-occurrence exceptions, drag-to-reschedule, duration resize, conflict warnings or Google sync. | Completed and verified |
| Daily planner and weekly review | Persist a day’s priorities and notes, view the day’s schedule, load an earlier week, and save a private review with real activity totals. | Dedicated month/year reflections, comparisons and yearly recap are missing. | Completed and verified |
| Projects and milestones | Grid/list, status filter, project detail, linked tasks, progress and dated milestones. Browser walkthrough creates a project and milestone. API verifies CRUD and date validation. | Project records lack their own Kanban board. Detailed milestones use a chronological list. | Completed and verified |
| Finance, income and expenses | Cash/bank accounts, income, expenses, currency-aware transfers, grouped ledger, monthly comparisons, drill-down, CSV import/export and integer calculation tests. | No FX aggregation, bank sync, categorization rules or forecasts. Duplicate detection recognizes identical files per owner. Legacy imports lack receipts. | Completed and verified |
| Budgets, savings and subscriptions | Monthly category budget, warnings, manual savings targets/progress, next charges, pause/resume with no retroactive charges. Verified via backend, HTTP and local walkthrough. | No automatic transfer to savings, forecast or account-balance history chart. | Completed and verified |
| Habits | Numeric and Boolean check-ins, schedule history, current/best streaks, weekly totals, heatmap, pause and archive. Browser and backend cover partial progress and duplicate protection. | Historical schedule reconstruction is approximate for older rows. Same-day schedule changes use the new rule for that local day. | Completed and verified |
| Education | Academic years, semesters, professors, courses, timetable, assignments, exams, grades, study logs and linked course notes. Weighted grades and what-if projections stay separate. | No per-course weekly objectives or standalone document library. | Completed and verified |
| Long-term goals | CRUD, milestones, progress history, links to tasks and habits, archive and period filtering. Browser tests cover narrow-screen history pagination, and PHPUnit verifies local-date bounds. | No separate monthly or yearly goal review journal. Deleting records can remove their analytics contribution. | Completed and verified |
| Journal | Private Markdown, moods, tags, achievements, month navigation, date filters, full-text search, JSON export and confirmed deletion. Browser covers the calendar and editor. | Markdown images and raw HTML are disabled. Journal JSON is a data export with no in-app restoration workflow. | Completed and verified |
| Knowledge notes | Markdown preview and reader, title/body search, categories, tags and links to courses/projects/goals. Browser verifies saving, linking, filtering and search. | No nested folders, favorites, backlinks, templates, graph or dedicated Markdown export. | Partially implemented |
| Focus | Custom durations, presets and breaks, persistent timer, pause/resume/cancel, timer history, optional task/course and study tracking. Browser reload and backend expiry tests pass. | No completion sounds, distraction-free fullscreen workspace, configurable daily goals or standalone weekly focus report. | Partially implemented |
| Notifications and reminders | Inbox, unread counts, record links, mark one/all, quiet hours, weekly review and project/budget alerts and deduplication. The browser walkthrough observed scheduler delivery, and frozen-clock tests exercise multiple timezones. | No snooze workflow or device push. Live SMTP delivery remains unverified. | Completed and verified |
| Analytics and statistics | Owner-specific tasks, finances, habits, goals and study reports with period filters and CSV. Validated report totals and historical completion boundaries. | Due-date cohorts can change when an editor moves a due date. Deletions can remove historical totals. | Completed and verified |
| Global search and Quick Create | Search owner records, jump to pages, create records, find recent pages and switch theme with Ctrl+K. Browser uses keyboard to create and find a note. | No date-phrase parsing, user-defined hotkeys or search history. | Completed and verified |
| Language, theme and layout | English and French, light/dark/device theme, compact/comfortable lists, icon rail, mobile drawer and RTL-ready layout. Verified with Chromium at seven widths. | Arabic translation, additional personalization controls and full assistive-technology audit remain. | Partially implemented |
| Installable PWA | Production manifest, app icons, build assets, offline page, update prompt and private API cache exclusion. Browser tests exercise offline fallback. | Private offline reads/writes and synchronization are unavailable. | Completed and verified |
| Demo and recovery | Guarded Walid sample account, native launcher check, backup and restore into a fresh database, upgrade fixture verification. | Demo data is illustrative. Recovery key custody and periodic backup scheduling are manual. | Completed and verified |

## D. Design and user experience

| Surface | Changes and evidence |
| --- | --- |
| Homepage | Original double-trail mark, responsive demo product screenshots, interactive module and theme selectors, a mobile workflow walkthrough and a localized footer. [Before](screenshots/before-home-desktop.jpg) · [After](screenshots/home-desktop-light.jpg) · [French, dark mobile](screenshots/home-mobile-fr-dark.jpg) |
| Design system | Pine and mint on warm neutral surfaces, Geist Variable with tabular numerals, an editorial Georgia accent on the hero, and shared Lucide icon stroke, focus, surface and border tokens. Amber signals attention, red signals destructive actions, and charts pair color with text/numeric values. |
| Workspace | Grouped collapsible navigation, mobile drawer, command palette, Today and activity-backed dashboard. [Before](screenshots/before-dashboard-desktop.jpg) · [After](../frontend/public/showcase/productivity-light.jpg) · [Dark](../frontend/public/showcase/productivity-dark.jpg) · [Mobile Today](screenshots/today-mobile-dark.jpg) |
| Forms and feedback | Responsive side panels for complex edits, save actions in reach, draft-discard confirmation, useful field and server errors, loading and no-result states, and named deletion requests. [Mobile task editor](screenshots/task-editor-mobile-dark.jpg) |
| Appearance | Explicit Light, Dark or Follow device choice, and a browser-local compact list preference. [Settings screenshot](screenshots/settings-appearance.jpg) |
| Motion and assets | CSS transitions honor reduced motion. The product walkthrough uses actual app screens. A lazy SVG player runs Looply's checkmark and Dheerendra Chaturvedi's startup spinner from local Lottie JSON, with static fallbacks. [Asset credits](asset-credits.md) |
| System states | Branded startup, network/timeout and session error feedback, separate error pages, maintenance retry, and an offline route. |
| Accessibility | Native inputs and landmarks, visible focus, drawer/menu focus restoration, keyboard shortcuts, labeled controls, chart-data alternative and reduced motion. Browser verification is described in H. Screen-reader, contrast and high-zoom coverage across every state remain open. |

[Portfolio screenshot gallery](screenshots/index.md)

The public footer and walkthrough selection changed in the homepage component and its styles. Settings, the shared appearance provider, the pre-render initialization script and shared layout rules implement device themes and compact lists. The local animation component is used by the startup screen and three completion surfaces. The two Playwright specs cover these changes and the linked-record retry. [Homepage](../frontend/src/features/account/Public.tsx) · [Settings](../frontend/src/features/account/Preferences.tsx) · [Appearance provider](../frontend/src/lib/appearance.tsx) · [Lottie component](../frontend/src/components/LottieMotion.tsx) · [Public regressions](../frontend/e2e/public.spec.ts) · [Workspace regressions](../frontend/e2e/workspace.spec.ts)

## E. Technical project inventory

| Item | Measured count and method |
| --- | --- |
| Application source | 87 files and 7,415 physical lines, including comments and internal blank lines. Frontend is 53 files / 4,359 lines, and Laravel is 34 files / 3,056 lines. Counts include React/TypeScript/CSS source, app HTML, PWA scripts, Laravel app/routes/views and `bootstrap/app.php`. Tests, migrations, docs, binaries, configuration, dependencies, and generated files are excluded. |
| React screens | 39 functional route patterns, including the project detail pattern and the generated finance, education and auth routes. There are also 12 named status URLs, two error aliases and a fallback, all using a shared error screen. Tabs do not count as routes. |
| React components | 65 named, top-level JSX-rendering definitions in production TSX, including route components. Counted with the TypeScript parser. |
| Laravel structure | Five concrete controllers and one abstract base, three models, 11 service classes, one application policy, one application middleware, one API resource and one form request. Framework middleware is excluded. |
| API routes | 42 method/path definitions reported by Artisan under `api/v1`. Five parameterized CRUD definitions cover 25 resource types, for 162 method/path patterns when expanded. |
| Database | 50 public tables in the fully migrated demo database, including Laravel infrastructure and the migrations ledger. There are 15 migrations, one Laravel seeder class, and one separately guarded demo seed script. |
| Automated tests | 59 PHPUnit cases in 17 test classes, five Vitest cases in two files, 23 Playwright scenarios across two browser projects, and 62 explicit HTTP integration checks. Provider cases are counted as PHPUnit reports them. |
| Dependencies | npm declares 16 runtime and 14 development packages with 498 package entries in its lock excluding the root, including optional platforms. Composer declares two runtime packages plus PHP and PDO, and three dev packages. Its lock has 75 runtime and 30 development package entries. |

Application tables cover users and preferences, classification and tags, tasks and projects, calendar events, finance, habits and versioned schedules, the academic hierarchy, goals and progress, journal and notes, focus/planner entries, notifications and reminder receipts. Laravel’s infrastructure tables hold sessions, password resets, jobs, cache, tokens and migration records. See the schema relationship diagram and migrations for keys and optional links. [Architecture](architecture.md)

## F. Cleanup report

| Measure | Starting snapshot | Cleanup commit |
| --- | ---: | ---: |
| Git-tracked files | 241 | 238 |
| Uncompressed tracked file bytes | 4,130,901 | 4,127,650 |

These are `git ls-tree -r -l` sums at `54c43b0` and `92db769`. Cleanup removed three tracked paths and 3,251 bytes before adding this report and the final screenshots. Git history, dependencies and ignored files are excluded.

- Removed unused shadcn scaffold metadata, the class-name helper, a stale CSS selector and a backend README that duplicated the root link. The Button keeps its supported variants and Radix Slot behavior. Removed three direct package declarations, `class-variance-authority`, `clsx` and `tailwind-merge`. Two packages left the resolved lock, with `clsx` remaining as a transitive dependency.
- The later request for in-app Lottie playback added one pinned runtime, with the SVG-only build loaded on demand. Current totals in E include it.
- Consolidated the previous status and design documents into the final report and architecture guide. Moved the security policy to the repository root and brought the gallery links up to date. PROGRESS is the short work checkpoint.
- Preserved source, tests, migrations, lockfiles, the CI workflow, the font and animation licenses, and the before/after gallery. The ignore rules cover credentials, dependencies, private exports and archives, local caches, temporary files and browser artifacts. Staged and historical blobs were scanned for configured local secrets, common credential signatures and denied paths.
- Removed an empty local placeholder and 12 explicitly identified one-time capture, seed-adjustment and inspection files. Kept database directories, backups and the deferred CI work.
- Kept `Start-LifeOS.ps1` for the three local processes, `backend/scripts/database.php` for backup and recovery, `seed-demo.php` for isolated portfolio data, the PHP lint utility and the documented frontend checks. No permanent diagnostic or capture script was added.

## G. Security report

| Protection | Mechanism and verification | Exposure still open |
| --- | --- | --- |
| SQL and write validation | Bound Eloquent/query-builder values, resource and sort allowlists, form requests, and server-managed owner IDs. A cross-user regression covers every generic CRUD resource, including ignored server-managed attributes. | This was a targeted code and regression review. A complete independent review of every query path remains open. |
| Authorization and data leakage | Sanctum guards private routes, owner scopes and policies guard records, and composite references constrain some linked owners at database level. Private reads/downloads use `Cache-Control: private, no-store`. Account deletion removes owned records, and queued reminder jobs resolve a notification ID rather than carrying a recipient or body. PWA tests verify private response exclusion. | A local operator with access to PostgreSQL or its backups can read private content. Live-host logs, access and retention policies are unverified. |
| XSS and import safety | React escapes ordinary text. Markdown suppresses raw HTML and remote images. CSV output escapes spreadsheet formula prefixes. CSV/ICS imports validate format and size, and deduplicate identical submissions. HTTP/browser tests cover accepted and rejected imports. | No dedicated fuzzing or deployed content-security-policy verification. The current importer has a deliberately limited ICS recurrence subset. |
| CSRF, CORS and sessions | Browser writes get a CSRF token and first-party Sanctum session. The session cookie is HTTP-only, same-site controls are configured, and PHP tests cover login, logout, reset and session invalidation. | HTTPS, secure cookies, trusted proxies/hosts and the full header baseline require hosting validation. PHP and Vite bind to loopback. The native PostgreSQL service was listening on all interfaces, so network reachability depends on its access rules and Windows Firewall. |
| Login and resource abuse | Argon2id, compatible bcrypt upgrade, login/IP throttles and per-user private throttling. Import sizes and page sizes are bounded. | No network-level DDoS defense, external rate-limit validation, MFA or whole-application load test. |
| Data changes and credentials | Validation, integer money, constraints, unique idempotency keys, existing key preservation, example-only configuration and scanned version control. The migration and recovery work below used an isolated service. | Local credentials and backups still need private storage. Fetching `GET /focus` can persist an elapsed timer, an HTTP safe-method design issue for production. |

The npm advisory audit and Composer locked audit both returned zero advisories for the current locks. An independent OWASP assessment and a production threat exercise remain open. [Security policy](../SECURITY.md)

## H. Functional testing report

| Check | Actual outcome |
| --- | --- |
| Laravel lint and tests | 86 PHP files checked. 59 PHPUnit cases and 1,147 assertions passed in 40.2 seconds against disposable PostgreSQL. Covers ownership/authorization for all generic records, passwords/sessions and isolated deletions, financial calculation/CSV, calendar boundaries/ICS, grades, goals, habit history, recurrence and quiet hours. |
| HTTP integration | 62 passed, zero failed, across 25 generic resources and specialized endpoints. Includes full CRUD, invalid fields, blocked cross-owner operations, import/export, search and summaries. |
| Frontend build and checks | ESLint, `tsc -b`, five Vitest cases and production build passed. Final Vite bundling took 25.6 seconds, with two non-blocking Zod annotation warnings. The final bundle matches the assets used for browser verification and includes the packaged Lottie player license. |
| Production Chromium | Desktop had 22 passes in 7m 49s. Mobile had 23 passes in 8m 32s. Zero failures or flaky outcomes. The desktop copy of the narrow-screen goal-history test was skipped by its existing device condition and passed in the mobile project. |
| Separate populated browser walkthrough | Opened all 33 protected route patterns as Walid on desktop and mobile Chromium. Each destination displayed a heading and stayed within its viewport, without unexpected observed API errors or unhandled page exceptions. |
| Responsive coverage | Populated route checks at 320, 375, 390, 430, 768, 1024 and 1440 pixels. Goal-history pagination has a dedicated narrow-screen test. Theme, translation, dialogs and focus retention have behavioral assertions. Physical devices, Firefox, WebKit and assistive-technology screen readers were outside the run. |
| Data upgrade and recovery | 15 migrations applied, rolled back to zero and reapplied on an isolated PostgreSQL instance. A 10-migration synthetic backup restored successfully into a new database and upgraded to 15. Restore, upgrade and rerun preserved fingerprints for 45 existing tables, including 14 populated tables with 14 fixture rows. |
| Windows startup | The launcher preflight passed with the native configuration. Prior verification launched all three processes in a separate demo setup. The native `.env` digest remains unchanged, and verification made no writes to the personal database. |

**Browser coverage.** The production suite creates synthetic accounts and interacts with the public previews and registration flow, preferences and theme, keyboard commands, task ordering and tagged edits, filtered/paginated records, real dashboard calculations and habit check-ins. It also drives expense entry and reports, plan/reflection save and reload, timer control, knowledge-note course links, ICS import and deduplication, grade workflows, French navigation and RTL layout, and the private offline fallback.

**Hands-on verification.** Desktop and mobile walkthroughs in earlier readiness work verified the scheduler-to-inbox flow, profile editing, project milestones, journal/analytics exports, password reset via the local log transport, and current screens populated with demo data. This pass opened the running demo as Walid, checked the appearance controls and public footer, captured screenshots and made live dashboard requests. A separate Chromium check observed changing checkmark frames, a static fallback after an injected asset error, zero external requests and zero uncaught page errors. Full CRUD coverage across every entity comes from the HTTP checks. The browser suites sample daily workflows, layouts and important errors. The full cross-product of every button, record type, language, theme, viewport and failure state remains untested.

**Failures encountered.** The first browser rerun found a fixture that injected two HTTP 500 responses. Production retries selected transport statuses automatically, and surfaces a 500 for the user to retry. The old fixture consumed the second 500 on the user’s retry. The corrected fixture injects one 500 and asserts the explicit retry returns 200 and opens the intended record. The Lottie browser check exposed a desktop walkthrough issue where the scroll observer could override a clicked step. Explicit clicks now take precedence for the current visit. One subsequent rerun used a disposable database with an older schema and returned 500 for missing planner and notes tables. The replacement runs used freshly migrated, separate browser databases. Earlier Linux failures for goal-history totals and scheduler notifications came from fixed UTC+1 fixtures after Casablanca timezone data changed. Their regression cases derive instants from explicit wall times and verify the boundaries in multiple timezones.

## I. Performance report

| Measurement | Result |
| --- | --- |
| Bundle | Production emits a 470.30 kB largest entry JavaScript chunk (148.64 kB gzipped), a separate 120.35 kB chunk, a 432.94 kB lazy chart chunk and a 170.05 kB lazy Lottie player (48.60 kB gzipped). The main stylesheet is 55.80 kB before compression. Sizes are emitted decimal kB. |
| Public loading | Local Chromium, unthrottled, three fresh contexts at each width. Median navigation-start to DOMContentLoaded was 158 ms at 1440 px and 198 ms at 390 px. |
| API timing | Five authenticated demo dashboard requests through Vite, Laravel and local PostgreSQL returned 1,310–2,997 ms, median 1,507 ms. The timing ran alongside local verification and includes client read and JSON parsing. |
| Database queries | In three read-only demo calls, the dashboard service issued 27 queries. Laravel recorded a median 62.2 ms summed SQL time and 114.0 ms service wall time, excluding owner lookup and HTTP. Tests also check bounded query growth for dashboard and recurrence. SQL plans and large-data throughput were outside this measurement. |
| Animation and mobile | Reduced-motion behavior and narrow layout were exercised in Chromium. Frame rate, battery use, physical-device results, LCP, INP, field Core Web Vitals, Lighthouse and concurrency limits remain unmeasured. |

The timings above characterize the isolated localhost fixture, with no inference about public traffic. Signed-in routes, charts and the SVG animation player load on demand. Fonts are self-hosted.

## J. GitHub and repository status

- [walidchy/lifeos](https://github.com/walidchy/lifeos.git) · primary branch `main`.
- `54c43b0` renamed the sample workspace to Walid. `92db769` is the cleanup milestone. `fe5e77a` is the latest application commit at report preparation, covering appearance, the footer, local animations and test fixes. The report follows in a documentation commit. The final delivery records the exact pushed tip and clean-tree check.
- The checked-in GitHub Actions workflow remains available. Earlier hosted PostgreSQL, Laravel and React steps passed. The last investigated hosted browser job encountered a PHP test server crash with downstream connection failures. No hosted CI repair or current-run certification is part of this pass.
- Obtain the current local/pushed hashes with `git rev-parse HEAD origin/main` and branch status with `git status --short --branch`. Production hosting, monitoring, TLS and mail provider work remain deferred. The local setup needs no service subscriptions. Hosting costs require a provider, region and traffic estimate.

## K. Installation and usage on Windows

### First installation or upgrade

These commands assume XAMPP PHP CLI 8.2 or newer, PDO PostgreSQL, ZIP, Argon2id, Composer 2 and Node.js meeting the project's `^20.19.0 || ^22.13.0 || >=24.0.0` engine range. The installed Node 26.13.1 reports the Lithium LTS line and meets the range. Local verification also used PHP 8.2.12, Composer 2.8.4, npm 11.20.0 and PostgreSQL 18.3. See the timezone setup if XAMPP reports obsolete rules for Africa/Casablanca. [Windows prerequisites and PHP configuration](../README.md#windows-setup)

```powershell
Set-Location 'C:\Users\HP\Desktop\LifeOS'
$pg = 'C:\Program Files\PostgreSQL\18\bin\psql.exe'
Get-Service -Name 'postgresql*'
# Run Start-Service from an elevated window only if the service is stopped.
Start-Service -Name 'postgresql-x64-18'
# First install only. Run each CREATE only if the role or database is missing.
& $pg -h 127.0.0.1 -p 5432 -U postgres -d postgres -W -v ON_ERROR_STOP=1 -c 'CREATE ROLE lifeos LOGIN;'
& $pg -h 127.0.0.1 -p 5432 -U postgres -d postgres -W -v ON_ERROR_STOP=1 -c '\password lifeos'
& $pg -h 127.0.0.1 -p 5432 -U postgres -d postgres -W -v ON_ERROR_STOP=1 -c "CREATE DATABASE lifeos OWNER lifeos TEMPLATE template0 ENCODING 'UTF8';"

Set-Location backend
composer install --no-interaction
if (!(Test-Path .env)) { Copy-Item .env.example .env }
notepad.exe .env
```

Use the existing `APP_KEY` and PostgreSQL credentials on an upgrade. Confirm `DB_HOST=127.0.0.1`, `DB_PORT=5432` and the database name, username and password in the local `.env`. Run the following in `backend`. For an upgrade, stop LifeOS before backing up and apply only forward migrations to your personal database.

```powershell
# Upgrade only. Change database and role to match backend/.env if different.
php scripts/database.php backup --database=lifeos --user=lifeos
# Fresh install only, when the key is empty.
if (!(Select-String -Path .env -Pattern '^\s*APP_KEY\s*=\s*[^\s#]+' -Quiet)) { php artisan key:generate }
php artisan config:clear
php artisan migrate:status
php artisan migrate
php artisan migrate:status

Set-Location ..\frontend
$env:Path = "$env:ProgramFiles\nodejs;$env:Path"
npm.cmd ci
```

Keep the dump and SHA-256 sidecar private and together, and store the application key separately. Use a fresh recovery database for a restore rehearsal. [Backup and restore commands](recovery.md)

### Daily use

Double-click `Start-LifeOS.bat` in File Explorer or run it from PowerShell.

```powershell
Set-Location 'C:\Users\HP\Desktop\LifeOS'
.\Start-LifeOS.bat
```

The launcher opens Laravel, Vite and the scheduler in separate windows. Wait for Vite to print its URL, then open the app.

```powershell
Start-Process 'http://127.0.0.1:5173/'
```

For manual startup, run each block in a separate window.

```powershell
Set-Location 'C:\Users\HP\Desktop\LifeOS\backend'
php artisan serve --no-reload --host=127.0.0.1 --port=8000
```

```powershell
Set-Location 'C:\Users\HP\Desktop\LifeOS\frontend'
$env:Path = "$env:ProgramFiles\nodejs;$env:Path"
npm.cmd run dev -- --port 5173 --strictPort
```

```powershell
Set-Location 'C:\Users\HP\Desktop\LifeOS\backend'
php artisan schedule:work
```

Optional SMTP delivery needs its own worker. Set `LIFEOS_MAIL_ENABLED=true` only after configuring mail. For local reminder delivery use the scheduler by itself.

```powershell
Set-Location 'C:\Users\HP\Desktop\LifeOS\backend'
php artisan queue:work database --tries=1
```

To stop, press Ctrl+C in the scheduler, optional worker, Vite and Laravel windows. PostgreSQL can stay running. [Module-by-module user guide](user-guide.md)

### Separate demo

Use a separate browser profile so its localhost CSRF cookie remains separate. Create `lifeos_demo` once, using a PostgreSQL administrator. Run this from a new PowerShell session and use the current password for the demo database owner. The commands generate a demonstration-only in-memory key and set a session-only database URL.

```powershell
$pg = 'C:\Program Files\PostgreSQL\18\bin\psql.exe'
# Only when the demo database is missing.
& $pg -h 127.0.0.1 -p 5432 -U postgres -d postgres -W -v ON_ERROR_STOP=1 -c "CREATE DATABASE lifeos_demo OWNER lifeos TEMPLATE template0 ENCODING 'UTF8';"

Set-Location 'C:\Users\HP\Desktop\LifeOS\backend'
$demoLogin = [pscredential]::new('lifeos', (Read-Host 'Demo database role password' -AsSecureString))
$demoDbPassword = [Uri]::EscapeDataString($demoLogin.GetNetworkCredential().Password)
$env:DB_URL = 'pgsql://lifeos:' + $demoDbPassword + '@127.0.0.1:5432/lifeos_demo'
Remove-Variable demoLogin, demoDbPassword
$env:APP_CONFIG_CACHE = Join-Path $env:TEMP ('lifeos-demo-config-' + [guid]::NewGuid() + '.php')
$env:APP_ENV = 'local'
$env:APP_DEBUG = 'false'
$env:APP_KEY = 'base64:' + (php -r 'echo base64_encode(random_bytes(32));')
$env:APP_URL = 'http://127.0.0.1:8021'
$env:FRONTEND_URL = 'http://127.0.0.1:5181'
$env:SANCTUM_STATEFUL_DOMAINS = '127.0.0.1:5181'
$env:SESSION_COOKIE = 'lifeos_demo_session'
$env:SESSION_SECURE_COOKIE = 'false'
$env:LIFEOS_MAIL_ENABLED = 'false'
php artisan migrate
# Seed only once. Use a temporary password of at least 12 characters.
$demoUser = [pscredential]::new('demo@lifeos.example', (Read-Host 'Temporary Walid demo password' -AsSecureString))
$env:LIFEOS_DEMO_PASSWORD = $demoUser.GetNetworkCredential().Password
php scripts/seed-demo.php
Remove-Variable demoUser
Remove-Item Env:LIFEOS_DEMO_PASSWORD
php artisan serve --no-reload --host=127.0.0.1 --port=8021
```

Start Vite in a second window and sign in as `demo@lifeos.example` with the initial temporary demo password. Stop and close both demo windows to clear their environment overrides. The application and authentication logic are the same as for the main workspace.

```powershell
Set-Location 'C:\Users\HP\Desktop\LifeOS\frontend'
$env:Path = "$env:ProgramFiles\nodejs;$env:Path"
$env:VITE_API_ORIGIN = 'http://127.0.0.1:8021'
npm.cmd run dev -- --port 5181 --strictPort
# Open http://127.0.0.1:5181/ in the separate browser profile.
```

## L. Remaining work and limitations

| Priority | Remaining | Release impact |
| --- | --- | --- |
| Critical | Run a real release rehearsal with HTTPS, secure session settings, proxy/host restrictions, security headers, permission/config review, dependency and security audit, backup restoration and rollback. Keep XAMPP’s localhost server private. | Blocks public production. |
| High | Refresh stale XAMPP timezone data for a Casablanca installation. Confirm the PHP patch level before any external use. Reproduce the deferred hosted browser runner crash and verify a complete CI run if preparing a hosted release. Validate live SMTP and hosted schedulers. | Current timezone data affects local dates and reminders. Hosted checks matter for deployment. SMTP is optional for local use. |
| Medium | Verify Firefox, WebKit, physical devices, full keyboard/screen-reader access, zoom and contrast. Expand active session controls and consider MFA. Remove the Focus GET write side effect before public release. Configure production logging, monitoring, legal pages and health alerts for hosting. | Local Chromium use is supported. Hosted and accessibility claims need further evidence. |
| Low | Expand dashboard widgets, note organization, calendar exceptions, archive/undo patterns, finance forecasts, review periods and personalized look-and-feel. Specific gaps are in the numbered audit below. | Existing local workflows remain available with the limits in C. |
| Optional | Private offline editing, bank and calendar synchronization, external AI, device push, Arabic translations, native apps, sharing, billing and managed hosting. | Deferred beyond daily local use. |

Back up content before upgrading and keep the scheduler running for recurring records and notices. The setup and recovery commands use the database name and owner confirmed in your own configuration.

## M. Final verdict

1. **Everyday use.** Yes, on a private Windows workstation with the native PostgreSQL service, current timezone data and a working backup.
2. **Essential modules.** The verified local workflows in C and H cover the essential modules. Advanced features and the untested combinations are listed by scope.
3. **Premium redesign.** The main public and workspace designs are delivered. Advanced customization and module-specific enhancements are incomplete.
4. **Known issues.** The initial retry fixture failure was identified in H. Remaining product limits include recurring series editing, shallow note organization, browser-local appearance and the Focus GET behavior.
5. **Portfolio.** Ready to present through the before/after gallery and the isolated Walid demo.
6. **Repository.** Source and lockfiles, migration and test coverage, licenses, curated screenshots, and implementation documents are organized. The cleanup removed confirmed redundant files and packages.
7. **Security.** The targeted protections and isolation tests support private localhost use. Keep backups and credentials private.
8. **Public production.** The release checklist still needs secure hosting, independent security and dependency verification, hosted end-to-end evidence, restoration/rollback rehearsal, monitoring and operational documentation.
9. **Next action.** Confirm your local settings, back up your PostgreSQL database, run the forward migrations, then start LifeOS through the launcher.

## Requirements audit

### Original specification

| # | Requirement | Status | Evidence and outstanding scope |
| ---: | --- | --- | --- |
| 1 | Engineering role | Not applicable | Process instruction. |
| 2 | Technology stack | Partially implemented | The requested monolith and major dependencies are in use. Local Radix-backed controls serve the original shadcn use case. |
| 3 | Visual identity | Completed and verified | Original identity, bilingual screenshots, accessible form patterns, commands, toasts and theme verified in Chromium. |
| 4 | Account and onboarding | Completed and verified | Local registration, credentials, reset with log delivery, deletion, module selection, EN/FR, account timezone and MAD/EUR/USD. |
| 5 | Dashboard | Completed and verified | Real aggregates, Today, schedule, adjustable widget order and visibility, and quick actions. |
| 6 | Tasks | Completed and verified | CRUD, recurrence, archive/restore, tags, relations, filters, board, timeline and reorder controls. |
| 7 | Calendar | Completed and verified | Scoped sources, date ranges, recurrence, timezone validation and ICS export/import. Google synchronization is future scope. |
| 8 | Personal finance | Completed and verified | Accounts, ledger, transfers, budgets, savings, schedules, currencies and file interchange with backend tests. |
| 9 | Habits | Completed and verified | Check-ins, target and schedule history, streaks, heatmap, pauses and reminders. |
| 10 | Education | Partially implemented | Academic hierarchy, grades, hours, course notes and exam planning work. No standalone academic document library. |
| 11 | Projects | Partially implemented | Grid/list/detail, dated milestone timeline and related-task progress. Project Kanban is missing. |
| 12 | Goals | Partially implemented | Measurable progress, linking and dated history. The planner offers a weekly goal review. Monthly and yearly reflections are missing. |
| 13 | Journal | Completed and verified | Private Markdown, moods, achievements, monthly view, search, tags and JSON export/delete. |
| 14 | Notifications | Implemented but not fully verified | Database inbox and schedule passes verified, with optional live mail delivery still untested. |
| 15 | Analytics | Completed and verified | Real metrics, selected periods, currencies and CSV reporting. |
| 16 | Database | Completed and verified | PostgreSQL relationships and constraints, migrations, idempotency, disposable rollback and upgrade verification. |
| 17 | Application pages | Completed and verified | All listed application destinations, route protection and branded errors are present. |
| 18 | API and architecture | Completed and verified | Laravel services/requests/policies/resources/jobs, versioned REST, real pagination and API reference. |
| 19 | Security and privacy | Implemented but not fully verified | Owner tests, validation, privacy headers and account export/delete pass. Full production review is outstanding. |
| 20 | Future scalability | Deferred | Offline shell and extensible locales exist. Native mobile, account sharing, sync, AI and commercial subscriptions are future work. |
| 21 | Tests and documentation | Implemented but not fully verified | Local suite, schema, setup, guide, demo and hosted workflow present. Current hosted CI remains unverified. |
| 22 | Implementation phases | Completed and verified | The core sequence produced working authenticated modules and local verification. |
| 23 | Acceptance criteria | Implemented but not fully verified | Verified local builds, database-backed flows, data integrity and Chromium. Exhaustive button and browser combinations remain outside coverage. |

### Redesign and advanced features 1–46

| # | Requirement | Status | Evidence and outstanding scope |
| ---: | --- | --- | --- |
| 1 | Design requirements | Implemented but not fully verified | Shared tokens, distinct module layouts, bilingual screens and lightweight interactions. A full visual audit across every state is open. |
| 2 | Product inspiration | Completed and verified | Documented references, original mark, product-led previews, grouped navigation and keyboard commands. |
| 3 | Design system | Completed and verified | Shared typography, surfaces, colors, controls, icons, motion and feedback states. |
| 4 | Homepage redesign | Completed and verified | Responsive hero, actual desktop/mobile screenshots, interactive showcases, workflow story, CTAs and bilingual footer. |
| 5 | Auth and onboarding | Completed and verified | Branded authentication screens, local password flows, two-step setup, responsive layouts and password visibility. |
| 6 | Workspace shell | Completed and verified | Collapsible rail, grouped navigation, mobile drawer, quick actions, account and notification controls. |
| 7 | Dashboard redesign | Completed and verified | Actionable live information, real summaries, workflow cards and settings. |
| 8 | CRUD redesign | Implemented but not fully verified | Named confirmations, validators, paged selectors, draft protection and responsive forms. Visual state coverage varies by resource. |
| 9 | Individual modules | Partially implemented | Dedicated layout work across every listed module. Advanced features remain uneven, as described in rows 26–36. |
| 10 | Icons and assets | Completed and verified | Original LifeOS mark, Lucide icons, Geist font, seasonal-independent demo screens and asset notices. |
| 11 | LottieFiles integration | Partially implemented | Two licensed, locally played assets, reusable SVG playback and reduced-motion fallbacks. Additional onboarding, empty, error and habit/focus motion scenes remain open. |
| 12 | Motion and microinteractions | Completed and verified | Short motion, discrete completion/status feedback and reduced-motion handling. |
| 13 | Mobile experience | Implemented but not fully verified | Seven-width Chromium run checks populated routes, dialog behavior and narrow navigation. Physical device coverage remains open. |
| 14 | Dark mode | Completed and verified | Shared tokens for public, auth and workspace surfaces, explicit dark and follow-system controls. |
| 15 | Performance and architecture | Implemented but not fully verified | On-demand routes/animation and bounded query growth. Wider performance coverage is pending. |
| 16 | Data protection | Completed and verified | Existing keys and records preserved, test DB isolated, owner checks and real auth retained. |
| 17 | Visual QA | Implemented but not fully verified | Desktop, mobile, populated French, RTL and production PWA checked in Chromium. |
| 18 | Portfolio screenshots | Completed and verified | Current synthetic screens and before/after versions curated in the gallery. |
| 19 | Autonomous execution | Not applicable | Process instruction. |
| 20 | Delivery | Completed and verified | Setup, verified Git milestones, gallery and consolidated report. |
| 21 | Advanced homepage | Partially implemented | Real walkthrough, mobile demo, sticky storytelling, interactive previews and branded mark. Extended brand animation choreography is missing. |
| 22 | Customizable dashboard | Partially implemented | Persisted hide/show, reorder and restore. Widget resizing and pointer dragging remain. |
| 23 | Personalization | Partially implemented | Light/dark/system, density, rail state and button-based widget ordering. Accent, default route, locale formatting, week-start and account-level motion preference remain. |
| 24 | Command center | Partially implemented | Keyboard filtering, record/page search, existing quick actions, recent pages and theme switch. No configurable commands or action history. |
| 25 | Quick capture | Partially implemented | Workspace-wide create action for common records. Ideas go in notes. Phrase parsing and dedicated reminder capture are missing. |
| 26 | Advanced CRUD | Partially implemented | Bulk actions, archive and reorder for tasks, plus shared sorting, search, ownership and draft protection. Saved filters, favorites, universal duplicates and undo are missing. |
| 27 | Advanced tables | Partially implemented | Shared list search/sort/pagination/row actions and scoped exports. Resize, column visibility and selection remain resource-specific or absent. |
| 28 | Visualizations | Partially implemented | Task list/board/timeline, project grid/list, finance monthly breakdown, study timetable, habits heatmap. Project board and some view-setting combinations remain. |
| 29 | Advanced calendar | Partially implemented | Four schedule views, filters, date jump, recurrence, all-day and record dialogs. No resizing, drag-and-drop or conflict indicator. |
| 30 | Advanced finance | Partially implemented | Real categories, monthly comparison, filtered ledger, subscription pause/resume and upcoming charges. Forecasts, automations and account timelines are missing. |
| 31 | Advanced education | Partially implemented | Term-aware timetable, linked exam revision, weighted calculator, what-if simulator and course notes. Weekly objectives and course-level progress reports are missing. |
| 32 | Knowledge management | Partially implemented | Markdown edit/read, filters, full-text search, course relations. Backlinks, folders, pins, templates, graph and Markdown export are missing. |
| 33 | Deep work | Partially implemented | Persisted timer, presets, pause/resume, associations and history. Fullscreen, own focus targets, sounds and focus completion motion are missing. |
| 34 | Productivity insights | Partially implemented | Transparent priority ordering, due deadlines, low funds and budget alerts. No comprehensive personal productivity pattern analysis. |
| 35 | Today | Partially implemented | Dedicated day agenda, tasks, habits, focus, priorities and notifications. Separate morning/evening guided routines remain. |
| 36 | Review periods | Partially implemented | Weekly comparison of activity, history and saved reflections, plus analytics date filters. No dedicated monthly/yearly review or annual recap. |
| 37 | Templates | Not implemented | No reusable user template system. |
| 38 | Guided tour | Partially implemented | Two-step setup and actual app preview. No interactive, revisitable product tour or starter workflows for budget and goal. |
| 39 | Notifications center | Partially implemented | Read/unread workflow, direct records, quiet hours, database scheduling and delivery keys. Snooze and additional grouping/filtering remain. |
| 40 | Keyboard-first | Partially implemented | Ctrl+K, arrow navigation, Escape, focus restoration and keyboard task movement. No searchable shortcut catalogue or universal submit shortcut. |
| 41 | Advanced accessibility | Implemented but not fully verified | Landmarks, focus, keyboard, reduced motion, chart data and touched layout cases checked. Full device, zoom and screen-reader audits remain. |
| 42 | Feedback | Implemented but not fully verified | Loading, empty, server/error, session/offline, draft and recovery flows. A full matrix of status/locale/theme combinations remains. |
| 43 | Security controls | Partially implemented | Change/reset password, export/delete and reminder privacy. MFA, active sessions, devices and backup UI missing. |
| 44 | Product-level quality | Implemented but not fully verified | Coherent visual system with distinct major surfaces and populated gallery. Exhaustive QA remains. |
| 45 | Demo mode | Completed and verified | Guarded local `lifeos_demo`, isolated account, synthetic example records and real images. |
| 46 | Final refinement | Partially implemented | Core local workflows usable, redesign verified to the scope in H. Advanced and public release work remain. |

### Production readiness 47–86

| # | Requirement | Status | Evidence and outstanding scope |
| ---: | --- | --- | --- |
| 47 | Loading experience | Completed and verified | Branded shell, local startup spinner and skeletons. Startup with reduced motion keeps the status text and fallback. |
| 48 | Custom errors | Implemented but not fully verified | Twelve named error screens, access/fallback routes and contextual recovery. Every status and theme pairing was outside exercise. |
| 49 | Frontend exceptions | Implemented but not fully verified | Route-boundary recovery, API error parsing, deadlines and offline/session handling. Unhandled browser and telemetry coverage is open. |
| 50 | Backend exceptions | Partially implemented | Laravel validation and HTTP statuses, front-end handling for transient failures. Consistent production JSON envelope and request-ID instrumentation remain. |
| 51 | SQL injection protection | Implemented but not fully verified | Binding and fixed allowlists are in place on reviewed paths. Whole-application source and independent audit pending. |
| 52 | XSS protection | Implemented but not fully verified | Escaped text and sanitized rendering are in place. Notes and journal render Markdown with raw HTML disabled. Full browser matrix and hosted CSP remain. |
| 53 | CSRF protection | Completed and verified | Sanctum/Laravel CSRF integrated with cookie reads and writes, expired-token feedback and application browser tests. |
| 54 | Auth security | Partially implemented | Argon2id, reset tokens, session invalidation and throttles. Email verification, MFA and device controls remain. |
| 55 | Owner isolation | Completed and verified | Resource policy, linked owner checks, backend and HTTP tests for all generic resources. |
| 56 | DoS and DDoS | Deferred | Local endpoint limits and payload bounds exist. Hosted DDoS defense and capacity validation are deferred. |
| 57 | Security headers and HTTPS | Deferred | Localhost workflow and production notes exist. TLS, hardened headers and host trust policy need hosted verification. |
| 58 | CORS and API | Implemented but not fully verified | Controlled app origin, stateful domains and private routes. Sibling-domain behavior awaits hosting tests. |
| 59 | File and import security | Implemented but not fully verified | Bounded and validated CSV/ICS, duplicate checks, formula protection and transaction atomicity. Wide adversarial corpus untested. |
| 60 | SSRF and external fetch | Implemented but not fully verified | User URLs are displayed as links. Current imports parse local files and Lottie loads fixed local paths. Hosted egress controls remain. |
| 61 | Data integrity and concurrency | Implemented but not fully verified | Owner constraints, transactional imports, idempotency, foreign keys and timer uniqueness verified. Load-induced contention unmeasured. |
| 62 | Secret management | Implemented but not fully verified | Examples, ignore rules and scanned Git history. Preserve personal keys. Hosted secret storage and rotation process remain. |
| 63 | Supply chain security | Partially implemented | Locked dependencies, public advisory checks, narrow runtime additions. No hosted SBOM or release policy verification. |
| 64 | OWASP audit | Deferred | Targeted privacy and authentication checks done. Independent structured audit awaits production phase. |
| 65 | Security testing | Partially implemented | Authorization, CSRF, cache, password, account and import regressions. No independent penetration test. |
| 66 | Performance optimization | Partially implemented | Lazy routes and animation runtime, batched recurrence and dashboard queries. Larger bundles and statistical load coverage remain. |
| 67 | Load testing | Deferred | Local samples available in I. Production capacity limit and sustained concurrency unmeasured. |
| 68 | Offline and PWA | Partially implemented | Private-cache exclusion, offline notice, install metadata and update behavior tested. Offline record operations unavailable. |
| 69 | Backup and recovery | Implemented but not fully verified | Guarded restore to a fresh local database and supported local upgrade passed. Offsite recovery objectives/hosted automation remain. |
| 70 | Observability | Deferred | Local Laravel logs. Structured central logs, rotation, trace IDs and alerts deferred. |
| 71 | Health checks | Partially implemented | Basic Laravel `/up` exists. Dependency readiness and uptime monitoring are deferred. |
| 72 | Queues and scheduler | Implemented but not fully verified | Recurrence and reminder deduplication passed native synthetic verification. Supervised queue/SMTP and hosted restart behavior are untested. |
| 73 | Email | Deferred | Password reset with log transport and optional queued reminders supported. Transactional provider, deliverability and production templates remain. |
| 74 | SEO | Partially implemented | Public metadata, icon and title. Hosted search indexing, canonical URLs and rich previews remain. |
| 75 | Legal and privacy | Deferred | Data ownership, export/delete and asset licenses kept. Public legal content, jurisdiction and notices remain. |
| 76 | Accessibility verification | Implemented but not fully verified | Keyboard, responsive states, reduce motion and finance chart alternative covered. Formal contrast/reader and zoom audit remains. |
| 77 | Production configuration | Deferred | Sample settings and documentation. Real proxy, host, TLS, permissions and config rehearsal remain. |
| 78 | Managed deployment | Deferred | The deployment guide covers the intended setup. Hosting, DNS and managed services remain outside local priority. |
| 79 | Releases and CI/CD | Deferred | Workflow retained. Required hosted browser, security and deployment gates still open. |
| 80 | Maintenance mode | Implemented but not fully verified | Bilingual maintenance UI, retry and Laravel 503 view. Hosted outage and client recovery rehearsal remain. |
| 81 | Device compatibility | Partially implemented | Desktop and mobile Chromium and tablet/phone viewport matrix. Firefox, WebKit and physical devices remain. |
| 82 | Final visual QA | Implemented but not fully verified | Screenshots and local behavioral checks for major routes. Some uncommon states and device/locale pairings remain. |
| 83 | Public go-live | Deferred | Public security and release acceptance criteria remain open. |
| 84 | Production documentation | Partially implemented | Local runbook, deployment, recovery and security guidance available. Hosted incident, monitoring and independent security audit procedures remain. |
| 85 | Final autonomous mission | Not applicable | Process instruction. |
| 86 | Delivery report | Partially implemented | Actual local results, licenses, inventory and launch blockers recorded. Hosted external audit, cost quotations and performance remain deferred. |
