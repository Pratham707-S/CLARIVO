"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Bell,
  Check,
  CheckCircle2,
  Copy,
  LockKeyhole,
  Puzzle,
  RefreshCw,
  Send,
  Settings,
  ShieldCheck,
  Users,
} from "lucide-react";
import {
  DeveloperProjectShell,
  EmptyProjectState,
  ErrorState,
  LoadingState,
  PageHeader,
  ProjectSelector,
  useDeveloperProjectData,
} from "@/components/developer/DeveloperProjectPage";
import { GlassCard, GradientButton } from "@/components/dashboard/glass-primitives";
import { clarivoApi } from "@/lib/api/endpoints";

export function SettingsWorkspaceClient() {
  const data = useDeveloperProjectData();
  const [telegram, setTelegram] = useState<{
    configured: boolean;
    mode: string;
    webhookConfigured: boolean;
    bot: { username: string | null; firstName: string } | null;
  } | null>(null);
  const [connections, setConnections] = useState<
    Array<{ id: string; clientUserId: string; status: string; createdAt: string }>
  >([]);
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteResult, setInviteResult] = useState<string | null>(null);
  const [inviteUrl, setInviteUrl] = useState<string | null>(null);
  const [inviteCopied, setInviteCopied] = useState(false);
  const [inviteCopyError, setInviteCopyError] = useState<string | null>(null);
  const [developerLink, setDeveloperLink] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async (projectId: string, background = false) => {
    if (background) setRefreshing(true);
    else setError(null);
    try {
      const [status, connectionResult] = await Promise.all([
        clarivoApi.projects.status(),
        clarivoApi.projects.telegramConnections(projectId),
      ]);
      setTelegram(status);
      setConnections(
        connectionResult.connections.map((item) => ({
          id: item.id,
          clientUserId: item.clientUserId,
          status: item.status,
          createdAt: item.createdAt,
        })),
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to load settings.");
    } finally {
      setRefreshing(false);
    }
  }, []);
  useEffect(() => {
    if (data.selectedProjectId) void load(data.selectedProjectId);
  }, [data.selectedProjectId, load]);

  async function inviteClient() {
    if (!data.selectedProjectId || !inviteEmail.trim()) return;
    setInviteResult(null);
    setInviteUrl(null);
    setInviteCopied(false);
    setInviteCopyError(null);
    setError(null);
    try {
      const result = await clarivoApi.invitations.create(data.selectedProjectId, inviteEmail.trim());
      setInviteEmail("");
      if (result.invitation?.url) {
        const fullUrl =
          typeof window !== "undefined" ? `${window.location.origin}${result.invitation.url}` : result.invitation.url;
        setInviteUrl(fullUrl);
      }
      setInviteResult(
        result.member
          ? `Existing client added: ${result.member.user.email}`
          : result.invitation
            ? `Invitation created for ${result.invitation.email}. Link expires ${new Date(result.invitation.expiresAt).toLocaleString()}.`
            : "Invitation created.",
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "The invitation could not be created.");
    }
  }

  async function copyInviteUrl() {
    if (!inviteUrl) return;
    setInviteCopyError(null);
    try {
      await navigator.clipboard.writeText(inviteUrl);
      setInviteCopied(true);
      setTimeout(() => setInviteCopied(false), 2500);
    } catch {
      setInviteCopyError("Clipboard access was blocked. Copy the invitation link above manually.");
    }
  }

  async function createDeveloperLink() {
    setError(null);
    try {
      const result = await clarivoApi.connections.createDeveloperLink();
      const absolute = `${window.location.origin}${result.url}`;
      setDeveloperLink(absolute);
      await navigator.clipboard?.writeText(absolute);
    } catch (err) {
      setError(err instanceof Error ? err.message : "The developer connection link could not be created.");
    }
  }

  return (
    <DeveloperProjectShell activeNav="settings" data={data}>
      <div className="space-y-4 lg:space-y-5">
        <PageHeader
          icon={<Settings className="h-6 w-6" />}
          title="Settings"
          subtitle="Manage project access, integrations, notifications, and account controls."
          actions={
            <>
              <ProjectSelector
                projects={data.projects}
                selectedProjectId={data.selectedProjectId}
                onChange={data.selectProject}
              />
              <button
                type="button"
                onClick={() => data.selectedProjectId && void load(data.selectedProjectId, true)}
                disabled={!data.selectedProjectId || refreshing}
                className="inline-flex h-10 items-center gap-2 rounded-xl border border-white/90 bg-white/75 px-3 text-sm font-semibold disabled:opacity-50"
              >
                <RefreshCw className={`h-4 w-4 ${refreshing ? "animate-spin" : ""}`} /> Refresh
              </button>
            </>
          }
        />
        {!data.selectedProjectId ? (
          <EmptyProjectState />
        ) : data.loading ? (
          <LoadingState text="Loading project settings..." />
        ) : data.error || error ? (
          <ErrorState
            message={data.error ?? error ?? "Unable to load settings."}
            onRetry={() => {
              if (data.selectedProjectId) void load(data.selectedProjectId);
            }}
          />
        ) : (
          <div className="grid gap-4 xl:grid-cols-[minmax(0,1.35fr)_minmax(320px,0.75fr)]">
            <div className="space-y-4">
              <GlassCard strong className="p-5 sm:p-6">
                <SectionTitle
                  icon={<Settings className="h-5 w-5" />}
                  title="Project settings"
                  subtitle="Core project details are read from the authorized workspace."
                />
                <div className="mt-5 grid gap-4 sm:grid-cols-2">
                  <ReadOnlyField label="Project name" value={data.project?.name ?? "Not recorded"} />
                  <ReadOnlyField label="Project ID" value={data.project?.id ?? "Not recorded"} />
                  <ReadOnlyField
                    label="Created"
                    value={data.project?.createdAt ? new Date(data.project.createdAt).toLocaleString() : "Not recorded"}
                  />
                  <ReadOnlyField label="Editable profile" value="Not available in the current API" />
                </div>
              </GlassCard>
              <GlassCard className="p-5 sm:p-6">
                <SectionTitle
                  icon={<Users className="h-5 w-5" />}
                  title="Team & access"
                  subtitle="Project membership and roles currently persisted by the backend."
                />
                <div className="mt-4 divide-y divide-indigo-100/70">
                  {data.project?.members?.length ? (
                    data.project.members.map((member) => (
                      <div key={member.user.id} className="flex items-center justify-between gap-3 py-3">
                        <div>
                          <p className="text-sm font-semibold text-[#10152E]">{member.user.email}</p>
                          <p className="text-xs text-[#526080]">{member.role}</p>
                        </div>
                        <span className="rounded-full bg-indigo-50 px-2.5 py-1 text-xs font-bold text-[#7047EB]">
                          {member.role}
                        </span>
                      </div>
                    ))
                  ) : (
                    <p className="py-4 text-sm text-[#526080]">No membership data returned.</p>
                  )}
                </div>
                <div className="mt-5 border-t border-indigo-100/70 pt-4">
                  <p className="text-sm font-bold text-[#10152E]">Reusable client onboarding</p>
                  <p className="mt-1 text-xs text-[#526080]">
                    Share one secure link so authorized clients can connect once and create future projects with you.
                  </p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <GradientButton onClick={() => void createDeveloperLink()}>
                      Create client connection link
                    </GradientButton>
                    {developerLink ? (
                      <button
                        type="button"
                        onClick={() => void navigator.clipboard?.writeText(developerLink)}
                        className="rounded-xl border border-indigo-200 bg-white/75 px-3 py-2 text-xs font-semibold text-[#4F46E5]"
                      >
                        Copy link
                      </button>
                    ) : null}
                  </div>
                  {developerLink ? (
                    <p className="mt-2 break-all text-xs text-emerald-700">Link ready: {developerLink}</p>
                  ) : null}
                  <div className="my-5 border-t border-indigo-100/70" />
                  <p className="text-sm font-bold text-[#10152E]">Invite client</p>
                  <p className="mt-1 text-xs text-[#526080]">
                    Add a registered client or create a secure expiring invitation.
                  </p>
                  <div className="mt-3 flex flex-col gap-2 sm:flex-row">
                    <input
                      type="email"
                      value={inviteEmail}
                      onChange={(event) => setInviteEmail(event.target.value)}
                      placeholder="client@example.com"
                      className="h-10 flex-1 rounded-xl border border-white/90 bg-white/75 px-3 text-sm outline-none"
                    />
                    <GradientButton onClick={() => void inviteClient()} disabled={!inviteEmail.trim()}>
                      Invite client
                    </GradientButton>
                  </div>
                  {inviteResult ? (
                    <div className="mt-3 space-y-2 rounded-xl border border-emerald-200 bg-emerald-50/80 p-3">
                      <p className="flex items-start gap-2 text-xs font-semibold text-emerald-800">
                        <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                        <span>{inviteResult}</span>
                      </p>
                      {inviteUrl ? (
                        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                          <code className="flex-1 break-all rounded-lg border border-emerald-200 bg-white px-2.5 py-1.5 text-[11px] text-[#10152E]">
                            {inviteUrl}
                          </code>
                          <button
                            type="button"
                            onClick={() => void copyInviteUrl()}
                            className="inline-flex shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-emerald-300 bg-white px-3 py-1.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-50"
                          >
                            {inviteCopied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                            <span>{inviteCopied ? "Copied!" : "Copy link"}</span>
                          </button>
                        </div>
                      ) : null}
                      {inviteCopyError ? <p className="text-[11px] text-rose-700">{inviteCopyError}</p> : null}
                    </div>
                  ) : null}
                </div>
              </GlassCard>
            </div>
            <div className="space-y-4">
              <GlassCard className="p-5">
                <SectionTitle
                  icon={<Bell className="h-5 w-5" />}
                  title="Notifications"
                  subtitle="Notification preference controls are not exposed by the current API."
                />
                <ReadOnlyField label="Current state" value="Managed by backend capabilities" />
              </GlassCard>
              <GlassCard className="p-5">
                <SectionTitle
                  icon={<Puzzle className="h-5 w-5" />}
                  title="Integrations"
                  subtitle="Live service status for this workspace."
                />
                <Integration
                  icon={<Send className="h-5 w-5" />}
                  label="Telegram"
                  value={
                    telegram?.bot?.username
                      ? `@${telegram.bot.username}`
                      : telegram?.configured
                        ? "Configured"
                        : "Not configured"
                  }
                  connected={Boolean(telegram?.configured && telegram?.webhookConfigured)}
                />
                <Integration
                  icon={<span className="text-lg">✦</span>}
                  label="Gemini AI"
                  value="Provider status is server-owned"
                  connected={null}
                />
              </GlassCard>
              <GlassCard className="p-5">
                <SectionTitle
                  icon={<ShieldCheck className="h-5 w-5" />}
                  title="Security & account"
                  subtitle="Authentication and authorization remain server-controlled."
                />
                <ReadOnlyField label="Signed-in account" value={data.user?.email ?? "Not available"} />
                <ReadOnlyField
                  label="Active Telegram connections"
                  value={String(connections.filter((item) => item.status === "ACTIVE").length)}
                />
                <ReadOnlyField label="Credential management" value="Use the existing authentication flow" />
                <div className="mt-3 flex items-center gap-2 text-xs text-[#526080]">
                  <LockKeyhole className="h-4 w-4" />
                  No secrets or API keys are exposed here.
                </div>
              </GlassCard>
            </div>
          </div>
        )}
      </div>
    </DeveloperProjectShell>
  );
}

