// Datenmodell des Radball Turniermanagers.
// Eine Sprache für alles: PostgreSQL auf Azure, PGlite (eingebettetes PostgreSQL) auf dem Hallen-Laptop.
import { relations } from 'drizzle-orm';
import {
	bigint,
	boolean,
	integer,
	jsonb,
	pgTable,
	primaryKey,
	serial,
	text,
	timestamp
} from 'drizzle-orm/pg-core';

/** Ein Bewerb, z. B. „ASVÖ-Cup 2026“; kann aus einem oder mehreren Turniertagen (Runden) bestehen. */
export const bewerb = pgTable('bewerb', {
	id: serial('id').primaryKey(),
	name: text('name').notNull(),
	veranstalter: text('veranstalter').notNull().default(''),
	/** radball (Cup, zwei Halbzeiten) | gruempel (Kategorien, eine Spielzeit, Finalrunde) */
	art: text('art').notNull().default('radball'),
	erstelltAm: timestamp('erstellt_am', { withTimezone: true }).notNull().defaultNow()
});

/** Ein Turniertag an einem Ort. Zeiten als „HH:MM“, Datum als ISO-Datum. */
export const runde = pgTable('runde', {
	id: serial('id').primaryKey(),
	bewerbId: integer('bewerb_id')
		.notNull()
		.references(() => bewerb.id, { onDelete: 'cascade' }),
	nr: integer('nr').notNull(),
	ort: text('ort').notNull(),
	datum: text('datum').notNull(),
	beginn: text('beginn').notNull().default('09:00'),
	felder: integer('felder').notNull().default(1),
	/** Pause in Minuten, wenn auf einem Feld die Gruppe wechselt. */
	pauseGruppenwechsel: integer('pause_gruppenwechsel').notNull().default(5),
	/** Tore für die siegreiche Mannschaft bei Nichtantreten. */
	toreNichtantreten: integer('tore_nichtantreten').notNull().default(5),
	/** Reihenfolge im Zeitplan wurde von Hand angepasst – dann bei Änderungen nur die Zeiten neu rechnen */
	manuellSortiert: boolean('manuell_sortiert').notNull().default(false)
});

/** Feste Pausen, die auf allen Feldern gelten (z. B. Mittagspause). */
export const pausenblock = pgTable('pausenblock', {
	id: serial('id').primaryKey(),
	rundeId: integer('runde_id')
		.notNull()
		.references(() => runde.id, { onDelete: 'cascade' }),
	bezeichnung: text('bezeichnung').notNull(),
	beginn: text('beginn').notNull(),
	dauer: integer('dauer').notNull()
});

/** Gruppe innerhalb einer Runde, z. B. „Schüler C1“. */
export const gruppe = pgTable('gruppe', {
	id: serial('id').primaryKey(),
	rundeId: integer('runde_id')
		.notNull()
		.references(() => runde.id, { onDelete: 'cascade' }),
	name: text('name').notNull(),
	reihenfolge: integer('reihenfolge').notNull().default(0),
	halbzeit: integer('halbzeit').notNull().default(5),
	halbzeitpause: integer('halbzeitpause').notNull().default(2),
	pauseNachSpiel: integer('pause_nach_spiel').notNull().default(2),
	/** „auto“ oder Feldnummer als Text. */
	feld: text('feld').notNull().default('auto'),
	/** Gruppen mit gleichem Schlüssel spielen im Wechsel. */
	zyklus: text('zyklus'),
	/** 2 = zwei Halbzeiten, 1 = eine durchgehende Spielzeit (Dauer steht in „halbzeit“) */
	halbzeiten: integer('halbzeiten').notNull().default(2),
	/** gruppe (jeder gegen jeden) | ko (Finalrunde einer Kategorie) */
	art: text('art').notNull().default('gruppe'),
	/** Grümpelturnier: Kategorie, z. B. „C“ */
	kategorie: text('kategorie'),
	/** Grümpelturnier: Spiele nicht vor dieser Uhrzeit (HH:MM) */
	fruehestens: text('fruehestens'),
	/** Finalrunde: Vorlage (siehe #lib/domain/ko.ts) */
	modus: text('modus'),
	/** Finalrunde: Dauer des Golden Goals in Minuten, 0 = gleich 4-Meter-Schießen */
	goldenGoal: integer('golden_goal').notNull().default(0)
});

