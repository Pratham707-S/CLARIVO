-- CreateEnum
CREATE TYPE "ReadinessStatus" AS ENUM ('READY', 'NEEDS_REVIEW', 'BLOCKED');

-- CreateEnum
CREATE TYPE "AgreementStatus" AS ENUM ('PENDING', 'PARTIALLY_APPROVED', 'APPROVED', 'REJECTED', 'INVALIDATED');

-- CreateEnum
CREATE TYPE "AgreementParty" AS ENUM ('CLIENT', 'DEVELOPER');

-- CreateEnum
CREATE TYPE "AgreementDecision" AS ENUM ('APPROVED', 'REJECTED');

-- CreateTable
CREATE TABLE "ReadinessEvaluation" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "status" "ReadinessStatus" NOT NULL,
    "checks" JSONB NOT NULL,
    "blockingRequirementIds" JSONB NOT NULL,
    "recommendedActions" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ReadinessEvaluation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BriefSnapshot" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "content" JSONB NOT NULL,
    "contentHash" TEXT NOT NULL,
    "createdByUserId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "BriefSnapshot_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ProjectAgreement" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "snapshotId" TEXT NOT NULL,
    "status" "AgreementStatus" NOT NULL DEFAULT 'PENDING',
    "clientUserId" TEXT,
    "developerUserId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ProjectAgreement_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AgreementDecisionRecord" (
    "id" TEXT NOT NULL,
    "agreementId" TEXT NOT NULL,
    "party" "AgreementParty" NOT NULL,
    "decision" "AgreementDecision" NOT NULL,
    "snapshotVersion" INTEGER NOT NULL,
    "reason" TEXT,
    "actorId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AgreementDecisionRecord_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ReadinessEvaluation_projectId_createdAt_idx" ON "ReadinessEvaluation"("projectId", "createdAt");

-- CreateIndex
CREATE INDEX "BriefSnapshot_projectId_createdAt_idx" ON "BriefSnapshot"("projectId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "BriefSnapshot_projectId_version_key" ON "BriefSnapshot"("projectId", "version");

-- CreateIndex
CREATE UNIQUE INDEX "BriefSnapshot_projectId_contentHash_key" ON "BriefSnapshot"("projectId", "contentHash");

-- CreateIndex
CREATE UNIQUE INDEX "ProjectAgreement_snapshotId_key" ON "ProjectAgreement"("snapshotId");

-- CreateIndex
CREATE INDEX "ProjectAgreement_projectId_status_idx" ON "ProjectAgreement"("projectId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "ProjectAgreement_projectId_snapshotId_key" ON "ProjectAgreement"("projectId", "snapshotId");

-- CreateIndex
CREATE INDEX "AgreementDecisionRecord_agreementId_party_createdAt_idx" ON "AgreementDecisionRecord"("agreementId", "party", "createdAt");

-- AddForeignKey
ALTER TABLE "ReadinessEvaluation" ADD CONSTRAINT "ReadinessEvaluation_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BriefSnapshot" ADD CONSTRAINT "BriefSnapshot_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProjectAgreement" ADD CONSTRAINT "ProjectAgreement_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProjectAgreement" ADD CONSTRAINT "ProjectAgreement_snapshotId_fkey" FOREIGN KEY ("snapshotId") REFERENCES "BriefSnapshot"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AgreementDecisionRecord" ADD CONSTRAINT "AgreementDecisionRecord_agreementId_fkey" FOREIGN KEY ("agreementId") REFERENCES "ProjectAgreement"("id") ON DELETE CASCADE ON UPDATE CASCADE;