function SectionTitle({ icon, title, subtitle }: { icon: React.ReactNode; title: string; subtitle: string }) {
  return (
    <div className="flex items-start gap-3">
      <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-50 text-[#7047EB]">{icon}</span>
      <div>
        <h2 className="text-lg font-bold text-[#10152E]">{title}</h2>
        <p className="text-xs text-[#526080]">{subtitle}</p>
      </div>
    </div>
  );
}
function ReadOnlyField({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-white/90 bg-white/55 p-3">
      <p className="text-xs font-semibold text-[#526080]">{label}</p>
      <p className="mt-1 break-words text-sm font-semibold text-[#10152E]">{value}</p>
    </div>
  );
}
function Integration({
  icon,
  label,
  value,
  connected,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
  connected: boolean | null;
}) {
  return (
    <div className="flex items-center justify-between gap-3 border-b border-indigo-100/70 py-3 last:border-0">
      <div className="flex items-center gap-3">
        <span className="text-[#7047EB]">{icon}</span>
        <div>
          <p className="text-sm font-semibold text-[#10152E]">{label}</p>
          <p className="text-xs text-[#526080]">{value}</p>
        </div>
      </div>
      {connected === null ? (
        <span className="rounded-full bg-slate-100 px-2 py-1 text-[11px] font-bold text-slate-600">Server-owned</span>
      ) : (
        <span
          className={`rounded-full px-2 py-1 text-[11px] font-bold ${connected ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-700"}`}
        >
          {connected ? "Connected" : "Not connected"}
        </span>
      )}
    </div>
  );
}
