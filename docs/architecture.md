# Architecture

LifeOS is a modular monolith. The React/Vite frontend shares one versioned API with all modules. Laravel centralizes authentication, ownership validation, recurrence, exports and reporting. PostgreSQL is the durable source for personal data, sessions and notifications. A same-origin development proxy connects the browser and API. Production can use sibling domains under the same site with Sanctum session cookies and CSRF protection.

Domain records keep explicit relationships. Task links to projects, courses and goals are optional. Calendar and analytics read the underlying domain records. Amounts use integer minor units. Transfer debits and credits share one record and contribute only to account balances. Account currency is immutable after creation. Recurring source records use unique, source-and-date occurrence keys.

Owner-scoped lookups and per-resource request rules protect reads and writes. PostgreSQL composite foreign keys verify that linked records share an owner. Transactions group writes that change multiple records, such as habit schedules, tag assignments, and CSV imports. PostgreSQL runs in UTC. Calendar recurrence keeps the event’s original timezone, and task dates and habit check-ins use the owner’s timezone.

One Laravel Scheduler command materializes due task and expense recurrences and sends reminders. A persistent occurrence record prevents deleted instances from reappearing on later runs. In-app notifications and their delivery keys are written together. The optional mail queue also uses PostgreSQL.

The scheduler reads the latest occurrence dates once per account with active recurrence and loads task tags as a batch when it needs to copy them. The public frontend loads signed-in routes on demand.

The calendar service maps each source to its workspace module. The calendar API, planner, and scheduler use that same mapping when applying account preferences.

Record search uses the built-in `pg_c_utf8` collation shared by the native PostgreSQL 18 setup and the optional PostgreSQL 17 container. [PostgreSQL collation support](https://www.postgresql.org/docs/17/collation.html#COLLATION-MANAGING)

Focus timers store a server deadline or a paused duration. A PostgreSQL partial unique index limits each owner to one active timer. Reads project elapsed timers as complete, and scheduled work persists the state at the original deadline. Planner entries use one owner-scoped row per daily, weekly, monthly, or yearly start. Weekly study objectives refer to owned courses and derive progress from manual logs and timed study. Snoozed notifications reuse the original notification row and delivery key.

## Frontend conventions

Gabarito sets headings and large figures, Figtree everything else. The landscape behind each page is one set of paths in `components/landscape.ts`. `Scene.tsx` mixes its colours for a minute of the day, and `DayArc.tsx` places records on the path of the sun. Night blue marks actions, the clay of the ramparts links, and yellow the present moment. `.tone-*` classes give a module, a course or a mood its colour together with a matching soft background. Use `--bg`, `--surface`, `--surface-subtle`, `--text` and `--muted` for theme-aware surfaces. Use the control, panel and large radius tokens consistently. Pair chart colors with labels and amounts. Use `--focus` and native controls for keyboard access. Complex editors use a responsive side panel with sticky actions. Short decisions use centered dialogs that preserve the underlying draft.

The public header changes at 1050 px and the front page stacks at 780 px. Auth uses one column at 860 px, the timetable becomes a list below 1000 px, and the workspace collapses its navigation into an icon rail or keyboard-trapped drawer. Motion honors the browser reduced-motion preference. [Asset credits](asset-credits.md)

The gallery uses application screenshots backed by synthetic data from the guarded `lifeos_demo` seeder. [Run a separate demo workspace](local-development.md#run-a-separate-demo-workspace)

```mermaid
erDiagram
  USER ||--|| USER_PREFERENCE : configures
  USER ||--o{ TASK : owns
  USER ||--o{ CALENDAR_EVENT : owns
  USER ||--o{ FINANCIAL_ACCOUNT : owns
  USER ||--o{ HABIT : owns
  USER ||--o{ PROJECT : owns
  USER ||--o{ ACADEMIC_YEAR : owns
  USER ||--o{ GOAL : owns
  USER ||--o{ JOURNAL_ENTRY : owns
  USER ||--o{ KNOWLEDGE_NOTE : owns
  USER ||--o{ FOCUS_SESSION : owns
  USER ||--o{ PLANNER_ENTRY : owns
  USER ||--o{ CATEGORY : defines
  USER ||--o{ TAG : defines
  USER ||--o{ ACTIVITY_LOG : generates
  USER ||--o{ NOTIFICATION : receives
  PROJECT ||--o{ MILESTONE : contains
  PROJECT o|--o{ TASK : contains
  TASK o|--o{ TASK : contains
  TASK }o--o{ TAG : tagged
  JOURNAL_ENTRY }o--o{ TAG : tagged
  KNOWLEDGE_NOTE }o--o{ TAG : tagged
  CATEGORY o|--o{ KNOWLEDGE_NOTE : classifies
  PROJECT o|--o{ KNOWLEDGE_NOTE : associates
  GOAL o|--o{ KNOWLEDGE_NOTE : associates
  COURSE o|--o{ KNOWLEDGE_NOTE : associates
  GOAL ||--o{ GOAL_MILESTONE : contains
  GOAL ||--o{ GOAL_PROGRESS : records
  GOAL o|--o{ TASK : advances
  GOAL o|--o{ HABIT : advances
  CATEGORY o|--o{ TASK : classifies
  CATEGORY o|--o{ FINANCIAL_TRANSACTION : classifies
  CATEGORY ||--o{ BUDGET : limits
  FINANCIAL_ACCOUNT ||--o{ FINANCIAL_TRANSACTION : records
  FINANCIAL_ACCOUNT o|--o{ FINANCIAL_TRANSACTION : receives
  FINANCIAL_ACCOUNT ||--o{ RECURRING_EXPENSE : funds
  HABIT ||--|| HABIT_SCHEDULE : follows
  HABIT ||--o{ HABIT_COMPLETION : records
  ACADEMIC_YEAR ||--o{ SEMESTER : contains
  SEMESTER o|--o{ COURSE : contains
  PROFESSOR o|--o{ COURSE : teaches
  COURSE o|--o{ TASK : contains
  COURSE ||--o{ CLASS_SCHEDULE : schedules
  COURSE ||--o{ EXAM : schedules
  COURSE ||--o{ ASSIGNMENT : sets
  COURSE ||--o{ GRADE : earns
  COURSE ||--o{ STUDY_SESSION : tracks
  COURSE ||--o{ STUDY_OBJECTIVE : measures
  TASK o|--o{ FOCUS_SESSION : associates
  COURSE o|--o{ FOCUS_SESSION : associates
```
