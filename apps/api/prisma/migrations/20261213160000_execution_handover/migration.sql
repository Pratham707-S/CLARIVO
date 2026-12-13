-- CreateTable
CREATE TABLE "ExecutionPlan" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "revision" INTEGER NOT NULL DEFAULT 1,
    "status" TEXT NOT NULL DEFAULT 'DRAFT',
    "summary" TEXT NOT NULL,
    "implementationSummary" TEXT NOT NULL,
    "inputFingerprint" TEXT NOT NULL,
    "sourceBaseline" JSONB NOT NULL,
    "clientDeliverables" JSONB NOT NULL,
    "prerequisites" JSONB NOT NULL,
    "assumptions" JSONB NOT NULL,
    "risks" JSONB NOT NULL,
    "handoverChecklist" JSONB NOT NULL,
    "scopeImpact" JSONB,
    "createdByUserId" TEXT NOT NULL,
    "reviewedByUserId" TEXT,
    "approvedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ExecutionPlan_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ExecutionMilestone" (
    "id" TEXT NOT NULL,
    "planId" TEXT NOT NULL,
    "stableKey" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "objective" TEXT NOT NULL,
    "displayOrder" INTEGER NOT NULL,
    "acceptance" JSONB NOT NULL,

    CONSTRAINT "ExecutionMilestone_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ExecutionTask" (
    "id" TEXT NOT NULL,
    "planId" TEXT NOT NULL,
    "milestoneId" TEXT NOT NULL,
    "stableKey" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "responsibility" TEXT NOT NULL,
    "priority" TEXT NOT NULL,
    "acceptanceCriteria" JSONB NOT NULL,
    "technicalReferences" JSONB NOT NULL,
    "constraints" JSONB NOT NULL,
    "deliverable" TEXT NOT NULL,
    "rationale" TEXT NOT NULL,

    CONSTRAINT "ExecutionTask_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ExecutionPlanRequirement" (
    "planId" TEXT NOT NULL,
    "requirementId" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "descriptionSnapshot" TEXT NOT NULL,
    "evidenceSnapshot" JSONB NOT NULL,

    CONSTRAINT "ExecutionPlanRequirement_pkey" PRIMARY KEY ("planId","requirementId")
);

-- CreateTable
CREATE TABLE "ExecutionMilestoneRequirement" (
    "milestoneId" TEXT NOT NULL,
    "requirementId" TEXT NOT NULL,
    "version" INTEGER NOT NULL,

    CONSTRAINT "ExecutionMilestoneRequirement_pkey" PRIMARY KEY ("milestoneId","requirementId")
);

-- CreateTable
CREATE TABLE "ExecutionTaskRequirement" (
    "taskId" TEXT NOT NULL,
    "requirementId" TEXT NOT NULL,
    "version" INTEGER NOT NULL,

    CONSTRAINT "ExecutionTaskRequirement_pkey" PRIMARY KEY ("taskId","requirementId")
);

-- CreateTable
CREATE TABLE "ExecutionTaskDependency" (
    "taskId" TEXT NOT NULL,
    "dependsOnId" TEXT NOT NULL,
    "rationale" TEXT NOT NULL,

    CONSTRAINT "ExecutionTaskDependency_pkey" PRIMARY KEY ("taskId","dependsOnId")
);

-- CreateTable
CREATE TABLE "ExecutionPlanReview" (
    "id" TEXT NOT NULL,
    "planId" TEXT NOT NULL,
    "reviewerId" TEXT NOT NULL,
    "decision" TEXT NOT NULL,
    "comment" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ExecutionPlanReview_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ExecutionPlan_projectId_status_createdAt_idx" ON "ExecutionPlan"("projectId", "status", "createdAt");

-- CreateIndex
CREATE INDEX "ExecutionPlan_projectId_inputFingerprint_idx" ON "ExecutionPlan"("projectId", "inputFingerprint");

-- CreateIndex
CREATE UNIQUE INDEX "ExecutionPlan_projectId_version_key" ON "ExecutionPlan"("projectId", "version");

-- CreateIndex
CREATE UNIQUE INDEX "ExecutionMilestone_planId_stableKey_key" ON "ExecutionMilestone"("planId", "stableKey");

-- CreateIndex
CREATE UNIQUE INDEX "ExecutionMilestone_planId_displayOrder_key" ON "ExecutionMilestone"("planId", "displayOrder");

-- CreateIndex
CREATE INDEX "ExecutionTask_milestoneId_idx" ON "ExecutionTask"("milestoneId");

-- CreateIndex
CREATE UNIQUE INDEX "ExecutionTask_planId_stableKey_key" ON "ExecutionTask"("planId", "stableKey");

-- CreateIndex
CREATE INDEX "ExecutionPlanRequirement_requirementId_version_idx" ON "ExecutionPlanRequirement"("requirementId", "version");

-- CreateIndex
CREATE INDEX "ExecutionMilestoneRequirement_requirementId_version_idx" ON "ExecutionMilestoneRequirement"("requirementId", "version");

-- CreateIndex
CREATE INDEX "ExecutionTaskRequirement_requirementId_version_idx" ON "ExecutionTaskRequirement"("requirementId", "version");

-- CreateIndex
CREATE INDEX "ExecutionTaskDependency_dependsOnId_idx" ON "ExecutionTaskDependency"("dependsOnId");

-- CreateIndex
CREATE INDEX "ExecutionPlanReview_planId_createdAt_idx" ON "ExecutionPlanReview"("planId", "createdAt");

-- AddForeignKey
ALTER TABLE "ExecutionPlan" ADD CONSTRAINT "ExecutionPlan_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ExecutionMilestone" ADD CONSTRAINT "ExecutionMilestone_planId_fkey" FOREIGN KEY ("planId") REFERENCES "ExecutionPlan"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ExecutionTask" ADD CONSTRAINT "ExecutionTask_planId_fkey" FOREIGN KEY ("planId") REFERENCES "ExecutionPlan"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ExecutionTask" ADD CONSTRAINT "ExecutionTask_milestoneId_fkey" FOREIGN KEY ("milestoneId") REFERENCES "ExecutionMilestone"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ExecutionPlanRequirement" ADD CONSTRAINT "ExecutionPlanRequirement_planId_fkey" FOREIGN KEY ("planId") REFERENCES "ExecutionPlan"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ExecutionPlanRequirement" ADD CONSTRAINT "ExecutionPlanRequirement_requirementId_fkey" FOREIGN KEY ("requirementId") REFERENCES "Requirement"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ExecutionMilestoneRequirement" ADD CONSTRAINT "ExecutionMilestoneRequirement_milestoneId_fkey" FOREIGN KEY ("milestoneId") REFERENCES "ExecutionMilestone"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ExecutionMilestoneRequirement" ADD CONSTRAINT "ExecutionMilestoneRequirement_requirementId_fkey" FOREIGN KEY ("requirementId") REFERENCES "Requirement"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ExecutionTaskRequirement" ADD CONSTRAINT "ExecutionTaskRequirement_taskId_fkey" FOREIGN KEY ("taskId") REFERENCES "ExecutionTask"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ExecutionTaskRequirement" ADD CONSTRAINT "ExecutionTaskRequirement_requirementId_fkey" FOREIGN KEY ("requirementId") REFERENCES "Requirement"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ExecutionTaskDependency" ADD CONSTRAINT "ExecutionTaskDependency_taskId_fkey" FOREIGN KEY ("taskId") REFERENCES "ExecutionTask"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ExecutionTaskDependency" ADD CONSTRAINT "ExecutionTaskDependency_dependsOnId_fkey" FOREIGN KEY ("dependsOnId") REFERENCES "ExecutionTask"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ExecutionPlanReview" ADD CONSTRAINT "ExecutionPlanReview_planId_fkey" FOREIGN KEY ("planId") REFERENCES "ExecutionPlan"("id") ON DELETE CASCADE ON UPDATE CASCADE;

