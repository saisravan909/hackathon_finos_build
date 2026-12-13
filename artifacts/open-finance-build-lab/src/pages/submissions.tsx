import { useEffect, useState, type ReactNode } from "react";
import { Link } from "wouter";
import {
  useCreateAdminSubmissionExtension,
  useGetAdminSubmissionDeadline,
  useGetMySubmission,
  useGetMyTeam,
  useListAdminSubmissionExtensions,
  useListAdminSubmissions,
  useListAdminValidationFailures,
  useListPublicChallenges,
  useListPublicTracks,
  useSaveMySubmission,
  useSubmitMySubmission,
  useUnlockAdminSubmission,
  useValidateMySubmission,
  useWithdrawMySubmission,
  useUpdateAdminSubmissionDeadline,
  type AdminSubmission,
  type Submission,
  type SubmissionDeadlineInput,
  type SubmissionInput,
  type SubmissionValidationCheck,
} from "@workspace/api-client-react";
import { AlertTriangle, ArrowRight, CheckCircle2, Clock3, ExternalLink, LockKeyhole, Save, ShieldAlert, Unlock, XCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { trackEvent } from "@/lib/analytics";

function Panel({ eyebrow, title, children }: { eyebrow: string; title: ReactNode; children: ReactNode }) {
  return <section className="border border-border bg-card p-5 shadow-sm sm:p-7"><p className="font-mono text-[10px] uppercase tracking-[0.2em] text-primary">{eyebrow}</p><h2 className="mt-2 text-xl font-bold tracking-tight">{title}</h2><div className="mt-5">{children}</div></section>;
}

function Loading({ label }: { label: string }) {
  return <div role="status" className="container mx-auto px-4 py-20 text-center font-mono text-xs uppercase tracking-widest text-muted-foreground">{label}</div>;
}

function Status({ value }: { value: string }) {
  const tone = value === "VALID" || value === "SUBMITTED" ? "border-emerald-200 bg-emerald-50 text-emerald-700" : value === "INVALID" || value === "LATE" ? "border-amber-200 bg-amber-50 text-amber-800" : "border-primary/20 bg-primary/10 text-primary";
  return <span className={`inline-flex rounded-full border px-2.5 py-1 font-mono text-[10px] uppercase tracking-wider ${tone}`}>{value.replaceAll("_", " ")}</span>;
}

function TextField({ label, value, onChange, placeholder, required = false, multiline = false, disabled = false, hint }: { label: string; value: string; onChange: (value: string) => void; placeholder?: string; required?: boolean; multiline?: boolean; disabled?: boolean; hint?: string }) {
  const id = `submission-${label.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`;
  const hintId = `${id}-hint`;
  return <label htmlFor={id} className="grid gap-2 text-sm font-semibold">{label}{multiline ? <textarea id={id} aria-describedby={hint ? hintId : undefined} required={required} disabled={disabled} value={value} onChange={(event) => onChange(event.target.value)} placeholder={placeholder} className="min-h-28 rounded-sm border bg-background px-3 py-2 font-normal outline-none placeholder:text-muted-foreground focus:ring-2 focus:ring-primary/30 disabled:cursor-not-allowed disabled:bg-muted/50" /> : <input id={id} aria-describedby={hint ? hintId : undefined} required={required} disabled={disabled} value={value} onChange={(event) => onChange(event.target.value)} placeholder={placeholder} className="h-11 rounded-sm border bg-background px-3 font-normal outline-none placeholder:text-muted-foreground focus:ring-2 focus:ring-primary/30 disabled:cursor-not-allowed disabled:bg-muted/50" />}{hint && <span id={hintId} className="text-xs font-normal leading-5 text-muted-foreground">{hint}</span>}</label>;
}

function Countdown({ deadlineAt, timezone }: { deadlineAt?: string | null; timezone: string }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const interval = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(interval);
  }, []);
  if (!deadlineAt) return <div className="border border-dashed p-4 text-sm text-muted-foreground">Submission deadline has not been configured yet.</div>;
  const remaining = Math.max(0, new Date(deadlineAt).getTime() - now);
  const seconds = Math.floor(remaining / 1000);
  const days = Math.floor(seconds / 86400);
  const hours = Math.floor((seconds % 86400) / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const secs = seconds % 60;
  const reached = remaining === 0;
  return <div className={`border p-4 ${reached ? "border-amber-300 bg-amber-50/60" : "border-primary/20 bg-primary/5"}`} aria-live="polite">
    <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider"><Clock3 className="h-4 w-4 text-primary" />{reached ? "Submission deadline reached" : "Time remaining"}</div>
    <p className="mt-2 font-mono text-2xl font-bold tracking-tight">{reached ? "00:00:00" : `${days}d ${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}:${String(secs).padStart(2, "0")}`}</p>
    <p className="mt-1 text-xs text-muted-foreground">Deadline: {new Date(deadlineAt).toLocaleString(undefined, { timeZone: timezone, dateStyle: "medium", timeStyle: "short" })} ({timezone})</p>
  </div>;
}

