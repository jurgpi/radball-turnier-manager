# Richtet die Google-Anmeldung in der Azure Container App ein (einmalig, oder wenn sich die Daten ändern).
# Fragt Client-ID, Client-Secret und die E-Mail-Adresse(n) der ersten Administratoren ab.
# Das Secret wird als Container-App-Secret gespeichert und nicht angezeigt.
# Voraussetzung: Azure CLI angemeldet (az login), OAuth-Client in der Google Cloud Console angelegt (siehe docs/betrieb.md).
# Aufruf: powershell -File tools\azure-google-anmeldung.ps1
$ErrorActionPreference = 'Stop'
$az = 'C:\Program Files\Microsoft SDKs\Azure\CLI2\wbin\az.cmd'
$sub = '301e70e6-1d13-4ead-84e4-d0d4f44751f1'
$rg = 'rg-radball-turnier-austria'
$app = 'ca-radball-turnier'

$clientId = (Read-Host 'Google Client-ID (endet auf .apps.googleusercontent.com)').Trim()
if ($clientId -notmatch '\.apps\.googleusercontent\.com$') { throw 'Das sieht nicht nach einer Google Client-ID aus.' }
$sicher = Read-Host 'Google Client-Secret' -AsSecureString
$secret = [Runtime.InteropServices.Marshal]::PtrToStringAuto([Runtime.InteropServices.Marshal]::SecureStringToBSTR($sicher)).Trim()
if (-not $secret) { throw 'Kein Secret eingegeben.' }
$admins = (Read-Host 'Google-E-Mail-Adresse(n) der ersten Administratoren (mehrere mit Komma)').Trim()
if (-not $admins) { throw 'Mindestens eine Administrator-Adresse ist nötig, sonst kann sich niemand anmelden.' }

Write-Output 'Speichere Secret …'
& $az containerapp secret set --subscription $sub -g $rg -n $app --secrets "google-secret=$secret" --only-show-errors -o none
Write-Output 'Setze Umgebungsvariablen (neue Revision) …'
& $az containerapp update --subscription $sub -g $rg -n $app --only-show-errors -o none `
	--set-env-vars "GOOGLE_CLIENT_ID=$clientId" 'GOOGLE_CLIENT_SECRET=secretref:google-secret' "ADMIN_EMAILS=$admins"
$env = & $az containerapp show --subscription $sub -g $rg -n $app --query 'properties.template.containers[0].env' -o json | ConvertFrom-Json
$origin = ($env | Where-Object name -eq 'ORIGIN').value
Write-Output "Fertig. Anmelden: $origin/login"
Write-Output "Bei Google muss als Weiterleitungs-URI eingetragen sein: $origin/auth/google/callback"
