import { useEffect, useState, type ReactNode } from "react";
import { RedirectToSignIn, SignIn, SignUp, useAuth } from "@clerk/react";
import { Link, useLocation } from "wouter";
import {
  useGetAdminOverview,
  useGetAdminEventConfig,
  useGetPublicEvent,
  useGetCurrentUser,
  useGetParticipantDashboard,
  useListAdminAuditLog,
  useListAdminRegistrations,
  useListAdminUsers,
  useGetMyTeam,
  useListTeams,
  useListPublicTracks,
  useListPublicChallenges,
  useCreateTeam,
  useUpdateTeam,
  useJoinTeam,
  useLeaveTeam,
  useReviewTeamJoinRequest,
  useTransferTeamCaptain,
  useListAdminChallengeProposals,
  useReviewChallengeProposal,
  usePublishChallengeProposal,
  useListAdminTeams,
  useUpdateAdminEventConfig,
  useUpdateMyProfile,
  useUpdateMyRegistration,
  useGetMyNotifications,
  useMarkNotificationRead,
  useMarkAllNotificationsRead,
  type AdminEventConfigUpdate,
  type EventBranding,
  type CurrentUser,
  type ParticipantDashboard,
  type Registration,
  type TeamInput,
} from "@workspace/api-client-react";
import { ArrowRight, Bell, CheckCircle2, LockKeyhole, Save, ShieldAlert, Users, UserPlus, Check, X } from "lucide-react";
import { AdminMentoring, OnboardingChecklistPanel } from "@/pages/mentoring";
import { AdminSubmissions } from "@/pages/submissions";
import { AdminJudging } from "@/pages/admin-judging";
import { EventOperations } from "@/pages/event-operations";
import { trackEvent } from "@/lib/analytics";

function LoadingState({ label = "Loading your workspace…" }: { label?: string }) {
  return <div role="status" className="container mx-auto px-4 py-20 text-center font-mono text-xs uppercase tracking-widest text-muted-foreground">{label}</div>;
}

export function SignInPage() {
  return (
    <AuthShell>
      <SignIn routing="path" path="/sign-in" signUpUrl="/sign-up" appearance={clerkAppearance} />
    </AuthShell>
  );
}

export function SignUpPage() {
  return (
    <AuthShell>
      <SignUp routing="path" path="/sign-up" signInUrl="/sign-in" appearance={clerkAppearance} />
    </AuthShell>
  );
}

function AuthShell({ children }: { children: ReactNode }) {
  const { data: event } = useGetPublicEvent();
  const eventName = event?.name ?? "Open Finance Build Lab";
  const organizationName = event?.branding.organizationName ?? "FINOS";
  return (
    <div className="min-h-[70vh] bg-muted/30 px-4 py-12">
      <div className="mx-auto max-w-md">
        <div className="mb-6 text-center">
          <p className="font-mono text-xs uppercase tracking-[0.24em] text-primary">{organizationName} · {eventName}</p>
          <h1 className="mt-3 text-3xl font-bold tracking-tight">Build in the open.</h1>
          <p className="mt-2 text-sm text-muted-foreground">Use your account to register, find a team, and track your contribution.</p>
        </div>
        {children}
      </div>
    </div>
  );
}

export const clerkAppearance = {
  variables: {
    colorPrimary: "#2563eb",
    colorText: "#0f172a",
    colorTextSecondary: "#64748b",
    borderRadius: "4px",
    fontFamily: "Plus Jakarta Sans, sans-serif",
  },
  elements: {
    card: "shadow-xl border border-slate-200",
    headerTitle: "font-bold",
    formButtonPrimary: "font-mono uppercase tracking-wider text-xs",
  },
  options: {
    logoLinkUrl: "/",
    socialButtonsPlacement: "top",
  },
} as const;

export function ProtectedRoute({ children, admin = false }: { children: ReactNode; admin?: boolean }) {
  const { isLoaded, isSignedIn } = useAuth();
  const { data: user, isLoading, error } = useGetCurrentUser();

  if (!isLoaded) return <LoadingState label="Connecting to identity provider…" />;
  if (!isSignedIn) return <RedirectToSignIn redirectUrl={window.location.pathname} />;
  if (isLoading) return <LoadingState />;
  if (error || !user) {
    return <AccessPanel title="We couldn't load your profile" body="Please refresh and try again. If the issue persists, sign out and sign back in." />;
  }
  if (admin && !user.roles.some((role) => role === "ADMIN" || role === "ORGANIZER")) {
    return <AccessPanel title="Organizer access required" body="Your account is signed in, but it does not have an organizer role for this workspace." forbidden />;
  }
  return <>{children}</>;
}

function AccessPanel({ title, body, forbidden = false }: { title: string; body: string; forbidden?: boolean }) {
  return (
    <div className="container mx-auto max-w-2xl px-4 py-20">
      <div role="alert" className="border border-border bg-card p-8 shadow-sm">
        {forbidden ? <ShieldAlert className="h-8 w-8 text-destructive" /> : <LockKeyhole className="h-8 w-8 text-primary" />}
        <h1 className="mt-5 text-2xl font-bold">{title}</h1>
        <p className="mt-2 text-sm leading-6 text-muted-foreground">{body}</p>
        <Link href="/" className="mt-6 inline-flex items-center gap-2 text-sm font-semibold text-primary hover:underline">Return to the public site <ArrowRight className="h-4 w-4" /></Link>
      </div>
    </div>
  );
}

function Section({ eyebrow, title, children }: { eyebrow: string; title: string; children: ReactNode }) {
  return (
    <section className="border border-border bg-card p-5 shadow-sm sm:p-7">
      <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-primary">{eyebrow}</p>
      <h2 className="mt-2 text-xl font-bold tracking-tight">{title}</h2>
      <div className="mt-5">{children}</div>
    </section>
  );
}

function StatusPill({ value }: { value: string }) {
  return <span className="inline-flex rounded-full border border-primary/20 bg-primary/10 px-2.5 py-1 font-mono text-[10px] uppercase tracking-wider text-primary">{value.replaceAll("_", " ")}</span>;
}

export function DashboardPage() {
  const dashboard = useGetParticipantDashboard();
  const registration = dashboard.data?.registration;
  if (dashboard.isLoading) return <LoadingState />;
  if (dashboard.error || !dashboard.data || !dashboard.data.registration) return <AccessPanel title="Dashboard unavailable" body="Your dashboard could not be loaded. Please try again shortly." />;
  return <DashboardContent dashboard={dashboard.data} registration={registration!} />;
}

