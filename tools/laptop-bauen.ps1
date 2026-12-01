# Baut das Windows-Programm „Radball Hallen-Laptop“ (Installer unter laptop\dist).
# Ablauf: App bauen → nur die Laufzeit-Pakete der App bereitstellen → Electron-Installer erzeugen.
# Aufruf: powershell -ExecutionPolicy Bypass -File tools\laptop-bauen.ps1
$ErrorActionPreference = 'Stop'
$wurzel = Split-Path -Parent $PSScriptRoot
$app = Join-Path $wurzel 'app'
$laptop = Join-Path $wurzel 'laptop'

# Versionsnummer des Programms = Version der App
$version = (Get-Content (Join-Path $app 'package.json') -Raw | ConvertFrom-Json).version
Push-Location $laptop
node -e "const fs=require('fs');const p=JSON.parse(fs.readFileSync('package.json','utf8'));p.version='$version';fs.writeFileSync('package.json',JSON.stringify(p,null,'\t')+'\n')"
Pop-Location
Write-Output "Version $version"

Write-Output 'App bauen …'
Push-Location $app
$env:GIT_COMMIT = (git rev-parse HEAD).Trim()
npm run build
if ($LASTEXITCODE -ne 0) { throw 'App-Build fehlgeschlagen' }
Pop-Location

Write-Output 'Laufzeit-Pakete der App bereitstellen …'
$tmp = Join-Path $laptop 'server-pakete'
if (Test-Path $tmp) { Remove-Item -Recurse -Force $tmp }
New-Item -ItemType Directory $tmp | Out-Null
Copy-Item (Join-Path $app 'package.json'), (Join-Path $app 'package-lock.json') $tmp
Push-Location $tmp
npm ci --omit=dev --ignore-scripts --no-audit --no-fund
if ($LASTEXITCODE -ne 0) { throw 'npm ci fehlgeschlagen' }
Pop-Location
$ziel = Join-Path $laptop 'server-node_modules'
if (Test-Path $ziel) { Remove-Item -Recurse -Force $ziel }
Move-Item (Join-Path $tmp 'node_modules') $ziel
Remove-Item -Recurse -Force $tmp

Write-Output 'Installer erzeugen …'
Push-Location $laptop
if (-not (Test-Path 'node_modules')) { npm install --no-audit --no-fund }
npx electron-builder --win nsis
if ($LASTEXITCODE -ne 0) { throw 'electron-builder fehlgeschlagen' }
Pop-Location
Get-ChildItem (Join-Path $laptop 'dist') -Filter '*.exe' | Select-Object Name, @{ n = 'MB'; e = { [math]::Round($_.Length / 1MB, 1) } }