function checkIcon(status: SubmissionValidationCheck["status"]) {
  if (status === "PASS") return <CheckCircle2 className="h-4 w-4 text-emerald-600" />;
  if (status === "FAIL") return <XCircle className="h-4 w-4 text-destructive" />;
  return <AlertTriangle className="h-4 w-4 text-amber-600" />;
}

function ValidationResults({ submission }: { submission: Submission }) {
  if (!submission.validationChecks.length) return <p className="text-sm text-muted-foreground">Run automated checks after saving your draft. Checks cover format, required fields, public repository access, README presence, and duplicate repositories.</p>;
  return <div className="grid gap-2">
    {submission.validationChecks.map((check) => <div key={check.id} className="flex items-start gap-3 border bg-background p-3"><span className="mt-0.5 shrink-0">{checkIcon(check.status)}</span><div><p className="text-sm font-semibold">{check.message}</p><p className="mt-1 font-mono text-[10px] uppercase tracking-wider text-muted-foreground">{check.checkKey.replaceAll("-", " ")} · {check.status}</p></div></div>)}
  </div>;
}

const emptyForm: SubmissionInput = {
  projectTitle: "",
  trackId: null,
  challengeId: null,
  problemStatement: "",
  solutionSummary: "",
  technicalArchitecture: "",
  repositoryUrl: "",
  demoUrl: null,
  documentationUrl: null,
  technologies: [],
  aiUsage: "",
  preExistingComponents: "",
  hackathonWork: "",
  securityPrivacyConsiderations: "",
  limitations: "",
  contributionTarget: "",
  finosIssuePrUrl: null,
  thirtyDayMilestone: "",
  architectureDiagramUrl: null,
  screenshotUrls: [],
};

function formFromSubmission(submission: Submission | null | undefined): SubmissionInput {
  if (!submission) return { ...emptyForm };
  return {
    projectTitle: submission.projectTitle,
    trackId: submission.trackId,
    challengeId: submission.challengeId,
    problemStatement: submission.problemStatement,
    solutionSummary: submission.solutionSummary,
    technicalArchitecture: submission.technicalArchitecture,
    repositoryUrl: submission.repositoryUrl,
    demoUrl: submission.demoUrl ?? null,
    documentationUrl: submission.documentationUrl ?? null,
    technologies: submission.technologies,
    aiUsage: submission.aiUsage,
    preExistingComponents: submission.preExistingComponents,
    hackathonWork: submission.hackathonWork,
    securityPrivacyConsiderations: submission.securityPrivacyConsiderations,
    limitations: submission.limitations,
    contributionTarget: submission.contributionTarget,
    finosIssuePrUrl: submission.finosIssuePrUrl ?? null,
    thirtyDayMilestone: submission.thirtyDayMilestone,
    architectureDiagramUrl: submission.architectureDiagramUrl ?? null,
    screenshotUrls: submission.screenshotUrls,
  };
}