/** Mannschaft eines Bewerbs (Verein + Nummer). Spielernamen kommen erst später und nie öffentlich. */
export const mannschaft = pgTable('mannschaft', {
	id: serial('id').primaryKey(),
	bewerbId: integer('bewerb_id')
		.notNull()
		.references(() => bewerb.id, { onDelete: 'cascade' }),
	name: text('name').notNull(),
	kurz: text('kurz').notNull().default('')
});

/** Zuordnung Mannschaft ↔ Gruppe (je Runde, daher sind Gruppenwechsel zwischen Runden möglich). */
export const gruppeMannschaft = pgTable(
	'gruppe_mannschaft',
	{
		gruppeId: integer('gruppe_id')
			.notNull()
			.references(() => gruppe.id, { onDelete: 'cascade' }),
		mannschaftId: integer('mannschaft_id')
			.notNull()
			.references(() => mannschaft.id, { onDelete: 'cascade' }),
		/** Disqualifikation in dieser Gruppe: annullieren (alle Spiele zählen nicht) | wo (offene Spiele verloren) */
		dq: text('dq'),
		dqGrund: text('dq_grund')
	},
	(t) => [primaryKey({ columns: [t.gruppeId, t.mannschaftId] })]
);

/** Ein Spiel. Start in Minuten ab Mitternacht (Plan). */
export const spiel = pgTable('spiel', {
	id: serial('id').primaryKey(),
	gruppeId: integer('gruppe_id')
		.notNull()
		.references(() => gruppe.id, { onDelete: 'cascade' }),
	nr: integer('nr').notNull(),
	/** leer, solange bei einem K.-o.-Spiel die Mannschaft noch nicht feststeht */
	heimId: integer('heim_id').references(() => mannschaft.id),
	gastId: integer('gast_id').references(() => mannschaft.id),
	/** K.-o.-Spiel: Name („Halbfinale 1“) und Herkunft der Mannschaften (G:Gruppe:Rang | S:Spiel | V:Spiel) */
	bezeichnung: text('bezeichnung'),
	heimQuelle: text('heim_quelle'),
	gastQuelle: text('gast_quelle'),
	/** Mannschaft von Hand festgelegt (z. B. nach Losentscheid) – wird nicht mehr automatisch gefüllt */
	heimFest: boolean('heim_fest').notNull().default(false),
	gastFest: boolean('gast_fest').notNull().default(false),
	/** K.-o.-Spiel entschieden durch: gg (Golden Goal) | 4m (4-Meter-Schießen) */
	entscheidung: text('entscheidung'),
	viererHeim: integer('vierer_heim'),
	viererGast: integer('vierer_gast'),
	feld: integer('feld').notNull().default(1),
	start: integer('start').notNull().default(0),
	/** geplant | laeuft | beendet */
	status: text('status').notNull().default('geplant'),
	toreHeim: integer('tore_heim').notNull().default(0),
	toreGast: integer('tore_gast').notNull().default(0),
	gestrichen: boolean('gestrichen').notNull().default(false),
	/** „heim“ oder „gast“: diese Mannschaft ist nicht angetreten. */
	nichtAngetreten: text('nicht_angetreten'),
	/** „dq“: gestrichen bzw. gewertet wegen einer Disqualifikation (wird beim Aufheben zurückgesetzt) */
	wertung: text('wertung'),
	/** Änderungszähler – zählt bei jeder Änderung am Spiel oder an seinen Ereignissen automatisch hoch (Datenbank-Trigger) */
	rev: integer('rev').notNull().default(0),
	/** nur Hallen-Laptop: Zähler beim letzten Abgleich mit dem Server; rev ≠ basisRev = in der Halle geändert */
	basisRev: integer('basis_rev').notNull().default(0),
	// Uhr (der Server hält den Stand, die Geräte rechnen nur hoch)
	/** geplant | h1 | hp (Halbzeitpause) | h2 | gg (Golden Goal) | 4m (4-Meter-Schießen) | ende */
	phase: text('phase').notNull().default('geplant'),
	/** bereits gelaufene Spielzeit der aktuellen Halbzeit in ms (ohne den laufenden Abschnitt) */
	gelaufenMs: integer('gelaufen_ms').notNull().default(0),
	/** Zeitpunkt (ms seit 1970), seit dem die Uhr läuft; null = angehalten */
	laeuftSeit: bigint('laeuft_seit', { mode: 'number' }),
	/** Beginn der Halbzeitpause (ms seit 1970) */
	pauseSeit: bigint('pause_seit', { mode: 'number' }),
	/** tatsächlicher Anpfiff und Abpfiff (ms seit 1970) */
	anpfiff: bigint('anpfiff', { mode: 'number' }),
	abpfiff: bigint('abpfiff', { mode: 'number' })
});

