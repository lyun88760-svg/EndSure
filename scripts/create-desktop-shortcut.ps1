$ErrorActionPreference = "Stop"

$repoRoot = Split-Path -Parent $PSScriptRoot
$desktopPath = [Environment]::GetFolderPath("Desktop")
$shortcutPath = Join-Path $desktopPath "月底不慌.lnk"

$escapedRepoRoot = $repoRoot.Replace("'", "''")
$target = Join-Path $env:SystemRoot "System32\WindowsPowerShell\v1.0\powershell.exe"
$args = '-NoProfile -ExecutionPolicy Bypass -Command "Set-Location -LiteralPath ''{0}''; npm run desktop"' -f $escapedRepoRoot

$wshShell = New-Object -ComObject WScript.Shell
$shortcut = $wshShell.CreateShortcut($shortcutPath)
$shortcut.TargetPath = $target
$shortcut.Arguments = $args
$shortcut.WorkingDirectory = $repoRoot
$shortcut.WindowStyle = 1
$shortcut.IconLocation = "$env:SystemRoot\System32\SHELL32.dll,220"
$shortcut.Description = "点击启动月底不慌桌面版"
$shortcut.Save()

Write-Output "created_shortcut=$shortcutPath"
Write-Output "target=$target"
Write-Output "arguments=$args"