function DashboardContent({ dashboard, registration }: { dashboard: ParticipantDashboard; registration: Registration }) {
  const [, navigate] = useLocation();
  useEffect(() => {
    trackEvent("registration_started");
  }, []);
  const mutation = useUpdateMyRegistration({
    mutation: {
      onSuccess: () => {
        window.location.reload();
      },
    },
  });
  const [form, setForm] = useState({
    name: registration.name,
    email: registration.email,
    organization: registration.organization ?? "",
    role: registration.role ?? "",
    githubUsername: registration.githubUsername ?? "",
    skills: registration.skills.join(", "),
    areasOfInterest: registration.areasOfInterest.join(", "),
    preferredTracks: registration.preferredTracks.join(", "),
    teamStatus: registration.teamStatus ?? "",
    attendanceMode: registration.attendanceMode ?? "Remote",
    accessibilityNotes: registration.accessibilityNotes ?? "",
  });
  const [policies, setPolicies] = useState<Record<string, boolean>>(registration.policyAcknowledgements ?? {});
  const requiredPolicies = [
    ["codeOfConduct", "I agree to follow the Code of Conduct."],
    ["participation", "I understand the participation rules."],
    ["privacy", "I have read the privacy notice."],
    ["aiUsage", "I understand the AI usage policy."],
  ];
  const update = (key: string, value: string) => setForm((current) => ({ ...current, [key]: value }));
  const submit = (status: "DRAFT" | "SUBMITTED") => {
    if (status === "SUBMITTED") trackEvent("registration_completed");
    mutation.mutate({
      data: {
        ...registration,
        ...form,
        status,
        skills: form.skills.split(",").map((item) => item.trim()).filter(Boolean),
        areasOfInterest: form.areasOfInterest.split(",").map((item) => item.trim()).filter(Boolean),
        preferredTracks: form.preferredTracks.split(",").map((item) => item.trim()).filter(Boolean),
        organization: form.organization || null,
        role: form.role || null,
        githubUsername: form.githubUsername || null,
        teamStatus: form.teamStatus || null,
        attendanceMode: form.attendanceMode || null,
        accessibilityNotes: form.accessibilityNotes || null,
        policyAcknowledgements: policies,
      },
    });
  };
  const allPoliciesAccepted = requiredPolicies.every(([key]) => policies[key]);
  return (
    <div className="container mx-auto max-w-6xl px-4 py-10 lg:px-8">
      <div className="flex flex-col justify-between gap-5 border-b pb-8 sm:flex-row sm:items-end">
        <div>
          <p className="font-mono text-xs uppercase tracking-[0.22em] text-primary">Participant workspace</p>
          <h1 className="mt-2 text-3xl font-bold tracking-tight sm:text-4xl">Your build path</h1>
          <p className="mt-2 max-w-2xl text-sm text-muted-foreground">Complete your profile and registration for {dashboard.event.name}. Save a draft at any time, then submit when every policy acknowledgement is complete.</p>
        </div>
        <StatusPill value={registration.status} />
      </div>
      <div className="mt-8 grid gap-6 lg:grid-cols-[1fr_0.42fr]">
        <div className="grid gap-6">
        <ProfileForm user={dashboard.user} />
         <OnboardingChecklistPanel />
         <TeamWorkspace />
        <Section eyebrow="Registration" title="Tell the lab how you want to contribute">
          <form className="grid gap-5" onSubmit={(event) => { event.preventDefault(); submit("DRAFT"); }}>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Name" value={form.name} onChange={(value) => update("name", value)} required />
              <Field label="Email" type="email" value={form.email} onChange={(value) => update("email", value)} required />
              <Field label="Organization" value={form.organization} onChange={(value) => update("organization", value)} />
              <Field label="Role or focus" value={form.role} onChange={(value) => update("role", value)} />
              <Field label="GitHub username" value={form.githubUsername} onChange={(value) => update("githubUsername", value)} />
              <Field label="Attendance mode" value={form.attendanceMode} onChange={(value) => update("attendanceMode", value)} placeholder="Remote, in-person, hybrid" />
            </div>
            <Field label="Technical skills" value={form.skills} onChange={(value) => update("skills", value)} placeholder="TypeScript, APIs, security" hint="Separate skills with commas." />
            <Field label="Areas of interest" value={form.areasOfInterest} onChange={(value) => update("areasOfInterest", value)} placeholder="Payments, identity, observability" hint="Separate interests with commas." />
            <Field label="Preferred tracks" value={form.preferredTracks} onChange={(value) => update("preferredTracks", value)} placeholder="Track slugs or names, separated by commas" />
            <Field label="Team status" value={form.teamStatus} onChange={(value) => update("teamStatus", value)} placeholder="Looking for a team, forming a team, already teamed" />
            <label className="grid gap-2 text-sm font-semibold">Accessibility or participation notes<textarea className="min-h-24 rounded-sm border bg-background px-3 py-2 font-normal outline-none ring-primary/30 placeholder:text-muted-foreground focus:ring-2" value={form.accessibilityNotes} onChange={(event) => update("accessibilityNotes", event.target.value)} /></label>
            <div className="border-t pt-5">
              <p className="text-sm font-semibold">Policy acknowledgements</p>
              <div className="mt-3 grid gap-3">
                {requiredPolicies.map(([key, label]) => (
                  <label key={key} className="flex items-start gap-3 text-sm text-muted-foreground">
                    <input type="checkbox" className="mt-0.5 h-4 w-4 accent-primary" checked={Boolean(policies[key])} onChange={(event) => setPolicies((current) => ({ ...current, [key]: event.target.checked }))} />
                    <span>{label}</span>
                  </label>
                ))}
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-3 pt-2">
              <button type="button" disabled={mutation.isPending} onClick={() => submit("DRAFT")} className="inline-flex items-center gap-2 border border-border px-4 py-2.5 text-xs font-bold uppercase tracking-wider hover:bg-muted disabled:opacity-50"><Save className="h-4 w-4" /> Save draft</button>
              <button type="button" disabled={mutation.isPending || !allPoliciesAccepted} onClick={() => submit("SUBMITTED")} className="inline-flex items-center gap-2 bg-primary px-4 py-2.5 text-xs font-bold uppercase tracking-wider text-primary-foreground hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-50"><CheckCircle2 className="h-4 w-4" /> Submit registration</button>
              {!allPoliciesAccepted && <span className="text-xs text-muted-foreground">Accept every policy to submit.</span>}
              {mutation.isError && <span className="text-xs text-destructive">Could not save. Please review the fields and try again.</span>}
            </div>
          </form>
        </Section>
        </div>
        <aside className="grid content-start gap-6">
           <NotificationsPanel initialNotifications={dashboard.notifications} />
          <DashboardSnapshot dashboard={dashboard} />
          <Section eyebrow="Next steps" title="Keep moving">
            <div className="grid gap-3">
              <Link href="/challenges" className="flex items-center justify-between border-b pb-3 text-sm font-semibold hover:text-primary">Review challenge briefs <ArrowRight className="h-4 w-4" /></Link>
              <Link href="/submission" className="flex items-center justify-between border-b pb-3 text-sm font-semibold hover:text-primary">Open team submission <ArrowRight className="h-4 w-4" /></Link>
              <button onClick={() => navigate("/dashboard")} className="flex items-center justify-between border-b pb-3 text-left text-sm font-semibold hover:text-primary">Return to dashboard <ArrowRight className="h-4 w-4" /></button>
              <Link href="/teams" className="flex items-center justify-between text-sm font-semibold hover:text-primary">Explore team formation <ArrowRight className="h-4 w-4" /></Link>
              <Link href="/mentor-help" className="flex items-center justify-between text-sm font-semibold hover:text-primary">Ask a mentor for help <ArrowRight className="h-4 w-4" /></Link>
              {dashboard.user.roles.includes("JUDGE") && <Link href="/judge" className="flex items-center justify-between text-sm font-semibold text-primary hover:underline">Open judge workspace <ArrowRight className="h-4 w-4" /></Link>}
            </div>
          </Section>
          <Section eyebrow="Privacy" title="Your information stays purposeful">
            <p className="text-sm leading-6 text-muted-foreground">Your registration details are used to operate this event, support team formation, and communicate important updates. The organizer can see submissions; public directories remain opt-in.</p>
          </Section>
        </aside>
      </div>
    </div>
  );
}

