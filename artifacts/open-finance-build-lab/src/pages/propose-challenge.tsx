import React from "react";
import { Link } from "wouter";
import {
  useCreateChallengeProposal,
  useListMyChallengeProposals,
  useListPublicTracks,
  useSubmitMyChallengeProposal,
  useUpdateMyChallengeProposal,
  type ChallengeProposal,
  type ChallengeProposalInput,
} from "@workspace/api-client-react";
import { ArrowLeft, CheckCircle2, FileText, Save } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";

const emptyProposal: ChallengeProposalInput = {
  trackId: null,
  title: "",
  shortDescription: "",
  businessProblem: "",
  financialServicesRelevance: "",
  technicalProblem: "",
  finosTechnologies: [],
  desiredOutcome: "",
  expectedOpenSourceArtifact: "",
  recommendedTechnologies: [],
  publicSyntheticDatasets: "",
  starterRepositories: [],
  relevantIssues: "",
  maintainerContact: "",
  mentorAvailability: "",
  skillsRequired: [],
  difficulty: "",
  securityConsiderations: "",
  privacyConsiderations: "",
  dependencies: "",
  successCriteria: [],
  stretchGoals: [],
  continuationPathway: "",
};

const longFields: Array<{ key: keyof ChallengeProposalInput; label: string; hint?: string }> = [
  { key: "shortDescription", label: "Short description" },
  { key: "businessProblem", label: "Business problem", hint: "What concrete workflow, control, or infrastructure gap needs attention?" },
  { key: "financialServicesRelevance", label: "Financial-services relevance" },
  { key: "technicalProblem", label: "Technical problem" },
  { key: "desiredOutcome", label: "Desired outcome" },
  { key: "expectedOpenSourceArtifact", label: "Expected open-source artifact" },
  { key: "publicSyntheticDatasets", label: "Public or synthetic datasets" },
  { key: "relevantIssues", label: "Relevant issues", hint: "Link issue trackers, standards, RFCs, or existing work where useful." },
  { key: "maintainerContact", label: "Maintainer or contact" },
  { key: "mentorAvailability", label: "Mentor availability" },
  { key: "securityConsiderations", label: "Security considerations" },
  { key: "privacyConsiderations", label: "Privacy considerations" },
  { key: "dependencies", label: "Dependencies" },
  { key: "continuationPathway", label: "Continuation pathway", hint: "What could happen after the event?" },
];

const listFields: Array<{ key: keyof ChallengeProposalInput; label: string; placeholder: string }> = [
  { key: "finosTechnologies", label: "FINOS technologies or projects", placeholder: "CALM, FDC3, CDM" },
  { key: "recommendedTechnologies", label: "Recommended technologies", placeholder: "TypeScript, PostgreSQL, OpenTelemetry" },
  { key: "starterRepositories", label: "Starter repositories", placeholder: "https://github.com/org/repo" },
  { key: "skillsRequired", label: "Skills required", placeholder: "APIs, security, financial domain" },
  { key: "successCriteria", label: "Success criteria", placeholder: "A reproducible workflow is documented" },
  { key: "stretchGoals", label: "Stretch goals", placeholder: "Add a conformance test suite" },
];

function splitList(value: string) {
  return value.split(",").map((item) => item.trim()).filter(Boolean);
}

function ProposalField({ label, value, onChange, hint, required = true }: { label: string; value: string; onChange: (value: string) => void; hint?: string; required?: boolean }) {
  return (
    <label className="grid gap-2 text-sm font-semibold">
      {label}
      <Textarea required={required} value={value} onChange={(event) => onChange(event.target.value)} className="min-h-24 bg-background text-sm" />
      {hint && <span className="text-xs font-normal leading-5 text-muted-foreground">{hint}</span>}
    </label>
  );
}

function ProposalListField({ label, value, placeholder, onChange }: { label: string; value: string[]; placeholder: string; onChange: (value: string[]) => void }) {
  return (
    <label className="grid gap-2 text-sm font-semibold">
      {label}
      <input value={value.join(", ")} onChange={(event) => onChange(splitList(event.target.value))} placeholder={placeholder} className="h-11 rounded-sm border bg-background px-3 text-sm font-normal outline-none ring-primary/30 placeholder:text-muted-foreground focus:ring-2" />
      <span className="text-xs font-normal text-muted-foreground">Separate entries with commas.</span>
    </label>
  );
}

