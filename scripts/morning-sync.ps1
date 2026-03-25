# ─────────────────────────────────────────────────────────────────────
# RI Sales Pulse — Morning Sync (Windows Task Scheduler)
#
# Starts the Electron app if not running, triggers a full sync
# (including Pulse pipeline), and logs the result.
#
# Schedule: Daily at 6:00 AM Central via Task Scheduler
# ─────────────────────────────────────────────────────────────────────

$ErrorActionPreference = "Continue"

# ── Config ──────────────────────────────────────────────────────────
$AppDir     = Split-Path -Parent (Split-Path -Parent $PSScriptRoot)  # ri_sales_pulse root
$AppPort    = 3001
$BaseUrl    = "http://localhost:$AppPort"
$LogDir     = Join-Path $AppDir "logs"
$LogFile    = Join-Path $LogDir ("pulse-sync-{0}.log" -f (Get-Date -Format "yyyy-MM-dd"))
$MaxRetries = 30   # 30 x 2s = 60s max wait for app boot
$RetryDelay = 2    # seconds between health checks

# Ensure log directory exists
if (-not (Test-Path $LogDir)) { New-Item -ItemType Directory -Path $LogDir -Force | Out-Null }

function Write-Log {
    param([string]$Message)
    $ts = Get-Date -Format "yyyy-MM-dd HH:mm:ss"
    $line = "[$ts] $Message"
    Add-Content -Path $LogFile -Value $line
    Write-Host $line
}

function Test-AppRunning {
    try {
        $response = Invoke-WebRequest -Uri "$BaseUrl/api/sync/status" -UseBasicParsing -TimeoutSec 5
        return $response.StatusCode -eq 200
    } catch {
        return $false
    }
}

# ── Main ────────────────────────────────────────────────────────────

Write-Log "=== Morning Pulse Sync Starting ==="
Write-Log "App directory: $AppDir"

# Check if app is already running
$appRunning = Test-AppRunning

if (-not $appRunning) {
    Write-Log "App not running. Starting Electron app..."

    # Start the app in the background
    $startInfo = New-Object System.Diagnostics.ProcessStartInfo
    $startInfo.FileName = "cmd.exe"
    $startInfo.Arguments = "/c cd /d `"$AppDir`" && npm run dev"
    $startInfo.WorkingDirectory = $AppDir
    $startInfo.WindowStyle = [System.Diagnostics.ProcessWindowStyle]::Minimized
    $startInfo.UseShellExecute = $true

    $process = [System.Diagnostics.Process]::Start($startInfo)
    Write-Log "Started app process (PID: $($process.Id))"

    # Wait for the server to become responsive
    $attempt = 0
    while ($attempt -lt $MaxRetries) {
        Start-Sleep -Seconds $RetryDelay
        $attempt++

        if (Test-AppRunning) {
            Write-Log "App is responsive after $($attempt * $RetryDelay)s"
            $appRunning = $true
            break
        }

        Write-Log "Waiting for app to start... (attempt $attempt/$MaxRetries)"
    }

    if (-not $appRunning) {
        Write-Log "ERROR: App failed to start after $($MaxRetries * $RetryDelay)s. Aborting."
        exit 1
    }
} else {
    Write-Log "App already running."
}

# Trigger the full sync
Write-Log "Triggering full sync (target=all)..."

try {
    $response = Invoke-WebRequest `
        -Uri "$BaseUrl/api/sync/trigger?target=all" `
        -Method POST `
        -ContentType "application/json" `
        -UseBasicParsing `
        -TimeoutSec 600  # 10 min timeout for large syncs

    $result = $response.Content | ConvertFrom-Json

    if ($result.success) {
        Write-Log "Sync completed successfully in $($result.durationMs)ms"

        if ($result.pipelines) {
            Write-Log "  Pipelines: $($result.pipelines.pipelineName) ($($result.pipelines.stageCount) stages)"
        }
        if ($result.opportunities) {
            Write-Log "  Opportunities synced: $($result.opportunities.synced)"
        }
        if ($result.contacts) {
            Write-Log "  Contacts synced: $($result.contacts.synced)"
        }
        if ($result.conversations) {
            Write-Log "  Conversations: $($result.conversations.conversationsProcessed) processed, $($result.conversations.messagesStored) messages"
        }
        if ($result.pulse) {
            Write-Log "  Pulse pipeline: created=$($result.pulse.created) updated=$($result.pulse.updated) skipped=$($result.pulse.skipped) errors=$($result.pulse.errors) dry_run=$($result.pulse.dryRun)"
        }
    } else {
        Write-Log "ERROR: Sync failed — $($result.error)"
        exit 1
    }
} catch {
    Write-Log "ERROR: Failed to trigger sync — $($_.Exception.Message)"
    exit 1
}

Write-Log "=== Morning Pulse Sync Complete ==="

# Clean up old logs (keep last 30 days)
Get-ChildItem -Path $LogDir -Filter "pulse-sync-*.log" |
    Where-Object { $_.LastWriteTime -lt (Get-Date).AddDays(-30) } |
    Remove-Item -Force

exit 0
