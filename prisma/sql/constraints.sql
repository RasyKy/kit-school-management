-- Append to the first migration (prisma/migrations/<ts>_init/migration.sql).
-- Prisma cannot express these, so they live in SQL. Services still validate first
-- (friendly errors); these are the last line of defence.

-- Only one current term (SCH-01)
CREATE UNIQUE INDEX "Term_one_current" ON "Term" ("isCurrent") WHERE "isCurrent" = true;
ALTER TABLE "Term" ADD CONSTRAINT "Term_dates" CHECK ("endDate" > "startDate");

-- Session time grid (SCH-04): 07:00-21:00, 15-minute steps, ISO weekday
ALTER TABLE "ClassSession" ADD CONSTRAINT "ClassSession_day" CHECK ("dayOfWeek" BETWEEN 1 AND 7);
ALTER TABLE "ClassSession" ADD CONSTRAINT "ClassSession_grid" CHECK (
  "startMin" >= 420 AND "endMin" <= 1260 AND "endMin" > "startMin"
  AND "startMin" % 15 = 0 AND "endMin" % 15 = 0);
ALTER TABLE "ClassSession" ADD CONSTRAINT "ClassSession_dates" CHECK ("validTo" >= "validFrom");

-- Capacities
ALTER TABLE "Room" ADD CONSTRAINT "Room_capacity" CHECK ("capacity" > 0);
ALTER TABLE "Section" ADD CONSTRAINT "Section_capacity" CHECK ("capacity" > 0);

-- Announcement targeting (PRT-06)
ALTER TABLE "Announcement" ADD CONSTRAINT "Announcement_target" CHECK (
  ("audience" = 'COHORT'  AND "cohortId" IS NOT NULL AND "sectionId" IS NULL) OR
  ("audience" = 'SECTION' AND "sectionId" IS NOT NULL AND "cohortId" IS NULL) OR
  ("audience" IN ('ALL','ROLE_STUDENT','ROLE_TEACHER') AND "cohortId" IS NULL AND "sectionId" IS NULL));

-- Feedback
ALTER TABLE "FeedbackForm" ADD CONSTRAINT "FeedbackForm_window" CHECK ("closesAt" > "opensAt");
ALTER TABLE "FeedbackForm" ADD CONSTRAINT "FeedbackForm_threshold" CHECK ("minResponsesToShow" >= 3);
ALTER TABLE "FeedbackAnswer" ADD CONSTRAINT "FeedbackAnswer_one_value" CHECK (
  num_nonnulls("ratingValue", "boolValue", "textValue") <= 1);
ALTER TABLE "FeedbackAnswer" ADD CONSTRAINT "FeedbackAnswer_rating" CHECK (
  "ratingValue" IS NULL OR "ratingValue" BETWEEN 1 AND 5);