export function ProposeChallengePage() {
  const proposals = useListMyChallengeProposals();
  const tracks = useListPublicTracks();
  const [proposalId, setProposalId] = React.useState<string | null>(null);
  const [form, setForm] = React.useState<ChallengeProposalInput>(emptyProposal);
  const [message, setMessage] = React.useState("");

  React.useEffect(() => {
    const first = proposals.data?.[0];
    if (first && !proposalId) {
      setProposalId(first.id);
      const { status: _status, readinessScores: _scores, readinessScore: _score, reviewerNotes: _notes, reviewedAt: _reviewedAt, submittedAt: _submittedAt, updatedAt: _updatedAt, id: _id, ownerUserId: _owner, ownerDisplayName: _displayName, ...editable } = first;
      setForm(editable);
    }
  }, [proposals.data, proposalId]);

  const create = useCreateChallengeProposal({
    mutation: {
      onSuccess: (saved) => {
        setProposalId(saved.id);
        setMessage("Draft saved.");
      },
      onError: () => setMessage("Could not save this draft. Please review the fields."),
    },
  });
  const update = useUpdateMyChallengeProposal({
    mutation: {
      onSuccess: () => setMessage("Draft saved."),
      onError: () => setMessage("Could not save this draft. Please review the fields."),
    },
  });
  const submit = useSubmitMyChallengeProposal({
    mutation: {
      onSuccess: () => setMessage("Submitted for organizer review."),
      onError: () => setMessage("Complete every required field before submitting."),
    },
  });

  const setValue = (key: keyof ChallengeProposalInput, value: string | string[] | null) => {
    setForm((current) => ({ ...current, [key]: value }));
  };
  const save = () => {
    setMessage("");
    if (proposalId) update.mutate({ id: proposalId, data: form });
    else create.mutate({ data: form });
  };
  const submitProposal = () => {
    if (proposalId) submit.mutate({ id: proposalId });
  };
  const busy = create.isPending || update.isPending || submit.isPending;
  const selected = proposals.data?.find((proposal) => proposal.id === proposalId) as ChallengeProposal | undefined;

  return (
    <div className="container mx-auto max-w-6xl px-4 py-10 lg:px-8">
      <Link href="/dashboard" className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-muted-foreground hover:text-foreground"><ArrowLeft className="h-4 w-4" /> Back to workspace</Link>
      <div className="mt-8 flex flex-col justify-between gap-5 border-b pb-8 md:flex-row md:items-end">
        <div>
          <p className="font-mono text-xs uppercase tracking-[0.22em] text-primary">Challenge CFP</p>
          <h1 className="mt-2 text-3xl font-bold tracking-tight sm:text-4xl">Propose a problem worth solving</h1>
          <p className="mt-3 max-w-2xl text-sm leading-6 text-muted-foreground">Give builders enough context to understand the financial-services problem, build safely in the open, and continue the work after the event.</p>
        </div>
        {selected && <span className="inline-flex h-fit items-center gap-2 rounded-full border border-primary/20 bg-primary/10 px-3 py-1.5 font-mono text-[10px] uppercase tracking-wider text-primary"><FileText className="h-3.5 w-3.5" /> {selected.status.replaceAll("_", " ")}</span>}
      </div>

      <form className="mt-8 grid gap-6" onSubmit={(event) => { event.preventDefault(); save(); }}>
        <section className="border border-border bg-card p-5 shadow-sm sm:p-7">
          <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-primary">01 / Framing</p>
          <h2 className="mt-2 text-xl font-bold">Start with the problem</h2>
          <div className="mt-5 grid gap-4">
            <label className="grid gap-2 text-sm font-semibold">Title<input required value={form.title} onChange={(event) => setValue("title", event.target.value)} className="h-11 rounded-sm border bg-background px-3 text-sm font-normal outline-none ring-primary/30 focus:ring-2" /></label>
            <div className="grid gap-4 md:grid-cols-2">
              <label className="grid gap-2 text-sm font-semibold">Track<select value={form.trackId ?? ""} onChange={(event) => setValue("trackId", event.target.value || null)} className="h-11 rounded-sm border bg-background px-3 text-sm font-normal outline-none ring-primary/30 focus:ring-2"><option value="">Choose later</option>{tracks.data?.map((track) => <option key={track.id} value={track.id}>{track.name}</option>)}</select></label>
              <label className="grid gap-2 text-sm font-semibold">Difficulty<select required value={String(form.difficulty)} onChange={(event) => setValue("difficulty", event.target.value)} className="h-11 rounded-sm border bg-background px-3 text-sm font-normal outline-none ring-primary/30 focus:ring-2"><option value="">Select difficulty</option><option>Intermediate</option><option>Advanced</option><option>Expert</option></select></label>
            </div>
            {longFields.slice(0, 5).map(({ key, label, hint }) => <ProposalField key={key} label={label} hint={hint} value={String(form[key] ?? "")} onChange={(value) => setValue(key, value)} />)}
          </div>
        </section>

        <section className="border border-border bg-card p-5 shadow-sm sm:p-7">
          <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-primary">02 / Open source plan</p>
          <h2 className="mt-2 text-xl font-bold">Make the path to contribution visible</h2>
          <div className="mt-5 grid gap-4 md:grid-cols-2">
            {listFields.slice(0, 4).map(({ key, label, placeholder }) => <ProposalListField key={key} label={label} placeholder={placeholder} value={Array.isArray(form[key]) ? form[key] as string[] : []} onChange={(value) => setValue(key, value)} />)}
            {longFields.slice(5, 10).map(({ key, label, hint }) => <ProposalField key={key} label={label} hint={hint} value={String(form[key] ?? "")} onChange={(value) => setValue(key, value)} />)}
          </div>
        </section>

        <section className="border border-border bg-card p-5 shadow-sm sm:p-7">
          <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-primary">03 / Guardrails</p>
          <h2 className="mt-2 text-xl font-bold">Help teams build responsibly</h2>
          <div className="mt-5 grid gap-4 md:grid-cols-2">
            {longFields.slice(10).map(({ key, label, hint }) => <ProposalField key={key} label={label} hint={hint} value={String(form[key] ?? "")} onChange={(value) => setValue(key, value)} />)}
            {listFields.slice(4).map(({ key, label, placeholder }) => <ProposalListField key={key} label={label} placeholder={placeholder} value={Array.isArray(form[key]) ? form[key] as string[] : []} onChange={(value) => setValue(key, value)} />)}
          </div>
        </section>

        <div className="flex flex-wrap items-center gap-3 border-t pt-6">
          <Button type="submit" disabled={busy} className="gap-2 font-mono text-xs uppercase tracking-wider"><Save className="h-4 w-4" /> {busy ? "Saving…" : "Save draft"}</Button>
          <Button type="button" variant="outline" disabled={busy || !proposalId} onClick={submitProposal} className="gap-2 font-mono text-xs uppercase tracking-wider"><CheckCircle2 className="h-4 w-4" /> Submit for review</Button>
          <span className="text-xs text-muted-foreground">{message || "Drafts remain private until you submit them."}</span>
        </div>
      </form>
    </div>
  );
}