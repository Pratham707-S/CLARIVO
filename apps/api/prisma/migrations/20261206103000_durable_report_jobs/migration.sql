CREATE TYPE "ReportJobStatus" AS ENUM ('PENDING', 'RUNNING', 'SUCCEEDED', 'RETRYABLE_FAILED', 'FAILED');
CREATE TABLE "ReportJob" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "sourceVersion" INTEGER NOT NULL,
    "status" "ReportJobStatus" NOT NULL DEFAULT 'PENDING',
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "maxAttempts" INTEGER NOT NULL DEFAULT 3,
    "nextAttemptAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lockedAt" TIMESTAMP(3),
    "errorCode" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "completedAt" TIMESTAMP(3),
    CONSTRAINT "ReportJob_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "ReportJob_projectId_sourceVersion_key" ON "ReportJob"("projectId", "sourceVersion");
CREATE INDEX "ReportJob_status_nextAttemptAt_idx" ON "ReportJob"("status", "nextAttemptAt");
ALTER TABLE "ReportJob" ADD CONSTRAINT "ReportJob_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;
