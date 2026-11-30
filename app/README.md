# Radball Turniermanager – App

SvelteKit 3 (TypeScript) mit Drizzle ORM. Datenbank: **PostgreSQL** auf Azure, **PGlite** (eingebettetes PostgreSQL) lokal und auf dem Hallen-Laptop – überall dieselbe Datenbanksprache.

## Lokal starten

```powershell
cd app
npm install
npm run dev
```

Dann http://localhost:5173 öffnen. Beim ersten Start entsteht unter `data/pglite` eine lokale Datenbank mit Beispieldaten (ASVÖ-Cup 2026, nur Mannschaftsnamen). Zurücksetzen: Ordner `data` löschen.

## Befehle

| Befehl | Zweck |
| --- | --- |
| `npm run dev` | Entwicklungsserver |
| `npm test` | Tests der Fachlogik (Spielplan, Tabelle, Zeitplan) |
| `npm run check` | Typprüfung |
| `npm run build` / `npm start` | Produktions-Build bauen und starten (Port 3000) |
| `npm run db:generate` | nach Änderungen an `src/lib/server/db/schema.ts` eine neue SQL-Migration erzeugen |

## Umgebungsvariablen

| Variable | Bedeutung |
| --- | --- |
| `DATABASE_URL` | `postgres://…` für PostgreSQL (Azure); sonst Ordner für PGlite (Standard `data/pglite`) |
| `SEED_DEMO` | `0` = keine Beispieldaten anlegen (im Docker-Image Standard) |
| `PORT` | Port des Produktionsservers (Standard 3000) |

Migrationen aus `drizzle/` werden beim Start automatisch eingespielt.

## Aufbau

- `src/lib/domain/` – reine Fachlogik ohne Datenbank, mit Tests (`domain.test.ts`)
- `src/lib/server/db/` – Datenmodell und Verbindung
- `src/lib/server/turnier.ts` – Spielplan erzeugen, Zeitplan berechnen, Protokoll
- `src/routes/` – Seiten: Bewerbe, Runden, Planung, Spielplan, Tabellen
- `Dockerfile` – Container für Azure Container Apps
