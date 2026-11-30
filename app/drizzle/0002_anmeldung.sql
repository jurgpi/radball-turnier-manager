CREATE TABLE "sitzung" (
	"id" text PRIMARY KEY NOT NULL,
	"benutzer_id" integer NOT NULL,
	"ablauf" timestamp with time zone NOT NULL
);
--> statement-breakpoint
ALTER TABLE "benutzer" ADD COLUMN "angelegt" timestamp with time zone DEFAULT now() NOT NULL;--> statement-breakpoint
ALTER TABLE "benutzer" ADD COLUMN "letzte_anmeldung" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "sitzung" ADD CONSTRAINT "sitzung_benutzer_id_benutzer_id_fk" FOREIGN KEY ("benutzer_id") REFERENCES "public"."benutzer"("id") ON DELETE cascade ON UPDATE no action;