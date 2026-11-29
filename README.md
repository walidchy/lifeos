# LifeOS

By Walid Chyboub.

LifeOS is a private personal workspace for tasks, schedules, money, habits, projects, studies, goals, and journaling. The dashboard reads your own PostgreSQL records.

The Focus timer retains its state between visits, supports configurable breaks, and can track study time with a linked course or task.
The daily planner combines your schedule with saved priorities and notes. The weekly review combines task, habit, study, spending, and goal records with a private reflection.
Knowledge notes support Markdown, categories, tags, and related courses, projects, and goals. Manage note categories in Settings and open a course's notes from Education.
Calendar can import supported `.ics` events and export the selected date range and filters. [Calendar import limits](docs/api.md#module-actions-and-exports)
Finance can report a past or current month, compare six months of activity by currency, flag budget thresholds, and download the selected month's ledger.
Education shows a semester-aware weekly timetable and can start a planned study session directly from an upcoming exam.
Choose English or French, an account time zone, a currency, and a grading scale in Settings. In Appearance, choose a theme and list density for the current browser. The workspace layout can mirror its navigation for RTL locales.

[Learn how to use each LifeOS module](docs/user-guide.md).

![LifeOS dashboard with today's priorities, tasks, focus time, and reminders](frontend/public/showcase/productivity-light.jpg)

[Browse the public, desktop, and mobile screenshots](docs/screenshots/index.md).

## Windows setup

Run these commands from PowerShell. The primary setup uses PHP CLI 8.2 or newer with PDO PostgreSQL and Argon2id, Composer 2, an LTS Node.js release accepted by `frontend/package.json`, and the native PostgreSQL service on `127.0.0.1:5432`. Node.js 26.13.1 LTS and PostgreSQL 18.3 were used for local verification. XAMPP provides PHP CLI. Start the API and frontend with the commands below.

Check `node --version` and `npm.cmd --version`. If PowerShell cannot find a standard Node.js installation, run `$env:Path = "$env:ProgramFiles\nodejs;$env:Path"` in the current window and check again. If Node.js is missing or older than required, run `winget install --id OpenJS.NodeJS.LTS --exact` and open a new PowerShell window. [Node.js downloads](https://nodejs.org/en/download/)

### 1. Prepare PostgreSQL and PHP

Use the existing PostgreSQL service on port 5432. Run each `CREATE` command only if its role or database is missing. Enter the PostgreSQL administrator password when prompted. For a newly created role, `\password` prompts separately for its local password. For an existing role, use its current credentials in `backend/.env`. Replace `18` in the binary path if you installed a different major version.

```powershell
Set-Location 'C:\Users\HP\Desktop\LifeOS'
$psql = 'C:\Program Files\PostgreSQL\18\bin\psql.exe'
& $psql -h 127.0.0.1 -p 5432 -U postgres -d postgres -W -v ON_ERROR_STOP=1 -c 'CREATE ROLE lifeos LOGIN;'
& $psql -h 127.0.0.1 -p 5432 -U postgres -d postgres -W -v ON_ERROR_STOP=1 -c '\password lifeos'
& $psql -h 127.0.0.1 -p 5432 -U postgres -d postgres -W -v ON_ERROR_STOP=1 -c "CREATE DATABASE lifeos OWNER lifeos TEMPLATE template0 ENCODING 'UTF8';"
```

Check the CLI PHP configuration with `php --ini`. On XAMPP, open the listed `php.ini` and enable `extension=pdo_pgsql` and `extension=zip` by removing the leading comment marker. PDO PostgreSQL connects to the database and ZIP lets Composer install release archives. Verify with `php --ri pdo_pgsql` and `php --ri zip`. [PHP extensions on Windows](https://www.php.net/manual/en/install.pecl.windows.php)

Verify Argon2id with `php -r "print_r(password_algos());"`. Its output should include `argon2id`. PHP 8.2.12 through XAMPP has it. Use a patched, supported runtime if you expose the application beyond your machine.

For Casablanca schedules, verify the CLI time zone data with `php -r "echo timezone_version_get(), PHP_EOL;"`. The tested XAMPP install reported `2023.3` and still used UTC+1 for late November 2026. PHP's time zone data should include the IANA 2026c rules for current Moroccan calendar times and reminders. [IANA tzdata 2026c announcement](https://lists.iana.org/hyperkitty/list/tz-announce%40iana.org/thread/NVHSX2PAQIT44U5FCCEVNJJYXQMMTJSA/)

If PHP prefixes CSV upload responses with a temporary-directory notice, set `upload_tmp_dir` in the same `php.ini` to a directory your Windows account can write to. Set `display_errors=Off` and `log_errors=On` so PHP startup notices go to the log. Restart the API after changing PHP settings.

### 2. Install and configure

Use this section for a first-time installation. For an existing database, use the upgrade steps below before applying migrations.

```powershell
Set-Location 'C:\Users\HP\Desktop\LifeOS'
Set-Location backend
if (!(Test-Path .env)) { Copy-Item .env.example .env }
notepad.exe .env
```

Set `DB_HOST=127.0.0.1` and `DB_PORT=5432`, including on an older installation that used `5433`. Confirm `DB_DATABASE`, `DB_USERNAME`, and `DB_PASSWORD` identify your intended local database. Then run the following from `backend`.

```powershell
composer install --no-interaction
if (!(Select-String -Path .env -Pattern '^APP_KEY=.+$' -Quiet)) { php artisan key:generate }
php artisan config:clear
php artisan migrate

Set-Location ..\frontend
$env:Path = "$env:ProgramFiles\nodejs;$env:Path"
npm.cmd ci
```

Keep `VITE_API_ORIGIN` empty in development so Vite proxies API and Sanctum requests to Laravel.

### Upgrade an existing workspace

Stop the API, Vite, scheduler, and any mail worker. Keep your `backend/.env` and existing `APP_KEY`. Back up the database using your configured database name and login, then review and apply pending migrations. Use `migrate` for the upgrade. Reserve resets and rollback tests for disposable databases. [PostgreSQL backup and recovery](docs/recovery.md)

```powershell
Set-Location 'C:\Users\HP\Desktop\LifeOS'
# Replace the database and role with the values from backend/.env if they differ.
php .\backend\scripts\database.php backup --database=lifeos --user=lifeos
Set-Location backend
php artisan migrate:status
php artisan migrate
php artisan migrate:status
```

The five migrations after `preserve_completion_history` add focus sessions, planner entries, knowledge notes, calendar import IDs, and subscription resume dates. Existing dated calendar events and subscription records keep their values and receive nullable metadata columns. Earlier releases that predate the reminder privacy migration remove obsolete queued reminder email payloads during upgrade. In-app reminder records remain available.

### 3. Run LifeOS

Use the optional launcher from the repository root.

```powershell
Set-Location 'C:\Users\HP\Desktop\LifeOS'
powershell.exe -NoProfile -ExecutionPolicy RemoteSigned -File .\Start-LifeOS.ps1
```

The launcher checks migration status before opening separate PowerShell windows for Laravel, Vite, and the scheduler. Use `-CheckOnly` after the script path to run the preflight by itself. If either web port is in use, stop the existing LifeOS instance or other listener before starting. Wait for Vite to show its local URL, then open [LifeOS](http://127.0.0.1:5173/).

#### Start the services manually

Open two PowerShell windows. If you configured the Casablanca timezone extension, set `PHP_INI_SCAN_DIR` as shown below in both PHP windows before running the commands.

```powershell
# API
Set-Location 'C:\Users\HP\Desktop\LifeOS\backend'
php artisan serve --no-reload --host=127.0.0.1 --port=8000
```

```powershell
# Frontend
Set-Location 'C:\Users\HP\Desktop\LifeOS\frontend'
$env:Path = "$env:ProgramFiles\nodejs;$env:Path"
npm.cmd run dev -- --port 5173 --strictPort
```

Open [LifeOS](http://127.0.0.1:5173/) and create your account. Keep using `127.0.0.1` for this session so the configured cookie and origin settings agree.

For recurring tasks, recurring expenses, in-app reminders, and weekly summaries, run the scheduler in a third window.

```powershell
Set-Location 'C:\Users\HP\Desktop\LifeOS\backend'
php artisan schedule:work
```

You can run one pass with `php artisan lifeos:scheduled-work`. Local finances, reminders, and the rest of the workspace work without a mail provider. To enable password reset emails and optional reminder emails, configure Laravel SMTP in `backend/.env`, set `LIFEOS_MAIL_ENABLED=true`, and run `php artisan queue:work database --tries=1` for reminder delivery.

#### Stop LifeOS

Press `Ctrl+C` in the scheduler window, then in the Vite and Laravel windows. Stop the optional mail worker the same way. Use `exit` to close the PowerShell windows after their commands stop. Leave the Windows PostgreSQL service running.

### Update Casablanca time zone data for a LifeOS session

On XAMPP PHP 8.2 Thread Safe x64, extract `php_timezonedb.dll` from the official PHP 8.2 TS x64 archive into `C:\Users\HP\Desktop\LifeOS\.cache\php-timezones`. Run the following in each PowerShell window that will start the API or scheduler. The PHP extension is loaded for that window and its child processes. [Official PHP timezonedb 2026.6 downloads](https://pecl.php.net/package/timezonedb/2026.6/windows)

```powershell
$zoneDir = 'C:\Users\HP\Desktop\LifeOS\.cache\php-timezones'
$dll = (Resolve-Path (Join-Path $zoneDir 'php_timezonedb.dll')).Path
('extension="' + $dll + '"') | Set-Content (Join-Path $zoneDir 'timezonedb.ini') -Encoding ascii
$env:PHP_INI_SCAN_DIR = $zoneDir
php -r "echo timezone_version_get(), PHP_EOL; echo (new DateTimeImmutable('2026-11-28T12:00:00', new DateTimeZone('Africa/Casablanca')))->format('P'), PHP_EOL;"
```

With the tested extension, the version is `2026.6` and the offset is `+00:00`. Start Laravel or the scheduler in the same window.

### Install LifeOS as an app

Keep the API running. Stop the frontend development server and start a production preview on the same local port.

```powershell
Set-Location 'C:\Users\HP\Desktop\LifeOS\frontend'
$env:Path = "$env:ProgramFiles\nodejs;$env:Path"
npm.cmd run build
npm.cmd run preview -- --port 5173 --strictPort
```

Open [LifeOS on the local preview](http://127.0.0.1:5173/) and choose **Install LifeOS** when offered, or use your browser's install menu. A mobile browser needs a secure HTTPS origin when accessing LifeOS from another device. The installed app uses static asset caching, a connection indicator, and an offline fallback. Loading or saving private records requires the connection to your LifeOS server. Reload when prompted to activate a build update. [Service worker behavior](https://developer.mozilla.org/en-US/docs/Web/API/Service_Worker_API/Using_Service_Workers)

### Run without editing XAMPP’s PHP configuration

If you want to enable the PHP extensions per command, use these equivalent commands. Adjust the Composer path if your installation is elsewhere.

```powershell
Set-Location 'C:\Users\HP\Desktop\LifeOS\backend'
php -d extension=zip 'C:\ProgramData\ComposerSetup\bin\composer.phar' install --no-interaction
if (!(Select-String -Path .env -Pattern '^APP_KEY=.+$' -Quiet)) { php -d extension=pdo_pgsql artisan key:generate }
php -d extension=pdo_pgsql artisan migrate
Set-Location public
php -d extension=pdo_pgsql -S 127.0.0.1:8000 ../vendor/laravel/framework/src/Illuminate/Foundation/resources/server.php
```

For scheduled work with extensions enabled per command, run `php -d extension=pdo_pgsql artisan lifeos:scheduled-work` from `backend`, or enable the extension in `php.ini` for the automatic scheduler and its child processes.

### Optional Docker database

From the project root, choose a local password and start the optional database. If you already initialized the container’s volume, enter its existing password.

```powershell
$env:LIFEOS_POSTGRES_PASSWORD = Read-Host 'Local Compose PostgreSQL password'
docker compose up -d postgres
```

Set `DB_PORT=5433` and `DB_PASSWORD` to that password in `backend/.env`. The container’s published port is loopback-only. PHP and Vite still run natively.

## Verification

Use a separate database named `lifeos_test` for PHPUnit. The test runner checks the resolved connection before applying test migrations. It expects the testing environment and a PostgreSQL database with `test` as a component of its name. The following example uses the existing Windows service.

```powershell
Set-Location 'C:\Users\HP\Desktop\LifeOS\backend'
& 'C:\Program Files\PostgreSQL\18\bin\psql.exe' -h 127.0.0.1 -p 5432 -U postgres -d postgres -W -c "CREATE DATABASE lifeos_test OWNER lifeos TEMPLATE template0 ENCODING 'UTF8';"
$env:APP_ENV = 'testing'
$env:DB_PORT = '5432'
$env:DB_DATABASE = 'lifeos_test'
$env:DB_URL = 'pgsql://lifeos@127.0.0.1:5432/lifeos_test'
composer lint
composer test
Remove-Item Env:APP_ENV, Env:DB_PORT, Env:DB_DATABASE, Env:DB_URL

Set-Location ..\frontend
npm.cmd run lint
npm.cmd run typecheck
npm.cmd test
npm.cmd run build
```

For browser tests, leave both development servers running and run these commands from `frontend`. Use a local test installation because the suite creates accounts and records. The suite checks core workflows on desktop and mobile Chromium and measures layouts at 320, 375, 390, 430, 768, 1024 and 1440 pixels.

```powershell
npx.cmd playwright install chromium
npm.cmd run e2e
npm.cmd run test:api
```

For the full production browser suite, serve the test frontend with `npm.cmd run preview -- --port 5173 --strictPort` after building and set `$env:LIFEOS_E2E_PWA = '1'` in the test window before running Playwright.

For rollback verification, create a second empty disposable database such as `lifeos_migration_test`. In a dedicated PowerShell window, set `DB_DATABASE` to that database, clear any `DB_URL` override, and set `DB_PORT=5432`. Run `php artisan migrate`, `php artisan migrate:rollback`, and `php artisan migrate` from `backend`. Close that test window before returning to the normal database.

To use an installed Chromium browser on Windows, set `$env:LIFEOS_BROWSER_PATH = 'C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe'` and run `npm.cmd run e2e`.

## Architecture and scope

- [Data model and architecture](docs/architecture.md)
- [User guide](docs/user-guide.md)
- [REST API reference](docs/api.md)
- [Security and privacy](SECURITY.md)
- [Vercel, Laravel hosting, and managed PostgreSQL](docs/deployment.md)
- [Final verification, requirement coverage, and limitations](docs/FINAL_REPORT.md)
- [Windows PostgreSQL backup and recovery](docs/recovery.md)
