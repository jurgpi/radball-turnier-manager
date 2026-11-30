# Stellt die Azure Container App auf das Image des aktuellen Stands von origin/main um.
# Voraussetzung: Azure CLI angemeldet (az login), GitHub hat das Image für diesen Commit gebaut.
# Aufruf: powershell -File tools\azure-aktualisieren.ps1
$ErrorActionPreference = 'Stop'
$az = 'C:\Program Files\Microsoft SDKs\Azure\CLI2\wbin\az.cmd'
$sub = '301e70e6-1d13-4ead-84e4-d0d4f44751f1'
$rg = 'rg-radball-turnier-austria'
$app = 'ca-radball-turnier'

git fetch origin main --quiet
$sha = (git rev-parse origin/main).Trim()
$image = "ghcr.io/jurgpi/radball-turnier-manager:$sha"
Write-Output "Stelle $app auf $image um …"
& $az containerapp update --subscription $sub -g $rg -n $app --image $image --only-show-errors --query 'properties.latestRevisionName' -o tsv
# Adresse aus ORIGIN (eigene Domain); JMESPath-Filter meiden, die zerlegt az.cmd in PowerShell
$env = & $az containerapp show --subscription $sub -g $rg -n $app --query 'properties.template.containers[0].env' -o json | ConvertFrom-Json
$origin = ($env | Where-Object name -eq 'ORIGIN').value
# warten, bis die neue Version antwortet (höchstens 3 Minuten)
$kurz = $sha.Substring(0, 7)
for ($i = 0; $i -lt 36; $i++) {
	try { $v = Invoke-RestMethod "$origin/api/version" -TimeoutSec 10 } catch { $v = $null }
	if ($v -and $v.commit -eq $kurz) { break }
	Start-Sleep 5
}
if ($v -and $v.commit -eq $kurz) { Write-Output "Fertig: $origin läuft mit Version $($v.nummer) ($($v.commit))" }
else { Write-Output "Umgestellt auf $kurz, aber $origin meldet noch $($v.nummer) ($($v.commit)) – in ein paar Minuten nochmals prüfen: $origin/api/version" }
