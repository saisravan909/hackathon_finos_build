import { useState, type FormEvent } from "react";
import {
  useCreateAdminAnnouncement,
  useCreateAdminScheduleItem,
  useDeleteAdminScheduleItem,
  useListAdminAnnouncements,
  useListAdminSchedule,
  useUpdateAdminAnnouncement,
  useUpdateAdminScheduleItem,
  type AnnouncementInput,
  type ScheduleItemInput,
} from "@workspace/api-client-react";
import { CalendarDays, Megaphone, Plus, Trash2 } from "lucide-react";

function OpsSection({ eyebrow, title, children }: { eyebrow: string; title: string; children: React.ReactNode }) {
  return <section className="border border-border bg-card p-5 shadow-sm sm:p-7"><p className="font-mono text-[10px] uppercase tracking-[0.2em] text-primary">{eyebrow}</p><h2 className="mt-2 text-xl font-bold tracking-tight">{title}</h2><div className="mt-5">{children}</div></section>;
}

type ScheduleForm = { title: string; description: string; startsAt: string; endsAt: string; timezone: string; location: string; room: string; type: string; trackId: string; speaker: string; livestreamUrl: string; status: ScheduleItemInput["status"] };
type AnnouncementForm = { type: AnnouncementInput["type"]; title: string; body: string; publishAt: string; expiresAt: string; status: AnnouncementInput["status"] };
const blankSchedule: ScheduleForm = { title: "", description: "", startsAt: "", endsAt: "", timezone: "America/New_York", location: "", room: "", type: "SESSION", trackId: "", speaker: "", livestreamUrl: "", status: "SCHEDULED" };
const blankAnnouncement: AnnouncementForm = { type: "GENERAL", title: "", body: "", publishAt: "", expiresAt: "", status: "DRAFT" };

export function EventOperations() {
  return <div className="mt-8 grid gap-6"><ScheduleOperations /><AnnouncementOperations /></div>;
}

function ScheduleOperations() {
  const items = useListAdminSchedule();
  const create = useCreateAdminScheduleItem();
  const update = useUpdateAdminScheduleItem();
  const remove = useDeleteAdminScheduleItem();
  const [form, setForm] = useState(blankSchedule);
  const [editing, setEditing] = useState<string | null>(null);
  const set = (key: keyof typeof blankSchedule, value: string) => setForm((current) => ({ ...current, [key]: value }));
  const save = (event: FormEvent) => {
    event.preventDefault();
    const data: ScheduleItemInput = { ...form, location: form.location || null, room: form.room || null, trackId: form.trackId || null, speaker: form.speaker || null, livestreamUrl: form.livestreamUrl || null };
    const done = () => { setForm(blankSchedule); setEditing(null); void items.refetch(); };
    if (editing) update.mutate({ id: editing, data }, { onSuccess: done }); else create.mutate({ data }, { onSuccess: done });
  };
  return <OpsSection eyebrow="Event operations / schedule" title="Run of show"><div className="grid gap-5 lg:grid-cols-[1.2fr_0.8fr]"><div className="grid content-start gap-2">{(items.data ?? []).map((item) => <div key={item.id} className="flex flex-wrap items-center justify-between gap-3 border border-border px-4 py-3"><div><p className="font-semibold">{item.title}</p><p className="text-xs text-muted-foreground">{new Date(item.startsAt).toLocaleString()} · {item.type} · {item.status}</p></div><div className="flex gap-2"><button type="button" onClick={() => { setEditing(item.id); setForm({ title: item.title, description: item.description, startsAt: new Date(item.startsAt).toISOString().slice(0, 16), endsAt: new Date(item.endsAt).toISOString().slice(0, 16), timezone: item.timezone, location: item.location ?? "", room: item.room ?? "", type: item.type, trackId: item.trackId ?? "", speaker: item.speaker ?? "", livestreamUrl: item.livestreamUrl ?? "", status: item.status }); }} className="border border-border px-2 py-1 text-[10px] font-bold uppercase tracking-wider hover:bg-muted">Edit</button><button type="button" onClick={() => remove.mutate({ id: item.id }, { onSuccess: () => void items.refetch() })} className="border border-destructive/20 px-2 py-1 text-destructive hover:bg-destructive/5"><Trash2 className="h-3.5 w-3.5" /></button></div></div>)}{items.data?.length === 0 && <p className="border border-dashed p-5 text-sm text-muted-foreground">No schedule items yet.</p>}</div><form onSubmit={save} className="grid gap-3 border border-border bg-muted/20 p-4"><div className="flex items-center justify-between"><p className="font-mono text-[10px] uppercase tracking-wider text-primary">{editing ? "Edit session" : "Add session"}</p>{editing && <button type="button" onClick={() => { setEditing(null); setForm(blankSchedule); }} className="text-xs text-muted-foreground">Cancel</button>}</div><input required placeholder="Session title" value={form.title} onChange={(event) => set("title", event.target.value)} className="h-10 border bg-background px-3 text-sm" /><textarea required placeholder="Description" value={form.description} onChange={(event) => set("description", event.target.value)} className="min-h-20 border bg-background px-3 py-2 text-sm" /><div className="grid gap-3 sm:grid-cols-2"><label className="grid gap-1 text-xs font-semibold">Starts<input required type="datetime-local" value={form.startsAt} onChange={(event) => set("startsAt", event.target.value)} className="h-10 border bg-background px-2 text-sm font-normal" /></label><label className="grid gap-1 text-xs font-semibold">Ends<input required type="datetime-local" value={form.endsAt} onChange={(event) => set("endsAt", event.target.value)} className="h-10 border bg-background px-2 text-sm font-normal" /></label></div><div className="grid gap-3 sm:grid-cols-2"><input placeholder="Type" value={form.type} onChange={(event) => set("type", event.target.value)} className="h-10 border bg-background px-3 text-sm" /><select value={form.status} onChange={(event) => set("status", event.target.value)} className="h-10 border bg-background px-3 text-sm"><option>SCHEDULED</option><option>DELAYED</option><option>MOVED</option><option>CANCELLED</option><option>COMPLETE</option></select></div><div className="grid gap-3 sm:grid-cols-2"><input placeholder="Location" value={form.location} onChange={(event) => set("location", event.target.value)} className="h-10 border bg-background px-3 text-sm" /><input placeholder="Room" value={form.room} onChange={(event) => set("room", event.target.value)} className="h-10 border bg-background px-3 text-sm" /></div><input placeholder="Speaker" value={form.speaker} onChange={(event) => set("speaker", event.target.value)} className="h-10 border bg-background px-3 text-sm" /><button type="submit" disabled={create.isPending || update.isPending} className="inline-flex items-center justify-center gap-2 bg-primary px-3 py-2.5 text-xs font-bold uppercase tracking-wider text-primary-foreground disabled:opacity-50"><CalendarDays className="h-4 w-4" /> {editing ? "Save session" : "Add session"}</button></form></div></OpsSection>;
}

