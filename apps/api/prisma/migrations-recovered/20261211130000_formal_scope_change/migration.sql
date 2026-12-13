ALTER TABLE "ScopeChangeRequest"
  ADD COLUMN "affectedRequirementId" TEXT,
  ADD COLUMN "sourceMessageId" TEXT;

CREATE UNIQUE INDEX "ScopeChangeRequest_sourceMessageId_key"
  ON "ScopeChangeRequest"("sourceMessageId");

ALTER TABLE "ScopeChangeRequest"
  ADD CONSTRAINT "ScopeChangeRequest_affectedRequirementId_fkey"
    FOREIGN KEY ("affectedRequirementId") REFERENCES "Requirement"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  ADD CONSTRAINT "ScopeChangeRequest_sourceMessageId_fkey"
    FOREIGN KEY ("sourceMessageId") REFERENCES "SourceMessage"("id") ON DELETE SET NULL ON UPDATE CASCADE;
