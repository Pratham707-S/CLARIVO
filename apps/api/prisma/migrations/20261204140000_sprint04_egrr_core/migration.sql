CREATE TYPE "ReviewDecision" AS ENUM ('PENDING', 'APPROVED', 'REJECTED');
CREATE TYPE "DependencyStatus" AS ENUM ('PROPOSED', 'VALIDATED', 'REJECTED');
CREATE TYPE "DependencySource" AS ENUM ('AI', 'HUMAN');
CREATE TYPE "ConflictStatus" AS ENUM ('OPEN', 'RESOLVED', 'DISMISSED');
CREATE TYPE "BlockerStatus" AS ENUM ('OPEN', 'RESOLVED');

ALTER TABLE "Clarification" ADD COLUMN "requirementId" TEXT;
ALTER TABLE "Requirement" ADD COLUMN "version" INTEGER NOT NULL DEFAULT 1;
ALTER TABLE "RequirementEvidence" ADD COLUMN "version" INTEGER NOT NULL DEFAULT 1;
DROP INDEX "RequirementEvidence_requirementId_idx";

CREATE TABLE "RequirementVersion" (
  "id" TEXT NOT NULL,
  "requirementId" TEXT NOT NULL,
  "version" INTEGER NOT NULL,
  "description" TEXT NOT NULL,
  "classification" "RequirementClassification" NOT NULL,
  "validationStatus" "RequirementValidationStatus" NOT NULL,
  "approvalStatus" "RequirementApprovalStatus" NOT NULL,
  "snapshot" JSONB NOT NULL,
  "decision" "ReviewDecision" NOT NULL DEFAULT 'PENDING',
  "createdByUserId" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "RequirementVersion_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "RequirementConflict" (
  "id" TEXT NOT NULL,
  "projectId" TEXT NOT NULL,
  "requirementId" TEXT,
  "firstMessageId" TEXT NOT NULL,
  "secondMessageId" TEXT NOT NULL,
  "description" TEXT NOT NULL,
  "status" "ConflictStatus" NOT NULL DEFAULT 'OPEN',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "resolvedAt" TIMESTAMP(3),
  CONSTRAINT "RequirementConflict_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "RequirementDependency" (
  "id" TEXT NOT NULL,
  "projectId" TEXT NOT NULL,
  "fromRequirementId" TEXT NOT NULL,
  "toRequirementId" TEXT,
  "description" TEXT NOT NULL,
  "status" "DependencyStatus" NOT NULL DEFAULT 'PROPOSED',
  "source" "DependencySource" NOT NULL,
  "createdByUserId" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "validatedAt" TIMESTAMP(3),
  CONSTRAINT "RequirementDependency_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "ProjectBlocker" (
  "id" TEXT NOT NULL,
  "projectId" TEXT NOT NULL,
  "requirementId" TEXT,
  "conflictId" TEXT,
  "kind" TEXT NOT NULL,
  "description" TEXT NOT NULL,
  "status" "BlockerStatus" NOT NULL DEFAULT 'OPEN',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "resolvedAt" TIMESTAMP(3),
  CONSTRAINT "ProjectBlocker_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "RequirementVersion_requirementId_createdAt_idx" ON "RequirementVersion"("requirementId", "createdAt");
CREATE UNIQUE INDEX "RequirementVersion_requirementId_version_key" ON "RequirementVersion"("requirementId", "version");
CREATE INDEX "RequirementConflict_projectId_status_idx" ON "RequirementConflict"("projectId", "status");
CREATE INDEX "RequirementDependency_projectId_status_idx" ON "RequirementDependency"("projectId", "status");
CREATE INDEX "RequirementDependency_fromRequirementId_idx" ON "RequirementDependency"("fromRequirementId");
CREATE INDEX "RequirementDependency_toRequirementId_idx" ON "RequirementDependency"("toRequirementId");
CREATE INDEX "ProjectBlocker_projectId_status_idx" ON "ProjectBlocker"("projectId", "status");
CREATE INDEX "RequirementEvidence_requirementId_version_idx" ON "RequirementEvidence"("requirementId", "version");

ALTER TABLE "Clarification" ADD CONSTRAINT "Clarification_requirementId_fkey" FOREIGN KEY ("requirementId") REFERENCES "Requirement"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "RequirementVersion" ADD CONSTRAINT "RequirementVersion_requirementId_fkey" FOREIGN KEY ("requirementId") REFERENCES "Requirement"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "RequirementConflict" ADD CONSTRAINT "RequirementConflict_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "RequirementConflict" ADD CONSTRAINT "RequirementConflict_requirementId_fkey" FOREIGN KEY ("requirementId") REFERENCES "Requirement"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "RequirementConflict" ADD CONSTRAINT "RequirementConflict_firstMessageId_fkey" FOREIGN KEY ("firstMessageId") REFERENCES "SourceMessage"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "RequirementConflict" ADD CONSTRAINT "RequirementConflict_secondMessageId_fkey" FOREIGN KEY ("secondMessageId") REFERENCES "SourceMessage"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "RequirementDependency" ADD CONSTRAINT "RequirementDependency_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "RequirementDependency" ADD CONSTRAINT "RequirementDependency_fromRequirementId_fkey" FOREIGN KEY ("fromRequirementId") REFERENCES "Requirement"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "RequirementDependency" ADD CONSTRAINT "RequirementDependency_toRequirementId_fkey" FOREIGN KEY ("toRequirementId") REFERENCES "Requirement"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ProjectBlocker" ADD CONSTRAINT "ProjectBlocker_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;