function ProfileForm({ user }: { user: CurrentUser }) {
  const mutation = useUpdateMyProfile({
    mutation: { onSuccess: () => window.location.reload() },
  });
  const [form, setForm] = useState({
    displayName: user.displayName,
    organization: user.organization ?? "",
    roleDescription: user.roleDescription ?? "",
    technicalSkills: user.technicalSkills.join(", "),
    domainSkills: user.domainSkills.join(", "),
    finosFamiliarity: user.finosFamiliarity ?? "",
    preferredTracks: user.preferredTracks.join(", "),
    participationMode: user.participationMode ?? "",
    timezone: user.timezone,
    teamStatus: user.teamStatus ?? "",
  });
  const set = (key: string, value: string) => setForm((current) => ({ ...current, [key]: value }));
  return (
    <Section eyebrow="Profile" title="How you show up in the lab">
      <form className="grid gap-4" onSubmit={(event) => {
        event.preventDefault();
        mutation.mutate({ data: {
          displayName: form.displayName,
          organization: form.organization || null,
          roleDescription: form.roleDescription || null,
          technicalSkills: form.technicalSkills.split(",").map((item) => item.trim()).filter(Boolean),
          domainSkills: form.domainSkills.split(",").map((item) => item.trim()).filter(Boolean),
          finosFamiliarity: form.finosFamiliarity || null,
          preferredTracks: form.preferredTracks.split(",").map((item) => item.trim()).filter(Boolean),
          participationMode: form.participationMode || null,
          timezone: form.timezone,
          teamStatus: form.teamStatus || null,
        } });
      }}>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Display name" value={form.displayName} onChange={(value) => set("displayName", value)} required />
          <Field label="Organization" value={form.organization} onChange={(value) => set("organization", value)} />
          <Field label="Role description" value={form.roleDescription} onChange={(value) => set("roleDescription", value)} />
          <Field label="FINOS familiarity" value={form.finosFamiliarity} onChange={(value) => set("finosFamiliarity", value)} placeholder="New, familiar, contributor, maintainer" />
          <Field label="Participation mode" value={form.participationMode} onChange={(value) => set("participationMode", value)} />
          <Field label="Timezone" value={form.timezone} onChange={(value) => set("timezone", value)} required />
        </div>
        <Field label="Technical skills" value={form.technicalSkills} onChange={(value) => set("technicalSkills", value)} hint="Separate skills with commas." />
        <Field label="Domain skills" value={form.domainSkills} onChange={(value) => set("domainSkills", value)} hint="Separate skills with commas." />
        <Field label="Preferred tracks" value={form.preferredTracks} onChange={(value) => set("preferredTracks", value)} />
        <Field label="Team status" value={form.teamStatus} onChange={(value) => set("teamStatus", value)} />
        <button type="submit" disabled={mutation.isPending} className="justify-self-start border border-border px-4 py-2.5 text-xs font-bold uppercase tracking-wider hover:bg-muted disabled:opacity-50">Save profile</button>
      </form>
    </Section>
  );
}

function DashboardSnapshot({ dashboard }: { dashboard: ParticipantDashboard }) {
  const startsAt = dashboard.event.startsAt ? new Date(dashboard.event.startsAt) : null;
  const countdown = startsAt && startsAt.getTime() > Date.now()
    ? `${Math.ceil((startsAt.getTime() - Date.now()) / 86_400_000)} days`
    : startsAt ? "Event underway or complete" : "TBA";
  const rows = [
    ["Event countdown", countdown],
    ["Team", dashboard.team ? "Team assigned" : "Not formed"],
    ["Selected challenge", dashboard.selectedChallenge ? "Challenge selected" : "Not selected"],
    ["Next schedule item", dashboard.nextScheduleItem ? "Scheduled" : "TBA"],
    ["Submission", dashboard.submissionStatus],
    ["Mentor requests", String(dashboard.mentorRequests.length)],
    ["Notifications", `${dashboard.notifications.filter((notification) => !notification.readAt).length} unread`],
  ];
  return (
    <Section eyebrow="At a glance" title="Your current status">
      <dl className="grid gap-3">{rows.map(([label, value]) => <div key={label} className="flex items-center justify-between gap-4 border-b pb-3 last:border-0 last:pb-0"><dt className="text-xs text-muted-foreground">{label}</dt><dd className="text-right text-xs font-semibold">{value.replaceAll("_", " ")}</dd></div>)}</dl>
    </Section>
  );
}

