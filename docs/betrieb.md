# Betrieb auf Azure (Testumgebung)

Stand: 30.11.2026. Alles liegt in **Austria East** im Visual-Studio-Abonnement (nur für Entwicklung und Tests gedacht; vor echten Turnieren auf ein Vereins-Abonnement umziehen).

**Adresse:** https://turnier-manager-dev.rv-sulz.at (Azure-Adresse der App: `ca-radball-turnier.happysmoke-867da9e5.austriaeast.azurecontainerapps.io`, nur noch zum Lesen – gespeichert werden kann nur über die eigene Domain)

### Eigene Domain

- DNS beim Domain-Anbieter: `CNAME turnier-manager-dev` → `ca-radball-turnier.happysmoke-867da9e5.austriaeast.azurecontainerapps.io` (plus der TXT-Eintrag `asuid.turnier-manager-dev` zur Bestätigung, den Azure beim Hinzufügen anzeigt).
- Zertifikat: kostenlos von Azure verwaltet (Managed Certificate in `cae-radball`), erneuert sich selbst.
- Die App muss ihre Adresse kennen: Umgebungsvariable `ORIGIN=https://turnier-manager-dev.rv-sulz.at`. Davon hängen Formulare (Schutz vor fremden Seiten) und die Rückkehradresse der Google-Anmeldung ab.
- Bei einem Wechsel der Domain: `ORIGIN` ändern **und** die neue Weiterleitungs-URI bei Google eintragen (siehe unten).

## Aufbau

```
Internet ──HTTPS──► Container App ca-radball-turnier (Umgebung cae-radball)
                          │  privates Netz vnet-radball (10.40.0.0/16)
                          ▼
                    VM vm-radball-db (10.40.2.10, keine öffentliche IP)
                    PostgreSQL 16 in Docker, Daten auf der VM-Festplatte
                          │  jede Nacht 02:30 (pg_dump, gzip)
                          ▼
                    Speicherkonto stradball3o1j1k / Container „backups“ (30 Tage)
```

Ressourcengruppe: `rg-radball-turnier-austria`

| Ressource | Zweck |
| --- | --- |
| `ca-radball-turnier` | die App (Image `ghcr.io/jurgpi/radball-turnier-manager`), 0,25 CPU, 0,5 GB, immer 1 Instanz |
| `cae-radball` | Container-Apps-Umgebung, im Teilnetz `snet-apps` (10.40.0.0/23) |
| `vm-radball-db` | Ubuntu 24.04, B1ms, Teilnetz `snet-db` (10.40.2.0/24) |
| `nsg-radball-db` | lässt nur Port 5432 aus `snet-apps` zur Datenbank; von außen nichts |
| `stradball3o1j1k` | Backups, ohne öffentlichen Zugriff, Löschregel nach 30 Tagen |
| `log-radball-dev` | Protokolle der App (Tageslimit 0,1 GB) |

Geschätzte Kosten: ca. 25–35 € im Monat (VM ~15 €, App ~5–15 €, Rest wenige Euro).

**Warum keine verwaltete Azure-Datenbank?** Das Visual-Studio-Abonnement darf PostgreSQL Flexible Server in Austria East, Frankfurt und West Europe nicht anlegen (Stufen gesperrt bzw. „location is restricted“). Mit einem normalen Abonnement kann man später auf Azure Database for PostgreSQL wechseln; die App braucht dafür nur eine neue `DATABASE_URL`.

## Zugangsdaten

- Die Datenbank-Verbindung steht als Secret `dburl` in der Container App (`DATABASE_URL=secretref:dburl`), das Passwort zusätzlich in `/opt/radball/db.env` auf der VM.
- Nie ins Repository schreiben.
- Zugriff auf die VM ohne offenen Port über **Run Command** (Azure-Portal → VM → „Befehl ausführen“ oder `az vm run-command invoke`). Notfall-SSH-Schlüssel: `%USERPROFILE%\.ssh\radball_vm` (Benutzer `radballadmin`), dafür müsste vorübergehend ein Zugang (z. B. Azure Bastion) eingerichtet werden.

## Anmeldung mit Google

Ohne Anmeldung offen: Anzeigetafel, Tabellen, Live-Strom. Alles andere braucht ein Google-Konto, das in **Benutzer** eingetragen ist.

| Rolle | darf |
|---|---|
| Wettkampfgericht | Uhr, Tore, Strafen, Hupe |
| Kommissär | zusätzlich Ergebnisse nachtragen und korrigieren |
| Turnierleitung | zusätzlich Planung (Bewerbe, Runden, Gruppen, Zeitplan) |
| Administration | zusätzlich Benutzer verwalten und Protokoll lesen |

**Einmalig einrichten**