export function SubmissionPage() {
  useEffect(() => {
    trackEvent("submission_started");
  }, []);
  const submission = useGetMySubmission();
  const team = useGetMyTeam();
  const tracks = useListPublicTracks();
  const challenges = useListPublicChallenges();
  const [form, setForm] = useState<SubmissionInput>(() => ({ ...emptyForm }));
  const [message, setMessage] = useState("");
  const [initialized, setInitialized] = useState(false);
  const save = useSaveMySubmission({ mutation: { onSuccess: (data) => { setMessage("Draft saved."); submission.refetch(); setForm(formFromSubmission(data)); }, onError: () => setMessage("Could not save. The deadline may have passed or a field needs attention.") } });
  const validate = useValidateMySubmission({ mutation: { onSuccess: () => { setMessage("Automated checks completed."); submission.refetch(); } } });
  const submit = useSubmitMySubmission({ mutation: { onSuccess: () => { trackEvent("submission_completed"); setMessage("Submission received."); submission.refetch(); } } });
  const withdraw = useWithdrawMySubmission({ mutation: { onSuccess: () => { setMessage("Submission withdrawn."); submission.refetch(); } } });
  useEffect(() => {
    if (!initialized && !submission.isLoading && !team.isLoading) {
      setForm(formFromSubmission(submission.data));
      setInitialized(true);
    }
  }, [initialized, submission.data, submission.isLoading, team.data, team.isLoading]);
  const set = (key: keyof SubmissionInput, value: string | string[] | null) => setForm((current) => ({ ...current, [key]: value }));
  const disabled = Boolean(submission.data && !submission.data.canEdit);
  const selectedTrack = tracks.data?.find((track) => track.id === form.trackId);
  const selectedChallenge = challenges.data?.find((challenge) => challenge.id === form.challengeId);
  if (submission.isLoading || team.isLoading) return <Loading label="Loading submission workspace…" />;
  if (submission.error) return <div className="container mx-auto max-w-2xl px-4 py-20"><Panel eyebrow="Submission workspace" title="Could not load your submission"><p className="text-sm text-muted-foreground">Please refresh and try again. If you have not joined a team, join one before creating a project submission.</p></Panel></div>;
  if (!team.data) return <div className="container mx-auto max-w-2xl px-4 py-20"><Panel eyebrow="Team required" title="Join a team before submitting"><p className="text-sm leading-6 text-muted-foreground">Every submission belongs to one active team. Form or join a team, then return here to create the team’s primary submission.</p><Link href="/dashboard" className="mt-5 inline-flex items-center gap-2 bg-primary px-4 py-2.5 text-xs font-bold uppercase tracking-wider text-primary-foreground">Open team workspace <ArrowRight className="h-4 w-4" /></Link></Panel></div>;
  const current = submission.data;
  return <div className="container mx-auto max-w-7xl px-4 py-10 lg:px-8">
    <div className="flex flex-col justify-between gap-5 border-b pb-8 sm:flex-row sm:items-end"><div><p className="font-mono text-xs uppercase tracking-[0.22em] text-primary">Team submission</p><h1 className="mt-2 text-3xl font-bold tracking-tight sm:text-4xl">{current?.projectTitle || "Make your work legible"}</h1><p className="mt-2 max-w-2xl text-sm leading-6 text-muted-foreground">Submit the problem, the build, the evidence, and the path to keep contributing in the open.</p></div><div className="flex items-center gap-3"><Status value={current?.status ?? "DRAFT"} /><span className="text-xs text-muted-foreground">{team.data.name}</span></div></div>
    <div className="mt-8 grid gap-6 xl:grid-cols-[1fr_0.4fr]">
      <div className="grid gap-6">
        <Panel eyebrow="Before you begin" title="Keep credentials out of your submission"><div className="flex items-start gap-3 border border-amber-300 bg-amber-50/60 p-4 text-sm leading-6 text-amber-950"><ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" /><p>Never submit API keys, passwords, access tokens, private keys, or other credentials. Automated checks are advisory and do not prove security, license compliance, originality, or quality. This workflow accepts links and written context only—no arbitrary executable uploads.</p></div></Panel>
        <Panel eyebrow="Project brief" title="What are you building?">
          <form className="grid gap-5" onSubmit={(event) => { event.preventDefault(); save.mutate({ data: { ...form, demoUrl: form.demoUrl || null, documentationUrl: form.documentationUrl || null, finosIssuePrUrl: form.finosIssuePrUrl || null, architectureDiagramUrl: form.architectureDiagramUrl || null } }); }}>
            <div className="grid gap-4 sm:grid-cols-2"><TextField label="Project title" value={form.projectTitle} onChange={(value) => set("projectTitle", value)} required disabled={disabled} /><label className="grid gap-2 text-sm font-semibold">Track<select disabled={disabled} value={form.trackId ?? ""} onChange={(event) => set("trackId", event.target.value || null)} className="h-11 rounded-sm border bg-background px-3 font-normal disabled:cursor-not-allowed disabled:bg-muted/50"><option value="">Select a track</option>{tracks.data?.map((track) => <option key={track.id} value={track.id}>{track.name}</option>)}</select></label><label className="grid gap-2 text-sm font-semibold sm:col-span-2">Challenge<select disabled={disabled} value={form.challengeId ?? ""} onChange={(event) => set("challengeId", event.target.value || null)} className="h-11 rounded-sm border bg-background px-3 font-normal disabled:cursor-not-allowed disabled:bg-muted/50"><option value="">Select a challenge</option>{challenges.data?.map((challenge) => <option key={challenge.id} value={challenge.id}>{challenge.title}</option>)}</select></label></div>
            <TextField label="Problem statement" value={form.problemStatement} onChange={(value) => set("problemStatement", value)} placeholder="Who experiences the problem, and why does it matter?" required multiline disabled={disabled} />
            <TextField label="Solution summary" value={form.solutionSummary} onChange={(value) => set("solutionSummary", value)} placeholder="Describe the workflow you built and the outcome it enables." required multiline disabled={disabled} />
            <TextField label="Technical architecture" value={form.technicalArchitecture} onChange={(value) => set("technicalArchitecture", value)} placeholder="Explain the key components, interfaces, data flow, and trade-offs." required multiline disabled={disabled} />
            <div className="grid gap-4 sm:grid-cols-2"><TextField label="Public repository URL" value={form.repositoryUrl} onChange={(value) => set("repositoryUrl", value)} placeholder="https://github.com/org/repo" required disabled={disabled} hint="Use a public HTTPS GitHub repository." /><TextField label="Demo URL" value={form.demoUrl ?? ""} onChange={(value) => set("demoUrl", value)} placeholder="https://example.com/demo" disabled={disabled} /></div>
            <div className="grid gap-4 sm:grid-cols-2"><TextField label="Documentation URL" value={form.documentationUrl ?? ""} onChange={(value) => set("documentationUrl", value)} placeholder="https://docs.example.com" disabled={disabled} /><TextField label="FINOS issue or PR URL" value={form.finosIssuePrUrl ?? ""} onChange={(value) => set("finosIssuePrUrl", value)} placeholder="https://github.com/finos/project/issues/123" disabled={disabled} /></div>
            <TextField label="Technologies" value={form.technologies.join(", ")} onChange={(value) => set("technologies", value.split(",").map((item) => item.trim()).filter(Boolean))} placeholder="TypeScript, PostgreSQL, OpenTelemetry" required disabled={disabled} hint="Separate technologies with commas." />
            <TextField label="AI usage" value={form.aiUsage} onChange={(value) => set("aiUsage", value)} placeholder="What tools were used, and how did people review the output?" required multiline disabled={disabled} />
            <TextField label="Pre-existing components" value={form.preExistingComponents} onChange={(value) => set("preExistingComponents", value)} placeholder="Identify code, services, datasets, or assets that existed before the lab." required multiline disabled={disabled} />
            <TextField label="Work created during the hackathon" value={form.hackathonWork} onChange={(value) => set("hackathonWork", value)} placeholder="Which parts are new, and how did the team contribute them?" required multiline disabled={disabled} />
            <TextField label="Security and privacy considerations" value={form.securityPrivacyConsiderations} onChange={(value) => set("securityPrivacyConsiderations", value)} placeholder="Describe threat assumptions, data handling, controls, and open questions." required multiline disabled={disabled} />
            <TextField label="Known limitations" value={form.limitations} onChange={(value) => set("limitations", value)} placeholder="Be explicit about what is not solved or production-ready." required multiline disabled={disabled} />
            <TextField label="Contribution target" value={form.contributionTarget} onChange={(value) => set("contributionTarget", value)} placeholder="Where should this work live, and who could help maintain it?" required multiline disabled={disabled} />
            <TextField label="30-day milestone" value={form.thirtyDayMilestone} onChange={(value) => set("thirtyDayMilestone", value)} placeholder="What specific next step will happen in the next 30 days?" required multiline disabled={disabled} />
            <div className="grid gap-4 sm:grid-cols-2"><TextField label="Architecture diagram URL" value={form.architectureDiagramUrl ?? ""} onChange={(value) => set("architectureDiagramUrl", value)} placeholder="https://..." disabled={disabled} /><TextField label="Screenshot URLs" value={form.screenshotUrls.join(", ")} onChange={(value) => set("screenshotUrls", value.split(",").map((item) => item.trim()).filter(Boolean))} placeholder="https://.../screen.png" disabled={disabled} hint="Separate image URLs with commas." /></div>
     <div className="flex flex-wrap items-center gap-3 border-t pt-5"><Button type="submit" disabled={disabled || save.isPending} aria-busy={save.isPending}><Save className="mr-2 h-4 w-4" />{save.isPending ? "Saving…" : "Save draft"}</Button><Button type="button" variant="outline" disabled={disabled || validate.isPending} aria-busy={validate.isPending} onClick={() => validate.mutate()}>{validate.isPending ? "Checking…" : "Run automated checks"}</Button>{current?.canSubmit && <Button type="button" disabled={submit.isPending} aria-busy={submit.isPending} onClick={() => submit.mutate()}><CheckCircle2 className="mr-2 h-4 w-4" />Submit project</Button>}{current?.status === "SUBMITTED" && <Button type="button" variant="outline" disabled={withdraw.isPending} aria-busy={withdraw.isPending} onClick={() => withdraw.mutate()}>Withdraw before lock</Button>}{message && <span role="status" aria-live="polite" className="text-xs text-emerald-700">{message}</span>}{(save.isError || validate.isError || submit.isError) && <span role="alert" className="text-xs text-destructive">The server rejected that action. Review the validation results and deadline state.</span>}</div>
          </form>
        </Panel>
        {current && <Panel eyebrow="Automated checks" title={current.validationSummary || "Validation status"}><ValidationResults submission={current} /></Panel>}
      </div>
      <aside className="grid content-start gap-6">
        <Panel eyebrow="Submission clock" title="Protect your deadline"><Countdown deadlineAt={current?.effectiveDeadlineAt} timezone={current?.deadlineTimezone ?? "America/New_York"} />{current?.late && <p className="mt-3 text-sm leading-6 text-amber-800">This submission is past the configured deadline. Normal edits are disabled unless an organizer grants an audited unlock or extension.</p>}{current?.unlockedUntil && <p className="mt-3 text-xs text-muted-foreground">Organizer unlock active until {new Date(current.unlockedUntil).toLocaleString()}.</p>}</Panel>
        <Panel eyebrow="Submission checklist" title="Make it reviewable"><ul className="grid gap-3 text-sm text-muted-foreground"><li className="flex gap-2"><CheckCircle2 className="h-4 w-4 shrink-0 text-primary" />Public repository with a clear README</li><li className="flex gap-2"><CheckCircle2 className="h-4 w-4 shrink-0 text-primary" />Reproducible demo and architecture context</li><li className="flex gap-2"><CheckCircle2 className="h-4 w-4 shrink-0 text-primary" />Honest AI, pre-existing work, and limitation notes</li><li className="flex gap-2"><CheckCircle2 className="h-4 w-4 shrink-0 text-primary" />A concrete open-source contribution target</li></ul>{(selectedTrack || selectedChallenge) && <p className="mt-4 border-t pt-4 text-xs text-muted-foreground">Selected: {selectedTrack?.name ?? "Track pending"}{selectedChallenge ? ` · ${selectedChallenge.title}` : ""}</p>}</Panel>
        <Panel eyebrow="Need help?" title="Ask a mentor"><p className="text-sm leading-6 text-muted-foreground">A mentor can help sharpen the architecture, demo, or contribution path without seeing private credentials.</p><Link href="/mentor-help" className="mt-4 inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-primary hover:underline">Request mentor support <ArrowRight className="h-4 w-4" /></Link></Panel>
      </aside>
    </div>
  </div>;
}

