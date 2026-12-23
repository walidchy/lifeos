# LifeOS

One private workspace for the whole day: plans, classes, money, habits and notes. It runs on your own computer with a React front end, a Laravel API and PostgreSQL.

[Set it up](#windows-setup) · [User guide](docs/user-guide.md) · [All screens](docs/screenshots/index.md) · [What is tested](docs/status.md) · [Case study](https://walidchyboub.com/projects/lifeos/)

![The dashboard at eleven in the morning. The sun stands over the Atlas, and the day's classes and events lie on its path.](docs/screenshots/dashboard.jpg)

The view is drawn from a roof in Marrakech, and its sky follows the hour in your time zone. On the dashboard the sun crosses the day, and everything with a set time lies where the sun will stand at that hour. All screens here show invented records from the demo workspace.

## What it holds

| Part | What you can do |
| --- | --- |
| Planning | Set three priorities a day. Keep tasks and projects on a list, a board or a timeline. Move events in the calendar, see overlaps, and import or export ICS files. Review the week, the month and the year. |
| Study | Keep semesters, courses, classes, exams, assignments and grades together. See the week as a timetable, set study goals per course, and try out what a future grade would change. |
| Money | Record income, expenses, transfers and subscriptions in dirhams, euros or dollars. Compare spending with budgets and see where the month is heading. Import and export CSV. |
| Routines | Check in on habits, follow goals, run a focus timer, write a private journal and keep Markdown notes. |
| Workspace | Search everything with `Ctrl+K`. Arrange the dashboard, switch modules on and off, and choose English or French and a light or dark theme. |

| | |
| --- | --- |
| ![Finance overview with income, expenses and spending by category](docs/screenshots/finance.jpg) | ![Weekly timetable with one colour for each course](docs/screenshots/timetable.jpg) |
| ![Journal with a month of moods and recent entries](docs/screenshots/journal.jpg) | ![Four habits with eight weeks of check-ins](docs/screenshots/habits.jpg) |

On a phone the same pages fold into one column, and the app can be installed from the browser.

![Dashboard, calendar, finance and focus timer on a phone](docs/screenshots/phone.jpg)

## Three ways to start

- **Look around with sample data.** Install the dependencies below, then follow [the demo guide](docs/local-development.md#run-a-separate-demo-workspace). The demo has its own database, so it never touches your records.
- **Start with an empty account.** Follow the steps below and create a task. Refresh the page: it should still be on the dashboard.
- **Run the tests.** They need a disposable database. [Test setup](docs/local-development.md#run-checks-with-isolated-data)

## Windows setup

Install **Git**, **PHP CLI 8.2+** with PDO PostgreSQL and Argon2id, **Composer 2**, **Node.js LTS** matching the declared engine range, and **PostgreSQL 17 or newer**. Search uses a collation that older PostgreSQL versions do not have. Have PostgreSQL running on port `5432` and put `php`, `composer`, `npm.cmd`, and `psql` on your PATH. [Frontend engine range](frontend/package.json) · [XAMPP, PATH, and optional Docker setup](docs/local-development.md)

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

## macOS and Linux setup

The same tools are needed. With PostgreSQL running, create the role and the database from the SQL above, then:

```bash
git clone https://github.com/walidchy/lifeos.git && cd lifeos
cd backend
composer install
cp .env.example .env          # then fill in the DB_ values
php artisan key:generate
php artisan migrate
cd ../frontend && npm ci
```

Start three terminals:

```bash
cd backend && php artisan serve          # API on port 8000
cd backend && php artisan schedule:work  # reminders and recurring records
cd frontend && npm run dev               # app on http://127.0.0.1:5173
```

## How it fits together

| Part | Location |
| --- | --- |
| React 19, TypeScript, Vite, Tailwind, TanStack Query, and Recharts | [`frontend/`](frontend/) |
| Laravel 12 API, Sanctum sessions, validation, and scheduled work | [`backend/`](backend/) |
| PostgreSQL tables and schema migrations | [`backend/database/migrations/`](backend/database/migrations/) |
| PHPUnit, Vitest, and Chromium suites | [PHP tests](backend/tests/) · [Browser and API checks](frontend/e2e/) |
| Windows launcher and optional PostgreSQL container | [Launcher](Start-LifeOS.bat) · [Compose](compose.yaml) |

Vite proxies local API and Sanctum requests to Laravel at `127.0.0.1:8000`. Laravel handles authentication, record ownership, and scheduled work. PostgreSQL stores workspace data, sessions, and jobs. [Architecture and data model](docs/architecture.md) · [REST API reference](docs/api.md)

## Tests

`composer test` in `backend/` runs the API against a disposable PostgreSQL database. In `frontend/`, `npm test` covers components, `npm run e2e` walks through the app in desktop and phone Chromium, and `npm run test:api` calls every resource over HTTP. The same checks run on GitHub for each push. [How to run them](docs/local-development.md#run-checks-with-isolated-data) · [What they cover](docs/status.md)

See the [weekly calendar](https://walidchyboub.com/projects/lifeos/#screen/3) in the case study.

## Where it stands

LifeOS is ready for private use on your own computer. It has not been hosted publicly, and Firefox, Safari and physical phones have not been tested. The installed app shows an offline page without a connection; reading and saving records needs the server. [Tests and known limits](docs/status.md)

| I want to… | Where to look |
| --- | --- |
| Learn workflows and keyboard shortcuts | [User guide](docs/user-guide.md) |
| Run tests, start services manually, or seed a demo | [Local development](docs/local-development.md) |
| Upgrade or recover an existing workspace | [Upgrade guide](docs/local-development.md#upgrade-an-existing-workspace) · [Backup and recovery](docs/recovery.md) |
| Review privacy controls or report a vulnerability | [Security and privacy](#security-and-privacy) |
| Review hosting options | [Deployment notes](docs/deployment.md) |
| Review artwork and font credits | [Asset credits](docs/asset-credits.md) |

## Security and privacy

LifeOS uses PostgreSQL-backed Sanctum sessions, CSRF protection, Argon2id password hashing, and owner-scoped record access. The service worker caches public assets and the offline page. Store `backend/.env`, the application key, and database backups privately. [What is protected and what is open](docs/status.md#security) · [Backup and recovery](docs/recovery.md)

When private vulnerability reporting is available, send the maintainer the affected version, a brief description, and the impact. Keep credentials and personal records out of the report. [GitHub Security](https://github.com/walidchy/lifeos/security)

## License and credits

The backend package identifies its application license as proprietary. Bundled fonts and other credited assets have their own terms. [Package metadata](backend/composer.json) · [Asset credits](docs/asset-credits.md)
