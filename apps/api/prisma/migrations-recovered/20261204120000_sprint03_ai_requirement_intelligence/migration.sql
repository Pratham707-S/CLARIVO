CREATE TYPE "AnalysisStatus" AS ENUM ('PENDING', 'RUNNING', 'SUCCEEDED', 'FAILED');
CREATE TYPE "RequirementCategory" AS ENUM ('FUNCTIONAL', 'NON_FUNCTIONAL', 'DELIVERABLE');
CREATE TYPE "RequirementClassification" AS ENUM ('CONFIRMED', 'UNCLEAR', 'MISSING', 'SUGGESTED');
CREATE TYPE "RequirementApprovalStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED');
CREATE TYPE "RequirementValidationStatus" AS ENUM ('UNVALIDATED', 'VALID', 'INVALID');
CREATE TYPE "ClarificationStatus" AS ENUM ('OPEN', 'RESOLVED', 'DISMISSED');
CREATE TYPE "ClarificationPriority" AS ENUM ('HIGH', 'MEDIUM', 'LOW');
CREATE TYPE "EvidenceValidationStatus" AS ENUM ('VALID', 'INVALID');

ALTER TABLE "IdempotencyRecord" ADD COLUMN "requestHash" TEXT;

CREATE TABLE "AnalysisRun" (
  "id" TEXT NOT NULL,
  "projectId" TEXT NOT NULL,
  "status" "AnalysisStatus" NOT NULL DEFAULT 'PENDING',
  "model" TEXT NOT NULL,
  "requestHash" TEXT NOT NULL,
  "idempotencyKey" TEXT NOT NULL,
  "activeProjectId" TEXT,
  "errorCode" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "startedAt" TIMESTAMP(3),
  "completedAt" TIMESTAMP(3),
  CONSTRAINT "AnalysisRun_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "Requirement" (
  "id" TEXT NOT NULL,
  "projectId" TEXT NOT NULL,
  "analysisRunId" TEXT NOT NULL,
  "description" TEXT NOT NULL,
  "category" "RequirementCategory" NOT NULL,
  "classification" "RequirementClassification" NOT NULL,
  "approvalStatus" "RequirementApprovalStatus" NOT NULL DEFAULT 'PENDING',
  "validationStatus" "RequirementValidationStatus" NOT NULL DEFAULT 'UNVALIDATED',
  "clarificationStatus" "ClarificationStatus" NOT NULL DEFAULT 'OPEN',
  "unresolvedDecisions" JSONB,
  "dependencyCandidates" JSONB,
  "contradictionCandidates" JSONB,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "Requirement_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "RequirementEvidence" (
  "id" TEXT NOT NULL,
  "requirementId" TEXT NOT NULL,
  "sourceMessageId" TEXT NOT NULL,
  "quotation" TEXT NOT NULL,
  "startOffset" INTEGER NOT NULL,
  "endOffset" INTEGER NOT NULL,
  "sourceContentHash" TEXT NOT NULL,
  "validationStatus" "EvidenceValidationStatus" NOT NULL,
  "semanticSupport" BOOLEAN NOT NULL,
  "validationReason" TEXT,
  CONSTRAINT "RequirementEvidence_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "Clarification" (
  "id" TEXT NOT NULL,
  "projectId" TEXT NOT NULL,
  "analysisRunId" TEXT NOT NULL,
  "question" TEXT NOT NULL,
  "priority" "ClarificationPriority" NOT NULL,
  "status" "ClarificationStatus" NOT NULL DEFAULT 'OPEN',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "Clarification_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "BriefDraft" (
  "id" TEXT NOT NULL,
  "projectId" TEXT NOT NULL,
  "analysisRunId" TEXT,
  "content" JSONB NOT NULL,
  "version" INTEGER NOT NULL DEFAULT 1,
  "manuallyEdited" BOOLEAN NOT NULL DEFAULT false,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "BriefDraft_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "AnalysisRun_activeProjectId_key" ON "AnalysisRun"("activeProjectId");
CREATE INDEX "AnalysisRun_projectId_createdAt_idx" ON "AnalysisRun"("projectId", "createdAt");
CREATE UNIQUE INDEX "AnalysisRun_projectId_idempotencyKey_key" ON "AnalysisRun"("projectId", "idempotencyKey");
CREATE INDEX "Requirement_projectId_createdAt_idx" ON "Requirement"("projectId", "createdAt");
CREATE INDEX "Requirement_analysisRunId_idx" ON "Requirement"("analysisRunId");
CREATE INDEX "RequirementEvidence_requirementId_idx" ON "RequirementEvidence"("requirementId");
CREATE INDEX "RequirementEvidence_sourceMessageId_idx" ON "RequirementEvidence"("sourceMessageId");
CREATE INDEX "Clarification_projectId_status_priority_idx" ON "Clarification"("projectId", "status", "priority");
CREATE UNIQUE INDEX "BriefDraft_projectId_key" ON "BriefDraft"("projectId");

ALTER TABLE "AnalysisRun" ADD CONSTRAINT "AnalysisRun_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "Requirement" ADD CONSTRAINT "Requirement_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "Requirement" ADD CONSTRAINT "Requirement_analysisRunId_fkey" FOREIGN KEY ("analysisRunId") REFERENCES "AnalysisRun"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "RequirementEvidence" ADD CONSTRAINT "RequirementEvidence_requirementId_fkey" FOREIGN KEY ("requirementId") REFERENCES "Requirement"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "RequirementEvidence" ADD CONSTRAINT "RequirementEvidence_sourceMessageId_fkey" FOREIGN KEY ("sourceMessageId") REFERENCES "SourceMessage"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "Clarification" ADD CONSTRAINT "Clarification_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "Clarification" ADD CONSTRAINT "Clarification_analysisRunId_fkey" FOREIGN KEY ("analysisRunId") REFERENCES "AnalysisRun"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "BriefDraft" ADD CONSTRAINT "BriefDraft_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "BriefDraft" ADD CONSTRAINT "BriefDraft_analysisRunId_fkey" FOREIGN KEY ("analysisRunId") REFERENCES "AnalysisRun"("id") ON DELETE SET NULL ON UPDATE CASCADE;
