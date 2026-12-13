import { useState, type ReactNode } from "react";
import { Link } from "wouter";
import {
  useAssignMentorRequest,
  useCreateMentorProfile,
  useCreateMentorRequest,
  useCreateOnboardingItem,
  useCreateResource,
  useGetMentorDashboard,
  useGetMyOnboarding,
  useGetMyTeam,
  useListAdminMentorRequests,
  useListAdminMentors,
  useListAdminResources,
  useListOnboardingItems,
  useListPublicChallenges,
  useListPublicMentors,
  useListMyMentorRequests,
  useUpdateMentorRequestStatus,
  useUpdateMyOnboardingItem,
  useUpdateOnboardingItem,
  useUpdateResource,
  useArchiveResource,
  type MentorRequestInput,
  type MentorProfileInput,
  type ResourceInput,
  type OnboardingItemInput,
} from "@workspace/api-client-react";
import { ArrowRight, CheckCircle2, Clock3, ExternalLink, LifeBuoy, Plus, ShieldCheck, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { trackEvent } from "@/lib/analytics";

const expertiseCategories = [
  "FINOS Project", "Financial Domain", "Architecture", "Agentic AI", "AI Governance",
  "Cloud", "Security", "Compliance", "Open Source", "DevOps", "Platform Engineering", "Data", "UI/UX",
];

const resourceCategories = [
  "Getting Started", "FINOS", "Agentic AI", "AIGF", "CALM", "CCC", "Fluxnova", "FDC3",
  "CDM", "HPC", "GitHub", "Open Source Contribution", "Security", "Demo Guidance",
];

function Loading({ label }: { label: string }) {
  return <div role="status" className="container mx-auto px-4 py-20 text-center font-mono text-xs uppercase tracking-widest text-muted-foreground">{label}</div>;
}

function Panel({ eyebrow, title, children }: { eyebrow: string; title: string; children: ReactNode }) {
  return <section className="border border-border bg-card p-5 shadow-sm sm:p-7"><p className="font-mono text-[10px] uppercase tracking-[0.2em] text-primary">{eyebrow}</p><h2 className="mt-2 text-xl font-bold tracking-tight">{title}</h2><div className="mt-5">{children}</div></section>;
}

function Status({ value }: { value: string }) {
  return <span className="inline-flex rounded-full border border-primary/20 bg-primary/10 px-2.5 py-1 font-mono text-[10px] uppercase tracking-wider text-primary">{value.replaceAll("_", " ")}</span>;
}

function TextField({ label, value, onChange, placeholder, required = false, multiline = false }: { label: string; value: string; onChange: (value: string) => void; placeholder?: string; required?: boolean; multiline?: boolean }) {
  return <label className="grid gap-2 text-sm font-semibold">{label}{multiline ? <textarea required={required} value={value} onChange={(event) => onChange(event.target.value)} placeholder={placeholder} className="min-h-28 rounded-sm border bg-background px-3 py-2 font-normal outline-none focus:ring-2 focus:ring-primary/30" /> : <input required={required} value={value} onChange={(event) => onChange(event.target.value)} placeholder={placeholder} className="h-11 rounded-sm border bg-background px-3 font-normal outline-none focus:ring-2 focus:ring-primary/30" />}</label>;
}

export function OnboardingChecklistPanel() {
  const checklist = useGetMyOnboarding();
  const update = useUpdateMyOnboardingItem({ mutation: { onSuccess: () => checklist.refetch() } });
  if (checklist.isLoading) return <Panel eyebrow="Pre-event" title="Getting your checklist ready"><Loading label="Loading checklist…" /></Panel>;
  if (checklist.error || !checklist.data) return <Panel eyebrow="Pre-event" title="Onboarding checklist"><p className="text-sm text-muted-foreground">Your checklist is temporarily unavailable.</p></Panel>;
  const data = checklist.data;
  return <Panel eyebrow="Pre-event onboarding" title="Ready your build path">
    <div className="flex flex-wrap items-end justify-between gap-4 border-b pb-5">
      <div><p className="text-3xl font-bold">{data.completionPercentage}%</p><p className="text-sm text-muted-foreground">{data.completedCount} of {data.totalCount} steps complete</p></div>
      <div className="h-2 min-w-48 flex-1 overflow-hidden rounded-full bg-muted" role="progressbar" aria-label="Onboarding completion" aria-valuenow={data.completionPercentage} aria-valuemin={0} aria-valuemax={100}><div className="h-full bg-primary transition-all" style={{ width: `${data.completionPercentage}%` }} /></div>
    </div>
    <div className="mt-5 grid gap-3">
      {data.items.map((item) => <div key={item.id} className={`flex items-start gap-3 border p-4 ${item.completed ? "border-emerald-200 bg-emerald-50/40" : "bg-background"}`}>
        <button type="button" aria-label={`${item.completed ? "Mark incomplete" : "Mark complete"}: ${item.label}`} aria-pressed={item.completed} onClick={() => update.mutate({ itemId: item.id, data: { completed: !item.completed } })} className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border ${item.completed ? "border-emerald-600 bg-emerald-600 text-white" : "border-border text-transparent hover:border-primary"}`}><CheckCircle2 className="h-4 w-4" /></button>
        <div className="min-w-0 flex-1"><div className="flex flex-wrap items-center gap-2"><p className={`text-sm font-semibold ${item.completed ? "line-through text-muted-foreground" : ""}`}>{item.label}</p>{item.required && <span className="font-mono text-[9px] uppercase tracking-wider text-muted-foreground">Required</span>}</div><p className="mt-1 text-xs leading-5 text-muted-foreground">{item.description}</p></div>
        {item.href && <Link href={item.href} className="shrink-0 text-primary hover:underline" aria-label={`Open ${item.label}`}><ArrowRight className="h-4 w-4" /></Link>}
      </div>)}
    </div>
  </Panel>;
}

export function MentorHelpPage() {
  const team = useGetMyTeam();
  const challenges = useListPublicChallenges();
  const mentors = useListPublicMentors();
  const requests = useListMyMentorRequests();
  const create = useCreateMentorRequest({ mutation: { onSuccess: () => { trackEvent("mentor_requested"); requests.refetch(); setForm((current) => ({ ...current, shortSummary: "", detailedQuestion: "", repositoryUrl: "", relevantIssueError: "" })); setMessage("Request submitted. An organizer will assign the right mentor."); } } });
  const [message, setMessage] = useState("");
  const [form, setForm] = useState<MentorRequestInput>({ teamId: "", challengeId: null, category: "Architecture", shortSummary: "", detailedQuestion: "", repositoryUrl: null, relevantIssueError: null, urgency: "NORMAL" });
  const set = (key: keyof MentorRequestInput, value: string | null) => setForm((current) => ({ ...current, [key]: value }));
  const activeTeamId = team.data?.id ?? "";
  if (team.isLoading) return <Loading label="Loading your team…" />;
  return <div className="container mx-auto max-w-6xl px-4 py-10 lg:px-8">
    <div className="border-b pb-8"><p className="font-mono text-xs uppercase tracking-[0.22em] text-primary">Mentor support</p><h1 className="mt-2 text-3xl font-bold tracking-tight sm:text-4xl">Turn a blocker into a conversation</h1><p className="mt-2 max-w-2xl text-sm leading-6 text-muted-foreground">Share enough context for a mentor to help your team move forward. Requests stay private to your team, assigned mentor, and organizers.</p></div>
    <div className="mt-8 grid gap-6 lg:grid-cols-[1fr_0.42fr]">
      <div className="grid gap-6">
        {!team.data && <Panel eyebrow="Team required" title="Join a team first"><p className="text-sm leading-6 text-muted-foreground">Mentor requests are tied to a team so the context and follow-up stay together.</p><Link href="/dashboard" className="mt-4 inline-flex items-center gap-2 bg-primary px-4 py-2.5 text-xs font-bold uppercase tracking-wider text-primary-foreground">Open team workspace <ArrowRight className="h-4 w-4" /></Link></Panel>}
        {team.data && <Panel eyebrow="Ask for help" title={`Request help for ${team.data.name}`}>
          <form className="grid gap-5" onSubmit={(event) => { event.preventDefault(); create.mutate({ data: { ...form, teamId: activeTeamId, repositoryUrl: form.repositoryUrl || null, relevantIssueError: form.relevantIssueError || null } }); }}>
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="grid gap-2 text-sm font-semibold">Category<select value={form.category} onChange={(event) => set("category", event.target.value)} className="h-11 rounded-sm border bg-background px-3 font-normal">{expertiseCategories.map((category) => <option key={category}>{category}</option>)}</select></label>
              <label className="grid gap-2 text-sm font-semibold">Urgency<select value={form.urgency} onChange={(event) => set("urgency", event.target.value)} className="h-11 rounded-sm border bg-background px-3 font-normal"><option value="LOW">Low</option><option value="NORMAL">Normal</option><option value="HIGH">High</option><option value="URGENT">Urgent</option></select></label>
              <label className="grid gap-2 text-sm font-semibold sm:col-span-2">Challenge (optional)<select value={form.challengeId ?? ""} onChange={(event) => set("challengeId", event.target.value || null)} className="h-11 rounded-sm border bg-background px-3 font-normal"><option value="">General team support</option>{challenges.data?.map((challenge) => <option key={challenge.id} value={challenge.id}>{challenge.title}</option>)}</select></label>
            </div>
            <TextField label="Short summary" value={form.shortSummary} onChange={(value) => set("shortSummary", value)} placeholder="What are you trying to unblock?" required />
            <TextField label="Detailed question" value={form.detailedQuestion} onChange={(value) => set("detailedQuestion", value)} placeholder="Include the decision, trade-off, or question you want to discuss." required multiline />
            <div className="grid gap-4 sm:grid-cols-2"><TextField label="Repository URL" value={form.repositoryUrl ?? ""} onChange={(value) => set("repositoryUrl", value)} placeholder="https://github.com/org/repo" /><TextField label="Relevant issue or error" value={form.relevantIssueError ?? ""} onChange={(value) => set("relevantIssueError", value)} placeholder="Issue #, stack trace, or error message" /></div>
            <div className="flex flex-wrap items-center gap-3"><Button type="submit" disabled={create.isPending} aria-busy={create.isPending}>{create.isPending ? "Submitting…" : "Submit mentor request"}</Button>{message && <span role="status" aria-live="polite" className="text-xs text-emerald-700">{message}</span>}{create.error && <span role="alert" className="text-xs text-destructive">Could not submit this request.</span>}</div>
          </form>
        </Panel>}
        <Panel eyebrow="Your history" title="Mentor requests">
          <div className="grid gap-3">{requests.data?.map((request) => <div key={request.id} className="border p-4"><div className="flex flex-wrap items-start justify-between gap-3"><div><p className="font-semibold">{request.shortSummary}</p><p className="mt-1 text-xs text-muted-foreground">{request.category} · {new Date(request.createdAt).toLocaleDateString()}</p></div><Status value={request.status} /></div>{request.assignedMentorName && <p className="mt-3 text-xs text-muted-foreground">Assigned to {request.assignedMentorName}</p>}</div>)}</div>
          {requests.data?.length === 0 && <p className="text-sm text-muted-foreground">No mentor requests yet.</p>}
        </Panel>
      </div>
      <aside className="grid content-start gap-6"><Panel eyebrow="Available support" title="Mentors in the lab"><p className="text-sm leading-6 text-muted-foreground">Organizers assign requests based on expertise and availability.</p><div className="mt-4 grid gap-3">{mentors.data?.slice(0, 5).map((mentor) => <div key={mentor.id} className="border-b pb-3 last:border-0"><p className="text-sm font-semibold">{mentor.name}</p><p className="text-xs text-muted-foreground">{mentor.title} · {mentor.organization}</p><div className="mt-2 flex flex-wrap gap-1">{mentor.expertise.slice(0, 3).map((item) => <span key={item} className="rounded-full bg-muted px-2 py-1 font-mono text-[9px]">{item}</span>)}</div></div>)}</div><Link href="/mentors" className="mt-3 inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-primary hover:underline">Browse mentor directory <ArrowRight className="h-3 w-3" /></Link></Panel><OnboardingChecklistPanel /></aside>
    </div>
  </div>;
}

export function MentorDashboardPage() {
  const dashboard = useGetMentorDashboard();
  const update = useUpdateMentorRequestStatus({ mutation: { onSuccess: () => dashboard.refetch() } });
  if (dashboard.isLoading) return <Loading label="Loading mentor workspace…" />;
  if (dashboard.error || !dashboard.data) return <div className="container mx-auto max-w-2xl px-4 py-20"><Panel eyebrow="Mentor access" title="Mentor workspace unavailable"><p className="text-sm text-muted-foreground">Your account is not assigned a mentor profile yet, or the workspace could not be loaded.</p></Panel></div>;
  const { profile, assignedRequests, openRequests, resolvedRequests } = dashboard.data;
  const updateStatus = (id: string, status: "IN_PROGRESS" | "RESOLVED") => update.mutate({ id, data: { status } });
  return <div className="container mx-auto max-w-7xl px-4 py-10 lg:px-8"><div className="flex flex-col justify-between gap-4 border-b pb-8 sm:flex-row sm:items-end"><div><p className="font-mono text-xs uppercase tracking-[0.22em] text-primary">Mentor workspace</p><h1 className="mt-2 text-3xl font-bold tracking-tight sm:text-4xl">Guide the build</h1><p className="mt-2 text-sm text-muted-foreground">{profile.name} · {profile.title}</p></div><Status value={profile.canViewOpenQueue ? "QUEUE ACCESS" : "ASSIGNED ONLY"} /></div>
    <div className="mt-8 grid gap-6 xl:grid-cols-3"><RequestQueue title="Assigned to you" icon={<LifeBuoy className="h-4 w-4" />} requests={assignedRequests} action={(request) => request.status === "ASSIGNED" ? <Button size="sm" onClick={() => updateStatus(request.id, "IN_PROGRESS")}>Start response</Button> : <Button size="sm" variant="outline" onClick={() => updateStatus(request.id, "RESOLVED")}>Mark resolved</Button>} /><RequestQueue title="Open queue" icon={<Users className="h-4 w-4" />} requests={openRequests} action={() => <span className="text-xs text-muted-foreground">Organizer assignment required</span>} /><RequestQueue title="Resolved history" icon={<CheckCircle2 className="h-4 w-4" />} requests={resolvedRequests} action={() => <span className="text-xs text-muted-foreground">Closed</span>} /></div>
  </div>;
}

function RequestQueue({ title, icon, requests, action }: { title: string; icon: ReactNode; requests: Array<{ id: string; shortSummary: string; category: string; urgency: string; status: string; requesterName: string; teamName: string; createdAt: string; firstResponseAt: string | null; resolvedAt: string | null }>; action: (request: any) => ReactNode }) {
  return <Panel eyebrow="Mentor requests" title={<span className="flex items-center gap-2">{icon}{title}</span> as unknown as string}><div className="grid gap-3">{requests.map((request) => <div key={request.id} className="border p-4"><div className="flex items-start justify-between gap-2"><p className="font-semibold">{request.shortSummary}</p><Status value={request.status} /></div><p className="mt-2 text-xs text-muted-foreground">{request.category} · {request.teamName} · from {request.requesterName}</p><p className="mt-2 text-xs text-muted-foreground"><Clock3 className="mr-1 inline h-3 w-3" />{request.firstResponseAt ? `First response ${new Date(request.firstResponseAt).toLocaleString()}` : `Opened ${new Date(request.createdAt).toLocaleDateString()}`}</p><div className="mt-3">{action(request)}</div></div>)}</div>{requests.length === 0 && <p className="text-sm text-muted-foreground">Nothing here yet.</p>}</Panel>;
}

export function AdminMentoring() {
  const mentors = useListAdminMentors();
  const requests = useListAdminMentorRequests();
  const resources = useListAdminResources();
  const checklist = useListOnboardingItems();
  const users = useListAdminMentors();
  const assign = useAssignMentorRequest({ mutation: { onSuccess: () => requests.refetch() } });
  const status = useUpdateMentorRequestStatus({ mutation: { onSuccess: () => requests.refetch() } });
  const createMentor = useCreateMentorProfile({ mutation: { onSuccess: () => { mentors.refetch(); setMentorMessage("Mentor profile created."); } } });
  const createResource = useCreateResource({ mutation: { onSuccess: () => { resources.refetch(); setResourceMessage("Resource created."); } } });
  const updateResource = useUpdateResource({ mutation: { onSuccess: () => resources.refetch() } });
  const archiveResource = useArchiveResource({ mutation: { onSuccess: () => resources.refetch() } });
  const createItem = useCreateOnboardingItem({ mutation: { onSuccess: () => { checklist.refetch(); setChecklistMessage("Checklist item created."); } } });
  const updateItem = useUpdateOnboardingItem({ mutation: { onSuccess: () => checklist.refetch() } });
  const [mentorMessage, setMentorMessage] = useState("");
  const [resourceMessage, setResourceMessage] = useState("");
  const [checklistMessage, setChecklistMessage] = useState("");
  const [mentorForm, setMentorForm] = useState<MentorProfileInput>({ userId: "", name: "", title: "", organization: "", bio: "", expertise: [], finosTechnologies: [], availableTimes: [], participationMode: "REMOTE", profileImageUrl: null, contactVisibility: "PRIVATE", canViewOpenQueue: false, isPublished: false });
  const [resourceForm, setResourceForm] = useState<ResourceInput>({ title: "", description: "", url: "", category: "Getting Started", trackId: null, challengeId: null, type: "Guide", featured: false, sortOrder: 0, isPublished: false });
  const [itemForm, setItemForm] = useState<OnboardingItemInput>({ key: "", label: "", description: "", href: null, sortOrder: 10, required: true, active: true });
  const csv = (value: string) => value.split(",").map((item) => item.trim()).filter(Boolean);
  return <div className="mt-6 grid gap-6">
    <Panel eyebrow="Mentors" title="Build the mentor roster"><div className="grid gap-4 lg:grid-cols-[1fr_1fr]"><form className="grid gap-3 border bg-muted/10 p-4" onSubmit={(event) => { event.preventDefault(); createMentor.mutate({ data: mentorForm }); }}><p className="text-sm font-semibold">Add mentor profile</p><TextField label="Existing user ID" value={mentorForm.userId ?? ""} onChange={(value) => setMentorForm({ ...mentorForm, userId: value })} required /><div className="grid gap-3 sm:grid-cols-2"><TextField label="Name" value={mentorForm.name} onChange={(value) => setMentorForm({ ...mentorForm, name: value })} required /><TextField label="Title" value={mentorForm.title} onChange={(value) => setMentorForm({ ...mentorForm, title: value })} required /><TextField label="Organization" value={mentorForm.organization} onChange={(value) => setMentorForm({ ...mentorForm, organization: value })} required /><TextField label="Participation mode" value={mentorForm.participationMode} onChange={(value) => setMentorForm({ ...mentorForm, participationMode: value })} required /></div><TextField label="Expertise" value={mentorForm.expertise.join(", ")} onChange={(value) => setMentorForm({ ...mentorForm, expertise: csv(value) })} placeholder={expertiseCategories.join(", ")} /><TextField label="FINOS technologies" value={mentorForm.finosTechnologies.join(", ")} onChange={(value) => setMentorForm({ ...mentorForm, finosTechnologies: csv(value) })} /><TextField label="Bio" value={mentorForm.bio} onChange={(value) => setMentorForm({ ...mentorForm, bio: value })} required multiline /><label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={mentorForm.isPublished} onChange={(event) => setMentorForm({ ...mentorForm, isPublished: event.target.checked })} className="h-4 w-4 accent-primary" /> Publish in directory</label><Button type="submit"><Plus className="mr-2 h-4 w-4" /> Add mentor</Button>{mentorMessage && <p className="text-xs text-emerald-700">{mentorMessage}</p>}</form><div className="grid content-start gap-2">{mentors.data?.map((mentor) => <div key={mentor.id} className="flex flex-wrap items-center justify-between gap-3 border p-3"><div><p className="font-semibold">{mentor.name}</p><p className="text-xs text-muted-foreground">{mentor.organization} · {mentor.contactVisibility.toLowerCase()} contact</p></div><Status value={mentor.isPublished ? "PUBLISHED" : "HIDDEN"} /></div>)}</div></div></Panel>
    <Panel eyebrow="Mentor requests" title="Assign and monitor support"><div className="overflow-x-auto"><table className="w-full min-w-[760px] text-left text-sm"><thead className="border-b text-[10px] uppercase tracking-wider text-muted-foreground"><tr><th scope="col" className="pb-3 pr-4">Request</th><th scope="col" className="pb-3 pr-4">Team</th><th scope="col" className="pb-3 pr-4">Status</th><th scope="col" className="pb-3 pr-4">Assign mentor</th><th scope="col" className="pb-3">Actions</th></tr></thead><tbody>{requests.data?.map((request) => <tr key={request.id} className="border-b last:border-0"><td className="py-3 pr-4"><p className="font-semibold">{request.shortSummary}</p><p className="text-xs text-muted-foreground">{request.category} · {request.urgency}</p></td><td className="py-3 pr-4">{request.teamName}</td><td className="py-3 pr-4"><Status value={request.status} /></td><td className="py-3 pr-4"><select aria-label={`Assign ${request.shortSummary}`} value={request.assignedMentorId ?? ""} onChange={(event) => assign.mutate({ id: request.id, data: { mentorId: event.target.value || null } })} className="h-9 rounded-sm border bg-background px-2 text-xs"><option value="">Unassigned</option>{mentors.data?.map((mentor) => <option key={mentor.id} value={mentor.id}>{mentor.name}</option>)}</select></td><td className="py-3">{request.status === "ASSIGNED" && <Button size="sm" variant="outline" onClick={() => status.mutate({ id: request.id, data: { status: "CANCELLED" } })}>Cancel</Button>}{request.status === "IN_PROGRESS" && <Button size="sm" onClick={() => status.mutate({ id: request.id, data: { status: "RESOLVED" } })}>Resolve</Button>}</td></tr>)}</tbody></table>{requests.data?.length === 0 && <p className="py-5 text-sm text-muted-foreground">No mentor requests yet.</p>}</div></Panel>
    <Panel eyebrow="Resources" title="Publish useful context"><form className="grid gap-3 border bg-muted/10 p-4" onSubmit={(event) => { event.preventDefault(); createResource.mutate({ data: resourceForm }); }}><div className="grid gap-3 sm:grid-cols-2"><TextField label="Title" value={resourceForm.title} onChange={(value) => setResourceForm({ ...resourceForm, title: value })} required /><TextField label="URL" value={resourceForm.url} onChange={(value) => setResourceForm({ ...resourceForm, url: value })} required /><label className="grid gap-2 text-sm font-semibold">Category<select value={resourceForm.category} onChange={(event) => setResourceForm({ ...resourceForm, category: event.target.value })} className="h-11 rounded-sm border bg-background px-3 font-normal">{resourceCategories.map((category) => <option key={category}>{category}</option>)}</select></label><TextField label="Type" value={resourceForm.type} onChange={(value) => setResourceForm({ ...resourceForm, type: value })} placeholder="Guide, repository, video" /></div><TextField label="Description" value={resourceForm.description} onChange={(value) => setResourceForm({ ...resourceForm, description: value })} required multiline /><div className="flex flex-wrap gap-4"><label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={resourceForm.featured} onChange={(event) => setResourceForm({ ...resourceForm, featured: event.target.checked })} className="h-4 w-4 accent-primary" /> Featured</label><label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={resourceForm.isPublished} onChange={(event) => setResourceForm({ ...resourceForm, isPublished: event.target.checked })} className="h-4 w-4 accent-primary" /> Published</label></div><Button type="submit"><Plus className="mr-2 h-4 w-4" /> Add resource</Button>{resourceMessage && <p className="text-xs text-emerald-700">{resourceMessage}</p>}</form><div className="mt-4 grid gap-2 sm:grid-cols-2">{resources.data?.map((resource) => <div key={resource.id} className="flex items-center justify-between gap-3 border p-3"><div><p className="font-semibold">{resource.title}</p><p className="text-xs text-muted-foreground">{resource.category} · order {resource.sortOrder}{resource.archivedAt && " · archived"}</p></div><div className="flex gap-2"><Button size="sm" variant="outline" onClick={() => updateResource.mutate({ id: resource.id, data: { title: resource.title, description: resource.description, url: resource.url, category: resource.category, trackId: resource.trackId, challengeId: resource.challengeId, type: resource.type, featured: resource.featured, sortOrder: resource.sortOrder, isPublished: !resource.isPublished } })}>{resource.isPublished ? "Unpublish" : "Publish"}</Button><Button size="sm" variant="outline" onClick={() => archiveResource.mutate({ id: resource.id, data: { archived: !resource.archivedAt } })}>{resource.archivedAt ? "Restore" : "Archive"}</Button></div></div>)}</div></Panel>
    <Panel eyebrow="Onboarding checklist" title="Configure the pre-event path"><form className="grid gap-3 border bg-muted/10 p-4" onSubmit={(event) => { event.preventDefault(); createItem.mutate({ data: itemForm }); }}><div className="grid gap-3 sm:grid-cols-2"><TextField label="Key" value={itemForm.key} onChange={(value) => setItemForm({ ...itemForm, key: value })} required /><TextField label="Label" value={itemForm.label} onChange={(value) => setItemForm({ ...itemForm, label: value })} required /></div><TextField label="Description" value={itemForm.description} onChange={(value) => setItemForm({ ...itemForm, description: value })} required multiline /><TextField label="Link (optional)" value={itemForm.href ?? ""} onChange={(value) => setItemForm({ ...itemForm, href: value || null })} placeholder="/resources" /><Button type="submit"><Plus className="mr-2 h-4 w-4" /> Add checklist item</Button>{checklistMessage && <p className="text-xs text-emerald-700">{checklistMessage}</p>}</form><div className="mt-4 grid gap-2">{checklist.data?.map((item) => <div key={item.id} className="flex flex-wrap items-center justify-between gap-3 border p-3"><div><p className="font-semibold">{item.label}</p><p className="text-xs text-muted-foreground">{item.description}</p></div><Button size="sm" variant="outline" onClick={() => updateItem.mutate({ id: item.id, data: { key: item.key, label: item.label, description: item.description, href: item.href, sortOrder: item.sortOrder, required: item.required, active: !item.active } })}>{item.active ? "Deactivate" : "Activate"}</Button></div>)}</div></Panel>
  </div>;
}