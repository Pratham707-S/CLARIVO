-- Secure capability-bound website intake links and interview sessions.
CREATE TABLE "IntakeLink" (
    "id" TEXT NOT NULL,
    "ownerUserId" TEXT NOT NULL,
    "projectId" TEXT,
    "tokenHash" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3),
    "revokedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "IntakeLink_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "IntakeSession" (
    "id" TEXT NOT NULL,
    "intakeLinkId" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "interviewSessionId" TEXT NOT NULL,
    "sessionTokenHash" TEXT NOT NULL,
    "idempotencyKey" TEXT NOT NULL,
    "requestHash" TEXT NOT NULL,
    "revokedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "IntakeSession_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "IntakeLink_tokenHash_key" ON "IntakeLink"("tokenHash");
CREATE INDEX "IntakeLink_ownerUserId_revokedAt_idx" ON "IntakeLink"("ownerUserId", "revokedAt");
CREATE INDEX "IntakeLink_projectId_revokedAt_idx" ON "IntakeLink"("projectId", "revokedAt");
CREATE UNIQUE INDEX "IntakeSession_interviewSessionId_key" ON "IntakeSession"("interviewSessionId");
CREATE UNIQUE INDEX "IntakeSession_sessionTokenHash_key" ON "IntakeSession"("sessionTokenHash");
CREATE INDEX "IntakeSession_projectId_createdAt_idx" ON "IntakeSession"("projectId", "createdAt");
CREATE INDEX "IntakeSession_intakeLinkId_createdAt_idx" ON "IntakeSession"("intakeLinkId", "createdAt");
CREATE UNIQUE INDEX "IntakeSession_intakeLinkId_idempotencyKey_key" ON "IntakeSession"("intakeLinkId", "idempotencyKey");

ALTER TABLE "IntakeLink" ADD CONSTRAINT "IntakeLink_ownerUserId_fkey"
  FOREIGN KEY ("ownerUserId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "IntakeLink" ADD CONSTRAINT "IntakeLink_projectId_fkey"
  FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "IntakeSession" ADD CONSTRAINT "IntakeSession_intakeLinkId_fkey"
  FOREIGN KEY ("intakeLinkId") REFERENCES "IntakeLink"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "IntakeSession" ADD CONSTRAINT "IntakeSession_projectId_fkey"
  FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "IntakeSession" ADD CONSTRAINT "IntakeSession_interviewSessionId_fkey"
  FOREIGN KEY ("interviewSessionId") REFERENCES "InterviewSession"("id") ON DELETE CASCADE ON UPDATE CASCADE;
