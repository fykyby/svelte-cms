ALTER TABLE "cms"."media" ADD COLUMN "folder" uuid;--> statement-breakpoint
UPDATE "cms"."media" SET "folder" = "id";--> statement-breakpoint
ALTER TABLE "cms"."media" ALTER COLUMN "folder" SET NOT NULL;
