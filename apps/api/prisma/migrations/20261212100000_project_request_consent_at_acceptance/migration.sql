ALTER TABLE "ProjectConnectionRequest"
  ALTER COLUMN "consentedAt" DROP NOT NULL,
  ALTER COLUMN "consentedAt" DROP DEFAULT;
