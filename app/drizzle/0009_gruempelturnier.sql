ALTER TABLE "spiel" ALTER COLUMN "heim_id" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "spiel" ALTER COLUMN "gast_id" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "bewerb" ADD COLUMN "art" text DEFAULT 'radball' NOT NULL;--> statement-breakpoint
ALTER TABLE "gruppe" ADD COLUMN "halbzeiten" integer DEFAULT 2 NOT NULL;--> statement-breakpoint
ALTER TABLE "gruppe" ADD COLUMN "art" text DEFAULT 'gruppe' NOT NULL;--> statement-breakpoint
ALTER TABLE "gruppe" ADD COLUMN "kategorie" text;--> statement-breakpoint
ALTER TABLE "gruppe" ADD COLUMN "fruehestens" text;--> statement-breakpoint
ALTER TABLE "gruppe" ADD COLUMN "modus" text;--> statement-breakpoint
ALTER TABLE "gruppe" ADD COLUMN "golden_goal" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "spiel" ADD COLUMN "bezeichnung" text;--> statement-breakpoint
ALTER TABLE "spiel" ADD COLUMN "heim_quelle" text;--> statement-breakpoint
ALTER TABLE "spiel" ADD COLUMN "gast_quelle" text;--> statement-breakpoint
ALTER TABLE "spiel" ADD COLUMN "heim_fest" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "spiel" ADD COLUMN "gast_fest" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "spiel" ADD COLUMN "entscheidung" text;--> statement-breakpoint
ALTER TABLE "spiel" ADD COLUMN "vierer_heim" integer;--> statement-breakpoint
ALTER TABLE "spiel" ADD COLUMN "vierer_gast" integer;