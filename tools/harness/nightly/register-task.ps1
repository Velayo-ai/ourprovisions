# Registers the nightly harness run with Windows Task Scheduler (Dan's desktop only — never the Surface or the Mac: two
# runners would reset the same houses; the house lock would refuse the second, but one machine is the rule).
#   powershell -ExecutionPolicy Bypass -File tools\harness\nightly\register-task.ps1 [-Clone C:\Users\mr_dh\op-nightly]
# Runs daily at 2:30 am as the signed-in user (Chrome and git use this user's profile and credentials; no stored
# password, so it runs only while the user is logged on — the desktop stays signed in). If the desktop is off at 2:30 the
# run is skipped and relay/NIGHTLY.md's "Last run" goes stale, visibly.
#   Start-ScheduledTask -TaskName "OurProvisions nightly harness"     a manual trigger (the proof run)
#   Unregister-ScheduledTask -TaskName "OurProvisions nightly harness" -Confirm:$false     remove it
param([string]$Clone = "C:\Users\mr_dh\op-nightly")
$bash = "C:\Program Files\Git\bin\bash.exe"
if (-not (Test-Path $bash)) { throw "Git Bash not found at $bash" }
if (-not (Test-Path (Join-Path $Clone ".op-nightly-clone"))) { throw "$Clone is not the nightly clone (run tools/harness/nightly/setup-clone.sh first)" }
$script = ($Clone -replace '\\', '/' -replace '^([A-Za-z]):', '/$1').ToLower() + "/tools/harness/nightly/nightly.sh"
$action = New-ScheduledTaskAction -Execute $bash -Argument "-lc `"bash '$script'`"" -WorkingDirectory $Clone
$trigger = New-ScheduledTaskTrigger -Daily -At 2:30am
$settings = New-ScheduledTaskSettingsSet -ExecutionTimeLimit (New-TimeSpan -Hours 3) -MultipleInstances IgnoreNew -DontStopOnIdleEnd -AllowStartIfOnBatteries
$principal = New-ScheduledTaskPrincipal -UserId "$env:USERDOMAIN\$env:USERNAME" -LogonType Interactive -RunLevel Limited
Register-ScheduledTask -TaskName "OurProvisions nightly harness" -Action $action -Trigger $trigger -Settings $settings -Principal $principal `
  -Description "OurProvisions harness full set (exp/* previews + dev flag-off local), dev DB only; reports to relay/NIGHTLY.md. tools/harness/nightly/" -Force | Out-Null
Get-ScheduledTask -TaskName "OurProvisions nightly harness" | Select-Object TaskName, State, @{n = "Next"; e = { ($_ | Get-ScheduledTaskInfo).NextRunTime } }
