# Local development

These blocks are written for Windows PowerShell. On macOS or Linux the commands are the same without the `.cmd` suffix; set process-only variables with `export NAME=value`. LifeOS needs PostgreSQL 17 or newer.

The [README](../README.md#windows-setup) walks through a first installation. Unless stated otherwise, run each block from the root of your LifeOS clone in PowerShell. LifeOS uses PostgreSQL on `127.0.0.1:5432`, Laravel on `127.0.0.1:8000`, and Vite on `127.0.0.1:5173`.

## Check your tools

```powershell
git --version
php --version
php --ini
php --ri pdo_pgsql
php --ri mbstring
php --ri zip
php -r "print_r(password_algos());"
composer --version
node --version
npm.cmd --version
psql --version
Get-Service -Name 'postgresql*'
```

Use PHP CLI 8.2 or later with PDO PostgreSQL and Argon2id. If you use XAMPP, open the CLI configuration file reported by `php --ini` and enable `extension=pdo_pgsql`, `extension=mbstring`, and `extension=zip` if needed. The password algorithms output should include `argon2id`. Use a Node.js LTS release accepted by the frontend's declared engines. [Frontend package metadata](../frontend/package.json)

If PowerShell cannot find one of your installed tools, add its directory to PATH. These are example locations for a standard Windows installation. Adjust them to match your installation.

```powershell
$env:Path = "C:\xampp\php;$env:ProgramFiles\nodejs;$env:ProgramFiles\PostgreSQL\18\bin;$env:Path"
```

Start the PostgreSQL service if it is stopped. The following command uses the PostgreSQL 18 service name from the verified Windows setup. Use the name returned by `Get-Service` if it differs. Starting a Windows service may require an elevated PowerShell window.

```powershell
Start-Service -Name 'postgresql-x64-18'
```

The normal local frontend uses the Vite proxy for `/api` and `/sanctum`. Keep `VITE_API_ORIGIN` empty in development and use `127.0.0.1` consistently in the browser so the configured cookie and origin settings agree. [Backend example](../backend/.env.example) · [Frontend example](../frontend/.env.example)

## Start and stop the services manually

The [batch launcher](../Start-LifeOS.bat) starts the three services below. To start them yourself, open one PowerShell window per block and navigate to the root of the clone in each window.

```powershell
Set-Location backend
php artisan serve --no-reload --host=127.0.0.1 --port=8000
```

```powershell
Set-Location frontend
npm.cmd run dev -- --port 5173 --strictPort
```

```powershell
Set-Location backend
php artisan schedule:work
```

Open [LifeOS](http://127.0.0.1:5173/) when Vite is ready. The scheduler handles recurring tasks and expenses, in-app reminders, and weekly summaries. To run a single pass, use `php artisan lifeos:scheduled-work` from `backend`. Press `Ctrl+C` in the scheduler, Vite, and Laravel windows to stop LifeOS. Leave the PostgreSQL service running.

For a second local instance, configure a separate database and cookie in that PowerShell session first. Set `$env:LIFEOS_API_PORT = '8040'` and `$env:LIFEOS_WEB_PORT = '5240'` before starting the batch file, then browse to `http://127.0.0.1:5240/`. The launcher configures the Vite proxy and Sanctum origin for those ports. The database connection still comes from the Laravel configuration and any process-only overrides. [Separate demo setup](#run-a-separate-demo-workspace)

For optional email, configure the mail transport in `backend/.env`. Password resets use that transport, and optional reminder email also needs `LIFEOS_MAIL_ENABLED=true` and a database queue worker. Start the worker from `backend` with `php artisan queue:work database --tries=1`.

## Upgrade an existing workspace

Stop Laravel, Vite, the scheduler, and any mail worker. Preserve `backend/.env` and its `APP_KEY`. Back up your configured database before applying pending migrations. Use the port, database and role from your own configuration. [Backup and recovery](recovery.md)

```powershell
# From the repository root. Adjust the database and role if they differ.
php .\backend\scripts\database.php backup --database=lifeos --user=lifeos
Set-Location backend
composer install --no-interaction
php artisan config:clear
php artisan migrate:status
php artisan migrate
php artisan migrate:status
Set-Location ..\frontend
npm.cmd ci
Set-Location ..
.\Start-LifeOS.bat -CheckOnly
```

Earlier releases that predate the reminder privacy migration remove obsolete queued reminder email payloads during upgrade. In-app reminder records remain available. An upgrade from the earlier schema was tested against restored synthetic data. [What was tested](status.md)

The workspace migrations add layout, focus targets, reviews, note pins, notification snoozes, and study objectives. Forward migration preserves existing rows. Rollback of extended review periods and study objectives stops when records depend on those changes. Keep a PostgreSQL backup before downgrading.

## Troubleshoot local startup

- If the batch launcher reports an occupied port, stop the corresponding LifeOS instance or listener and rerun the launcher. Use `.\Start-LifeOS.bat -CheckOnly` to check dependencies and migration status.
- If PHP prints temporary upload-directory notices during CSV or ICS imports, set `upload_tmp_dir` to a writable directory in the active CLI `php.ini`. Use `display_errors=Off` and `log_errors=On` so errors reach the log. Restart Laravel after changing the configuration.
- For schedules in Africa/Casablanca, check the PHP CLI's time zone data with `php -r "echo timezone_version_get(), PHP_EOL;"`. Verify it against the rules for the dates you use. When updating the extension, match its PHP version, architecture and thread-safety build. [PHP timezonedb downloads](https://pecl.php.net/package/timezonedb)

If you install a matching `php_timezonedb.dll` in `.cache/php-timezones`, initialize it from the repository root. The batch launcher picks up the configuration automatically. Set the scan directory in each manual PHP window that needs the override.

```powershell
$zoneDir = (Resolve-Path '.cache/php-timezones').Path
$dll = (Resolve-Path (Join-Path $zoneDir 'php_timezonedb.dll')).Path
('extension="' + $dll + '"') | Set-Content (Join-Path $zoneDir 'timezonedb.ini') -Encoding ascii
$env:PHP_INI_SCAN_DIR = $zoneDir
php -r "echo timezone_version_get(), PHP_EOL;"
```

If you enable extensions per command, use `php -d extension=pdo_pgsql artisan migrate` and `php -d extension=pdo_pgsql artisan lifeos:scheduled-work` from `backend`. Composer can use `php -d extension=zip <path-to-composer.phar> install --no-interaction`. Enable PDO PostgreSQL in the CLI configuration when using the batch launcher.

## Use the optional PostgreSQL container

From the project root, choose a local password and start the Compose service. For an existing volume, enter its current password.

```powershell
$env:LIFEOS_POSTGRES_PASSWORD = Read-Host 'Local Compose PostgreSQL password'
docker compose up -d postgres
Remove-Item Env:LIFEOS_POSTGRES_PASSWORD
```

Save `DB_PORT=5433` and the chosen `DB_PASSWORD` in `backend/.env`. Continue from the [install step](../README.md#2-install-dependencies-and-configure-laravel). PHP and Vite run on Windows. [Compose configuration](../compose.yaml)

## Install the local app in a browser

Keep Laravel running and stop Vite's development server. From the project root, start a production preview.

```powershell
Set-Location frontend
npm.cmd run build
npm.cmd run preview -- --port 5173 --strictPort
```

Open [LifeOS](http://127.0.0.1:5173/) and choose **Install LifeOS** in a browser that offers it. The service worker caches public assets and supplies an offline fallback. Private record operations require the server. Reload when prompted to activate a build update.

## Run checks with isolated data

The backend test runner requires PostgreSQL, `APP_ENV=testing`, and a disposable database with `test` as a component of its name. Browser and HTTP tests create accounts and records. Use the disposable setup below for those suites as well.

Create the test database once. This example uses the local `lifeos` database role created during setup.

```powershell
psql -h 127.0.0.1 -p 5432 -U postgres -d postgres -W -v ON_ERROR_STOP=1 -c "CREATE DATABASE lifeos_test OWNER lifeos TEMPLATE template0 ENCODING 'UTF8';"
```

In a dedicated PowerShell window at the repository root, set a process-only connection to that database and run the backend checks.

```powershell
$testLogin = [pscredential]::new('lifeos', (Read-Host 'Test database role password' -AsSecureString))
$testPassword = [Uri]::EscapeDataString($testLogin.GetNetworkCredential().Password)
$env:DB_URL = 'pgsql://lifeos:' + $testPassword + '@127.0.0.1:5432/lifeos_test'
Remove-Variable testLogin, testPassword
$env:APP_ENV = 'testing'
$env:APP_CONFIG_CACHE = Join-Path $env:TEMP ('lifeos-test-' + [guid]::NewGuid() + '.php')
$env:APP_KEY = 'base64:' + (php -r 'echo base64_encode(random_bytes(32));')
Set-Location backend
composer lint
composer test
```

The frontend checks run independently. In another PowerShell window at the repository root:

```powershell
Set-Location frontend
npm.cmd run lint
npm.cmd run typecheck
npm.cmd test
npm.cmd run build
```

For browser and HTTP checks, stop the normal Laravel and Vite instances so the test servers can use ports 8000 and 5173. In the dedicated backend test window above, run `php artisan migrate` and `php artisan serve --no-reload --host=127.0.0.1 --port=8000` with the test connection still set. Start Vite manually as described above. Then run the suites from `frontend` in a third window.

```powershell
npx.cmd playwright install chromium
npm.cmd run e2e
npm.cmd run test:api
```

To exercise the installable app in Playwright, use the production preview instead of the Vite development server. Set `$env:LIFEOS_E2E_PWA = '1'` in the test window before running the browser suite. If you use an installed Chromium browser, point `LIFEOS_BROWSER_PATH` to its executable. To verify migration rollback, use a separate empty database such as `lifeos_migration_test` and run `php artisan migrate`, `php artisan migrate:rollback`, and `php artisan migrate` in a dedicated backend window configured for that database. Close test windows to clear their connection and key overrides.

## Run a separate demo workspace

The demo seeder requires a PostgreSQL database named `lifeos_demo`. Use separate ports and a separate browser profile to keep cookies apart from your personal workspace. Create the database once.

```powershell
psql -h 127.0.0.1 -p 5432 -U postgres -d postgres -W -v ON_ERROR_STOP=1 -c "CREATE DATABASE lifeos_demo OWNER lifeos TEMPLATE template0 ENCODING 'UTF8';"
```

In a new PowerShell window at the repository root, start the demo API with process-only configuration.

```powershell
$demoLogin = [pscredential]::new('lifeos', (Read-Host 'Demo database role password' -AsSecureString))
$demoDbPassword = [Uri]::EscapeDataString($demoLogin.GetNetworkCredential().Password)
$env:DB_URL = 'pgsql://lifeos:' + $demoDbPassword + '@127.0.0.1:5432/lifeos_demo'
Remove-Variable demoLogin, demoDbPassword
$env:APP_CONFIG_CACHE = Join-Path $env:TEMP ('lifeos-demo-' + [guid]::NewGuid() + '.php')
$env:APP_ENV = 'local'
$env:APP_DEBUG = 'false'
$env:APP_KEY = 'base64:' + (php -r 'echo base64_encode(random_bytes(32));')
$env:APP_URL = 'http://127.0.0.1:8021'
$env:FRONTEND_URL = 'http://127.0.0.1:5181'
$env:SANCTUM_STATEFUL_DOMAINS = '127.0.0.1:5181'
$env:SESSION_COOKIE = 'lifeos_demo_session'
$env:SESSION_SECURE_COOKIE = 'false'
$env:LIFEOS_MAIL_ENABLED = 'false'
Set-Location backend
php artisan migrate

# Seed once, using a temporary password of at least 12 characters.
# The records are laid out around today in Africa/Casablanca. Set LIFEOS_DEMO_TIMEZONE for another zone.
$demoUser = [pscredential]::new('demo@lifeos.example', (Read-Host 'Temporary demo password' -AsSecureString))
$env:LIFEOS_DEMO_PASSWORD = $demoUser.GetNetworkCredential().Password
php scripts/seed-demo.php
Remove-Variable demoUser
Remove-Item Env:LIFEOS_DEMO_PASSWORD
php artisan serve --no-reload --host=127.0.0.1 --port=8021
```

Start Vite in a second PowerShell window at the repository root.

```powershell
Set-Location frontend
$env:VITE_API_ORIGIN = 'http://127.0.0.1:8021'
npm.cmd run dev -- --port 5181 --strictPort
```

Open [the demo](http://127.0.0.1:5181/) in the separate browser profile and sign in as `demo@lifeos.example` with the password set during seeding. Close both PowerShell windows when you finish. [Demo seeder](../backend/scripts/seed-demo.php) · [Screenshot gallery](screenshots/index.md)
