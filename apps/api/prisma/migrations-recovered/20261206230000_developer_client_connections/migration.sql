-- Persistent developer-client relationships for reusable onboarding links.
CREATE TYPE "DeveloperClientConnectionStatus" AS ENUM ('ACTIVE', 'REVOKED');

CREATE TABLE "DeveloperClientConnection" (
    "id" TEXT NOT NULL,
    "developerId" TEXT NOT NULL,
    "clientId" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "status" "DeveloperClientConnectionStatus" NOT NULL DEFAULT 'ACTIVE',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "lastUsedAt" TIMESTAMP(3),
    CONSTRAINT "DeveloperClientConnection_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "DeveloperClientConnection_tokenHash_key" ON "DeveloperClientConnection"("tokenHash");
CREATE UNIQUE INDEX "DeveloperClientConnection_developerId_clientId_key" ON "DeveloperClientConnection"("developerId", "clientId");
CREATE INDEX "DeveloperClientConnection_developerId_status_idx" ON "DeveloperClientConnection"("developerId", "status");
CREATE INDEX "DeveloperClientConnection_clientId_status_idx" ON "DeveloperClientConnection"("clientId", "status");

ALTER TABLE "DeveloperClientConnection" ADD CONSTRAINT "DeveloperClientConnection_developerId_fkey" FOREIGN KEY ("developerId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "DeveloperClientConnection" ADD CONSTRAINT "DeveloperClientConnection_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "DeveloperConnectionInvite" (
    "id" TEXT NOT NULL,
    "developerId" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "revokedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "DeveloperConnectionInvite_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "DeveloperConnectionInvite_tokenHash_key" ON "DeveloperConnectionInvite"("tokenHash");
CREATE INDEX "DeveloperConnectionInvite_developerId_revokedAt_idx" ON "DeveloperConnectionInvite"("developerId", "revokedAt");
ALTER TABLE "DeveloperConnectionInvite" ADD CONSTRAINT "DeveloperConnectionInvite_developerId_fkey" FOREIGN KEY ("developerId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
