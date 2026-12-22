CREATE TABLE "einladung" (
	"id" serial PRIMARY KEY NOT NULL,
	"hash" text NOT NULL,
	"rolle" text NOT NULL,
	"notiz" text DEFAULT '' NOT NULL,
	"erstellt_von" text DEFAULT '' NOT NULL,
	"ablauf" timestamp with time zone NOT NULL,
	CONSTRAINT "einladung_hash_unique" UNIQUE("hash")
);
