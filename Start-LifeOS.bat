@echo off
setlocal EnableExtensions DisableDelayedExpansion
set "LIFEOS_CHECK_ONLY="
if /i "%~1"=="-CheckOnly" set "LIFEOS_CHECK_ONLY=1"
if not "%~1"=="" if not defined LIFEOS_CHECK_ONLY goto usage
if not "%~2"=="" goto usage

pushd "%~dp0" || goto usage
where php.exe >nul 2>&1
if errorlevel 1 set "PATH=C:\xampp\php;%PATH%"
where npm.cmd >nul 2>&1
if errorlevel 1 set "PATH=%ProgramFiles%\nodejs;%PATH%"
if not defined PHP_INI_SCAN_DIR if exist ".cache\php-timezones\timezonedb.ini" set "PHP_INI_SCAN_DIR=%CD%\.cache\php-timezones"
set "LIFEOS_CUSTOM_PORTS="
if defined LIFEOS_API_PORT set "LIFEOS_CUSTOM_PORTS=1"
if defined LIFEOS_WEB_PORT set "LIFEOS_CUSTOM_PORTS=1"
if not defined LIFEOS_API_PORT set "LIFEOS_API_PORT=8000"
if not defined LIFEOS_WEB_PORT set "LIFEOS_WEB_PORT=5173"

"%SystemRoot%\System32\WindowsPowerShell\v1.0\powershell.exe" -NoProfile -Command ^
  "$ErrorActionPreference = 'Stop';" ^
  "if (!(Test-Path -LiteralPath 'backend/.env' -PathType Leaf)) { throw 'Set up backend/.env. See README.md.' };" ^
  "if (!(Select-String -LiteralPath 'backend/.env' -Pattern '^\s*APP_KEY\s*=\s*[^\s#]+' -Quiet)) { throw 'Set an application key using README.md.' };" ^
  "if (!(Test-Path -LiteralPath 'backend/vendor/autoload.php' -PathType Leaf) -or !(Test-Path -LiteralPath 'frontend/node_modules/.bin/vite.cmd' -PathType Leaf)) { throw 'Install Composer and npm dependencies using README.md.' };" ^
  "if (!(Get-Command php.exe -CommandType Application -ErrorAction SilentlyContinue)) { throw 'Add PHP to PATH or install XAMPP PHP.' };" ^
  "if (!(Get-Command npm.cmd -CommandType Application -ErrorAction SilentlyContinue)) { throw 'Install Node.js LTS and make npm.cmd available on PATH.' };" ^
  "Set-Location -LiteralPath 'backend'; $status = & php.exe artisan migrate:status --no-interaction --no-ansi 2>$null;" ^
  "if ($LASTEXITCODE -ne 0) { throw 'Could not check migration status. Check PostgreSQL and backend/.env.' };" ^
  "if ($status -match '\bPending\s*$') { throw 'Back up your database and run php artisan migrate from backend before starting LifeOS.' };" ^
  "$requested = @($env:LIFEOS_API_PORT, $env:LIFEOS_WEB_PORT);" ^
  "if (($requested | Where-Object { $_ -notmatch '^[1-9][0-9]{0,4}$' -or [int]$_ -gt 65535 }) -or $requested[0] -eq $requested[1]) { throw 'Set two different valid LifeOS ports.' };" ^
  "if (!$env:LIFEOS_CHECK_ONLY) { $ports = [Net.NetworkInformation.IPGlobalProperties]::GetIPGlobalProperties().GetActiveTcpListeners().Port; foreach ($port in $requested) { if ($ports -contains [int]$port) { throw ('Port ' + $port + ' is already in use. Stop the existing server before starting LifeOS.') } } };" ^
  "Write-Host 'Preflight passed. PHP, npm, and the configured database are ready.'"
if errorlevel 1 goto failed
if defined LIFEOS_CHECK_ONLY goto done

if defined LIFEOS_CUSTOM_PORTS (
  set "APP_URL=http://127.0.0.1:%LIFEOS_API_PORT%"
  set "FRONTEND_URL=http://127.0.0.1:%LIFEOS_WEB_PORT%"
  set "SANCTUM_STATEFUL_DOMAINS=127.0.0.1:%LIFEOS_WEB_PORT%"
)
start "LifeOS - Laravel" /D "%CD%\backend" "%ComSpec%" /d /k php.exe artisan serve --no-reload --host=127.0.0.1 --port=%LIFEOS_API_PORT%
if errorlevel 1 goto failed
start "LifeOS - Vite" /D "%CD%\frontend" "%ComSpec%" /d /k npm.cmd run dev -- --port %LIFEOS_WEB_PORT% --strictPort
if errorlevel 1 goto failed
start "LifeOS - Scheduler" /D "%CD%\backend" "%ComSpec%" /d /k php.exe artisan schedule:work
if errorlevel 1 goto failed
echo Open http://127.0.0.1:%LIFEOS_WEB_PORT%/ when Vite is ready.

:done
popd
exit /b 0

:failed
popd
pause
exit /b 1

:usage
echo Usage: Start-LifeOS.bat [-CheckOnly]
pause
exit /b 1
