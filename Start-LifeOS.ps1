[CmdletBinding()]
param([switch]$CheckOnly)

$ErrorActionPreference = 'Stop'
$backend = Join-Path $PSScriptRoot 'backend'
$frontend = Join-Path $PSScriptRoot 'frontend'
$powerShell = Join-Path $PSHOME 'powershell.exe'
if (!(Test-Path -LiteralPath $powerShell -PathType Leaf)) {
    $powerShell = (Get-Command powershell.exe -CommandType Application).Source
}

$dotenv = Join-Path $backend '.env'
if (!(Test-Path -LiteralPath $dotenv -PathType Leaf)) {
    throw 'Set up backend/.env first. Follow Windows setup in README.md.'
}
if (!(Select-String -LiteralPath $dotenv -Pattern '^\s*APP_KEY\s*=\s*[^\s#]+' -Quiet)) {
    throw 'Set an application key using the first-time setup instructions in README.md.'
}
if (!(Test-Path -LiteralPath (Join-Path $backend 'vendor/autoload.php') -PathType Leaf) -or
    !(Test-Path -LiteralPath (Join-Path $frontend 'node_modules/.bin/vite.cmd') -PathType Leaf)) {
    throw 'Install Composer and npm dependencies using the commands in README.md.'
}

$php = (Get-Command php.exe -CommandType Application -ErrorAction SilentlyContinue | Select-Object -First 1).Source
if (!$php) { $php = 'C:\xampp\php\php.exe' }
if (!(Test-Path -LiteralPath $php -PathType Leaf)) { throw 'Add PHP to PATH or install XAMPP PHP.' }

if (!(Get-Command npm.cmd -CommandType Application -ErrorAction SilentlyContinue)) {
    $nodeDirectory = Join-Path $env:ProgramFiles 'nodejs'
    $env:Path = "$nodeDirectory;$env:Path"
}
$npm = (Get-Command npm.cmd -CommandType Application -ErrorAction SilentlyContinue | Select-Object -First 1).Source
if (!$npm) { throw 'Install Node.js LTS and make npm.cmd available on PATH.' }

$timezones = Join-Path $PSScriptRoot '.cache/php-timezones'
if (!$env:PHP_INI_SCAN_DIR -and (Test-Path -LiteralPath (Join-Path $timezones 'timezonedb.ini') -PathType Leaf)) {
    $env:PHP_INI_SCAN_DIR = $timezones
}

Push-Location -LiteralPath $backend
try {
    $status = & $php artisan migrate:status --no-interaction --no-ansi 2>$null
    if ($LASTEXITCODE -ne 0) {
        throw 'Laravel could not check migration status. Check that PostgreSQL is running and review backend/.env. See README.md for first-time setup.'
    }
    if ($status -match '\bPending\s*$') {
        throw 'Back up your database and run php artisan migrate from backend before starting LifeOS. See README.md.'
    }
} finally { Pop-Location }

if ($CheckOnly) {
    Write-Host 'Preflight passed. PHP, npm, and the configured database are ready.'
    return
}

$listeners = [Net.NetworkInformation.IPGlobalProperties]::GetIPGlobalProperties().GetActiveTcpListeners()
foreach ($port in 8000, 5173) {
    if ($listeners.Port -contains $port) {
        throw "Port $port is already in use. Stop the existing server before starting LifeOS."
    }
}

function Start-LifeOSWindow($name, $directory, $executable, $arguments) {
    $escapedExecutable = $executable.Replace("'", "''")
    $command = "`$Host.UI.RawUI.WindowTitle = 'LifeOS - $name'; & '$escapedExecutable' $arguments"
    $encoded = [Convert]::ToBase64String([Text.Encoding]::Unicode.GetBytes($command))
    $process = Start-Process -FilePath $powerShell -WorkingDirectory $directory -WindowStyle Normal -PassThru -ArgumentList @('-NoProfile', '-NoExit', '-EncodedCommand', $encoded)
    Write-Host "$name window started (PID $($process.Id))."
}

Start-LifeOSWindow 'Laravel' $backend $php 'artisan serve --no-reload --host=127.0.0.1 --port=8000'
Start-LifeOSWindow 'Vite' $frontend $npm 'run dev -- --port 5173 --strictPort'
Start-LifeOSWindow 'Scheduler' $backend $php 'artisan schedule:work'
Write-Host 'Open http://127.0.0.1:5173/ when Vite is ready. Press Ctrl+C in each LifeOS window to stop it.'
