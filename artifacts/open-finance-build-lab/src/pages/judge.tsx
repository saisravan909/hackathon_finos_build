import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  ChevronRight,
  ClipboardCheck,
  ExternalLink,
  FileText,
  LockKeyhole,
  Save,
  ShieldCheck,
  UserRound,
} from "lucide-react";
import {
  getGetJudgeAssignmentQueryKey,
  useDeclareJudgeConflict,
  useGetJudgeAssignment,
  useGetJudgeDashboard,
  useGetJudgeProfile,
  useSaveJudgeProfile,
  useSaveJudgeScore,
  useSubmitJudgeScore,
  type JudgeProfileInput,
  type JudgeScoreInput,
} from "@workspace/api-client-react";
import type { JudgeAssignment, JudgeDashboard, JudgeProfile, JudgeScore } from "@workspace/api-client-react";

const RUBRIC = [
  { key: "technical-execution", label: "Technical execution", maximum: 20 },
  { key: "open-source-contribution-value", label: "Open-source contribution value", maximum: 20 },
  { key: "financial-services-relevance", label: "Financial-services relevance", maximum: 15 },
  { key: "reusability-interoperability", label: "Reusability/interoperability", maximum: 15 },
  { key: "governance-security-resilience", label: "Governance/security/resilience", maximum: 10 },
  { key: "originality", label: "Originality", maximum: 10 },
  { key: "reproducibility-documentation", label: "Reproducibility/documentation", maximum: 5 },
  { key: "demo-clarity", label: "Demo clarity", maximum: 5 },
] as const;

const emptyProfile: JudgeProfileInput = {
  name: "",
  organization: "",
  title: "",
  expertise: [],
  tracks: [],
  conflictOrganizations: [],
  conflictTeamsProjects: [],
  availability: "",
  conflictDeclared: false,
  active: true,
};

function LoadingBlock({ label }: { label: string }) {
  return (
    <div className="grid gap-3 border border-border bg-card p-6">
      <div className="h-3 w-28 animate-pulse bg-muted" />
      <div className="h-7 w-3/5 animate-pulse bg-muted" />
      <div className="h-3 w-full animate-pulse bg-muted" />
      <p className="pt-2 font-mono text-[10px] uppercase tracking-[0.18em] text-muted-foreground">{label}</p>
    </div>
  );
}

function ErrorBlock({ title, body, retry }: { title: string; body: string; retry?: () => void }) {
  return (
    <div className="border border-destructive/30 bg-destructive/5 p-6">
      <AlertTriangle className="h-5 w-5 text-destructive" />
      <h2 className="mt-4 font-semibold">{title}</h2>
      <p className="mt-1 text-sm leading-6 text-muted-foreground">{body}</p>
      {retry && <button type="button" onClick={retry} className="mt-4 border border-border px-3 py-2 text-xs font-bold uppercase tracking-wider hover:bg-muted">Try again</button>}
    </div>
  );
}

function JudgeSection({ eyebrow, title, aside, children }: { eyebrow: string; title: string; aside?: ReactNode; children: ReactNode }) {
  return (
    <section className="border border-border bg-card">
      <div className="flex flex-col justify-between gap-3 border-b border-border px-5 py-4 sm:flex-row sm:items-center sm:px-6">
        <div>
          <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-primary">{eyebrow}</p>
          <h2 className="mt-1 text-lg font-semibold tracking-tight">{title}</h2>
        </div>
        {aside}
      </div>
      <div className="p-5 sm:p-6">{children}</div>
    </section>
  );
}

function StatusTag({ value, tone = "neutral" }: { value: string; tone?: "neutral" | "good" | "warn" | "danger" }) {
  const styles = {
    neutral: "border-border bg-muted/60 text-muted-foreground",
    good: "border-emerald-700/20 bg-emerald-700/10 text-emerald-800",
    warn: "border-amber-700/25 bg-amber-700/10 text-amber-800",
    danger: "border-destructive/25 bg-destructive/10 text-destructive",
  };
  return <span className={`inline-flex items-center border px-2 py-1 font-mono text-[10px] uppercase tracking-wider ${styles[tone]}`}>{value.replaceAll("_", " ")}</span>;
}

