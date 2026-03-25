@echo off
REM ─────────────────────────────────────────────────────────────────
REM  Install RI Sales Pulse Morning Sync as a Windows Scheduled Task
REM
REM  Run this script AS ADMINISTRATOR (right-click → Run as admin)
REM ─────────────────────────────────────────────────────────────────

echo.
echo === RI Sales Pulse — Install Scheduled Task ===
echo.

REM Get the directory this script lives in
set "SCRIPT_DIR=%~dp0"
set "PS_SCRIPT=%SCRIPT_DIR%morning-sync.ps1"

REM Verify the PowerShell script exists
if not exist "%PS_SCRIPT%" (
    echo ERROR: morning-sync.ps1 not found at %PS_SCRIPT%
    echo Make sure this script is in the ri_sales_pulse\scripts\ folder.
    pause
    exit /b 1
)

echo Script path: %PS_SCRIPT%
echo Schedule:    Daily at 6:00 AM
echo.

REM Delete existing task if it exists (ignore errors if it doesn't)
schtasks /delete /tn "RI Sales Pulse - Morning Sync" /f >nul 2>&1

REM Create the scheduled task
schtasks /create ^
    /tn "RI Sales Pulse - Morning Sync" ^
    /tr "powershell.exe -NoProfile -ExecutionPolicy Bypass -File \"%PS_SCRIPT%\"" ^
    /sc daily ^
    /st 06:00 ^
    /rl HIGHEST ^
    /f

if %ERRORLEVEL% EQU 0 (
    echo.
    echo SUCCESS: Scheduled task created.
    echo.
    echo Task name:  RI Sales Pulse - Morning Sync
    echo Runs at:    6:00 AM daily
    echo.
    echo To verify:  Open Task Scheduler and look for "RI Sales Pulse - Morning Sync"
    echo To test:    schtasks /run /tn "RI Sales Pulse - Morning Sync"
    echo To remove:  schtasks /delete /tn "RI Sales Pulse - Morning Sync" /f
    echo.
) else (
    echo.
    echo ERROR: Failed to create scheduled task.
    echo Make sure you're running this as Administrator.
    echo.
)

pause
