@echo off
setlocal
"%SystemRoot%\System32\WindowsPowerShell\v1.0\powershell.exe" -NoProfile -ExecutionPolicy RemoteSigned -File "%~dp0Start-LifeOS.ps1" %*
set "launcherStatus=%errorlevel%"
if not "%launcherStatus%"=="0" pause
exit /b %launcherStatus%
