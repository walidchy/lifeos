# Changelog

## Unreleased

- Consolidate duplicate backend ignore rules in the root `.gitignore`.
- Rework the GitHub README with a fresh-clone quick start, workspace overview, and links to local development and verification.
- Make `Start-LifeOS.bat` the standalone double-click Windows launcher.
- Add browser-local theme and list-density settings, including a theme that follows the device. Credit Walid Chyboub in the bilingual homepage footer.
- Use original CSS startup dots and an animated SVG completion mark, with static indicators for reduced motion. Remove the Lottie runtime and assets.
- Keep the homepage walkthrough on the step the visitor selects. Fix the linked-record recovery test to verify a real successful retry after one simulated server error.
- Remove unused styling helpers and scaffolding, and consolidate setup, design, and verification documentation.
- Use Walid as the demo display name and refresh the preview images.

- Add a task timeline, project grid and list views, financial chart data and category drill-downs, and an academic grade simulator. Make Calendar jump to dates, remember its view, and display timed events correctly at midnight. Add animated form feedback and a bilingual maintenance view.

- Add an animated homepage walkthrough with real mobile previews, a branded startup and error experience, an onboarding preview, and recent pages in the command palette.

- Design the dashboard around saved priorities, focus time, and unread notifications. Add a dedicated Today view, restore defaults in dashboard customization, and refresh the portfolio screenshots.

- Improve record lists with server-sorted results and named deletion confirmations. Keep complex forms in a responsive side panel and protect unsaved changes across dismissal attempts.

- Guide new users through details and module selection. Group workspace navigation, keep keyboard focus in the mobile drawer, and add a command palette for records, pages, quick actions, and theme switching.

- Redesign the bilingual public site and authentication screens with self-hosted Geist, an original LifeOS symbol and interactive light and dark previews captured from a synthetic PostgreSQL workspace. Add a password visibility control and an isolated demo seed script.

- Preserve transaction and subscription drafts when creating a first account. Show a recoverable error when finance summaries are unavailable, and translate habit status and preview labels in French.
- Add an optional Windows launcher, a module guide, and instructions for backing up and upgrading an existing local database.

- Guard destructive Laravel feature tests with a disposable PostgreSQL database check and document session-scoped XAMPP timezone configuration.

- Make dashboard schedules match enabled modules and open individual records. Improve French chart and workspace labels, keyboard access to the mobile sidebar, and journal preview privacy.

- Preserve the local subscription resume date so the scheduler skips charges that fell during a pause.

- Add direct income entry and transaction-type filters. Accept decimal commas in money forms and show an upcoming list per currency without already posted subscription charges.

- Search private note and journal text, subscriptions, accounts, savings goals, milestones, and academic deadlines from the workspace search dialog. Label results in the active language and clear outdated matches while typing.

- Run the hosted browser checks against a directly managed PHP server with raw server diagnostics.

- Make goal-history and scheduler tests independent of the installed timezone database. Cover local midnight, quiet hours, and reminder deduplication in three time zones.

- Suggest up to three relevant tasks for today and highlight weekly cash-flow and monthly budget signals in the review.

- Localize additional record labels and the offline screen in French. Match accented letters regardless of case, and mirror sidebar placement and directional navigation in RTL layouts.

- Apply no-store headers to private API reads and downloads. Return 404 for numeric IDs outside the supported range.

- Use one calendar source and module policy across Calendar, Planning, and the scheduler.

- Batch scheduler lookups for recurring tasks and expenses and load the signed-in shell and settings only when needed.

- Add project deadlines to Calendar and Planning and send a direct-link reminder. Send one weekly review summary after local quiet hours when the prior week has activity.

- Add an installable LifeOS app with branded icons, a connection indicator, static-only caching, a private offline fallback, and user-controlled updates.

- Add Windows-compatible PostgreSQL backup and recovery commands with archive checksums and restore verification in a newly created database.

- Add a weekly class timetable and upcoming study sessions to Education. Plan revision from an exam with its course already selected.

- Add date-selectable finance reports with six months of per-currency trends, budget threshold indicators, and a matching ledger export for the selected month.

- Add validated calendar file import with owner-scoped UID deduplication, plus title search that carries through to ICS exports.

- Add searchable Markdown notes with categories, tags, and links to courses, projects, and goals. Open course notes directly from Education.

- Add a daily planner and weekly review with dated priorities, private notes and reflections, a record-backed timeline, exact per-currency totals, and planning suggestions.

- Add a persistent focus and study timer with configurable breaks, task and course links, paginated history, and daily and weekly totals.

- Fix long habit names and units stretching their cards. Exercise public and populated workspace routes at all seven requested widths.
- Preserve dashboard task tags and partial habit progress. Ignore repeated uploads of the same finance CSV and display each transaction in its account currency.
- Validate project, academic-year, and semester dates against the effective stored range. Fix the original migration rollback order and verify upgrades with synthetic records.
- Use Argon2id for new passwords, upgrade compatible bcrypt hashes on login, verify single-use resets, and keep personal text out of queued reminder payloads. Test ownership and server-managed fields on all 24 generic resources.
- Bound recurring classes by semester, preview recurring tasks, apply calendar filters to ICS, skip completed habit reminders, and link notices to records.
- Keep completion history stable across ordinary edits and include the selected report figures in CSV. Batch dashboard queries and split the frontend bundle.
- Extend French coverage and themes to public pages. Add searchable relationship selectors, a journal month view, and populated mobile and keyboard regression checks.
- Make native Windows PostgreSQL on port 5432 the default and retain an optional Compose database. Protect local secrets, database files, artifacts, and exports with repository ignore rules.
- Publish the verified LifeOS baseline on GitHub with separate source, regression test, CI, and documentation commits.
