ALTER TABLE "User" ALTER COLUMN "workspaceDiscoverable" SET DEFAULT false;
UPDATE "User" SET "workspaceDiscoverable" = false WHERE "workspaceDiscoverable" = true;
