-- CreateTable
CREATE TABLE "TechnicalPlan" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "inputHash" TEXT NOT NULL,
    "model" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "recommendations" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TechnicalPlan_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TechnicalPlanRequirement" (
    "technicalPlanId" TEXT NOT NULL,
    "requirementId" TEXT NOT NULL,
    "version" INTEGER NOT NULL,

    CONSTRAINT "TechnicalPlanRequirement_pkey" PRIMARY KEY ("technicalPlanId","requirementId","version")
);

-- CreateIndex
CREATE UNIQUE INDEX "TechnicalPlan_projectId_inputHash_key" ON "TechnicalPlan"("projectId", "inputHash");
CREATE INDEX "TechnicalPlan_projectId_createdAt_idx" ON "TechnicalPlan"("projectId", "createdAt");
CREATE INDEX "TechnicalPlanRequirement_requirementId_version_idx" ON "TechnicalPlanRequirement"("requirementId", "version");

-- AddForeignKey
ALTER TABLE "TechnicalPlan" ADD CONSTRAINT "TechnicalPlan_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "TechnicalPlanRequirement" ADD CONSTRAINT "TechnicalPlanRequirement_technicalPlanId_fkey" FOREIGN KEY ("technicalPlanId") REFERENCES "TechnicalPlan"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "TechnicalPlanRequirement" ADD CONSTRAINT "TechnicalPlanRequirement_requirementId_fkey" FOREIGN KEY ("requirementId") REFERENCES "Requirement"("id") ON DELETE CASCADE ON UPDATE CASCADE;
