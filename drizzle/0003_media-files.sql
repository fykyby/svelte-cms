ALTER TABLE "cms"."media" ALTER COLUMN "width" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "cms"."media" ALTER COLUMN "height" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "cms"."media" ALTER COLUMN "widths" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "cms"."media" ADD COLUMN "type" text DEFAULT 'image/webp' NOT NULL;--> statement-breakpoint
ALTER TABLE "cms"."media" ADD COLUMN "key_name" text;--> statement-breakpoint
ALTER TABLE "cms"."media" ADD COLUMN "file_name" text;