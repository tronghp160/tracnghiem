ALTER TABLE "session_answers" ALTER COLUMN "is_correct" DROP DEFAULT;--> statement-breakpoint
ALTER TABLE "session_answers" ALTER COLUMN "is_correct" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "session_answers" ADD COLUMN "slot" integer;--> statement-breakpoint
ALTER TABLE "session_answers" ADD COLUMN "flagged" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "session_answers" ADD COLUMN "checked" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "study_sessions" ADD COLUMN "attempt_number" integer;--> statement-breakpoint
ALTER TABLE "study_sessions" ADD COLUMN "title" text;--> statement-breakpoint
ALTER TABLE "study_sessions" ADD COLUMN "questions_per_page" integer DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE "study_sessions" ADD COLUMN "current_page" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "study_sessions" ADD COLUMN "points_per_question" numeric(6, 2) DEFAULT '1.00' NOT NULL;--> statement-breakpoint
ALTER TABLE "study_sessions" ADD COLUMN "state" text DEFAULT 'in_progress' NOT NULL;--> statement-breakpoint
ALTER TABLE "study_sessions" ADD COLUMN "score_on_10" numeric(5, 2);