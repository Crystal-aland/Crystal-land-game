CREATE TABLE "security_alerts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"kind" text NOT NULL,
	"severity" text DEFAULT 'info' NOT NULL,
	"title" text NOT NULL,
	"detail" text DEFAULT '' NOT NULL,
	"actor_email" text,
	"ip" text,
	"path" text,
	"metadata" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"email_status" text DEFAULT 'skipped' NOT NULL,
	"email_error" text,
	"acknowledged_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "security_alerts_created_idx" ON "security_alerts" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "security_alerts_kind_idx" ON "security_alerts" USING btree ("kind");