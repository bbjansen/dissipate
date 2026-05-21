ALTER TABLE "outbox"
  ADD COLUMN "next_retry_at" timestamp with time zone NOT NULL DEFAULT now();
