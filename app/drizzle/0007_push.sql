CREATE TABLE "push_abo" (
	"id" serial PRIMARY KEY NOT NULL,
	"endpoint" text NOT NULL,
	"p256dh" text NOT NULL,
	"auth" text NOT NULL,
	"mannschaften" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"geaendert" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "push_abo_endpoint_unique" UNIQUE("endpoint")
);
--> statement-breakpoint
CREATE TABLE "push_gesendet" (
	"abo_id" integer NOT NULL,
	"spiel_id" integer NOT NULL,
	"zeit" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "push_gesendet_abo_id_spiel_id_pk" PRIMARY KEY("abo_id","spiel_id")
);
--> statement-breakpoint
ALTER TABLE "push_gesendet" ADD CONSTRAINT "push_gesendet_abo_id_push_abo_id_fk" FOREIGN KEY ("abo_id") REFERENCES "public"."push_abo"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "push_gesendet" ADD CONSTRAINT "push_gesendet_spiel_id_spiel_id_fk" FOREIGN KEY ("spiel_id") REFERENCES "public"."spiel"("id") ON DELETE cascade ON UPDATE no action;