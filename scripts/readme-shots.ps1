$ErrorActionPreference = 'Continue'
$env:ELECTRON_RUN_AS_NODE = $null
$env:NODE_OPTIONS = $null
$root = Split-Path -Parent $PSScriptRoot
Set-Location $root
& '.\node_modules\electron\dist\electron.exe' 'scripts\readme-shots.js' --no-sandbox 2>&1 | ForEach-Object { Write-Host $_ }
exit $LASTEXITCODE
