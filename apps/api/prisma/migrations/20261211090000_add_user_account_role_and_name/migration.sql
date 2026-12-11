-- CreateEnum
CREATE TYPE "AccountRole" AS ENUM ('DEVELOPER', 'CLIENT');

-- AlterTable
ALTER TABLE "User" ADD COLUMN "role" "AccountRole" NOT NULL DEFAULT 'DEVELOPER',
ADD COLUMN "name" TEXT;