function localDateTimeValue(iso?: string | null) {
  if (!iso) return "";
  const date = new Date(iso);
  const offset = date.getTimezoneOffset() * 60000;
  return new Date(date.getTime() - offset).toISOString().slice(0, 16);
}

function adminDateTimeValue(value: string) {
  return new Date(value).toISOString();
}

function AdminSubmissionCard({ submission, onRefresh }: { submission: AdminSubmission; onRefresh: () => void }) {
  const unlock = useUnlockAdminSubmission({ mutation: { onSuccess: onRefresh } });
  const [reason, setReason] = useState("");
  return <div className="border bg-muted/10 p-4"><div className="flex flex-wrap items-start justify-between gap-3"><div><h3 className="font-semibold">{submission.projectTitle || "Untitled project"}</h3><p className="mt-1 text-xs text-muted-foreground">{submission.teamName} · {submission.memberNames.join(", ")}</p></div><Status value={submission.status} /></div><div className="mt-3 flex flex-wrap gap-x-5 gap-y-2 text-xs text-muted-foreground"><span>{submission.technologies.slice(0, 4).join(" · ") || "No technologies listed"}</span>{submission.repositoryUrl && <a className="inline-flex items-center gap-1 text-primary hover:underline" href={submission.repositoryUrl} target="_blank" rel="noreferrer">Repository <ExternalLink className="h-3 w-3" /></a>}</div><div className="mt-4 grid gap-2">{submission.validationChecks.filter((check) => check.status !== "PASS").map((check) => <p key={check.id} className="flex items-start gap-2 text-xs text-amber-800">{checkIcon(check.status)}{check.message}</p>)}</div><div className="mt-4 flex flex-wrap items-center gap-2 border-t pt-3"><input value={reason} onChange={(event) => setReason(event.target.value)} placeholder="Reason for unlock" aria-label={`Unlock reason for ${submission.teamName}`} className="h-9 min-w-56 flex-1 rounded-sm border bg-background px-2 text-xs" /><Button size="sm" variant="outline" disabled={!reason.trim() || unlock.isPending} onClick={() => unlock.mutate({ id: submission.id, data: { reason } })}><Unlock className="mr-2 h-3.5 w-3.5" />Unlock for 24 hours</Button></div></div>;
}