/** Ereignisse eines Spiels (Tore, Strafen) – Grundlage für Spielprotokoll und „Rückgängig“. */
export const spielereignis = pgTable('spielereignis', {
	id: serial('id').primaryKey(),
	spielId: integer('spiel_id')
		.notNull()
		.references(() => spiel.id, { onDelete: 'cascade' }),
	/** tor | strafe | vierer (Treffer im 4-Meter-Schießen) */
	art: text('art').notNull(),
	/** heim | gast */
	seite: text('seite').notNull(),
	/** bei Strafen: Verwarnung | 4-m-Strafstoß | Ausschluss */
	detail: text('detail'),
	/** 1 | 2 | 3 = Golden Goal | 4 = 4-Meter-Schießen */
	halbzeit: integer('halbzeit').notNull(),
	spielzeitMs: integer('spielzeit_ms').notNull(),
	zeit: timestamp('zeit', { withTimezone: true }).notNull().defaultNow()
});

/** Benutzer mit Rolle; Anmeldung über Google (E-Mail muss hier eingetragen sein). */
export const benutzer = pgTable('benutzer', {
	id: serial('id').primaryKey(),
	name: text('name').notNull(),
	email: text('email').notNull().unique(),
	/** admin | leitung | kommissaer | gericht */
	rolle: text('rolle').notNull(),
	aktiv: boolean('aktiv').notNull().default(true),
	angelegt: timestamp('angelegt', { withTimezone: true }).notNull().defaultNow(),
	letzteAnmeldung: timestamp('letzte_anmeldung', { withTimezone: true })
});

/** Angemeldete Geräte. Gespeichert wird nur der Hash des Cookie-Werts. */
export const sitzung = pgTable('sitzung', {
	id: text('id').primaryKey(),
	/** leer bei einer Notfall-Anmeldung mit Rollen-PIN (nur Hallen-Laptop) */
	benutzerId: integer('benutzer_id').references(() => benutzer.id, { onDelete: 'cascade' }),
	ablauf: timestamp('ablauf', { withTimezone: true }).notNull(),
	/** PIN-Anmeldung: eingegebener Name, Rolle und Stand der PIN (ändert die Administration die PIN, endet die Sitzung) */
	pinName: text('pin_name'),
	pinRolle: text('pin_rolle'),
	pinStand: timestamp('pin_stand', { withTimezone: true })
});

/** Rollen-PIN für die Notfall-Anmeldung am Hallen-Laptop (nur der Hash; vom Server auf den Laptop gespiegelt). */
export const rollenPin = pgTable('rollen_pin', {
	rolle: text('rolle').primaryKey(),
	hash: text('hash').notNull(),
	geaendert: timestamp('geaendert', { withTimezone: true }).notNull().defaultNow()
});

/** Offene Einladungslinks (nur Server, nicht auf den Laptop gespiegelt). Nur der Hash des Links; beim Einlösen wird die Zeile gelöscht. */
export const einladung = pgTable('einladung', {
	id: serial('id').primaryKey(),
	hash: text('hash').notNull().unique(),
	rolle: text('rolle').notNull(),
	/** Für wen? Nur zur Erinnerung in der Verwaltung, nicht auf der Einladungsseite */
	notiz: text('notiz').notNull().default(''),
	erstelltVon: text('erstellt_von').notNull().default(''),
	ablauf: timestamp('ablauf', { withTimezone: true }).notNull()
});

