ALTER TABLE "ereignis" ADD COLUMN "offen" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "spiel" ADD COLUMN "rev" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "spiel" ADD COLUMN "basis_rev" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
-- Änderungszähler: jede Änderung an einem Spiel zählt rev hoch. Beim Abgleich des Hallen-Laptops
-- (Einstellung radball.abgleich = 'ja' in der Transaktion) bleibt der Zähler, wie er vom Server kommt.
CREATE OR REPLACE FUNCTION spiel_rev() RETURNS trigger AS $$
BEGIN
	IF coalesce(current_setting('radball.abgleich', true), '') = 'ja' THEN
		RETURN NEW;
	END IF;
	NEW.rev := OLD.rev + 1;
	RETURN NEW;
END
$$ LANGUAGE plpgsql;
--> statement-breakpoint
CREATE TRIGGER spiel_rev BEFORE UPDATE ON spiel FOR EACH ROW EXECUTE FUNCTION spiel_rev();
--> statement-breakpoint
-- Tore und Strafen ändern das Spiel ebenfalls (auch wenn nur ein Ereignis dazukommt oder wegfällt).
CREATE OR REPLACE FUNCTION spielereignis_rev() RETURNS trigger AS $$
BEGIN
	IF coalesce(current_setting('radball.abgleich', true), '') = 'ja' THEN
		RETURN NULL;
	END IF;
	UPDATE spiel SET rev = rev + 1 WHERE id = COALESCE(NEW.spiel_id, OLD.spiel_id);
	RETURN NULL;
END
$$ LANGUAGE plpgsql;
--> statement-breakpoint
CREATE TRIGGER spielereignis_rev AFTER INSERT OR DELETE ON spielereignis FOR EACH ROW EXECUTE FUNCTION spielereignis_rev();