1. [Google Cloud Console](https://console.cloud.google.com/) → neues Projekt „Radball Turniermanager“.
2. *APIs & Dienste → OAuth-Zustimmungsbildschirm* (Google Auth Platform): Typ **Extern**, App-Name „Radball Turniermanager“, Support-E-Mail; Bereiche nur `openid`, `email`, `profile`. Danach **App veröffentlichen** (sonst können sich nur eingetragene Testnutzer anmelden – für diese Bereiche ist keine Prüfung durch Google nötig).
3. *Clients → Client erstellen*: Typ **Webanwendung**, autorisierte Weiterleitungs-URIs:
   - `https://turnier-manager-dev.rv-sulz.at/auth/google/callback`
   - `http://localhost:5173/auth/google/callback` (Entwicklung)
   - (alt, kann entfernt werden: `https://ca-radball-turnier.happysmoke-867da9e5.austriaeast.azurecontainerapps.io/auth/google/callback`)
4. Client-ID und Client-Secret in Azure hinterlegen – das Skript fragt beides und die Administrator-Adresse(n) ab:
   ```powershell
   powershell -File tools\azure-google-anmeldung.ps1
   ```
5. Mit einer der Administrator-Adressen anmelden, unter **Benutzer** alle weiteren Personen einladen oder mit Rolle eintragen.

**Einladungslinks** (Benutzer → Einladen): Rolle und Gültigkeit (1, 7 oder 30 Tage) wählen, Link verschicken. Die Person öffnet ihn, meldet sich mit Google an und ist damit eingetragen. Jeder Link gilt für eine Person und wird beim Annehmen verbraucht; bloßes Öffnen (auch die Vorschau im Messenger) verbraucht ihn nicht. Wer den Link hat, kann ihn annehmen – daher nur direkt an die Person schicken; offene Links lassen sich zurückziehen. Für die Administration gibt es keine Links (Rolle danach unter Benutzer ändern). Eine Einladung ändert keine bestehende Rolle und hebt keine Sperre auf. Gespeichert wird nur ein Hash des Links.

Lokal (Entwicklung) gibt es auf `/login` zusätzlich eine Test-Anmeldung je Rolle ohne Google. Für Google lokal die Umgebungsvariablen `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` und `ADMIN_EMAILS` vor dem Start von `npm run dev` in der Shell setzen.

## Erinnerungen der Fan-App (Web Push)

Fans schalten in der Fan-App unter **Teams** „Erinnerung 10 Minuten vor dem Spiel“ ein. Der Server prüft jede Minute die Spiele des **heutigen** Turniertags (mit Prognose, also inklusive Verspätung) und schickt je Gerät und Spiel eine Benachrichtigung – auch bei geschlossener App. Android/Chrome: direkt im Browser; iPhone: nur wenn die App auf dem Home-Bildschirm liegt (iOS 16.4 oder neuer). Gespeichert wird nur die anonyme Push-Adresse des Geräts und die Mannschafts-Ids der Favoriten.

**Einmalig einrichten** – erzeugt das Schlüsselpaar (VAPID) und legt es in Azure ab (`VAPID_PUBLIC`, Secret `vapid-private`, `VAPID_SUBJECT`):
```powershell
powershell -ExecutionPolicy Bypass -File tools\azure-push-schluessel.ps1
```
Ein neues Schlüsselpaar macht alle bisherigen Anmeldungen ungültig (Fans müssen die Erinnerung neu einschalten). Am Hallen-Laptop gibt es keine Erinnerungen – sie kommen immer vom Server.

## App aktualisieren

Jeder Push auf `main` mit Änderungen unter `app/` baut ein neues Image (`:latest` und `:<commit>`). Danach die App auf dieses Image umstellen:

```powershell
powershell -File tools\azure-aktualisieren.ps1
```

Migrationen der Datenbank laufen beim Start der App automatisch. Das Skript wartet, bis die neue Version antwortet, und meldet sie.

### Versionen

- Schema **Hauptversion.Neue Funktion.Korrektur** (z. B. 0.8.0). 0.x ist der Entwicklungsstand vor dem ersten echten Turnier.
- Vor jedem Ausrollen: `version` in `app/package.json` (und `package-lock.json`) erhöhen und oben in `app/src/lib/aenderungen.ts` einen Eintrag ergänzen. Ein Test prüft, dass beides zusammenpasst.
- Beim Bauen werden Versionsnummer, Commit (von GitHub Actions übergeben) und Build-Zeit eingetragen.
- Sichtbar: klein rechts unten auf allen Bildschirmen, in der Verwaltung oben neben dem Namen (Seite **Version** mit allen Änderungen) und unter `/api/version`.

## Hallen-Laptop (im Aufbau)

Der Server bleibt die Zentrale. Der Laptop in der Halle ist für die Geräte im Hallen-WLAN da (Wettkampfgericht, Anzeigetafel, Infoscreen) und hält sie auch bei schlechtem Internet am Laufen.

| Stufe | Inhalt | Stand |
|---|---|---|
| 1 – Spiegel (0.9.0) | Laptop holt alle 5 s und nach jeder Eingabe die Daten vom Server, hört bei offenen Runden live mit (Stand und Signale) und leitet Eingaben im Namen der angemeldeten Person an den Server weiter. Ohne Server: Eingabe wird abgelehnt, Anzeigen laufen mit dem letzten Stand weiter. | fertig |
| 2 – Offline (0.10.0) | Ohne Internet läuft der Spielbetrieb am Laptop weiter (Uhr mit Halbzeit/Spielende/Signalen, Tore, Strafen, Ergebnisse, Streichen, Nichtantreten). Planung, Benutzer und Disqualifikation nur mit Server. Danach überträgt der Laptop die geänderten Spiele (erkannt am Änderungszähler `rev`) samt Protokoll; je Spiel gewinnt die Halle, Konflikte stehen im Protokoll. Das Wettkampfgericht sieht „Ohne Internet“. | fertig |
| 3 – Notfall-PIN (0.11.0) | PIN je Rolle (Wettkampfgericht, Kommissär, Turnierleitung) als Notfall-Anmeldung zusätzlich zur Anmeldung über den Server. Verwaltung unter **Benutzer → Hallen-PIN**. | fertig |
| 4 – Windows-Programm (0.12.0) | Programm „Radball Hallen-Laptop“ mit Installer, Einstellungen und Übersicht `/halle` (Verbindung, offene Änderungen, Adressen fürs Hallen-WLAN mit QR-Code, Links je Runde). | fertig |

### Einrichten (einmalig)

1. **Sync-Schlüssel am Server** erzeugen – legt das Azure-Secret an und speichert den Schlüssel in „Dokumente\Radball Hallen-Laptop Sync-Schluessel.txt“:
   ```powershell
   powershell -ExecutionPolicy Bypass -File tools\azure-sync-schluessel.ps1
   ```
   Erneut ausführen erzeugt einen neuen Schlüssel; danach alle Laptops neu einstellen.
2. **Installer holen** – am Laptop direkt herunterladen: https://github.com/jurgpi/radball-turnier-manager/releases/latest (auch in der App unter **Version → Herunterladen**). GitHub baut ihn bei jedem Versions-Tag (`git tag v0.15.0 && git push origin v0.15.0`, Workflow „Hallen-Laptop bauen“). Lokal bauen geht weiterhin:
   ```powershell
   powershell -ExecutionPolicy Bypass -File tools\laptop-bauen.ps1
   ```
3. **Am Laptop installieren** – der Installer ist nicht signiert, Windows warnt daher („Weitere Informationen → Trotzdem ausführen“). Beim ersten Start fragt das Programm Server-Adresse, Sync-Schlüssel und Port (Standard 3000) ab. Fragt die Windows-Firewall nach, Zugriff im **privaten Netzwerk** erlauben – sonst erreichen Tablet und Anzeigetafel den Laptop nicht.

### Am Turniertag

- Laptop ins Hallen-WLAN (oder per Kabel an den Router), Programm starten. Die Übersicht zeigt die Adresse, z. B. `http://192.168.1.20:3000`, mit QR-Code.
- Tablet (Wettkampfgericht), Anzeigetafel- und Infoscreen-Rechner ins selbe WLAN und diese Adresse öffnen (QR-Code scannen); bei den Runden stehen direkte Links.
- Anmelden am Tablet: „Anmelden über den Server“ (braucht einmal Internet) oder Notfall-PIN.
- Fenster schließen lässt den Hallen-Server weiterlaufen; erst Menü „Hallen-Laptop → Beenden“ stoppt ihn.
- Daten und Einstellungen liegen in `%APPDATA%\Radball Hallen-Laptop` (Menü „Daten-Ordner öffnen“) und bleiben bei Updates erhalten. Für ein Update einfach den neuen Installer ausführen.

**Technik:** Das Programm (Electron, Ordner `laptop/`) startet dieselbe App wie am Server mit `MODUS=halle`, eigener eingebetteter Datenbank (PGlite) und lauscht auf allen Netzwerkkarten. Ohne Sync-Schlüssel lehnt der Server Laptops ab (`/api/sync/daten` → 401).

**Anmeldung am Laptop:** „Anmelden über den Server“ → am Server mit Google anmelden und bestätigen → zurück am Laptop, dort 30 Tage angemeldet (auch ohne Internet). Am Laptop gilt die Rolle aus der Benutzerverwaltung des Servers; der Server prüft jede weitergeleitete Eingabe noch einmal.

**Notfall-Anmeldung mit PIN:** am Laptop „Notfall-Anmeldung mit PIN“ → Name, Rolle, PIN. Gilt 16 Stunden, auch ohne Internet. Die PIN (6–12 Ziffern) setzt die Administration am Server unter Benutzer → Hallen-PIN; gespeichert wird nur ein Hash. Nach 5 falschen PINs ist die PIN-Anmeldung 10 Minuten gesperrt. PIN ändern oder löschen beendet alle PIN-Anmeldungen dieser Rolle. Für die Administration gibt es keine PIN. Im Protokoll steht „Name (PIN)“; der Server übernimmt Name und Rolle vom Laptop, weil sich dieser mit dem Sync-Schlüssel ausweist.

## Grümpelturnier

1. Auf der Startseite einen neuen Bewerb mit der Turnierart „Grümpelturnier“ anlegen, darin einen Turniertag (Ort, Datum, Beginn).
2. In der Planung je Kategorie Gruppenzahl, Finalmodus, frühesten Beginn und Spielzeit eintragen und auf „Übernehmen“ klicken. Danach die Mannschaften in die Gruppen eintragen. Der Spielplan entsteht von selbst.
   - Viertelfinale: 4 Gruppen oder 2 Gruppen zu je 4 Mannschaften
   - Halbfinale: 2 Gruppen oder 1 Gruppe mit 4 Mannschaften
   - Platzierungsspiele: 1 oder 2 Gruppen, gleich platzierte Mannschaften spielen gegeneinander
3. Die Finalspiele füllen sich nach den Ergebnissen selbst. Bei völligem Gleichstand in einer Gruppe zeigt der Spielplan einen Hinweis; dann beim K.-o.-Spiel unter „Korrektur“ die Mannschaft festlegen.
4. Steht ein K.-o.-Spiel am Ende unentschieden, bietet das Wettkampfgericht zuerst das Golden Goal und danach das 4-Meter-Schießen an. Golden Goal 0 Minuten heißt: gleich 4-Meter-Schießen.

Hallen-Laptop: nötig ist mindestens Version 0.18.0. Ältere Versionen können Spiele ohne feststehende Mannschaften nicht abgleichen.

## Backups

- Jede Nacht 02:30 (Uhrzeit der VM, UTC): `/usr/local/bin/radball-backup.sh` → `backups/turnier-JJJJMMTT-hhmmss.sql.gz`.
- Die VM meldet sich mit ihrer verwalteten Identität am Speicher an (Rolle „Storage Blob Data Contributor“), es ist kein Schlüssel gespeichert.
- Protokoll auf der VM: `/var/log/radball-backup.log`.
- Sofort ein Backup ziehen: `az vm run-command invoke -g rg-radball-turnier-austria -n vm-radball-db --command-id RunShellScript --scripts /usr/local/bin/radball-backup.sh`

Wiederherstellung getestet am 30.11.2026: Backup heruntergeladen, in eine Testdatenbank eingespielt, 43 von 43 Spielen und 25 Mannschaften vorhanden.

### Wiederherstellen (Datenbank ersetzen)

Auf der VM per Run Command, `<DATEI>` durch den Blob-Namen ersetzen:

```bash
TOKEN=$(curl -s -H Metadata:true 'http://169.254.169.254/metadata/identity/oauth2/token?api-version=2018-02-01&resource=https%3A%2F%2Fstorage.azure.com%2F' | jq -r .access_token)
curl -sf -o /tmp/restore.sql.gz -H "Authorization: Bearer $TOKEN" -H 'x-ms-version: 2021-08-06' "https://stradball3o1j1k.blob.core.windows.net/backups/<DATEI>"
docker exec radball-postgres dropdb -U radballadmin turnier
docker exec radball-postgres createdb -U radballadmin turnier
gunzip -c /tmp/restore.sql.gz | docker exec -i radball-postgres psql -q -U radballadmin -d turnier
```

Danach die App neu starten (`az containerapp revision restart …` oder im Portal).

Ist die ganze VM verloren: neue VM mit derselben cloud-init-Konfiguration anlegen (privat aufbewahrt), dann wie oben einspielen.

## Kosten stoppen

- **Pause:** VM im Portal „Beenden (Zuordnung aufheben)“ und die Container App auf 0 Instanzen stellen – dann fallen nur noch Festplatte und Speicher an (wenige Euro).
- **Alles entfernen:** Ressourcengruppe `rg-radball-turnier-austria` löschen. Achtung: löscht auch Datenbank und Backups.
