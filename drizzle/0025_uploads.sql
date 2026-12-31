ALTER TABLE "cms"."media" ADD COLUMN "upload" boolean DEFAULT false NOT NULL;--> statement-breakpoint
UPDATE "cms"."media" SET "upload" = true WHERE "private";