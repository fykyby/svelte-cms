ALTER TABLE "cms"."site_settings" ADD COLUMN "maintenance" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "cms"."site_settings" ADD COLUMN "maintenance_title" text;--> statement-breakpoint
ALTER TABLE "cms"."site_settings" ADD COLUMN "maintenance_text" text;