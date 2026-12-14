-- Improvement 1: private Client projects and explicit project connection requests.
DO $$ BEGIN
  CREATE TYPE "ProjectOrigin" AS ENUM ('DEVELOPER', 'CLIENT');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  CREATE TYPE "ProjectConnectionRequestStatus" AS ENUM ('PENDING', 'ACCEPTED', 'DECLINED', 'CANCELED');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "workspaceName" TEXT;
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "workspaceHandle" TEXT;
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "workspaceDiscoverable" BOOLEAN NOT NULL DEFAULT true;
CREATE UNIQUE INDEX IF NOT EXISTS "User_workspaceHandle_key" ON "User"("workspaceHandle");

ALTER TABLE "Project" ADD COLUMN IF NOT EXISTS "origin" "ProjectOrigin" NOT NULL DEFAULT 'DEVELOPER';
ALTER TABLE "Project" ADD COLUMN IF NOT EXISTS "clientOwnerId" TEXT;
CREATE INDEX IF NOT EXISTS "Project_clientOwnerId_origin_idx" ON "Project"("clientOwnerId", "origin");
ALTER TABLE "Project" ADD CONSTRAINT "Project_clientOwnerId_fkey" FOREIGN KEY ("clientOwnerId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

CREATE TABLE IF NOT EXISTS "ProjectConnectionRequest" (
  "id" TEXT NOT NULL,
  "projectId" TEXT NOT NULL,
  "clientId" TEXT NOT NULL,
  "developerId" TEXT NOT NULL,
  "status" "ProjectConnectionRequestStatus" NOT NULL DEFAULT 'PENDING',
  "consentedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "resolvedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "ProjectConnectionRequest_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "ProjectConnectionRequest_projectId_developerId_key" ON "ProjectConnectionRequest"("projectId", "developerId");
CREATE INDEX IF NOT EXISTS "ProjectConnectionRequest_developerId_status_createdAt_idx" ON "ProjectConnectionRequest"("developerId", "status", "createdAt");
CREATE INDEX IF NOT EXISTS "ProjectConnectionRequest_clientId_status_createdAt_idx" ON "ProjectConnectionRequest"("clientId", "status", "createdAt");
ALTER TABLE "ProjectConnectionRequest" ADD CONSTRAINT "ProjectConnectionRequest_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ProjectConnectionRequest" ADD CONSTRAINT "ProjectConnectionRequest_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ProjectConnectionRequest" ADD CONSTRAINT "ProjectConnectionRequest_developerId_fkey" FOREIGN KEY ("developerId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE IF NOT EXISTS "DirectProjectMessage" (
  "id" TEXT NOT NULL,
  "projectId" TEXT NOT NULL,
  "senderId" TEXT NOT NULL,
  "content" TEXT NOT NULL,
  "idempotencyKey" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "DirectProjectMessage_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "DirectProjectMessage_projectId_senderId_idempotencyKey_key" ON "DirectProjectMessage"("projectId", "senderId", "idempotencyKey");
CREATE INDEX IF NOT EXISTS "DirectProjectMessage_projectId_createdAt_idx" ON "DirectProjectMessage"("projectId", "createdAt");
ALTER TABLE "DirectProjectMessage" ADD CONSTRAINT "DirectProjectMessage_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "DirectProjectMessage" ADD CONSTRAINT "DirectProjectMessage_senderId_fkey" FOREIGN KEY ("senderId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE IF NOT EXISTS "ScopeChangeRequest" (
  "id" TEXT NOT NULL,
  "projectId" TEXT NOT NULL,
  "requestedById" TEXT NOT NULL,
  "requestedChange" TEXT NOT NULL,
  "explanation" TEXT,
  "status" TEXT NOT NULL DEFAULT 'PENDING',
  "reviewedById" TEXT,
  "reviewedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "ScopeChangeRequest_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "ScopeChangeRequest_projectId_status_createdAt_idx" ON "ScopeChangeRequest"("projectId", "status", "createdAt");
ALTER TABLE "ScopeChangeRequest" ADD CONSTRAINT "ScopeChangeRequest_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;

UPDATE "User" SET "workspaceName" = COALESCE(NULLIF("name", ''), split_part("email", '@', 1)), "workspaceHandle" = COALESCE("workspaceHandle", 'developer-' || substr(md5("id"), 1, 12)) WHERE "role" = 'DEVELOPER';

