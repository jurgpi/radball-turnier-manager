CREATE TABLE "rollen_pin" (
	"rolle" text PRIMARY KEY NOT NULL,
	"hash" text NOT NULL,
	"geaendert" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "sitzung" ALTER COLUMN "benutzer_id" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "sitzung" ADD COLUMN "pin_name" text;--> statement-breakpoint
ALTER TABLE "sitzung" ADD COLUMN "pin_rolle" text;--> statement-breakpoint
ALTER TABLE "sitzung" ADD COLUMN "pin_stand" timestamp with time zone;