function AnnouncementOperations() {
  const items = useListAdminAnnouncements();
  const create = useCreateAdminAnnouncement();
  const update = useUpdateAdminAnnouncement();
  const [form, setForm] = useState(blankAnnouncement);
  const [editing, setEditing] = useState<string | null>(null);
  const set = (key: keyof typeof blankAnnouncement, value: string) => setForm((current) => ({ ...current, [key]: value }));
  const save = (event: FormEvent) => {
    event.preventDefault();
    const data: AnnouncementInput = { ...form, expiresAt: form.expiresAt || null };
    const done = () => { setForm(blankAnnouncement); setEditing(null); void items.refetch(); };
    if (editing) update.mutate({ id: editing, data }, { onSuccess: done }); else create.mutate({ data }, { onSuccess: done });
  };
  return <OpsSection eyebrow="Event operations / communications" title="Announcements"><div className="grid gap-5 lg:grid-cols-[1.2fr_0.8fr]"><div className="grid content-start gap-2">{(items.data ?? []).map((item) => <div key={item.id} className="border border-border px-4 py-3"><div className="flex flex-wrap items-start justify-between gap-3"><div><p className="font-semibold">{item.title}</p><p className="mt-1 text-xs text-muted-foreground">{item.type} · publishes {new Date(item.publishAt).toLocaleString()}</p></div><span className="border border-border px-2 py-1 font-mono text-[10px] uppercase">{item.status}</span></div><p className="mt-3 line-clamp-2 text-sm text-muted-foreground">{item.body}</p><button type="button" onClick={() => { setEditing(item.id); setForm({ type: item.type, title: item.title, body: item.body, publishAt: new Date(item.publishAt).toISOString().slice(0, 16), expiresAt: item.expiresAt ? new Date(item.expiresAt).toISOString().slice(0, 16) : "", status: item.status }); }} className="mt-3 text-xs font-bold uppercase tracking-wider text-primary">Edit announcement</button></div>)}{items.data?.length === 0 && <p className="border border-dashed p-5 text-sm text-muted-foreground">No announcements yet.</p>}</div><form onSubmit={save} className="grid gap-3 border border-border bg-muted/20 p-4"><div className="flex items-center justify-between"><p className="font-mono text-[10px] uppercase tracking-wider text-primary">{editing ? "Edit announcement" : "New announcement"}</p>{editing && <button type="button" onClick={() => { setEditing(null); setForm(blankAnnouncement); }} className="text-xs text-muted-foreground">Cancel</button>}</div><input required placeholder="Headline" value={form.title} onChange={(event) => set("title", event.target.value)} className="h-10 border bg-background px-3 text-sm" /><textarea required placeholder="Message for participants" value={form.body} onChange={(event) => set("body", event.target.value)} className="min-h-24 border bg-background px-3 py-2 text-sm" /><div className="grid gap-3 sm:grid-cols-2"><select value={form.type} onChange={(event) => set("type", event.target.value)} className="h-10 border bg-background px-3 text-sm"><option>GENERAL</option><option>IMPORTANT</option><option>URGENT</option></select><select value={form.status} onChange={(event) => set("status", event.target.value)} className="h-10 border bg-background px-3 text-sm"><option>DRAFT</option><option>PUBLISHED</option><option>ARCHIVED</option></select></div><label className="grid gap-1 text-xs font-semibold">Publish at<input required type="datetime-local" value={form.publishAt} onChange={(event) => set("publishAt", event.target.value)} className="h-10 border bg-background px-2 text-sm font-normal" /></label><label className="grid gap-1 text-xs font-semibold">Expires at<input type="datetime-local" value={form.expiresAt} onChange={(event) => set("expiresAt", event.target.value)} className="h-10 border bg-background px-2 text-sm font-normal" /></label><button type="submit" disabled={create.isPending || update.isPending} className="inline-flex items-center justify-center gap-2 bg-primary px-3 py-2.5 text-xs font-bold uppercase tracking-wider text-primary-foreground disabled:opacity-50"><Megaphone className="h-4 w-4" /> {editing ? "Save announcement" : "Create announcement"}</button></form></div></OpsSection>;
}