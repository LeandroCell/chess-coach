# Windows: starts the backend automatically at logon and keeps it running.
# Registers a Task Scheduler task for the current user (no admin rights needed).
# Run again after moving the repository; remove with uninstall-backend-autostart.ps1.
#
#   powershell -ExecutionPolicy Bypass -File scripts\install-backend-autostart.ps1
param(
    [string]$TaskName = 'ChessCoachBackend',
    [string]$BackendDir = (Join-Path $PSScriptRoot '..\backend'),
    [int]$Port = 8000
)

$runner = Join-Path $PSScriptRoot 'backend-autostart.ps1'
$backend = (Resolve-Path $BackendDir).Path

# conhost --headless runs PowerShell without any window. With -WindowStyle Hidden,
# Windows 11 still opens a terminal, and closing it stops the backend.
$action = New-ScheduledTaskAction -Execute 'conhost.exe' -Argument (
    "--headless powershell.exe -NoProfile -ExecutionPolicy Bypass -File `"$runner`" " +
    "-BackendDir `"$backend`" -Port $Port")

# At logon, and every 5 minutes as a watchdog: if the runner itself was stopped,
# the task starts it again; if it is still running, nothing happens (IgnoreNew).
$atLogon = New-ScheduledTaskTrigger -AtLogOn -User $env:USERNAME
$watchdog = New-ScheduledTaskTrigger -Once -At (Get-Date) -RepetitionInterval (New-TimeSpan -Minutes 5)

$settings = New-ScheduledTaskSettingsSet -MultipleInstances IgnoreNew -ExecutionTimeLimit 0 `
    -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -RestartCount 999 `
    -RestartInterval (New-TimeSpan -Minutes 1)

Register-ScheduledTask -TaskName $TaskName -Action $action -Trigger $atLogon, $watchdog `
    -Settings $settings -Description "chess-coach backend on 127.0.0.1:$Port ($backend)" -Force | Out-Null
Start-ScheduledTask -TaskName $TaskName

Write-Host "Task '$TaskName' registered and started."
Write-Host "Backend: http://127.0.0.1:$Port/api/health (first start can take a few seconds)"
Write-Host "Log:     $env:LOCALAPPDATA\chess-coach\backend.log"
