-- Keep the legacy deadline as recorded. Its source cannot be inferred from its format.
ALTER TABLE "Order"
  ADD COLUMN "requestedDeadline" TEXT,
  ADD COLUMN "formalDeadline" TEXT;
