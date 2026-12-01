# Erzeugt den Sync-Schlüssel für Hallen-Laptops, legt ihn als Secret in der Azure Container App ab
# und speichert ihn in eine Datei für die Einstellungen des Hallen-Laptops. Der Schlüssel wird nicht angezeigt.
# Erneut ausführen = neuer Schlüssel (der alte gilt dann nicht mehr – alle Laptops neu einstellen).
# Aufruf: powershell -ExecutionPolicy Bypass -File tools\azure-sync-schluessel.ps1
$ErrorActionPreference = 'Stop'
$az = 'C:\Program Files\Microsoft SDKs\Azure\CLI2\wbin\az.cmd'
$sub = '301e70e6-1d13-4ead-84e4-d0d4f44751f1'
$rg = 'rg-radball-turnier-austria'
$app = 'ca-radball-turnier'

# 48 Zeichen aus einem kryptografischen Zufallsgenerator
$bytes = New-Object byte[] 36
[System.Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($bytes)
$schluessel = [Convert]::ToBase64String($bytes).Replace('+', '-').Replace('/', '_').TrimEnd('=')

Write-Output 'Speichere Secret in Azure …'
& $az containerapp secret set --subscription $sub -g $rg -n $app --secrets "sync-token=$schluessel" --only-show-errors -o none
& $az containerapp update --subscription $sub -g $rg -n $app --set-env-vars 'SYNC_TOKEN=secretref:sync-token' --only-show-errors -o none

$datei = Join-Path ([Environment]::GetFolderPath('MyDocuments')) 'Radball Hallen-Laptop Sync-Schluessel.txt'
Set-Content -Path $datei -Value $schluessel -NoNewline -Encoding ascii
Write-Output "Fertig. Schlüssel gespeichert in: $datei"
Write-Output 'Am Hallen-Laptop unter Einstellungen → Sync-Schlüssel einfügen. Die Datei danach sicher aufbewahren und nicht weitergeben.'
