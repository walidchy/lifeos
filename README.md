# LifeOS

LifeOS is a self-hosted personal workspace for planning your day, tracking spending and study, and keeping private notes. It runs on a React frontend, one Laravel API, and PostgreSQL.

**By Walid Chyboub**

[Windows setup](#windows-setup) · [User guide](docs/user-guide.md) · [Screenshot gallery](docs/screenshots/index.md) · [Project status](docs/FINAL_REPORT.md)

![LifeOS dashboard showing daily priorities, habit check-ins, and personal workspace summaries](docs/screenshots/dashboard-desktop-light.jpg)

*Dashboard shown with synthetic demo data.*

## Plan a study week

In a demo workspace, compare the calendar with the tasks view. Use the study screen on a phone to check the objectives that belong to that plan.

![Weekly planning in the demo calendar](docs/screenshots/calendar-desktop.jpg)

## What you can do

| Workspace | Features |
| --- | --- |
| Planning | Set daily priorities and review your week, month, or year. Manage tasks and projects on boards, move one-off calendar events, check for overlaps, and import or export ICS files. |
| Money | Log income, expenses, transfers and subscriptions. Compare spending by currency, track savings and budgets, estimate month-end spending, and import or export CSV. |
| Study | Organize semesters, courses, exams, assignments and grades. Set weekly goals per course and track progress from completed study sessions and the focus timer. |
| Routines and reflection | Track habits and goals, write private journal entries, pin and export Markdown notes, and run a fullscreen focus timer with a saved daily goal. |
| Workspace controls | Arrange and resize dashboard widgets, snooze reminders, and use `Ctrl+K` for search and quick actions. Choose English or French and light, dark, or system appearance. |

The dashboard and reports use your own PostgreSQL records. Scheduled work handles recurring entries and in-app reminders. The local workspace needs no paid service.

## Choose a workspace

- **Explore with sample data.** Complete setup through dependency installation, then follow [the isolated demo guide](docs/local-development.md#run-a-separate-demo-workspace). It uses `lifeos_demo` and a separate browser profile.
- **Start with an empty account.** Follow the steps below. Create a task, refresh the page and check that the task remains on the dashboard.
- **Run automated tests.** Use a disposable PostgreSQL database such as `lifeos_test`. Run `composer test` inside `backend/`. Inside `frontend/`, run `npm run lint`, `npm test` and `npm run build`. See [the test setup](docs/local-development.md) for database and browser settings.

## Windows setup

Install **Git**, **PHP CLI 8.2+** with PDO PostgreSQL and Argon2id, **Composer 2**, **Node.js LTS** matching the declared engine range, and **PostgreSQL**. Have PostgreSQL running on port `5432` and put `php`, `composer`, `npm.cmd`, and `psql` on your PATH. [Frontend engine range](frontend/package.json) · [XAMPP, PATH, and optional Docker setup](docs/local-development.md)

### 1. Clone the repository and prepare the database

In PowerShell, clone into your preferred folder. The example uses PostgreSQL's `postgres` administrator role.

```powershell
git clone https://github.com/walidchy/lifeos.git
Set-Location lifeos
psql -h 127.0.0.1 -p 5432 -U postgres -d postgres -W
```

In the `psql` prompt, create a dedicated role and database on a fresh installation. Run the corresponding steps only when the role or database is missing. The password command prompts for the new role's password.

```sql
CREATE ROLE lifeos LOGIN;
\password lifeos
CREATE DATABASE lifeos OWNER lifeos TEMPLATE template0 ENCODING 'UTF8';
\q
```

If you already have a LifeOS workspace, follow the [upgrade steps](docs/local-development.md#upgrade-an-existing-workspace) before applying migrations.

### 2. Install dependencies and configure Laravel

From the project root:

```powershell
Set-Location backend
composer install --no-interaction
if (!(Test-Path .env)) { Copy-Item .env.example .env }
notepad.exe .env
```

In `backend/.env`, save your local PostgreSQL credentials. With the database above, use `DB_HOST=127.0.0.1`, `DB_PORT=5432`, `DB_DATABASE=lifeos`, `DB_USERNAME=lifeos`, and the password you chose as `DB_PASSWORD`.

Run the following after saving. The conditional generates an application key for a fresh configuration with no key.

```powershell
if (!(Select-String -Path .env -Pattern '^\s*APP_KEY\s*=\s*[^\s#]+' -Quiet)) { php artisan key:generate }
php artisan config:clear
php artisan migrate

Set-Location ..\frontend
npm.cmd ci
Set-Location ..
```

### 3. Start LifeOS

Double-click **`Start-LifeOS.bat`** in the repository root or run `.\Start-LifeOS.bat` from PowerShell. It opens Laravel, Vite, and the scheduler in separate windows. Once Vite is ready, open [LifeOS on port 5173](http://127.0.0.1:5173/) and create an account.

Run `.\Start-LifeOS.bat -CheckOnly` to check the setup. Press `Ctrl+C` in each LifeOS window to stop the application. [Manual startup, troubleshooting, and test setup](docs/local-development.md)

## How it fits together

| Part | Location |
| --- | --- |
| React 19, TypeScript, Vite, Tailwind, TanStack Query, and Recharts | [`frontend/`](frontend/) |
| Laravel 12 API, Sanctum sessions, validation, and scheduled work | [`backend/`](backend/) |
| PostgreSQL tables and schema migrations | [`backend/database/migrations/`](backend/database/migrations/) |
| PHPUnit, Vitest, and Chromium suites | [PHP tests](backend/tests/) · [Browser and API checks](frontend/e2e/) |
| Windows launcher and optional PostgreSQL container | [Launcher](Start-LifeOS.bat) · [Compose](compose.yaml) |

Vite proxies local API and Sanctum requests to Laravel at `127.0.0.1:8000`. Laravel handles authentication, record ownership, and scheduled work. PostgreSQL stores workspace data, sessions, and jobs. [Architecture and data model](docs/architecture.md) · [REST API reference](docs/api.md)

## Separate browser and API checks

The [frontend scripts](frontend/package.json) distinguish component tests (`npm test`), API integration checks (`npm run test:api`) and browser journeys (`npm run e2e`). Run them from `frontend/`. For the integration suites, follow [local development](docs/local-development.md) to isolate test records from your personal workspace.

[Weekly calendar](https://walidchyboub.com/projects/lifeos/#screen/3)

## Readiness and documentation

LifeOS has been verified for private local use on Windows. The browser suite checks desktop and mobile Chromium. The installable app caches static assets and offers an offline page. Reading and saving private records requires the server. Public hosting and testing on physical devices and additional browser engines remain open. [Verification and known limitations](docs/FINAL_REPORT.md)

| I want to… | Where to look |
| --- | --- |
| Learn workflows and keyboard shortcuts | [User guide](docs/user-guide.md) |
| Run tests, start services manually, or seed a demo | [Local development](docs/local-development.md) |
| Upgrade or recover an existing workspace | [Upgrade guide](docs/local-development.md#upgrade-an-existing-workspace) · [Backup and recovery](docs/recovery.md) |
| Review privacy controls or report a vulnerability | [Security and privacy](#security-and-privacy) |
| Review hosting options | [Deployment notes](docs/deployment.md) |
| Review artwork and font credits | [Asset credits](docs/asset-credits.md) |

## Security and privacy

LifeOS uses PostgreSQL-backed Sanctum sessions, CSRF protection, Argon2id password hashing, and owner-scoped record access. The service worker caches public assets and the offline page. Store `backend/.env`, the application key, and database backups privately. [Security verification](docs/FINAL_REPORT.md#g-security-report) · [Backup and recovery](docs/recovery.md)

When private vulnerability reporting is available, send the maintainer the affected version, a brief description, and the impact. Keep credentials and personal records out of the report. [GitHub Security](https://github.com/walidchy/lifeos/security)

## License and credits

The backend package identifies its application license as proprietary. Bundled fonts and other credited assets have their own terms. [Package metadata](backend/composer.json) · [Asset credits](docs/asset-credits.md)
