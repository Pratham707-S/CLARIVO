-- Preserve existing project memberships while correcting only unambiguous
-- client-only accounts created before AccountRole was introduced.
UPDATE "User" AS u
SET "role" = 'CLIENT'::"AccountRole"
WHERE u."role" = 'DEVELOPER'::"AccountRole"
  AND EXISTS (
    SELECT 1
    FROM "ProjectMember" AS client_membership
    WHERE client_membership."userId" = u."id"
      AND client_membership."role" = 'CLIENT'::"ProjectRole"
  )
  AND NOT EXISTS (
    SELECT 1
    FROM "ProjectMember" AS developer_membership
    WHERE developer_membership."userId" = u."id"
      AND developer_membership."role" IN ('OWNER'::"ProjectRole", 'COLLABORATOR'::"ProjectRole")
  );