/** Ereignis-Protokoll: Grundlage für den Abgleich Laptop ⇄ Server und das Änderungsprotokoll. Wird nur ergänzt. */
export const ereignis = pgTable('ereignis', {
	id: serial('id').primaryKey(),
	/** weltweit eindeutige Kennung, damit doppelt übertragene Ereignisse erkannt werden */
	uid: text('uid').notNull().unique(),
	zeit: timestamp('zeit', { withTimezone: true }).notNull().defaultNow(),
	benutzer: text('benutzer').notNull().default(''),
	rolle: text('rolle').notNull().default(''),
	typ: text('typ').notNull(),
	text: text('text').notNull(),
	daten: jsonb('daten'),
	/** nur Hallen-Laptop: noch nicht an den Server übertragen */
	offen: boolean('offen').notNull().default(false)
});

/** Fan-App: Erinnerung 10 Minuten vor dem Spiel der Lieblingsmannschaften (Web Push). Nur die anonyme Push-Adresse des Geräts. */
export const pushAbo = pgTable('push_abo', {
	id: serial('id').primaryKey(),
	endpoint: text('endpoint').notNull().unique(),
	p256dh: text('p256dh').notNull(),
	auth: text('auth').notNull(),
	/** Mannschafts-Ids der Favoriten auf diesem Gerät */
	mannschaften: jsonb('mannschaften').$type<number[]>().notNull().default([]),
	geaendert: timestamp('geaendert', { withTimezone: true }).notNull().defaultNow()
});

/** Welche Erinnerung ist schon verschickt (je Gerät und Spiel nur einmal)? */
export const pushGesendet = pgTable(
	'push_gesendet',
	{
		aboId: integer('abo_id')
			.notNull()
			.references(() => pushAbo.id, { onDelete: 'cascade' }),
		spielId: integer('spiel_id')
			.notNull()
			.references(() => spiel.id, { onDelete: 'cascade' }),
		zeit: timestamp('zeit', { withTimezone: true }).notNull().defaultNow()
	},
	(t) => [primaryKey({ columns: [t.aboId, t.spielId] })]
);

export const bewerbRelations = relations(bewerb, ({ many }) => ({
	runden: many(runde),
	mannschaften: many(mannschaft)
}));
export const rundeRelations = relations(runde, ({ one, many }) => ({
	bewerb: one(bewerb, { fields: [runde.bewerbId], references: [bewerb.id] }),
	gruppen: many(gruppe),
	pausen: many(pausenblock)
}));
export const gruppeRelations = relations(gruppe, ({ one, many }) => ({
	runde: one(runde, { fields: [gruppe.rundeId], references: [runde.id] }),
	mannschaften: many(gruppeMannschaft),
	spiele: many(spiel)
}));
export const gruppeMannschaftRelations = relations(gruppeMannschaft, ({ one }) => ({
	gruppe: one(gruppe, { fields: [gruppeMannschaft.gruppeId], references: [gruppe.id] }),
	mannschaft: one(mannschaft, { fields: [gruppeMannschaft.mannschaftId], references: [mannschaft.id] })
}));
export const spielRelations = relations(spiel, ({ one }) => ({
	gruppe: one(gruppe, { fields: [spiel.gruppeId], references: [gruppe.id] }),
	heim: one(mannschaft, { fields: [spiel.heimId], references: [mannschaft.id], relationName: 'heim' }),
	gast: one(mannschaft, { fields: [spiel.gastId], references: [mannschaft.id], relationName: 'gast' })
}));
export const pausenblockRelations = relations(pausenblock, ({ one }) => ({
	runde: one(runde, { fields: [pausenblock.rundeId], references: [runde.id] })
}));
export const mannschaftRelations = relations(mannschaft, ({ one, many }) => ({
	bewerb: one(bewerb, { fields: [mannschaft.bewerbId], references: [bewerb.id] }),
	gruppen: many(gruppeMannschaft),
	heimSpiele: many(spiel, { relationName: 'heim' }),
	gastSpiele: many(spiel, { relationName: 'gast' })
}));
export const spielereignisRelations = relations(spielereignis, ({ one }) => ({
	spiel: one(spiel, { fields: [spielereignis.spielId], references: [spiel.id] })
}));
