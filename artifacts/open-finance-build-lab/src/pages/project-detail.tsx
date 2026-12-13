import { useGetPublicProject } from "@workspace/api-client-react";
import { Link, useRoute } from "wouter";
import { ArrowLeft, ExternalLink, Github, Terminal } from "lucide-react";
import { Badge } from "@/components/ui/badge";

export function ProjectDetailPage() {
  const [, params] = useRoute("/projects/:id");
  const project = useGetPublicProject(params?.id ?? "");

  if (project.isLoading) return <div role="status" className="container mx-auto flex justify-center px-4 py-24"><Terminal aria-hidden="true" className="h-8 w-8 animate-pulse text-primary" /><span className="sr-only">Loading project</span></div>;
  if (project.error || !project.data) return <div className="container mx-auto max-w-2xl px-4 py-24 text-center"><h1 className="text-2xl font-bold">Project unavailable</h1><p className="mt-2 text-sm text-muted-foreground">This project is not public in the current event phase.</p><Link href="/projects" className="mt-6 inline-flex items-center gap-2 text-sm font-semibold text-primary"><ArrowLeft className="h-4 w-4" /> Back to projects</Link></div>;

  const item = project.data;
  return (
    <div className="min-h-screen bg-background">
      <header className="border-b bg-muted/20">
        <div className="container mx-auto px-4 py-12 lg:px-8">
          <Link href="/projects" className="inline-flex items-center gap-2 text-xs font-mono uppercase tracking-wider text-muted-foreground hover:text-primary"><ArrowLeft className="h-4 w-4" /> Project gallery</Link>
          <div className="mt-8 flex flex-wrap items-start justify-between gap-6">
            <div>
              <p className="font-mono text-xs uppercase tracking-[0.2em] text-primary">{item.teamName}</p>
              <h1 className="mt-2 max-w-4xl text-4xl font-bold tracking-tight">{item.title}</h1>
              <p className="mt-3 text-sm text-muted-foreground">{item.trackName ?? "Open track"} {item.challengeTitle ? `· ${item.challengeTitle}` : ""}</p>
            </div>
            <div className="flex flex-wrap gap-2">
              {item.award && <Badge className="bg-amber-500 text-white">{item.award}</Badge>}
              <Badge variant="outline" className="font-mono">{item.resultStatus}</Badge>
              <Badge variant="secondary" className="font-mono">{item.contributionState.replaceAll("_", " ")}</Badge>
            </div>
          </div>
        </div>
      </header>
      <div className="container mx-auto grid gap-8 px-4 py-12 lg:grid-cols-[1fr_300px] lg:px-8">
        <div className="grid gap-8">
           <section aria-labelledby="problem-heading"><h2 id="problem-heading" className="font-mono text-xs uppercase tracking-widest text-primary">The problem</h2><p className="mt-3 text-lg leading-8">{item.problemStatement}</p></section>
           <section aria-labelledby="solution-heading"><h2 id="solution-heading" className="font-mono text-xs uppercase tracking-widest text-primary">Solution</h2><p className="mt-3 leading-7 text-muted-foreground">{item.summary}</p></section>
           <section aria-labelledby="architecture-heading"><h2 id="architecture-heading" className="font-mono text-xs uppercase tracking-widest text-primary">Architecture</h2><div className="mt-3 whitespace-pre-wrap border bg-muted/20 p-5 text-sm leading-7">{item.architecture}</div></section>
           {item.screenshots.length > 0 && <section aria-labelledby="evidence-heading"><h2 id="evidence-heading" className="font-mono text-xs uppercase tracking-widest text-primary">Evidence</h2><div className="mt-3 grid gap-4 sm:grid-cols-2">{item.screenshots.map((src) => <img key={src} src={src} alt={`${item.title} screenshot`} className="w-full border object-cover" />)}</div></section>}
        </div>
        <aside className="grid content-start gap-5">
          <div className="border bg-card p-5"><p className="font-mono text-xs uppercase tracking-widest text-muted-foreground">Technology</p><div className="mt-4 flex flex-wrap gap-2">{item.technologies.map((technology) => <Badge key={technology} variant="secondary" className="font-mono text-[10px]">{technology}</Badge>)}</div></div>
          <div className="border bg-card p-5"><p className="font-mono text-xs uppercase tracking-widest text-muted-foreground">Continue the work</p><p className="mt-3 text-sm leading-6 text-muted-foreground">{item.nextMilestone ?? "The team has not published a next milestone yet."}</p>{item.contributionDisposition && <p className="mt-3 text-xs font-mono uppercase text-primary">{item.contributionDisposition.replaceAll("_", " ")}</p>}<div className="mt-5 grid gap-2">{item.repositoryUrl && <a href={item.repositoryUrl} target="_blank" rel="noreferrer" className="inline-flex items-center justify-center gap-2 border px-3 py-2 text-xs font-mono uppercase tracking-wider hover:bg-muted"><Github className="h-4 w-4" /> Source</a>}{item.demoUrl && <a href={item.demoUrl} target="_blank" rel="noreferrer" className="inline-flex items-center justify-center gap-2 bg-primary px-3 py-2 text-xs font-mono uppercase tracking-wider text-primary-foreground hover:bg-primary/90"><ExternalLink className="h-4 w-4" /> Demo</a>}{item.documentationUrl && <a href={item.documentationUrl} target="_blank" rel="noreferrer" className="inline-flex items-center justify-center gap-2 border px-3 py-2 text-xs font-mono uppercase tracking-wider hover:bg-muted">Documentation</a>}</div></div>
        </aside>
      </div>
    </div>
  );
}