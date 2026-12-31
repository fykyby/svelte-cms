ALTER TABLE "cms"."items" ADD COLUMN "published_changed_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "cms"."site_settings" ADD COLUMN "indexed" boolean DEFAULT true NOT NULL;