# Removes the task from install-backend-autostart.ps1 and stops the running backend.
#
#   powershell -ExecutionPolicy Bypass -File scripts\uninstall-backend-autostart.ps1
param(
    [string]$TaskName = 'ChessCoachBackend',
    [int]$Port = 8000
)

if (Get-ScheduledTask -TaskName $TaskName -ErrorAction SilentlyContinue) {
    Stop-ScheduledTask -TaskName $TaskName
    Unregister-ScheduledTask -TaskName $TaskName -Confirm:$false
    Write-Host "Task '$TaskName' removed."
} else {
    Write-Host "No task '$TaskName' found."
}

# The runner loop keeps running after the task stops: end it with its whole
# process tree (uv, uvicorn, python). The pattern needs the path separator,
# so it does not match this script (uninstall-backend-autostart.ps1).
Get-CimInstance Win32_Process -Filter "Name = 'powershell.exe'" |
    Where-Object { $_.ProcessId -ne $PID -and $_.CommandLine -match '[\\/]backend-autostart\.ps1' } |
    ForEach-Object { taskkill.exe /PID $_.ProcessId /T /F | Out-Null }
# Only the Python process listening on the port, nothing else that may use it.
Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction SilentlyContinue |
    ForEach-Object { Get-Process -Id $_.OwningProcess -ErrorAction SilentlyContinue } |
    Where-Object { $_.ProcessName -like 'python*' } |
    Stop-Process -Force
Write-Host "Backend on port $Port stopped."