export function AdminSubmissions() {
  const submissions = useListAdminSubmissions();
  const failures = useListAdminValidationFailures();
  const extensions = useListAdminSubmissionExtensions();
  const deadline = useGetAdminSubmissionDeadline();
  const updateDeadline = useUpdateAdminSubmissionDeadline({ mutation: { onSuccess: () => deadline.refetch() } });
  const createExtension = useCreateAdminSubmissionExtension({ mutation: { onSuccess: () => extensions.refetch() } });
  const [deadlineForm, setDeadlineForm] = useState<SubmissionDeadlineInput>({ deadlineAt: null, timezone: "America/New_York", lockAtDeadline: true, markIncompleteLate: true, allowLateSubmissions: false });
  const [extension, setExtension] = useState({ submissionId: "", newDeadlineAt: "", reason: "" });
  const [initialized, setInitialized] = useState(false);
  useEffect(() => {
    if (deadline.data && !initialized) {
      setDeadlineForm({ deadlineAt: deadline.data.deadlineAt, timezone: deadline.data.timezone, lockAtDeadline: deadline.data.lockAtDeadline, markIncompleteLate: deadline.data.markIncompleteLate, allowLateSubmissions: deadline.data.allowLateSubmissions });
      setInitialized(true);
    }
  }, [deadline.data, initialized]);
  const failureCount = failures.data?.length ?? 0;
  return <div className="mt-8 grid gap-6">
    <Panel eyebrow="Submissions" title="Monitor the build pipeline"><div className="grid gap-3 sm:grid-cols-3"><div className="border p-4"><p className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">All submissions</p><p className="mt-2 text-3xl font-bold">{submissions.data?.length ?? 0}</p></div><div className="border p-4"><p className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">Actionable failures</p><p className="mt-2 text-3xl font-bold text-amber-700">{failureCount}</p></div><div className="border p-4"><p className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">Deadline</p><p className="mt-2 text-sm font-semibold">{deadline.data?.deadlineAt ? new Date(deadline.data.deadlineAt).toLocaleString(undefined, { timeZone: deadline.data.timezone }) : "Not configured"}</p></div></div><div className="mt-5 grid gap-4">{(submissions.data ?? []).map((item) => <AdminSubmissionCard key={item.id} submission={item} onRefresh={() => submissions.refetch()} />)}{submissions.data?.length === 0 && <p className="text-sm text-muted-foreground">No team submissions yet.</p>}</div></Panel>
    <Panel eyebrow="Validation Failures" title="Resolve what blocks submission"><div className="grid gap-2">{(failures.data ?? []).map((failure) => <div key={failure.id} className="border p-3"><div className="flex flex-wrap justify-between gap-2"><p className="text-sm font-semibold">{failure.projectTitle || "Untitled project"} · {failure.teamName}</p><span className="font-mono text-[10px] uppercase text-destructive">{failure.checkKey}</span></div><p className="mt-1 text-xs text-muted-foreground">{failure.message}</p></div>)}{failureCount === 0 && <p className="text-sm text-muted-foreground">No automated failures are currently recorded.</p>}</div></Panel>
    <Panel eyebrow="Submission Deadline" title="Set the event cutoff"><form className="grid gap-4 sm:grid-cols-2" onSubmit={(event) => { event.preventDefault(); updateDeadline.mutate({ data: deadlineForm }); }}><label className="grid gap-2 text-sm font-semibold">Deadline<input type="datetime-local" value={localDateTimeValue(deadlineForm.deadlineAt)} onChange={(event) => setDeadlineForm((current) => ({ ...current, deadlineAt: event.target.value ? adminDateTimeValue(event.target.value) : null }))} className="h-11 rounded-sm border bg-background px-3 font-normal" /><span className="text-xs font-normal text-muted-foreground">The stored instant is displayed in the event timezone below.</span></label><TextField label="Event timezone" value={deadlineForm.timezone} onChange={(value) => setDeadlineForm((current) => ({ ...current, timezone: value }))} hint="Use an IANA timezone, for example America/New_York." /><label className="flex items-center gap-3 text-sm"><input type="checkbox" checked={deadlineForm.lockAtDeadline} onChange={(event) => setDeadlineForm((current) => ({ ...current, lockAtDeadline: event.target.checked }))} className="h-4 w-4 accent-primary" /> Disable normal edits at the deadline</label><label className="flex items-center gap-3 text-sm"><input type="checkbox" checked={deadlineForm.markIncompleteLate} onChange={(event) => setDeadlineForm((current) => ({ ...current, markIncompleteLate: event.target.checked }))} className="h-4 w-4 accent-primary" /> Mark incomplete submissions late</label><label className="flex items-center gap-3 text-sm"><input type="checkbox" checked={deadlineForm.allowLateSubmissions} onChange={(event) => setDeadlineForm((current) => ({ ...current, allowLateSubmissions: event.target.checked }))} className="h-4 w-4 accent-primary" /> Allow late submissions</label><div className="sm:col-span-2"><Button type="submit" disabled={updateDeadline.isPending}><Save className="mr-2 h-4 w-4" />Save deadline policy</Button></div></form></Panel>
    <Panel eyebrow="Emergency Extensions" title="Grant documented extra time"><form className="grid gap-4 sm:grid-cols-2" onSubmit={(event) => { event.preventDefault(); createExtension.mutate({ data: { submissionId: extension.submissionId, newDeadlineAt: adminDateTimeValue(extension.newDeadlineAt), reason: extension.reason } }); }}><label className="grid gap-2 text-sm font-semibold sm:col-span-2">Submission<select required value={extension.submissionId} onChange={(event) => setExtension((current) => ({ ...current, submissionId: event.target.value }))} className="h-11 rounded-sm border bg-background px-3 font-normal"><option value="">Select a submission</option>{(submissions.data ?? []).map((item) => <option key={item.id} value={item.id}>{item.teamName} · {item.projectTitle || "Untitled project"}</option>)}</select></label><label className="grid gap-2 text-sm font-semibold">New deadline<input required type="datetime-local" value={extension.newDeadlineAt} onChange={(event) => setExtension((current) => ({ ...current, newDeadlineAt: event.target.value }))} className="h-11 rounded-sm border bg-background px-3 font-normal" /></label><TextField label="Reason" value={extension.reason} onChange={(value) => setExtension((current) => ({ ...current, reason: value }))} required /><div className="sm:col-span-2"><Button type="submit" disabled={createExtension.isPending}>Grant extension</Button></div></form><div className="mt-5 grid gap-2">{(extensions.data ?? []).map((item) => <div key={item.id} className="flex flex-wrap justify-between gap-2 border-b py-3 text-sm"><span><strong>{item.teamName}</strong> · {item.reason}</span><span className="text-xs text-muted-foreground">{new Date(item.newDeadlineAt).toLocaleString()}</span></div>)}{extensions.data?.length === 0 && <p className="text-sm text-muted-foreground">No emergency extensions have been granted.</p>}</div></Panel>
  </div>;
}