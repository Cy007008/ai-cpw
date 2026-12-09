# UI 截图：抓取各页面截图到 shots/ 目录
# 必须用 PowerShell -File 方式运行 —— MSYS bash 下 Electron GUI 进程会以 0xC0000003 异常退出
$ErrorActionPreference = 'Continue'
$env:ELECTRON_RUN_AS_NODE = $null
$env:NODE_OPTIONS = $null
$root = Split-Path -Parent $PSScriptRoot
Set-Location $root
& '.\node_modules\electron\dist\electron.exe' 'scripts\shot.js' --no-sandbox 2>&1 | ForEach-Object { Write-Host $_ }
exit $LASTEXITCODE