function NotificationsPanel({ initialNotifications }: { initialNotifications: ParticipantDashboard["notifications"] }) {
  const notifications = useGetMyNotifications({ limit: 20 });
  const markRead = useMarkNotificationRead({
    mutation: { onSuccess: () => { void notifications.refetch(); } },
  });
  const markAllRead = useMarkAllNotificationsRead({
    mutation: { onSuccess: () => { void notifications.refetch(); } },
  });
  const items = notifications.data?.items ?? initialNotifications;
  const unreadCount = notifications.data?.unreadCount ?? items.filter((item) => !item.readAt).length;
  return (
    <Section eyebrow="Updates" title="Notifications">
      <div className="flex items-center justify-between gap-3">
        <p className="text-xs text-muted-foreground" aria-live="polite">
          {notifications.isLoading ? "Loading updates…" : `${unreadCount} unread update${unreadCount === 1 ? "" : "s"}`}
        </p>
        {unreadCount > 0 && (
          <button
            type="button"
            onClick={() => markAllRead.mutate()}
            disabled={markAllRead.isPending}
            className="text-xs font-bold text-primary hover:underline disabled:opacity-50"
          >
            {markAllRead.isPending ? "Updating…" : "Mark all read"}
          </button>
        )}
      </div>
      {notifications.isError ? (
        <p role="alert" className="mt-4 text-sm text-destructive">Updates could not be loaded. Refresh to try again.</p>
      ) : items.length === 0 ? (
        <div className="mt-5 border border-dashed p-5 text-center">
          <Bell className="mx-auto h-5 w-5 text-muted-foreground" aria-hidden="true" />
          <p className="mt-2 text-sm font-semibold">You’re all caught up</p>
          <p className="mt-1 text-xs text-muted-foreground">Important event updates will appear here.</p>
        </div>
      ) : (
        <ul className="mt-4 grid gap-3" aria-label="Your notifications">
          {items.map((notification) => (
            <li key={notification.id} className={`border p-3 ${notification.readAt ? "bg-background" : "border-primary/30 bg-primary/5"}`}>
              <div className="flex items-start gap-3">
                <Bell className={`mt-0.5 h-4 w-4 shrink-0 ${notification.readAt ? "text-muted-foreground" : "text-primary"}`} aria-hidden="true" />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold">{notification.title}</p>
                  <p className="mt-1 text-xs leading-5 text-muted-foreground">{notification.message}</p>
                  <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1">
                    <time dateTime={notification.createdAt} className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
                      {new Date(notification.createdAt).toLocaleDateString()}
                    </time>
                    {!notification.readAt && (
                      <button
                        type="button"
                        onClick={() => markRead.mutate({ id: notification.id })}
                        disabled={markRead.isPending}
                        className="text-[11px] font-bold text-primary hover:underline disabled:opacity-50"
                      >
                        Mark read
                      </button>
                    )}
                    {notification.actionUrl && (
                      <Link
                        href={notification.actionUrl}
                        onClick={() => { if (!notification.readAt) markRead.mutate({ id: notification.id }); }}
                        className="text-[11px] font-bold text-primary hover:underline"
                      >
                        Open update <ArrowRight className="ml-1 inline h-3 w-3" aria-hidden="true" />
                      </Link>
                    )}
                  </div>
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
    </Section>
  );
}

function TeamWorkspace() {
  const mine = useGetMyTeam();
  const teams = useListTeams();
  const tracks = useListPublicTracks();
  const challenges = useListPublicChallenges();
  const [showCreate, setShowCreate] = useState(false);
  const [form, setForm] = useState<TeamInput>({
    name: "", description: "", trackId: null, challengeId: null, maximumMembers: 5,
    participationMode: "REMOTE", timezone: "America/New_York", skillsAvailable: [], skillsNeeded: [],
    joinStatus: "OPEN", isPublic: true,
  });
  const [message, setMessage] = useState("");
  const [selection, setSelection] = useState<{ trackId: string | null; challengeId: string | null }>({ trackId: null, challengeId: null });
   const create = useCreateTeam({ mutation: { onSuccess: () => { trackEvent("team_created"); setShowCreate(false); setMessage("Team created."); mine.refetch(); }, onError: () => setMessage("Could not create the team. Check the team size and required fields.") } });
  const update = useUpdateTeam({ mutation: { onSuccess: () => { setMessage("Team selection saved."); mine.refetch(); }, onError: () => setMessage("Could not update the team selection. Choose a published challenge for the selected track.") } });
   const join = useJoinTeam({ mutation: { onSuccess: () => { trackEvent("team_joined"); setMessage("Team updated."); mine.refetch(); }, onError: () => setMessage("Could not join this team. It may be full or you may already belong to one.") } });
  const leave = useLeaveTeam({ mutation: { onSuccess: () => { setMessage("You left the team."); mine.refetch(); } } });
  const review = useReviewTeamJoinRequest({ mutation: { onSuccess: () => mine.refetch() } });
  const transfer = useTransferTeamCaptain({ mutation: { onSuccess: () => mine.refetch() } });
  const set = (key: keyof TeamInput, value: string | number | boolean | string[] | null) => setForm((current) => ({ ...current, [key]: value }));
  const csv = (value: string) => value.split(",").map((item) => item.trim()).filter(Boolean);
  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    create.mutate({ data: form });
  };
  const team = mine.data;
  useEffect(() => {
    if (!team) return;
    setSelection({
      trackId: tracks.data?.find((track) => track.slug === team.trackSlug)?.id ?? null,
      challengeId: challenges.data?.find((challenge) => challenge.slug === team.challengeSlug)?.id ?? null,
    });
  }, [team?.id, team?.trackSlug, team?.challengeSlug, tracks.data, challenges.data]);
  const saveSelection = () => {
    if (!team) return;
    update.mutate({
      id: team.id,
      data: {
        name: team.name,
        description: team.description,
        trackId: selection.trackId,
        challengeId: selection.challengeId,
        maximumMembers: team.maximumMembers,
        participationMode: team.participationMode,
        timezone: team.timezone,
        skillsAvailable: team.skillsAvailable,
        skillsNeeded: team.skillsNeeded,
        joinStatus: team.joinStatus,
        isPublic: team.isPublic,
      },
    });
  };
  return (
    <Section eyebrow="Team formation" title={team ? team.name : "Find or form your team"}>
      {team ? (
        <div className="grid gap-5">
          <div className="flex flex-wrap items-center justify-between gap-3"><p className="max-w-xl text-sm leading-6 text-muted-foreground">{team.description}</p><button type="button" onClick={() => leave.mutate({ id: team.id })} className="border border-border px-3 py-2 text-xs font-bold uppercase tracking-wider hover:bg-muted">Leave team</button></div>
          <div className="grid gap-2 sm:grid-cols-2">{team.members.map((member) => <div key={member.id} className="flex items-center justify-between border bg-muted/20 px-3 py-2 text-sm"><span>{member.displayName}</span><span className="flex items-center gap-2 font-mono text-[10px] uppercase text-muted-foreground">{member.role}{team.isCaptain && member.role === "MEMBER" && <button type="button" onClick={() => transfer.mutate({ id: team.id, data: { userId: member.userId } })} className="font-sans font-bold text-primary hover:underline">Make captain</button>}</span></div>)}</div>
          {team.isCaptain && team.pendingRequests.length > 0 && <div className="border-t pt-4"><p className="text-sm font-semibold">Join requests</p><div className="mt-3 grid gap-2">{team.pendingRequests.map((request) => <div key={request.id} className="flex flex-wrap items-center justify-between gap-3 border px-3 py-3 text-sm"><span><strong>{request.displayName}</strong>{request.message && <span className="ml-2 text-muted-foreground">“{request.message}”</span>}</span><span className="flex gap-2"><button type="button" onClick={() => review.mutate({ id: team.id, requestId: request.id, data: { status: "ACCEPTED" } })} className="inline-flex items-center gap-1 border border-emerald-200 px-2 py-1 text-xs font-bold text-emerald-700"><Check className="h-3 w-3" /> Accept</button><button type="button" onClick={() => review.mutate({ id: team.id, requestId: request.id, data: { status: "REJECTED" } })} className="inline-flex items-center gap-1 border border-border px-2 py-1 text-xs font-bold text-muted-foreground"><X className="h-3 w-3" /> Decline</button></span></div>)}</div></div>}
           {team.isCaptain && !team.challengeTitle && <TeamSelectionForm tracks={tracks.data ?? []} challenges={challenges.data ?? []} selection={selection} onChange={setSelection} onSave={saveSelection} saving={update.isPending} />}
          <p className="text-xs text-muted-foreground">{team.memberCount} / {team.maximumMembers} members · {team.joinStatus.replaceAll("_", " ")} · {team.timezone}</p>
        </div>
      ) : (
        <div className="grid gap-5">
          <div className="flex flex-wrap gap-3"><button type="button" onClick={() => setShowCreate((value) => !value)} className="inline-flex items-center gap-2 bg-primary px-4 py-2.5 text-xs font-bold uppercase tracking-wider text-primary-foreground"><Users className="h-4 w-4" /> {showCreate ? "Close form" : "Create a team"}</button><Link href="/teams" className="inline-flex items-center gap-2 border border-border px-4 py-2.5 text-xs font-bold uppercase tracking-wider hover:bg-muted"><UserPlus className="h-4 w-4" /> Browse all teams</Link></div>
          {showCreate && <form onSubmit={submit} className="grid gap-4 border bg-muted/20 p-4"><div className="grid gap-4 sm:grid-cols-2"><Field label="Team name" value={form.name} onChange={(value) => set("name", value)} required /><Field label="Timezone" value={form.timezone} onChange={(value) => set("timezone", value)} required /><Field label="Maximum members" type="number" value={String(form.maximumMembers)} onChange={(value) => set("maximumMembers", Number(value))} required /><label className="grid gap-2 text-sm font-semibold">Participation<select value={form.participationMode} onChange={(event) => set("participationMode", event.target.value)} className="h-11 rounded-sm border bg-background px-3 font-normal"><option value="REMOTE">Remote</option><option value="IN_PERSON">In person</option><option value="HYBRID">Hybrid</option></select></label></div><label className="grid gap-2 text-sm font-semibold">Description<textarea required value={form.description} onChange={(event) => set("description", event.target.value)} className="min-h-20 rounded-sm border bg-background px-3 py-2 font-normal" /></label><div className="grid gap-4 sm:grid-cols-2"><label className="grid gap-2 text-sm font-semibold">Track<select value={form.trackId ?? ""} onChange={(event) => set("trackId", event.target.value || null)} className="h-11 rounded-sm border bg-background px-3 font-normal"><option value="">Choose later</option>{tracks.data?.map((track) => <option key={track.id} value={track.id}>{track.name}</option>)}</select></label><label className="grid gap-2 text-sm font-semibold">Challenge<select value={form.challengeId ?? ""} onChange={(event) => set("challengeId", event.target.value || null)} className="h-11 rounded-sm border bg-background px-3 font-normal"><option value="">Choose later</option>{challenges.data?.map((challenge) => <option key={challenge.id} value={challenge.id}>{challenge.title}</option>)}</select></label></div><Field label="Skills available" value={form.skillsAvailable.join(", ")} onChange={(value) => set("skillsAvailable", csv(value))} hint="Separate skills with commas." /><Field label="Skills needed" value={form.skillsNeeded.join(", ")} onChange={(value) => set("skillsNeeded", csv(value))} hint="Separate skills with commas." /><div className="flex items-center gap-4"><label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={form.isPublic} onChange={(event) => set("isPublic", event.target.checked)} className="h-4 w-4 accent-primary" /> List this team publicly</label><label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={form.joinStatus === "REQUEST_ONLY"} onChange={(event) => set("joinStatus", event.target.checked ? "REQUEST_ONLY" : "OPEN")} className="h-4 w-4 accent-primary" /> Approve join requests</label></div><button type="submit" disabled={create.isPending} className="justify-self-start bg-primary px-4 py-2.5 text-xs font-bold uppercase tracking-wider text-primary-foreground disabled:opacity-50">{create.isPending ? "Creating…" : "Create team"}</button></form>}
          <div className="grid gap-3">{teams.data?.slice(0, 5).map((candidate) => <div key={candidate.id} className="flex flex-wrap items-center justify-between gap-3 border px-3 py-3"><div><p className="font-semibold">{candidate.name}</p><p className="text-xs text-muted-foreground">{candidate.memberCount} / {candidate.maximumMembers} · {candidate.skillsNeeded.join(", ") || "Open to collaborators"}</p></div>{candidate.joinStatus !== "CLOSED" && <button type="button" onClick={() => join.mutate({ id: candidate.id, data: {} })} className="inline-flex items-center gap-1 text-xs font-bold uppercase tracking-wider text-primary hover:underline">Join <ArrowRight className="h-3 w-3" /></button>}</div>)}</div>
        </div>
      )}
      {message && <p role="status" aria-live="polite" className="mt-4 text-xs text-muted-foreground">{message}</p>}
    </Section>
  );
}

function TeamSelectionForm({
  tracks,
  challenges,
  selection,
  onChange,
  onSave,
  saving,
}: {
  tracks: Array<{ id: string; slug: string; name: string }>;
  challenges: Array<{ id: string; title: string; trackSlug: string }>;
  selection: { trackId: string | null; challengeId: string | null };
  onChange: (value: { trackId: string | null; challengeId: string | null }) => void;
  onSave: () => void;
  saving: boolean;
}) {
  const selectedTrackSlug = tracks.find((track) => track.id === selection.trackId)?.slug;
  const availableChallenges = challenges.filter((challenge) => !selectedTrackSlug || challenge.trackSlug === selectedTrackSlug);
  return (
    <div className="grid gap-3 border-t pt-4">
      <div>
        <p className="text-sm font-semibold">Complete challenge selection</p>
        <p className="mt-1 text-xs text-muted-foreground">Choose the track and published challenge your team will build for.</p>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="grid gap-2 text-sm font-semibold">Track
          <select value={selection.trackId ?? ""} onChange={(event) => onChange({ trackId: event.target.value || null, challengeId: null })} className="h-11 rounded-sm border bg-background px-3 font-normal">
            <option value="">Select a track</option>
            {tracks.map((track) => <option key={track.id} value={track.id}>{track.name}</option>)}
          </select>
        </label>
        <label className="grid gap-2 text-sm font-semibold">Challenge
          <select value={selection.challengeId ?? ""} onChange={(event) => onChange({ ...selection, challengeId: event.target.value || null })} className="h-11 rounded-sm border bg-background px-3 font-normal">
            <option value="">Select a challenge</option>
            {availableChallenges.map((challenge) => <option key={challenge.id} value={challenge.id}>{challenge.title}</option>)}
          </select>
        </label>
      </div>
      <button type="button" onClick={onSave} disabled={!selection.trackId || !selection.challengeId || saving} className="justify-self-start bg-primary px-4 py-2.5 text-xs font-bold uppercase tracking-wider text-primary-foreground disabled:opacity-50">
        {saving ? "Saving…" : "Save challenge selection"}
      </button>
    </div>
  );
}

function Field({ label, value, onChange, type = "text", placeholder, hint, required = false }: { label: string; value: string; onChange: (value: string) => void; type?: string; placeholder?: string; hint?: string; required?: boolean }) {
  return <label className="grid gap-2 text-sm font-semibold">{label}<input required={required} type={type} value={value} placeholder={placeholder} onChange={(event) => onChange(event.target.value)} className="h-11 rounded-sm border bg-background px-3 font-normal outline-none ring-primary/30 placeholder:text-muted-foreground focus:ring-2" />{hint && <span className="text-xs font-normal text-muted-foreground">{hint}</span>}</label>;
}

const REGISTRATION_AVAILABILITY_STATES = new Set(["REGISTRATION", "TEAM_FORMATION", "PRE_EVENT"]);
const CFP_AVAILABILITY_STATES = new Set(["CFP", "REGISTRATION", "TEAM_FORMATION", "PRE_EVENT"]);

export function AdminPage() {
  const overview = useGetAdminOverview();
  const users = useListAdminUsers();
  const registrations = useListAdminRegistrations();
  const audit = useListAdminAuditLog();
  const config = useGetAdminEventConfig();
  const updateConfig = useUpdateAdminEventConfig();
  const [draft, setDraft] = useState<AdminEventConfigUpdate | null>(null);
  const [socialLinksText, setSocialLinksText] = useState("");
  useEffect(() => {
    if (config.data) {
      setDraft({
        ...config.data,
        startsAt: config.data.startsAt ?? null,
        endsAt: config.data.endsAt ?? null,
        location: config.data.location ?? null,
        format: config.data.format ?? null,
        supportContact: config.data.supportContact ?? null,
      });
      setSocialLinksText(config.data.socialLinks.map((link) => `${link.label}|${link.url}`).join("\n"));
    }
  }, [config.data]);
  if (overview.isLoading || config.isLoading) return <LoadingState label="Loading organizer console…" />;
  if (overview.error || !overview.data || !draft) return <AccessPanel title="Organizer console unavailable" body="You may not have the required role, or the event configuration is not ready yet." forbidden />;
  const setDraftValue = (key: keyof AdminEventConfigUpdate, value: string | boolean | number | null) => setDraft((current) => {
    if (!current) return current;
    const next = { ...current, [key]: value };
    if (key === "state" && typeof value === "string") {
      if (!REGISTRATION_AVAILABILITY_STATES.has(value)) next.registrationOpen = false;
      if (!CFP_AVAILABILITY_STATES.has(value)) next.cfpOpen = false;
    }
    return next;
  });
  const setBrandingText = (key: "organizationName" | "logoAssetUrl" | "faviconAssetUrl" | "footerIdentity" | "copyrightText" | "legalText" | "contactInformation", value: string | null) => setDraft((current) => current ? ({ ...current, branding: { ...current.branding, [key]: value } }) : current);
  const setBrandingTypography = (key: keyof EventBranding["typography"], value: string) => setDraft((current) => current ? ({ ...current, branding: { ...current.branding, typography: { ...current.branding.typography, [key]: value } } }) : current);
  const setBrandingSocialMetadata = (key: keyof EventBranding["socialMetadata"], value: string | null) => setDraft((current) => current ? ({ ...current, branding: { ...current.branding, socialMetadata: { ...current.branding.socialMetadata, [key]: value } } }) : current);
  return (
    <div className="container mx-auto max-w-7xl px-4 py-10 lg:px-8">
      <div className="flex flex-col justify-between gap-4 border-b pb-8 sm:flex-row sm:items-end">
        <div><p className="font-mono text-xs uppercase tracking-[0.22em] text-primary">Protected organizer console</p><h1 className="mt-2 text-3xl font-bold tracking-tight">Operate the Build Lab</h1><p className="mt-2 text-sm text-muted-foreground">Manage the event configuration and review the registration pipeline. Every configuration change is audited.</p></div>
         <div className="flex flex-wrap items-center gap-3"><Link href="/contributions" className="border border-primary/30 px-3 py-2 text-xs font-bold uppercase tracking-wider text-primary hover:bg-primary/5">Contribution tracker</Link><StatusPill value="ADMIN" /></div>
      </div>
      <div className="mt-8 grid gap-4 sm:grid-cols-3">
        {[["Users", overview.data.users], ["Registrations", overview.data.registrations], ["Submitted", overview.data.submittedRegistrations]].map(([label, value]) => <div key={label} className="border border-border bg-card p-5"><p className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">{label}</p><p className="mt-2 text-3xl font-bold">{value}</p></div>)}
      </div>
      <div className="mt-6 grid gap-6 xl:grid-cols-[0.9fr_1.1fr]">
        <Section eyebrow="Event configuration" title="Keep the public truth current">
          <form className="grid gap-4" onSubmit={(event) => {
            event.preventDefault();
            const socialLinks = socialLinksText.split("\n").map((line) => line.split("|").map((part) => part.trim())).filter((parts) => parts.length === 2 && parts[0] && parts[1]).map(([label, url]) => ({ label, url }));
            updateConfig.mutate({ data: { ...draft, socialLinks } });
          }}>
            <Field label="Event name" value={draft.name} onChange={(value) => setDraftValue("name", value)} required />
            <Field label="Tagline" value={draft.tagline} onChange={(value) => setDraftValue("tagline", value)} required />
            <div className="grid gap-4 sm:grid-cols-2"><Field label="Timezone" value={draft.timezone} onChange={(value) => setDraftValue("timezone", value)} required /><Field label="Location" value={draft.location ?? ""} onChange={(value) => setDraftValue("location", value)} /></div>
            <div className="grid gap-4 sm:grid-cols-2"><Field label="Format" value={draft.format ?? ""} onChange={(value) => setDraftValue("format", value)} placeholder="Remote, hybrid, in-person" /><Field label="Event state" value={draft.state} onChange={(value) => setDraftValue("state", value)} /></div>
            <Field label="Branding mode" value={draft.brandMode} onChange={(value) => setDraftValue("brandMode", value)} placeholder="official" />
            <div className="border-t pt-4"><p className="mb-3 font-mono text-xs uppercase tracking-wider text-primary">Central brand configuration</p><div className="grid gap-4"><div className="grid gap-4 sm:grid-cols-2"><Field label="Organization name" value={draft.branding.organizationName} onChange={(value) => setBrandingText("organizationName", value)} required /><Field label="Approved logo asset URL" value={draft.branding.logoAssetUrl ?? ""} onChange={(value) => setBrandingText("logoAssetUrl", value || null)} placeholder="TBD — add an approved FINOS asset" /></div><div className="grid gap-4 sm:grid-cols-2"><Field label="Approved favicon asset URL" value={draft.branding.faviconAssetUrl ?? ""} onChange={(value) => setBrandingText("faviconAssetUrl", value || null)} placeholder="TBD — add an approved FINOS asset" /><Field label="Contact information" value={draft.branding.contactInformation ?? ""} onChange={(value) => setBrandingText("contactInformation", value || null)} placeholder="TBD" /></div><div className="grid gap-4 sm:grid-cols-2"><Field label="Sans typography" value={draft.branding.typography.sans} onChange={(value) => setBrandingTypography("sans", value)} required /><Field label="Monospace typography" value={draft.branding.typography.mono} onChange={(value) => setBrandingTypography("mono", value)} required /></div><Field label="Footer identity" value={draft.branding.footerIdentity} onChange={(value) => setBrandingText("footerIdentity", value)} required /><Field label="Copyright text" value={draft.branding.copyrightText} onChange={(value) => setBrandingText("copyrightText", value)} hint="Use {year} for the current year." required /><label className="grid gap-2 text-sm font-semibold">Legal text<textarea className="min-h-20 rounded-sm border bg-background px-3 py-2 font-normal outline-none ring-primary/30 focus:ring-2" value={draft.branding.legalText} onChange={(event) => setBrandingText("legalText", event.target.value)} /></label><div className="grid gap-4 sm:grid-cols-2"><Field label="Social metadata title" value={draft.branding.socialMetadata.title} onChange={(value) => setBrandingSocialMetadata("title", value)} required /><Field label="Social metadata image URL" value={draft.branding.socialMetadata.imageUrl ?? ""} onChange={(value) => setBrandingSocialMetadata("imageUrl", value || null)} placeholder="TBD" /></div><label className="grid gap-2 text-sm font-semibold">Social metadata description<textarea className="min-h-20 rounded-sm border bg-background px-3 py-2 font-normal outline-none ring-primary/30 focus:ring-2" value={draft.branding.socialMetadata.description} onChange={(event) => setBrandingSocialMetadata("description", event.target.value)} /></label></div></div>
            <div className="grid gap-4 sm:grid-cols-2"><Field label="Start (ISO)" value={draft.startsAt ?? ""} onChange={(value) => setDraftValue("startsAt", value)} /><Field label="End (ISO)" value={draft.endsAt ?? ""} onChange={(value) => setDraftValue("endsAt", value)} /></div>
            <Field label="Support contact" value={draft.supportContact ?? ""} onChange={(value) => setDraftValue("supportContact", value)} />
            <div className="grid gap-4 sm:grid-cols-2"><Field label="Default team max members" type="number" value={String(draft.defaultTeamMaxMembers)} onChange={(value) => setDraftValue("defaultTeamMaxMembers", Number(value))} required /><Field label="Minimum team members" type="number" value={String(draft.minimumTeamMembers)} onChange={(value) => setDraftValue("minimumTeamMembers", Number(value))} required /></div>
            <label className="grid gap-2 text-sm font-semibold">Organization notice<textarea className="min-h-24 rounded-sm border bg-background px-3 py-2 font-normal outline-none ring-primary/30 focus:ring-2" value={draft.independenceNotice} onChange={(event) => setDraftValue("independenceNotice", event.target.value)} /></label>
            <label className="grid gap-2 text-sm font-semibold">Social links<textarea className="min-h-24 rounded-sm border bg-background px-3 py-2 font-mono text-xs font-normal outline-none ring-primary/30 focus:ring-2" value={socialLinksText} onChange={(event) => setSocialLinksText(event.target.value)} placeholder={"GitHub|https://github.com/example\nLinkedIn|https://linkedin.com/company/example"} /><span className="text-xs font-normal text-muted-foreground">One link per line in Label|URL format.</span></label>
             <label className="flex items-center gap-3 text-sm"><input type="checkbox" className="h-4 w-4 accent-primary" checked={draft.registrationOpen} disabled={!REGISTRATION_AVAILABILITY_STATES.has(draft.state)} onChange={(event) => setDraftValue("registrationOpen", event.target.checked)} /> Registration is open</label>
             <label className="flex items-center gap-3 text-sm"><input type="checkbox" className="h-4 w-4 accent-primary" checked={draft.cfpOpen} disabled={!CFP_AVAILABILITY_STATES.has(draft.state)} onChange={(event) => setDraftValue("cfpOpen", event.target.checked)} /> Call for proposals is open</label>
             <p className="text-xs text-muted-foreground">Availability can be closed early, but cannot be enabled outside its lifecycle phase.</p>
            <button type="submit" disabled={updateConfig.isPending} className="mt-2 inline-flex items-center justify-center gap-2 bg-primary px-4 py-2.5 text-xs font-bold uppercase tracking-wider text-primary-foreground disabled:opacity-50"><Save className="h-4 w-4" /> {updateConfig.isPending ? "Saving…" : "Save configuration"}</button>
            {updateConfig.isSuccess && <p className="text-xs text-emerald-600">Saved and recorded in the audit log.</p>}
          </form>
        </Section>
        <div className="grid gap-6">
          <Section eyebrow="Registration queue" title="Recent participant submissions">
            <div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead className="border-b text-xs uppercase tracking-wider text-muted-foreground"><tr><th className="pb-3 pr-4">Name</th><th className="pb-3 pr-4">Organization</th><th className="pb-3 pr-4">Status</th><th className="pb-3">Updated</th></tr></thead><tbody>{(registrations.data ?? []).slice(0, 8).map((item) => <tr key={item.id} className="border-b last:border-0"><td className="py-3 pr-4 font-semibold">{item.name}</td><td className="py-3 pr-4 text-muted-foreground">{item.organization || "—"}</td><td className="py-3 pr-4"><StatusPill value={item.status} /></td><td className="py-3 text-xs text-muted-foreground">{new Date(item.updatedAt).toLocaleDateString()}</td></tr>)}</tbody></table>{registrations.data?.length === 0 && <p className="py-6 text-sm text-muted-foreground">No registrations yet.</p>}</div>
          </Section>
          <Section eyebrow="Access review" title="Users and audit trail">
            <p className="text-sm text-muted-foreground">{users.data?.length ?? 0} local profiles provisioned. {audit.data?.length ?? 0} audited changes retained in the latest view.</p>
            <div className="mt-4 grid gap-2">{(audit.data ?? []).slice(0, 5).map((entry) => <div key={entry.id} className="flex items-center justify-between border-b py-2 text-xs"><span className="font-mono uppercase">{entry.action}</span><span className="text-muted-foreground">{new Date(entry.createdAt).toLocaleString()}</span></div>)}</div>
          </Section>
        </div>
      </div>
      <AdminCollaboration />
      <AdminMentoring />
      <AdminSubmissions />
      <AdminJudging />
      <EventOperations />
    </div>
  );
}

function AdminCollaboration() {
  const proposals = useListAdminChallengeProposals();
  const teams = useListAdminTeams();
  const published = useListPublicChallenges();
  const review = useReviewChallengeProposal();
  const publish = usePublishChallengeProposal();
  const [scores, setScores] = useState<Record<string, Record<string, number>>>({});
  const [notes, setNotes] = useState<Record<string, string>>({});
  const rubric = [
    ["financialProblem", 15], ["finosAlignment", 20], ["openSourceValue", 15], ["feasibility", 15],
    ["dataAvailability", 10], ["reproducibility", 10], ["support", 10], ["securityLegal", 5],
  ] as const;
  const scoreFor = (id: string, key: string) => scores[id]?.[key] ?? 0;
  const submitReview = (proposalId: string, decision: "APPROVED" | "NEEDS_CHANGES" | "REJECTED") => {
    const proposalScores = Object.fromEntries(rubric.map(([key]) => [key, scoreFor(proposalId, key)]));
    review.mutate({ id: proposalId, data: { scores: proposalScores, reviewerNotes: notes[proposalId] ?? "", decision } });
  };
  return (
    <div className="mt-8 grid gap-6">
      <Section eyebrow="Challenge proposals" title="Review the CFP pipeline">
        <div className="grid gap-4">
          {(proposals.data ?? []).map((proposal) => (
            <div key={proposal.id} className="border bg-muted/10 p-4">
              <div className="flex flex-wrap items-start justify-between gap-3"><div><h3 className="font-semibold">{proposal.title}</h3><p className="mt-1 text-xs text-muted-foreground">{proposal.ownerDisplayName} · {proposal.trackName ?? "Track not selected"} · submitted {proposal.submittedAt ? new Date(proposal.submittedAt).toLocaleDateString() : "not yet"}</p></div><StatusPill value={proposal.status} /></div>
              <p className="mt-3 text-sm leading-6 text-muted-foreground">{proposal.shortDescription}</p>
              <div className="mt-4 grid gap-3 sm:grid-cols-4">{rubric.map(([key, maximum]) => <label key={key} className="grid gap-1 text-[10px] font-bold uppercase tracking-wider text-muted-foreground">{key.replace(/([A-Z])/g, " $1")} / {maximum}<input type="number" min={0} max={maximum} value={scoreFor(proposal.id, key)} onChange={(event) => setScores((current) => ({ ...current, [proposal.id]: { ...current[proposal.id], [key]: Number(event.target.value) } }))} className="h-9 rounded-sm border bg-background px-2 text-sm font-normal text-foreground" /></label>)}</div>
              <textarea value={notes[proposal.id] ?? proposal.reviewerNotes ?? ""} onChange={(event) => setNotes((current) => ({ ...current, [proposal.id]: event.target.value }))} placeholder="Reviewer notes and required changes" className="mt-4 min-h-20 w-full rounded-sm border bg-background px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-primary/30" />
              <div className="mt-3 flex flex-wrap items-center gap-2"><button type="button" onClick={() => submitReview(proposal.id, "APPROVED")} className="bg-primary px-3 py-2 text-xs font-bold uppercase tracking-wider text-primary-foreground">Approve</button><button type="button" onClick={() => submitReview(proposal.id, "NEEDS_CHANGES")} className="border px-3 py-2 text-xs font-bold uppercase tracking-wider hover:bg-muted">Request changes</button><button type="button" onClick={() => submitReview(proposal.id, "REJECTED")} className="border px-3 py-2 text-xs font-bold uppercase tracking-wider text-destructive hover:bg-muted">Reject</button>{proposal.status === "APPROVED" && proposal.trackId && <button type="button" onClick={() => publish.mutate({ id: proposal.id, data: { trackId: proposal.trackId! } })} className="ml-auto inline-flex items-center gap-2 border border-emerald-300 px-3 py-2 text-xs font-bold uppercase tracking-wider text-emerald-700"><CheckCircle2 className="h-4 w-4" /> Publish challenge</button>}</div>
            </div>
          ))}
          {proposals.data?.length === 0 && <p className="text-sm text-muted-foreground">No challenge proposals have been submitted.</p>}
        </div>
      </Section>
      <Section eyebrow="Teams" title="Formation overview">
        <div className="overflow-x-auto"><table className="w-full min-w-[600px] text-left text-sm"><thead className="border-b text-[10px] uppercase tracking-wider text-muted-foreground"><tr><th className="pb-3 pr-4">Team</th><th className="pb-3 pr-4">Challenge</th><th className="pb-3 pr-4">Members</th><th className="pb-3">Join policy</th></tr></thead><tbody>{(teams.data ?? []).map((team) => <tr key={team.id} className="border-b last:border-0"><td className="py-3 pr-4 font-semibold">{team.name}</td><td className="py-3 pr-4 text-muted-foreground">{team.challengeTitle ?? "—"}</td><td className="py-3 pr-4">{team.memberCount} / {team.maximumMembers}</td><td className="py-3"><StatusPill value={team.joinStatus} /></td></tr>)}</tbody></table>{teams.data?.length === 0 && <p className="py-5 text-sm text-muted-foreground">No teams formed yet.</p>}</div>
      </Section>
      <Section eyebrow="Published challenges" title="Public challenge catalog">
        <div className="grid gap-2 sm:grid-cols-2">{(published.data ?? []).map((challenge) => <Link key={challenge.id} href={`/challenges/${challenge.slug}`} className="flex items-center justify-between border px-4 py-3 text-sm font-semibold hover:border-primary"><span>{challenge.title}</span><ArrowRight className="h-4 w-4 text-primary" /></Link>)}</div>
        {published.data?.length === 0 && <p className="text-sm text-muted-foreground">No challenges are published yet.</p>}
      </Section>
    </div>
  );
}