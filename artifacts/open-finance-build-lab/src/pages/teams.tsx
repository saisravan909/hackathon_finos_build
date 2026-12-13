import React from "react";
import { Link } from "wouter";
import { useListPublicTeams, useListPublicTracks, type ListPublicTeamsParams } from "@workspace/api-client-react";
import { ArrowRight, Search, Terminal, UserPlus, Users } from "lucide-react";
import { Button } from "@/components/ui/button";

export function TeamsPage() {
  const tracks = useListPublicTracks();
  const [filters, setFilters] = React.useState<ListPublicTeamsParams>({});
  const [skill, setSkill] = React.useState("");
  const query = useListPublicTeams(filters);

  const setFilter = (key: keyof ListPublicTeamsParams, value: string | boolean | undefined) => setFilters((current) => ({ ...current, [key]: value || undefined }));

  return (
    <div className="min-h-screen bg-background">
      <div className="border-b bg-muted/30">
        <div className="container mx-auto px-4 py-14 lg:px-8">
          <div className="flex flex-col justify-between gap-6 md:flex-row md:items-end">
            <div>
              <p className="font-mono text-xs uppercase tracking-[0.22em] text-primary">Public directory</p>
              <h1 className="mt-3 text-4xl font-bold tracking-tight">Find your build crew</h1>
              <p className="mt-3 max-w-2xl text-base leading-7 text-muted-foreground">Browse teams that have opted into discovery, see what they are building, and bring the skills they need.</p>
            </div>
            <div className="flex flex-wrap gap-3">
              <Button asChild><Link href="/dashboard">My team workspace <ArrowRight className="ml-2 h-4 w-4" /></Link></Button>
              <Button asChild variant="outline"><Link href="/sign-up">Register to join</Link></Button>
            </div>
          </div>
        </div>
      </div>
      <div className="container mx-auto px-4 py-10 lg:px-8">
        <div className="grid gap-3 border border-border bg-card p-4 md:grid-cols-4">
          <label className="grid gap-2 text-xs font-bold uppercase tracking-wider">Track<select value={filters.track ?? ""} onChange={(event) => setFilter("track", event.target.value)} className="h-10 rounded-sm border bg-background px-2 text-sm font-normal normal-case tracking-normal"><option value="">All tracks</option>{tracks.data?.map((track) => <option key={track.id} value={track.slug}>{track.name}</option>)}</select></label>
          <label className="grid gap-2 text-xs font-bold uppercase tracking-wider">Participation<select value={filters.participationMode ?? ""} onChange={(event) => setFilter("participationMode", event.target.value)} className="h-10 rounded-sm border bg-background px-2 text-sm font-normal normal-case tracking-normal"><option value="">Any mode</option><option value="REMOTE">Remote</option><option value="IN_PERSON">In person</option><option value="HYBRID">Hybrid</option></select></label>
          <label className="grid gap-2 text-xs font-bold uppercase tracking-wider">Skill needed<div className="relative"><Search className="absolute left-2.5 top-3 h-4 w-4 text-muted-foreground" /><input value={skill} onChange={(event) => setSkill(event.target.value)} onBlur={() => setFilter("skill", skill)} onKeyDown={(event) => event.key === "Enter" && setFilter("skill", skill)} placeholder="security, APIs…" className="h-10 w-full rounded-sm border bg-background pl-9 pr-2 text-sm font-normal normal-case tracking-normal outline-none focus:ring-2 focus:ring-primary/30" /></div></label>
          <label className="flex items-center gap-3 self-end pb-2 text-sm font-semibold"><input type="checkbox" checked={filters.spaceAvailable ?? false} onChange={(event) => setFilter("spaceAvailable", event.target.checked || undefined)} className="h-4 w-4 accent-primary" /> Has space available</label>
        </div>
        <div className="mt-8 flex items-center justify-between">
          <div><p className="font-mono text-xs uppercase tracking-[0.2em] text-primary">Team finder</p><p className="mt-1 text-sm text-muted-foreground">{query.data?.length ?? 0} public teams match your filters.</p></div>
          {query.isLoading && <Terminal className="h-5 w-5 animate-pulse text-primary" />}
        </div>
        {!query.isLoading && query.data?.length === 0 && <div className="mt-6 border border-dashed p-14 text-center"><Users className="mx-auto h-9 w-9 text-muted-foreground" /><h2 className="mt-4 font-semibold">No teams match yet</h2><p className="mt-2 text-sm text-muted-foreground">Try widening your filters, or register and start a team from your dashboard.</p></div>}
        <div className="mt-6 grid gap-5 md:grid-cols-2 lg:grid-cols-3">
          {query.data?.map((team) => (
            <article key={team.id} className="flex flex-col border border-border bg-card shadow-sm">
              <div className="border-b bg-muted/20 p-5"><div className="flex items-center justify-between gap-3"><span className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">{team.participationMode.replaceAll("_", " ")}</span><span className={`rounded-full px-2.5 py-1 font-mono text-[10px] uppercase tracking-wider ${team.joinStatus === "OPEN" ? "bg-emerald-50 text-emerald-700" : "bg-muted text-muted-foreground"}`}>{team.joinStatus.replaceAll("_", " ")}</span></div><h2 className="mt-4 text-xl font-bold">{team.name}</h2><p className="mt-1 text-xs text-muted-foreground">{team.trackName ?? "Track to be selected"}{team.challengeTitle ? ` · ${team.challengeTitle}` : ""}</p></div>
              <div className="flex-1 space-y-5 p-5"><p className="text-sm leading-6 text-muted-foreground">{team.description}</p><div><p className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">Looking for</p><div className="mt-2 flex flex-wrap gap-1.5">{(team.skillsNeeded.length ? team.skillsNeeded : ["Open to collaborators"]).map((item) => <span key={item} className="border bg-muted/30 px-2 py-1 text-[10px] font-mono">{item}</span>)}</div></div></div>
              <div className="flex items-center justify-between border-t p-4 text-xs text-muted-foreground"><span><strong className="text-foreground">{team.memberCount}</strong> / {team.maximumMembers} members</span><span>{team.timezone}</span></div>
            </article>
          ))}
        </div>
        <div className="mt-10 flex items-center gap-2 border-t pt-6 text-sm text-muted-foreground"><UserPlus className="h-4 w-4 text-primary" /> Want to create a team? <Link href="/dashboard" className="font-semibold text-primary hover:underline">Open your workspace</Link></div>
      </div>
    </div>
  );
}