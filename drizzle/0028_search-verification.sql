CREATE TABLE "cms"."search_verification" (
	"id" integer PRIMARY KEY DEFAULT 1 NOT NULL,
	"account" text NOT NULL,
	"property" text NOT NULL,
	"code" text,
	"verified_at" timestamp with time zone,
	CONSTRAINT "search_verification_single_row" CHECK ("cms"."search_verification"."id" = 1)
);
