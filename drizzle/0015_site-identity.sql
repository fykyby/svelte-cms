ALTER TABLE "cms"."site_settings" ADD COLUMN "block_ai_training" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "cms"."site_settings" ADD COLUMN "identity" jsonb;--> statement-breakpoint
ALTER TABLE "cms"."site_settings" ADD COLUMN "logo" uuid;--> statement-breakpoint
ALTER TABLE "cms"."site_settings" ADD COLUMN "share_image" uuid;--> statement-breakpoint
ALTER TABLE "cms"."site_settings" ADD COLUMN "google_verification" text;--> statement-breakpoint
ALTER TABLE "cms"."site_settings" ADD COLUMN "bing_verification" text;--> statement-breakpoint
ALTER TABLE "cms"."site_settings" ADD CONSTRAINT "site_settings_logo_media_id_fk" FOREIGN KEY ("logo") REFERENCES "cms"."media"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cms"."site_settings" ADD CONSTRAINT "site_settings_share_image_media_id_fk" FOREIGN KEY ("share_image") REFERENCES "cms"."media"("id") ON DELETE set null ON UPDATE no action;