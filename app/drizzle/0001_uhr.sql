CREATE TABLE "spielereignis" (
	"id" serial PRIMARY KEY NOT NULL,
	"spiel_id" integer NOT NULL,
	"art" text NOT NULL,
	"seite" text NOT NULL,
	"detail" text,
	"halbzeit" integer NOT NULL,
	"spielzeit_ms" integer NOT NULL,
	"zeit" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "spiel" ADD COLUMN "phase" text DEFAULT 'geplant' NOT NULL;--> statement-breakpoint
ALTER TABLE "spiel" ADD COLUMN "gelaufen_ms" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "spiel" ADD COLUMN "laeuft_seit" bigint;--> statement-breakpoint
ALTER TABLE "spiel" ADD COLUMN "pause_seit" bigint;--> statement-breakpoint
ALTER TABLE "spiel" ADD COLUMN "anpfiff" bigint;--> statement-breakpoint
ALTER TABLE "spiel" ADD COLUMN "abpfiff" bigint;--> statement-breakpoint
ALTER TABLE "spielereignis" ADD CONSTRAINT "spielereignis_spiel_id_spiel_id_fk" FOREIGN KEY ("spiel_id") REFERENCES "public"."spiel"("id") ON DELETE cascade ON UPDATE no action;