function listValue(value: string) {
  return value.split(",").map((item) => item.trim()).filter(Boolean);
}

function ProfileCard({ profile }: { profile: JudgeProfile }) {
  const save = useSaveJudgeProfile();
  const [form, setForm] = useState<JudgeProfileInput>({
    name: profile.name,
    organization: profile.organization,
    title: profile.title,
    expertise: profile.expertise,
    tracks: profile.tracks,
    conflictOrganizations: profile.conflictOrganizations,
    conflictTeamsProjects: profile.conflictTeamsProjects,
    availability: profile.availability,
    conflictDeclared: profile.conflictDeclared,
    active: profile.active,
  });
  const set = <K extends keyof JudgeProfileInput>(key: K, value: JudgeProfileInput[K]) => setForm((current) => ({ ...current, [key]: value }));
  useEffect(() => {
    setForm({
      name: profile.name,
      organization: profile.organization,
      title: profile.title,
      expertise: profile.expertise,
      tracks: profile.tracks,
      conflictOrganizations: profile.conflictOrganizations,
      conflictTeamsProjects: profile.conflictTeamsProjects,
      availability: profile.availability,
      conflictDeclared: profile.conflictDeclared,
      active: profile.active,
    });
  }, [profile]);
  const submit = (event: FormEvent) => {
    event.preventDefault();
    save.mutate({ data: form });
  };
  return (
    <JudgeSection
      eyebrow="01 / identity"
      title="Judge profile & declaration"
      aside={profile.conflictDeclared ? <StatusTag value="Declaration on file" tone="good" /> : <StatusTag value="Declaration required" tone="warn" />}
    >
      <form onSubmit={submit} className="grid gap-5">
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="grid gap-2 text-sm font-semibold">Name<input required value={form.name} onChange={(event) => set("name", event.target.value)} className="h-10 border border-input bg-background px-3 font-normal outline-none focus:ring-2 focus:ring-primary/30" /></label>
          <label className="grid gap-2 text-sm font-semibold">Organization<input required value={form.organization} onChange={(event) => set("organization", event.target.value)} className="h-10 border border-input bg-background px-3 font-normal outline-none focus:ring-2 focus:ring-primary/30" /></label>
          <label className="grid gap-2 text-sm font-semibold">Title / role<input required value={form.title} onChange={(event) => set("title", event.target.value)} className="h-10 border border-input bg-background px-3 font-normal outline-none focus:ring-2 focus:ring-primary/30" /></label>
          <label className="grid gap-2 text-sm font-semibold">Availability<input required value={form.availability} onChange={(event) => set("availability", event.target.value)} placeholder="e.g. Tue–Thu, 13:00–17:00 UTC" className="h-10 border border-input bg-background px-3 font-normal outline-none focus:ring-2 focus:ring-primary/30" /></label>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          {[
            ["expertise", "Expertise", "Payments, identity, data"],
            ["tracks", "Tracks", "Track names or slugs"],
            ["conflictOrganizations", "Potential conflicts: organizations", "Comma-separated names"],
            ["conflictTeamsProjects", "Potential conflicts: teams or projects", "Comma-separated names"],
          ].map(([key, label, placeholder]) => (
            <label key={key} className="grid gap-2 text-sm font-semibold">{label}
              <input value={(form[key as keyof JudgeProfileInput] as string[]).join(", ")} onChange={(event) => set(key as keyof JudgeProfileInput, listValue(event.target.value) as never)} placeholder={placeholder} className="h-10 border border-input bg-background px-3 font-normal outline-none focus:ring-2 focus:ring-primary/30" />
            </label>
          ))}
        </div>
        <label className={`flex items-start gap-3 border p-4 text-sm ${form.conflictDeclared ? "border-emerald-700/25 bg-emerald-700/5" : "border-amber-700/25 bg-amber-700/5"}`}>
          <input type="checkbox" checked={form.conflictDeclared} onChange={(event) => set("conflictDeclared", event.target.checked)} className="mt-0.5 h-4 w-4 accent-primary" />
          <span><strong>I have reviewed the conflict policy and declare my conflicts above.</strong><span className="mt-1 block text-xs font-normal leading-5 text-muted-foreground">This declaration is required before any assignment can be scored. A project-specific conflict can still be declared from its assignment.</span></span>
        </label>
        <div className="flex flex-wrap items-center gap-3">
          <button type="submit" disabled={save.isPending} className="inline-flex items-center gap-2 bg-primary px-4 py-2.5 text-xs font-bold uppercase tracking-wider text-primary-foreground disabled:opacity-50"><Save className="h-4 w-4" /> {save.isPending ? "Saving…" : "Save profile"}</button>
          {save.isSuccess && <span className="text-xs text-emerald-700">Profile saved.</span>}
          {save.isError && <span className="text-xs text-destructive">Could not save the declaration.</span>}
        </div>
      </form>
    </JudgeSection>
  );
}

