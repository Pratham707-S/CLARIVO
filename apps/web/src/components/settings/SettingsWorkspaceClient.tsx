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
import { PageGuidance, PageGuidanceTrigger } from "@/components/shared/PageGuidance";
import { GlassCard, GradientButton } from "@/components/dashboard/glass-primitives";
import { clarivoApi } from "@/lib/api/endpoints";

type SettingsSection = "general" | "team" | "integrations" | "notifications" | "security";

export function SettingsWorkspaceClient() {
  const data = useDeveloperProjectData();
  const [guidanceOpen, setGuidanceOpen] = useState(false);
  const [activeSection, setActiveSection] = useState<SettingsSection>("general");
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
  const [discoverability, setDiscoverability] = useState<{
    workspaceName: string | null;
    workspaceHandle: string | null;
    workspaceDiscoverable: boolean;
  } | null>(null);
  const [workspaceNameInput, setWorkspaceNameInput] = useState("");
  const [workspaceHandleInput, setWorkspaceHandleInput] = useState("");
  const [workspaceSavedMessage, setWorkspaceSavedMessage] = useState<string | null>(null);
  const [savingDiscoverability, setSavingDiscoverability] = useState(false);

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

  useEffect(() => {
    void clarivoApi.connections
      .workspaceDiscoverability()
      .then(({ workspace }) => {
        setDiscoverability(workspace);
        setWorkspaceNameInput(workspace.workspaceName ?? "");
        setWorkspaceHandleInput(workspace.workspaceHandle ?? "");
      })
      .catch((err: unknown) => setError(err instanceof Error ? err.message : "Unable to load workspace visibility."));
  }, []);

  async function updateDiscoverability(value: boolean) {
    setSavingDiscoverability(true);
    setError(null);
    setWorkspaceSavedMessage(null);
    try {
      await clarivoApi.connections.updateWorkspaceDiscoverability(value);
      const persisted = await clarivoApi.connections.workspaceDiscoverability();
      if (persisted.workspace.workspaceDiscoverable !== value) {
        throw new Error("Workspace visibility did not persist. Refresh and try again.");
      }
      setDiscoverability(persisted.workspace);
      setWorkspaceNameInput(persisted.workspace.workspaceName ?? "");
      setWorkspaceHandleInput(persisted.workspace.workspaceHandle ?? "");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to update workspace visibility.");
    } finally {
      setSavingDiscoverability(false);
    }
  }

  async function saveWorkspaceProfile() {
    const trimmedName = workspaceNameInput.trim();
    const trimmedHandle = workspaceHandleInput.trim().toLowerCase().replace(/^@+/, "");
    if (trimmedName.length < 2) {
      setError("Workspace name must be at least 2 characters.");
      return;
    }
    if (!/^[a-z0-9][a-z0-9-]{1,38}[a-z0-9]$/.test(trimmedHandle)) {
      setError("Workspace handle must be 3-40 lowercase letters, numbers, or hyphens.");
      return;
    }
    setSavingDiscoverability(true);
    setError(null);
    setWorkspaceSavedMessage(null);
    try {
      const result = await clarivoApi.connections.updateWorkspaceDiscoverability({
        workspaceName: trimmedName,
        workspaceHandle: trimmedHandle,
      });
      setDiscoverability(result.workspace);
      setWorkspaceNameInput(result.workspace.workspaceName ?? trimmedName);
      setWorkspaceHandleInput(result.workspace.workspaceHandle ?? trimmedHandle);
      setWorkspaceSavedMessage("Workspace profile saved.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to save workspace profile.");
    } finally {
      setSavingDiscoverability(false);
    }
  }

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

  const isDemoAccount = Boolean(data.user?.email.endsWith("@demo.clarivo.invalid"));
  const displayAccount = isDemoAccount ? "Guest Developer (Demo Workspace)" : (data.user?.email ?? "Not available");

  const categories: Array<{ id: SettingsSection; label: string; icon: typeof Settings }> = [
    { id: "general", label: "General", icon: Settings },
    { id: "team", label: "Team & Access", icon: Users },
    { id: "integrations", label: "Integrations", icon: Puzzle },
    { id: "notifications", label: "Notifications", icon: Bell },
    { id: "security", label: "Security & Account", icon: ShieldCheck },
  ];

  return (
    <DeveloperProjectShell activeNav="settings" data={data}>
      <div className="space-y-4">
        <PageHeader
          icon={<Settings className="h-6 w-6" />}
          title="Settings"
          subtitle="Manage workspace access, client invitations, integrations, and security."
          actions={
            <>
              <PageGuidanceTrigger open={guidanceOpen} onToggle={() => setGuidanceOpen((prev) => !prev)} />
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

        <PageGuidance
          controlledOpen={guidanceOpen}
          onControlledToggle={() => setGuidanceOpen((prev) => !prev)}
          hideTrigger
          pageTitle="Settings"
          purpose="Manage your developer workspace name, unique handle, client-directory discoverability, invitations, and integrations."
          connectionHeading="How it connects to the project"
          connectionDetail="When workspace discoverability is enabled, clients can find your studio in Connect Developer and send project connection requests."
          nextStep="Save your workspace profile or return to Overview to review incoming client requests and active projects."
          primaryAction={{
            href: data.selectedProjectId ? `/dashboard?projectId=${encodeURIComponent(data.selectedProjectId)}` : "/dashboard",
            label: "Back to Overview",
          }}
        />

        {!data.selectedProjectId && activeSection !== "general" ? (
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
          <div className="grid gap-4 lg:grid-cols-[220px_minmax(0,1fr)]">
            <GlassCard className="h-fit space-y-1 p-2.5">
              {categories.map((cat) => {
                const Icon = cat.icon;
                const active = activeSection === cat.id;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setActiveSection(cat.id)}
                    className={`flex w-full cursor-pointer items-center gap-2.5 rounded-xl px-3 py-2 text-left text-[13px] font-semibold transition ${
                      active
                        ? "bg-[linear-gradient(135deg,#2563EB_0%,#7047EB_100%)] text-white shadow-2xs"
                        : "text-[#64748B] hover:bg-white/80 hover:text-[#0F172A]"
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    <span>{cat.label}</span>
                  </button>
                );
              })}
            </GlassCard>

            <div className="min-w-0 space-y-4">
              {activeSection === "general" ? (
                <GlassCard strong className="p-5 sm:p-6">
                  <SectionTitle
                    icon={<Settings className="h-5 w-5" />}
                    title="General Project Settings"
                    subtitle="Project details synced from your active Clarivo workspace."
                  />
                  <div className="mt-5 grid gap-4 sm:grid-cols-2">
                    <ReadOnlyField label="Project name" value={data.project?.name ?? "Not recorded"} />
                    <ReadOnlyField
                      label="Created"
                      value={
                        data.project?.createdAt ? new Date(data.project.createdAt).toLocaleString() : "Not recorded"
                      }
                    />
                    <ReadOnlyField
                      label="Profile sync"
                      value="Project metadata is automatically synchronized across Discovery, Brief, and Agreement."
                    />
                    <ReadOnlyField
                      label="Workspace mode"
                      value={isDemoAccount ? "Judge Demo Workspace" : "Standard Workspace"}
                    />
                  </div>
                  <div className="mt-5 rounded-2xl border border-indigo-100 bg-white/75 p-4">
                    <p className="text-sm font-bold text-[#0F172A]">Developer workspace discoverability</p>
                    <p className="mt-1 text-xs leading-relaxed text-[#64748B]">
                      Clients can find your workspace by name or handle only when you enable discovery. Your email is
                      never shown in search.
                    </p>
                    {discoverability ? (
                      <div className="mt-4 space-y-3">
                        <div className="grid gap-3 sm:grid-cols-2">
                          <label className="block text-xs font-semibold text-slate-700">
                            Workspace Name
                            <input
                              type="text"
                              value={workspaceNameInput}
                              onChange={(event) => {
                                setWorkspaceNameInput(event.target.value);
                                setWorkspaceSavedMessage(null);
                              }}
                              placeholder="e.g. MATRIX Studio"
                              className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-normal text-slate-900 outline-none focus:border-indigo-400"
                            />
                          </label>
                          <label className="block text-xs font-semibold text-slate-700">
                            Workspace Handle
                            <div className="mt-1 flex items-center rounded-xl border border-slate-200 bg-white px-3 py-2 focus-within:border-indigo-400">
                              <span className="text-sm text-slate-400">@</span>
                              <input
                                type="text"
                                value={workspaceHandleInput}
                                onChange={(event) => {
                                  setWorkspaceHandleInput(event.target.value.toLowerCase().replace(/^@+/, ""));
                                  setWorkspaceSavedMessage(null);
                                }}
                                placeholder="matrix-studio"
                                className="w-full bg-transparent pl-1 text-sm font-normal text-slate-900 outline-none"
                              />
                            </div>
                          </label>
                        </div>
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <label className="flex items-center gap-2.5 text-sm font-medium text-slate-800">
                            <input
                              type="checkbox"
                              checked={discoverability.workspaceDiscoverable}
                              disabled={savingDiscoverability}
                              onChange={(event) => void updateDiscoverability(event.target.checked)}
                              className="h-4 w-4 accent-indigo-600"
                            />
                            Allow clients to find this workspace
                          </label>
                          <button
                            type="button"
                            disabled={savingDiscoverability}
                            onClick={() => void saveWorkspaceProfile()}
                            className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#2563EB] to-[#7047EB] px-4 py-2 text-xs font-semibold text-white shadow-xs transition hover:brightness-105 disabled:opacity-60"
                          >
                            {savingDiscoverability ? "Saving…" : "Save Workspace Profile"}
                          </button>
                        </div>
                        {workspaceSavedMessage ? (
                          <p className="text-xs font-semibold text-emerald-700">{workspaceSavedMessage}</p>
                        ) : null}
                      </div>
                    ) : (
                      <p className="mt-3 text-xs text-slate-500">Loading visibility settings…</p>
                    )}
                  </div>
                </GlassCard>
              ) : null}

              {activeSection === "team" ? (
                <GlassCard strong className="p-5 sm:p-6">
                  <SectionTitle
                    icon={<Users className="h-5 w-5" />}
                    title="Team & Access"
                    subtitle="Manage authorized members and invite clients to this project."
                  />
                  <div className="mt-4 divide-y divide-indigo-100/70">
                    {data.project?.members?.length ? (
                      data.project.members.map((member) => (
                        <div key={member.user.id} className="flex items-center justify-between gap-3 py-3">
                          <div>
                            <p className="text-sm font-semibold text-[#0F172A]">
                              {member.user.email.endsWith("@demo.clarivo.invalid")
                                ? `${member.role === "DEVELOPER" ? "Guest Developer" : "Demo Client"}`
                                : member.user.email}
                            </p>
                            <p className="text-xs text-[#64748B]">{member.role}</p>
                          </div>
                          <span className="rounded-full bg-indigo-50 px-2.5 py-1 text-xs font-bold text-[#4F46E5]">
                            {member.role}
                          </span>
                        </div>
                      ))
                    ) : (
                      <p className="py-4 text-sm text-[#64748B]">No membership data returned.</p>
                    )}
                  </div>

                  <div className="mt-5 border-t border-indigo-100/70 pt-4">
                    <p className="text-sm font-bold text-[#0F172A]">Reusable client onboarding</p>
                    <p className="mt-1 text-xs text-[#64748B]">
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
                    <p className="text-sm font-bold text-[#0F172A]">Invite client to this project</p>
                    <p className="mt-1 text-xs text-[#64748B]">
                      Add a registered client or create a secure expiring invitation.
                    </p>
                    <div className="mt-3 flex flex-col gap-2 sm:flex-row">
                      <input
                        type="email"
                        value={inviteEmail}
                        onChange={(event) => setInviteEmail(event.target.value)}
                        placeholder="client@example.com"
                        className="h-10 flex-1 rounded-xl border border-white/90 bg-white/80 px-3 text-sm outline-none"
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
                            <code className="flex-1 break-all rounded-lg border border-emerald-200 bg-white px-2.5 py-1.5 text-[11px] text-[#0F172A]">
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
              ) : null}

              {activeSection === "integrations" ? (
                <GlassCard strong className="p-5 sm:p-6">
                  <SectionTitle
                    icon={<Puzzle className="h-5 w-5" />}
                    title="Integrations"
                    subtitle="Live messaging and AI service status for this workspace."
                  />
                  <div className="mt-4">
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
                      label="Gemini AI Analysis"
                      value="Managed server-side for requirement extraction and technical planning"
                      connected={null}
                    />
                  </div>
                </GlassCard>
              ) : null}

              {activeSection === "notifications" ? (
                <GlassCard strong className="p-5 sm:p-6">
                  <SectionTitle
                    icon={<Bell className="h-5 w-5" />}
                    title="Notifications"
                    subtitle="Workspace notifications for approvals, clarifications, and client invites."
                  />
                  <div className="mt-4 space-y-3">
                    <ReadOnlyField
                      label="Real-time updates"
                      value="In-portal status updates are active automatically for client messages and brief approvals."
                    />
                  </div>
                </GlassCard>
              ) : null}

              {activeSection === "security" ? (
                <GlassCard strong className="p-5 sm:p-6">
                  <SectionTitle
                    icon={<ShieldCheck className="h-5 w-5" />}
                    title="Security & Account"
                    subtitle="Session identity and project security controls."
                  />
                  <div className="mt-4 space-y-3">
                    <ReadOnlyField label="Signed-in account" value={displayAccount} />
                    <ReadOnlyField
                      label="Active Telegram connections"
                      value={String(connections.filter((item) => item.status === "ACTIVE").length)}
                    />
                    <div className="flex items-center gap-2 pt-1 text-xs text-[#64748B]">
                      <LockKeyhole className="h-4 w-4" />
                      All authentication tokens and provider keys stay protected server-side.
                    </div>
                  </div>
                </GlassCard>
              ) : null}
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
      <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-50 text-[#4F46E5]">{icon}</span>
      <div>
        <h2 className="text-lg font-bold text-[#0F172A]">{title}</h2>
        <p className="text-xs text-[#64748B]">{subtitle}</p>
      </div>
    </div>
  );
}

function ReadOnlyField({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-white/90 bg-white/70 p-3">
      <p className="text-xs font-semibold text-[#64748B]">{label}</p>
      <p className="mt-1 break-words text-sm font-semibold text-[#0F172A]">{value}</p>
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
        <span className="text-[#4F46E5]">{icon}</span>
        <div>
          <p className="text-sm font-semibold text-[#0F172A]">{label}</p>
          <p className="text-xs text-[#64748B]">{value}</p>
        </div>
      </div>
      {connected === null ? (
        <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-bold text-emerald-700">Active</span>
      ) : (
        <span
          className={`rounded-full px-2.5 py-1 text-[11px] font-bold ${
            connected ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-700"
          }`}
        >
          {connected ? "Connected" : "Not configured"}
        </span>
      )}
    </div>
  );
}
