# Runs the backend (FastAPI on 127.0.0.1) and starts it again whenever it stops.
# Started hidden by the Task Scheduler task from install-backend-autostart.ps1;
# can also be run by hand. Output goes to %LOCALAPPDATA%\chess-coach\backend.log.
param(
    [string]$BackendDir = (Join-Path $PSScriptRoot '..\backend'),
    [int]$Port = 8000
)

$logDir = Join-Path $env:LOCALAPPDATA 'chess-coach'
New-Item -ItemType Directory -Force $logDir | Out-Null
$log = Join-Path $logDir 'backend.log'

function Write-Log([string]$line) {
    $line | Out-File $log -Append -Encoding utf8
}

# The task runs without the user's shell profile, so uv may not be on PATH.
$uv = (Get-Command uv -ErrorAction SilentlyContinue).Source
if (-not $uv) {
    $uv = Get-ChildItem "$env:LOCALAPPDATA\Microsoft\WinGet\Packages\astral-sh.uv*\uv.exe", "$env:USERPROFILE\.local\bin\uv.exe" -ErrorAction SilentlyContinue |
        Select-Object -First 1 -ExpandProperty FullName
}
if (-not $uv) {
    Write-Log "=== $(Get-Date -Format s) uv not found, backend not started"
    exit 1
}

Set-Location (Resolve-Path $BackendDir)
while ($true) {
    # Keep the log small: start fresh once it grows past 5 MB.
    if ((Test-Path $log) -and (Get-Item $log).Length -gt 5MB) { Remove-Item $log }
    Write-Log "=== $(Get-Date -Format s) starting backend on port $Port"
    # New migrations after a git pull are applied before each start.
    & $uv run alembic upgrade head 2>&1 | ForEach-Object { "$_" } | Out-File $log -Append -Encoding utf8
    & $uv run uvicorn api.main:app --host 127.0.0.1 --port $Port 2>&1 |
        ForEach-Object { "$_" } | Out-File $log -Append -Encoding utf8
    Write-Log "=== $(Get-Date -Format s) backend exited with code $LASTEXITCODE, restarting in 10 s"
    Start-Sleep -Seconds 10
}
