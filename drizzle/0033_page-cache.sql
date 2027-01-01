CREATE TABLE "cms"."live_version" (
	"id" integer PRIMARY KEY DEFAULT 1 NOT NULL,
	"version" bigint DEFAULT 1 NOT NULL,
	"changed_in" text,
	CONSTRAINT "live_version_single_row" CHECK ("cms"."live_version"."id" = 1)
);
--> statement-breakpoint
ALTER TABLE "cms"."site_settings" ADD COLUMN "cache_pages" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "cms"."site_settings" ADD COLUMN "cache_seconds" integer DEFAULT 60 NOT NULL;
--> statement-breakpoint
INSERT INTO "cms"."live_version" DEFAULT VALUES;
--> statement-breakpoint
-- Raise the version when the transaction commits, so that nobody waits for its row longer than that.
CREATE FUNCTION "cms"."raise_live_version"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
	UPDATE "cms"."live_version"
	SET "version" = "version" + 1, "changed_in" = pg_current_xact_id()::text
	WHERE "changed_in" IS DISTINCT FROM pg_current_xact_id()::text;
	RETURN NULL;
END;
$$;
--> statement-breakpoint
CREATE CONSTRAINT TRIGGER "live_version_insert" AFTER INSERT ON "cms"."pages"
	DEFERRABLE INITIALLY DEFERRED FOR EACH ROW
	WHEN (NEW."published" IS NOT NULL)
	EXECUTE FUNCTION "cms"."raise_live_version"();
--> statement-breakpoint
CREATE CONSTRAINT TRIGGER "live_version_delete" AFTER DELETE ON "cms"."pages"
	DEFERRABLE INITIALLY DEFERRED FOR EACH ROW
	WHEN (OLD."published" IS NOT NULL)
	EXECUTE FUNCTION "cms"."raise_live_version"();
--> statement-breakpoint
CREATE CONSTRAINT TRIGGER "live_version_update" AFTER UPDATE ON "cms"."pages"
	DEFERRABLE INITIALLY DEFERRED FOR EACH ROW
	WHEN ((OLD."published" IS NOT NULL OR NEW."published" IS NOT NULL)
		AND (OLD."published", OLD."path", OLD."published_at") IS DISTINCT FROM (NEW."published", NEW."path", NEW."published_at"))
	EXECUTE FUNCTION "cms"."raise_live_version"();
--> statement-breakpoint
CREATE CONSTRAINT TRIGGER "live_version_insert" AFTER INSERT ON "cms"."items"
	DEFERRABLE INITIALLY DEFERRED FOR EACH ROW
	WHEN (NEW."published" IS NOT NULL)
	EXECUTE FUNCTION "cms"."raise_live_version"();
--> statement-breakpoint
CREATE CONSTRAINT TRIGGER "live_version_delete" AFTER DELETE ON "cms"."items"
	DEFERRABLE INITIALLY DEFERRED FOR EACH ROW
	WHEN (OLD."published" IS NOT NULL)
	EXECUTE FUNCTION "cms"."raise_live_version"();
--> statement-breakpoint
CREATE CONSTRAINT TRIGGER "live_version_update" AFTER UPDATE ON "cms"."items"
	DEFERRABLE INITIALLY DEFERRED FOR EACH ROW
	WHEN ((OLD."published" IS NOT NULL OR NEW."published" IS NOT NULL)
		AND (OLD."published", OLD."slug", OLD."owner", OLD."published_changed_at") IS DISTINCT FROM (NEW."published", NEW."slug", NEW."owner", NEW."published_changed_at"))
	EXECUTE FUNCTION "cms"."raise_live_version"();
--> statement-breakpoint
CREATE CONSTRAINT TRIGGER "live_version_insert" AFTER INSERT ON "cms"."shared_blocks"
	DEFERRABLE INITIALLY DEFERRED FOR EACH ROW
	WHEN (NEW."published" IS NOT NULL)
	EXECUTE FUNCTION "cms"."raise_live_version"();
--> statement-breakpoint
CREATE CONSTRAINT TRIGGER "live_version_delete" AFTER DELETE ON "cms"."shared_blocks"
	DEFERRABLE INITIALLY DEFERRED FOR EACH ROW
	WHEN (OLD."published" IS NOT NULL)
	EXECUTE FUNCTION "cms"."raise_live_version"();
--> statement-breakpoint
CREATE CONSTRAINT TRIGGER "live_version_update" AFTER UPDATE ON "cms"."shared_blocks"
	DEFERRABLE INITIALLY DEFERRED FOR EACH ROW
	WHEN ((OLD."published" IS NOT NULL OR NEW."published" IS NOT NULL)
		AND (OLD."published") IS DISTINCT FROM (NEW."published"))
	EXECUTE FUNCTION "cms"."raise_live_version"();
--> statement-breakpoint
CREATE CONSTRAINT TRIGGER "live_version_insert" AFTER INSERT ON "cms"."layouts"
	DEFERRABLE INITIALLY DEFERRED FOR EACH ROW
	WHEN (NEW."published" IS NOT NULL)
	EXECUTE FUNCTION "cms"."raise_live_version"();
--> statement-breakpoint
CREATE CONSTRAINT TRIGGER "live_version_delete" AFTER DELETE ON "cms"."layouts"
	DEFERRABLE INITIALLY DEFERRED FOR EACH ROW
	WHEN (OLD."published" IS NOT NULL)
	EXECUTE FUNCTION "cms"."raise_live_version"();
--> statement-breakpoint
CREATE CONSTRAINT TRIGGER "live_version_update" AFTER UPDATE ON "cms"."layouts"
	DEFERRABLE INITIALLY DEFERRED FOR EACH ROW
	WHEN ((OLD."published" IS NOT NULL OR NEW."published" IS NOT NULL)
		AND (OLD."published") IS DISTINCT FROM (NEW."published"))
	EXECUTE FUNCTION "cms"."raise_live_version"();
--> statement-breakpoint
CREATE CONSTRAINT TRIGGER "live_version_update_delete" AFTER UPDATE OR DELETE ON "cms"."media"
	DEFERRABLE INITIALLY DEFERRED FOR EACH ROW
	EXECUTE FUNCTION "cms"."raise_live_version"();
--> statement-breakpoint
CREATE CONSTRAINT TRIGGER "live_version_insert_update_delete" AFTER INSERT OR UPDATE OR DELETE ON "cms"."site_settings"
	DEFERRABLE INITIALLY DEFERRED FOR EACH ROW
	EXECUTE FUNCTION "cms"."raise_live_version"();
--> statement-breakpoint
CREATE CONSTRAINT TRIGGER "live_version_insert_update_delete" AFTER INSERT OR UPDATE OR DELETE ON "cms"."search_verification"
	DEFERRABLE INITIALLY DEFERRED FOR EACH ROW
	EXECUTE FUNCTION "cms"."raise_live_version"();
