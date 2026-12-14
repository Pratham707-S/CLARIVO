"use client";

import { useState } from "react";
import { Users } from "lucide-react";
import {
  DeveloperProjectShell,
  EmptyProjectState,
  LoadingState,
  PageHeader,
  useDeveloperProjectData,
} from "@/components/developer/DeveloperProjectPage";
import { DeveloperConnectionRequestsPanel } from "@/components/dashboard/DeveloperConnectionRequestsPanel";
import { PageGuidance, PageGuidanceTrigger } from "@/components/shared/PageGuidance";
import { ProjectConversationPanel } from "@/components/shared/ProjectConversationPanel";

export function ClientsCollaborationWorkspaceClient() {
  const data = useDeveloperProjectData();
  const [guidanceOpen, setGuidanceOpen] = useState(false);

  return (
    <DeveloperProjectShell activeNav="clients" data={data}>
      <div className="space-y-4 lg:space-y-5">
        <PageHeader
          icon={<Users className="h-6 w-6" />}
          title="Clients & Collaboration"
          subtitle="Manage incoming client connection requests, private client lookup, and project access."
          actions={
            <PageGuidanceTrigger open={guidanceOpen} onToggle={() => setGuidanceOpen((prev) => !prev)} />
          }
        />

        <PageGuidance
          controlledOpen={guidanceOpen}
          onControlledToggle={() => setGuidanceOpen((prev) => !prev)}
          hideTrigger
          pageTitle="Clients & Collaboration"
          purpose="Accept or decline client connection requests, look up registered clients by email, and request client access to specific projects."
          connectionHeading="What reaches your client"
          connectionDetail="When you accept a client's request or they accept yours, both portals share the exact same project scope, interviews, and agreement."
          nextStep={
            data.selectedProjectId
              ? "Open Client Interviews or Project Conversation below to collaborate with your connected client."
              : "Create a project in Overview or accept an incoming client request."
          }
          primaryAction={
            data.selectedProjectId
              ? { href: `/dashboard/interviews?projectId=${encodeURIComponent(data.selectedProjectId)}`, label: "Open Client Interviews" }
              : { href: "/dashboard", label: "Go to Overview" }
          }
        />

        {data.loading ? (
          <LoadingState text="Loading collaboration workspace..." />
        ) : (
          <>
            <DeveloperConnectionRequestsPanel onChanged={() => data.router.refresh()} />
            {data.selectedProjectId && data.user ? (
              <ProjectConversationPanel
                projectId={data.selectedProjectId}
                currentUserId={data.user.id}
                currentRole="DEVELOPER"
              />
            ) : (
              <EmptyProjectState />
            )}
          </>
        )}
      </div>
    </DeveloperProjectShell>
  );
}
