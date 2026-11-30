CREATE TABLE "benutzer" (
	"id" serial PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"email" text NOT NULL,
	"rolle" text NOT NULL,
	"aktiv" boolean DEFAULT true NOT NULL,
	CONSTRAINT "benutzer_email_unique" UNIQUE("email")
);
--> statement-breakpoint
CREATE TABLE "bewerb" (
	"id" serial PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"veranstalter" text DEFAULT '' NOT NULL,
	"erstellt_am" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "ereignis" (
	"id" serial PRIMARY KEY NOT NULL,
	"uid" text NOT NULL,
	"zeit" timestamp with time zone DEFAULT now() NOT NULL,
	"benutzer" text DEFAULT '' NOT NULL,
	"rolle" text DEFAULT '' NOT NULL,
	"typ" text NOT NULL,
	"text" text NOT NULL,
	"daten" jsonb,
	CONSTRAINT "ereignis_uid_unique" UNIQUE("uid")
);
--> statement-breakpoint
CREATE TABLE "gruppe" (
	"id" serial PRIMARY KEY NOT NULL,
	"runde_id" integer NOT NULL,
	"name" text NOT NULL,
	"reihenfolge" integer DEFAULT 0 NOT NULL,
	"halbzeit" integer DEFAULT 5 NOT NULL,
	"halbzeitpause" integer DEFAULT 2 NOT NULL,
	"pause_nach_spiel" integer DEFAULT 2 NOT NULL,
	"feld" text DEFAULT 'auto' NOT NULL,
	"zyklus" text
);
--> statement-breakpoint
CREATE TABLE "gruppe_mannschaft" (
	"gruppe_id" integer NOT NULL,
	"mannschaft_id" integer NOT NULL,
	CONSTRAINT "gruppe_mannschaft_gruppe_id_mannschaft_id_pk" PRIMARY KEY("gruppe_id","mannschaft_id")
);
--> statement-breakpoint
CREATE TABLE "mannschaft" (
	"id" serial PRIMARY KEY NOT NULL,
	"bewerb_id" integer NOT NULL,
	"name" text NOT NULL,
	"kurz" text DEFAULT '' NOT NULL
);
--> statement-breakpoint
CREATE TABLE "pausenblock" (
	"id" serial PRIMARY KEY NOT NULL,
	"runde_id" integer NOT NULL,
	"bezeichnung" text NOT NULL,
	"beginn" text NOT NULL,
	"dauer" integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE "runde" (
	"id" serial PRIMARY KEY NOT NULL,
	"bewerb_id" integer NOT NULL,
	"nr" integer NOT NULL,
	"ort" text NOT NULL,
	"datum" text NOT NULL,
	"beginn" text DEFAULT '09:00' NOT NULL,
	"felder" integer DEFAULT 1 NOT NULL,
	"pause_gruppenwechsel" integer DEFAULT 5 NOT NULL,
	"tore_nichtantreten" integer DEFAULT 5 NOT NULL
);
--> statement-breakpoint
CREATE TABLE "spiel" (
	"id" serial PRIMARY KEY NOT NULL,
	"gruppe_id" integer NOT NULL,
	"nr" integer NOT NULL,
	"heim_id" integer NOT NULL,
	"gast_id" integer NOT NULL,
	"feld" integer DEFAULT 1 NOT NULL,
	"start" integer DEFAULT 0 NOT NULL,
	"status" text DEFAULT 'geplant' NOT NULL,
	"tore_heim" integer DEFAULT 0 NOT NULL,
	"tore_gast" integer DEFAULT 0 NOT NULL,
	"gestrichen" boolean DEFAULT false NOT NULL,
	"nicht_angetreten" text
);
--> statement-breakpoint
ALTER TABLE "gruppe" ADD CONSTRAINT "gruppe_runde_id_runde_id_fk" FOREIGN KEY ("runde_id") REFERENCES "public"."runde"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "gruppe_mannschaft" ADD CONSTRAINT "gruppe_mannschaft_gruppe_id_gruppe_id_fk" FOREIGN KEY ("gruppe_id") REFERENCES "public"."gruppe"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "gruppe_mannschaft" ADD CONSTRAINT "gruppe_mannschaft_mannschaft_id_mannschaft_id_fk" FOREIGN KEY ("mannschaft_id") REFERENCES "public"."mannschaft"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "mannschaft" ADD CONSTRAINT "mannschaft_bewerb_id_bewerb_id_fk" FOREIGN KEY ("bewerb_id") REFERENCES "public"."bewerb"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pausenblock" ADD CONSTRAINT "pausenblock_runde_id_runde_id_fk" FOREIGN KEY ("runde_id") REFERENCES "public"."runde"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "runde" ADD CONSTRAINT "runde_bewerb_id_bewerb_id_fk" FOREIGN KEY ("bewerb_id") REFERENCES "public"."bewerb"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "spiel" ADD CONSTRAINT "spiel_gruppe_id_gruppe_id_fk" FOREIGN KEY ("gruppe_id") REFERENCES "public"."gruppe"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "spiel" ADD CONSTRAINT "spiel_heim_id_mannschaft_id_fk" FOREIGN KEY ("heim_id") REFERENCES "public"."mannschaft"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "spiel" ADD CONSTRAINT "spiel_gast_id_mannschaft_id_fk" FOREIGN KEY ("gast_id") REFERENCES "public"."mannschaft"("id") ON DELETE no action ON UPDATE no action;