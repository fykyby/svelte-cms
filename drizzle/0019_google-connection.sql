CREATE TABLE "cms"."google_connection" (
	"id" integer PRIMARY KEY DEFAULT 1 NOT NULL,
	"account" text NOT NULL,
	"token" text NOT NULL,
	"property" text,
	CONSTRAINT "google_connection_single_row" CHECK ("cms"."google_connection"."id" = 1)
);
