ALTER TABLE "profiles" RENAME COLUMN "gems" TO "white_gems";--> statement-breakpoint
ALTER TABLE "profiles" ADD COLUMN "black_gems" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "profiles" ADD COLUMN "green_gems" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "gem_transactions" ADD COLUMN "color" text DEFAULT 'white' NOT NULL;--> statement-breakpoint
ALTER TABLE "purchases" ADD COLUMN "gem_color" text DEFAULT 'white' NOT NULL;
