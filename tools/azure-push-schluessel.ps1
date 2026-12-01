# Erzeugt das Schlüsselpaar für Erinnerungen der Fan-App (Web Push, „VAPID“) und hinterlegt es in der Azure Container App.
# Der private Schlüssel wird nur als Secret gespeichert und nicht angezeigt. Einmalig ausführen –
# ein neues Schlüsselpaar macht alle bisherigen Erinnerungs-Anmeldungen ungültig (Fans müssen sie neu einschalten).
# Aufruf: powershell -ExecutionPolicy Bypass -File tools\azure-push-schluessel.ps1
$ErrorActionPreference = 'Stop'
$az = 'C:\Program Files\Microsoft SDKs\Azure\CLI2\wbin\az.cmd'
$sub = '301e70e6-1d13-4ead-84e4-d0d4f44751f1'
$rg = 'rg-radball-turnier-austria'
$app = 'ca-radball-turnier'
$appOrdner = Join-Path (Split-Path -Parent $PSScriptRoot) 'app'

Push-Location $appOrdner
$json = node -e "const w=require('web-push');process.stdout.write(JSON.stringify(w.generateVAPIDKeys()))"
Pop-Location
$k = $json | ConvertFrom-Json
if (-not $k.publicKey -or -not $k.privateKey) { throw 'Schlüssel konnten nicht erzeugt werden (ist app\node_modules installiert?).' }

# Adresse der App als Absender-Angabe für die Push-Dienste (keine E-Mail-Adresse nötig)
$env = & $az containerapp show --subscription $sub -g $rg -n $app --query 'properties.template.containers[0].env' -o json | ConvertFrom-Json
$origin = ($env | Where-Object name -eq 'ORIGIN').value

Write-Output 'Speichere Schlüssel in Azure …'
& $az containerapp secret set --subscription $sub -g $rg -n $app --secrets "vapid-private=$($k.privateKey)" --only-show-errors -o none
& $az containerapp update --subscription $sub -g $rg -n $app --only-show-errors -o none `
	--set-env-vars "VAPID_PUBLIC=$($k.publicKey)" 'VAPID_PRIVATE=secretref:vapid-private' "VAPID_SUBJECT=$origin"
Write-Output 'Fertig. Erinnerungen der Fan-App sind eingerichtet.'