function AssignmentList({ dashboard, selectedId, onSelect }: { dashboard: JudgeDashboard; selectedId: string; onSelect: (id: string) => void }) {
  return (
    <JudgeSection eyebrow="02 / queue" title="Your assignments" aside={<span className="font-mono text-xs text-muted-foreground">{dashboard.completed} / {dashboard.assignments.length} submitted</span>}>
      {dashboard.assignments.length === 0 ? (
        <div className="border border-dashed border-border p-8 text-center">
          <ClipboardCheck className="mx-auto h-7 w-7 text-muted-foreground" />
          <p className="mt-3 text-sm font-semibold">No assignments are ready</p>
          <p className="mt-1 text-sm text-muted-foreground">The organizer will publish a review plan before projects appear here.</p>
        </div>
      ) : (
        <div className="grid gap-2">
          {dashboard.assignments.map((assignment) => {
            const active = assignment.id === selectedId;
            const submitted = assignment.scoreStatus === "SUBMITTED" || assignment.scoreStatus === "LOCKED";
            return (
              <button key={assignment.id} type="button" onClick={() => onSelect(assignment.id)} className={`grid gap-2 border p-4 text-left hover:border-primary sm:grid-cols-[1fr_auto] sm:items-center ${active ? "border-primary bg-primary/5" : "border-border bg-background"}`}>
                <span><span className="block font-semibold">{assignment.projectTitle}</span><span className="mt-1 block text-xs text-muted-foreground">{assignment.teamName} · match {assignment.matchScore.toFixed(0)}%</span></span>
                <span className="flex items-center gap-3">{submitted ? <StatusTag value="Locked" tone="good" /> : <StatusTag value="Needs review" tone="warn" />}<ChevronRight className="h-4 w-4 text-muted-foreground" /></span>
              </button>
            );
          })}
        </div>
      )}
    </JudgeSection>
  );
}

function ScoreWorkspace({ assignment, profile, onRefresh }: { assignment: JudgeAssignment; profile: JudgeProfile; onRefresh: () => void }) {
  const conflict = useDeclareJudgeConflict();
  const save = useSaveJudgeScore();
  const submit = useSubmitJudgeScore();
  const locked = assignment.score?.status === "SUBMITTED" || assignment.score?.status === "LOCKED";
  const initialCriteria = useMemo(() => assignment.score?.criteria ?? [], [assignment.score]);
  const [criteria, setCriteria] = useState<Record<string, { score: string; note: string }>>({});
  const [comments, setComments] = useState(assignment.score?.overallComments ?? "");
  const [conflictReason, setConflictReason] = useState("");
  useEffect(() => {
    setCriteria(Object.fromEntries(initialCriteria.map((criterion) => [criterion.key, { score: Number.isFinite(criterion.score) ? String(criterion.score) : "", note: criterion.note ?? "" }])));
    setComments(assignment.score?.overallComments ?? "");
  }, [assignment.id, assignment.score, initialCriteria]);
  const values = assignment.score?.criteria ?? RUBRIC.map((criterion) => ({ ...criterion, score: 0, note: "" }));
  const complete = values.length === 8 && values.every((criterion) => criteria[criterion.key]?.score !== "" && Number.isFinite(Number(criteria[criterion.key]?.score))) && comments.trim().length > 0;
  const input = (): JudgeScoreInput => ({
    criteria: values.map((criterion) => ({ criterionKey: criterion.key, score: Number(criteria[criterion.key]?.score), note: criteria[criterion.key]?.note ?? "" })),
    overallComments: comments.trim(),
  });
  const saveDraft = () => save.mutate({ id: assignment.id, data: input() }, { onSuccess: onRefresh });
  const submitScore = () => save.mutate({ id: assignment.id, data: input() }, { onSuccess: () => submit.mutate({ id: assignment.id }, { onSuccess: onRefresh }) });
  if (assignment.status === "CONFLICT") {
    return <JudgeSection eyebrow="03 / assignment" title={assignment.projectTitle}><div className="border border-amber-700/25 bg-amber-700/5 p-5"><AlertTriangle className="h-5 w-5 text-amber-800" /><h3 className="mt-3 font-semibold">This assignment is marked conflicted</h3><p className="mt-1 text-sm leading-6 text-muted-foreground">You cannot score a conflicted project. The organizer will review the declaration and reassign this project.</p></div></JudgeSection>;
  }
  if (!assignment.canScore && !locked) {
    return <JudgeSection eyebrow="03 / assignment" title={assignment.projectTitle}><div className="border border-border bg-muted/30 p-5"><LockKeyhole className="h-5 w-5 text-muted-foreground" /><h3 className="mt-3 font-semibold">Scoring is not available</h3><p className="mt-1 text-sm leading-6 text-muted-foreground">This assignment is not currently open for edits. The organizer may have withdrawn it or is correcting its review state.</p></div></JudgeSection>;
  }
  return (
    <JudgeSection eyebrow="03 / scorecard" title={assignment.projectTitle} aside={locked ? <StatusTag value="Submitted · locked" tone="good" /> : <StatusTag value="Draft" />}>
      <div className="grid gap-6">
        <div className="grid gap-3 border-b border-border pb-5 sm:grid-cols-2">
          <div><p className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">Team</p><p className="mt-1 font-semibold">{assignment.teamName}</p></div>
          <div><p className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">Contribution target</p><p className="mt-1 text-sm">{assignment.contributionTarget}</p></div>
          <div className="sm:col-span-2"><p className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">Problem</p><p className="mt-1 text-sm leading-6">{assignment.problemStatement}</p></div>
          <div className="sm:col-span-2"><p className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">Solution summary</p><p className="mt-1 text-sm leading-6">{assignment.solutionSummary}</p></div>
        </div>
        <div className="flex flex-wrap gap-2">
          <a href={assignment.repositoryUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 border border-border px-3 py-2 text-xs font-bold uppercase tracking-wider hover:bg-muted"><ExternalLink className="h-3.5 w-3.5" /> Repository</a>
          {assignment.demoUrl && <a href={assignment.demoUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 border border-border px-3 py-2 text-xs font-bold uppercase tracking-wider hover:bg-muted"><ExternalLink className="h-3.5 w-3.5" /> Demo</a>}
          {assignment.documentationUrl && <a href={assignment.documentationUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 border border-border px-3 py-2 text-xs font-bold uppercase tracking-wider hover:bg-muted"><FileText className="h-3.5 w-3.5" /> Documentation</a>}
        </div>
        {!profile.conflictDeclared && !locked && (
          <div className="border border-amber-700/25 bg-amber-700/5 p-5">
            <div className="flex gap-3"><ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-amber-800" /><div><h3 className="font-semibold">Declare before scoring</h3><p className="mt-1 text-sm leading-6 text-muted-foreground">Save your judge profile declaration above before entering a score. This keeps the review record explicit and impartial.</p></div></div>
          </div>
        )}
        {locked ? <LockedScore score={assignment.score} /> : profile.conflictDeclared && (
          <>
            <div className="grid gap-4">
              {values.map((criterion) => (
                <div key={criterion.key} className="grid gap-3 border-b border-border pb-4 sm:grid-cols-[1fr_110px]">
                  <label className="grid gap-1 text-sm font-semibold">{criterion.label}<span className="text-xs font-normal leading-5 text-muted-foreground">Maximum {criterion.maximum} points. Record evidence in the note.</span><input value={criteria[criterion.key]?.note ?? ""} onChange={(event) => setCriteria((current) => ({ ...current, [criterion.key]: { score: current[criterion.key]?.score ?? "", note: event.target.value } }))} placeholder="Evidence or rationale" disabled={locked} className="h-10 border border-input bg-background px-3 text-sm font-normal outline-none focus:ring-2 focus:ring-primary/30" /></label>
                  <label className="grid gap-1 text-sm font-semibold sm:text-right">Score / {criterion.maximum}<input type="number" min={0} max={criterion.maximum} step={1} value={criteria[criterion.key]?.score ?? ""} onChange={(event) => setCriteria((current) => ({ ...current, [criterion.key]: { score: event.target.value, note: current[criterion.key]?.note ?? "" } }))} className="h-10 border border-input bg-background px-3 text-right font-mono text-lg outline-none focus:ring-2 focus:ring-primary/30" /></label>
                </div>
              ))}
            </div>
            <label className="grid gap-2 text-sm font-semibold">Overall comments <span className="text-xs font-normal text-muted-foreground">Required. Keep this focused on observed evidence, not personal affinity.</span><textarea required value={comments} onChange={(event) => setComments(event.target.value)} className="min-h-28 border border-input bg-background px-3 py-2 text-sm font-normal outline-none focus:ring-2 focus:ring-primary/30" /></label>
            <div className="flex flex-wrap items-center gap-3 border-t border-border pt-5">
              <button type="button" disabled={!complete || save.isPending} onClick={saveDraft} className="inline-flex items-center gap-2 border border-border px-4 py-2.5 text-xs font-bold uppercase tracking-wider hover:bg-muted disabled:cursor-not-allowed disabled:opacity-50"><Save className="h-4 w-4" /> Save draft</button>
              <button type="button" disabled={!complete || submit.isPending || save.isPending} onClick={submitScore} className="inline-flex items-center gap-2 bg-primary px-4 py-2.5 text-xs font-bold uppercase tracking-wider text-primary-foreground disabled:cursor-not-allowed disabled:opacity-50"><LockKeyhole className="h-4 w-4" /> Submit & lock</button>
              {!complete && <span className="text-xs text-muted-foreground">Enter all eight scores and overall comments to continue.</span>}
              {(save.isError || submit.isError) && <span className="text-xs text-destructive">The score could not be saved. Try again.</span>}
            </div>
            <div className="border-t border-border pt-5">
              <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Project-specific conflict</p>
              <div className="mt-2 flex flex-col gap-2 sm:flex-row"><input value={conflictReason} onChange={(event) => setConflictReason(event.target.value)} placeholder="Describe the conflict" className="h-10 min-w-0 flex-1 border border-input bg-background px-3 text-sm outline-none focus:ring-2 focus:ring-primary/30" /><button type="button" disabled={!conflictReason.trim() || conflict.isPending} onClick={() => conflict.mutate({ id: assignment.id, data: { reason: conflictReason.trim() } }, { onSuccess: onRefresh })} className="border border-destructive/30 px-3 py-2 text-xs font-bold uppercase tracking-wider text-destructive hover:bg-destructive/5 disabled:opacity-50">Declare conflict</button></div>
            </div>
          </>
        )}
      </div>
    </JudgeSection>
  );
}

function LockedScore({ score }: { score: JudgeScore | null }) {
  if (!score) return <div className="border border-amber-700/25 bg-amber-700/5 p-5 text-sm text-muted-foreground">This score is locked, but the score details are not available in the current response.</div>;
  return <div className="grid gap-4"><div className="flex items-end justify-between border-b border-border pb-4"><div><p className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">Final score</p><p className="mt-1 font-mono text-4xl font-bold text-primary">{score.total}<span className="text-base text-muted-foreground"> / 100</span></p></div><CheckCircle2 className="h-7 w-7 text-emerald-700" /></div><div className="grid gap-2">{score.criteria.map((criterion) => <div key={criterion.key} className="flex items-center justify-between border-b border-border py-2 text-sm"><span>{criterion.label}</span><span className="font-mono">{criterion.score} / {criterion.maximum}</span></div>)}</div><div><p className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">Overall comments</p><p className="mt-2 whitespace-pre-wrap text-sm leading-6">{score.overallComments}</p></div><p className="font-mono text-[10px] uppercase tracking-wider text-emerald-700">Locked {score.lockedAt ? new Date(score.lockedAt).toLocaleString() : "after submission"}</p></div>;
}

export function JudgePage() {
  const profile = useGetJudgeProfile();
  const dashboard = useGetJudgeDashboard();
  const [selectedId, setSelectedId] = useState("");
  useEffect(() => {
    if (!selectedId && dashboard.data?.assignments[0]) setSelectedId(dashboard.data.assignments[0].id);
  }, [dashboard.data, selectedId]);
  const assignment = useGetJudgeAssignment(selectedId || "", { query: { enabled: Boolean(selectedId), queryKey: getGetJudgeAssignmentQueryKey(selectedId || "") } });
  if (profile.isLoading || dashboard.isLoading) return <main className="mx-auto grid max-w-7xl gap-5 px-4 py-10 lg:px-8"><LoadingBlock label="Loading judge workspace" /><LoadingBlock label="Loading review queue" /></main>;
  if (profile.error || !profile.data) return <main className="mx-auto max-w-3xl px-4 py-16 lg:px-8"><ErrorBlock title="Judge profile unavailable" body="Your account is signed in, but a judge profile could not be loaded. Ask an organizer to confirm your assignment." retry={() => profile.refetch()} /></main>;
  if (dashboard.error || !dashboard.data) return <main className="mx-auto max-w-3xl px-4 py-16 lg:px-8"><ErrorBlock title="Review queue unavailable" body="The judging queue could not be loaded. No project data is shown until the server responds." retry={() => dashboard.refetch()} /></main>;
  return (
    <main className="min-h-[100dvh] bg-background">
      <div className="mx-auto max-w-7xl px-4 py-8 lg:px-8 lg:py-12">
        <header className="mb-8 flex flex-col justify-between gap-5 border-b border-border pb-7 sm:flex-row sm:items-end">
          <div><p className="font-mono text-[10px] uppercase tracking-[0.24em] text-primary">Authenticated judging workspace</p><h1 className="mt-2 text-3xl font-semibold tracking-tight sm:text-4xl">Make the call carefully.</h1><p className="mt-2 max-w-2xl text-sm leading-6 text-muted-foreground">Review only the projects assigned to you. Your scores are private to the judging process and lock when submitted.</p></div>
          <div className="flex items-center gap-3 border border-border bg-card px-4 py-3"><div className="grid h-9 w-9 place-items-center bg-primary/10 text-primary"><UserRound className="h-4 w-4" /></div><div><p className="text-sm font-semibold">{profile.data.name}</p><p className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">{profile.data.organization}</p></div></div>
        </header>
        <div className="grid gap-6">
          <ProfileCard profile={profile.data} />
          <AssignmentList dashboard={dashboard.data} selectedId={selectedId} onSelect={setSelectedId} />
          {selectedId && assignment.isLoading && <LoadingBlock label="Loading project brief" />}
          {selectedId && assignment.error && <ErrorBlock title="Assignment unavailable" body="This assignment may have been withdrawn or is not ready. Nothing has been changed." retry={() => assignment.refetch()} />}
          {assignment.data && <ScoreWorkspace assignment={assignment.data} profile={profile.data} onRefresh={() => { void assignment.refetch(); void dashboard.refetch(); void profile.refetch(); }} />}
        </div>
      </div>
    </main>
  );
}