import React, { useEffect } from 'react';
import { useRoute, Link } from 'wouter';
import { useGetPublicChallenge, useGetPublicEvent } from '@workspace/api-client-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { 
  ArrowLeft, Terminal, Target, ShieldAlert, FileText, 
  Github, BookOpen, Users, Lock, CheckCircle2, 
  ExternalLink
} from 'lucide-react';
import { Separator } from '@/components/ui/separator';
import { trackEvent } from '@/lib/analytics';

export function ChallengeDetailPage() {
  const [, params] = useRoute('/challenges/:slug');
  const slug = params?.slug || '';
  
  const { data: challenge, isLoading, error } = useGetPublicChallenge(slug);
  const { data: event } = useGetPublicEvent();
  useEffect(() => {
    if (slug) trackEvent('challenge_view');
  }, [slug]);

  if (isLoading) {
    return <div className="container mx-auto p-12 flex justify-center"><Terminal className="h-8 w-8 text-primary animate-pulse" /></div>;
  }

  if (error || !challenge) {
    return (
      <div className="container mx-auto px-4 py-24 text-center">
        <h2 className="text-2xl font-bold mb-4">Challenge Not Found</h2>
        <Button asChild variant="outline"><Link href="/challenges"><ArrowLeft className="mr-2 h-4 w-4"/> Back to Challenges</Link></Button>
      </div>
    );
  }

  return (
    <div className="w-full bg-background min-h-screen pb-24">
      {/* Header Banner */}
      <div className="border-b bg-muted/20">
        <div className="container mx-auto px-4 lg:px-8 py-8 md:py-12">
          <Link href="/challenges" className="inline-flex items-center text-sm font-mono text-muted-foreground hover:text-foreground mb-6 transition-colors">
            <ArrowLeft className="mr-2 h-4 w-4" /> Directory
          </Link>
          
          <div className="flex flex-col md:flex-row gap-6 justify-between items-start md:items-end">
            <div className="max-w-3xl space-y-4">
              <div className="flex items-center gap-2 flex-wrap">
                <Badge variant="outline" className="font-mono rounded-sm border-primary/30 text-primary bg-primary/5">
                  <Link href={`/tracks/${challenge.trackSlug}`}>{challenge.trackName}</Link>
                </Badge>
                <Badge variant="secondary" className="font-mono rounded-sm uppercase tracking-wider text-[10px]">
                  {challenge.difficulty}
                </Badge>
                <Badge variant="outline" className="font-mono rounded-sm uppercase tracking-wider text-[10px]">
                  {challenge.status}
                </Badge>
                <Badge variant="outline" className="font-mono rounded-sm uppercase tracking-wider text-[10px] border-dashed">
                  Demo brief
                </Badge>
              </div>
              <h1 className="text-3xl md:text-4xl font-bold tracking-tight">{challenge.title}</h1>
              <p className="text-lg text-muted-foreground">{challenge.shortProblem}</p>
            </div>
            
            <div className="flex flex-col items-end gap-4 shrink-0 w-full md:w-auto">
              <div className="flex items-center gap-6 text-sm font-mono p-4 border rounded-lg bg-card w-full md:w-auto justify-between md:justify-end">
                <div className="text-center md:text-right">
                  <div className="text-xs uppercase tracking-widest text-muted-foreground mb-1">Teams</div>
                  <div className="font-semibold text-lg flex items-center gap-2 justify-center md:justify-end">
                    <Users className="h-4 w-4 text-primary" /> {challenge.teamCount || 0}
                  </div>
                </div>
                <div className="w-px h-8 bg-border"></div>
                <div className="text-center md:text-left">
                  <div className="text-xs uppercase tracking-widest text-muted-foreground mb-1">Status</div>
                  <div className="font-semibold text-foreground">{challenge.status}</div>
                </div>
              </div>
              <Button size="lg" className="w-full font-mono uppercase tracking-wide text-sm" asChild>
                <Link href="/how-it-works">{event?.registrationOpen ? 'Join to Build' : 'Read participation guide'}</Link>
              </Button>
            </div>
          </div>
        </div>
      </div>

      <div className="container mx-auto px-4 lg:px-8 mt-8 flex flex-col lg:flex-row gap-12">
        {/* Main Content */}
        <div className="flex-1 min-w-0">
          <Tabs defaultValue="overview" className="w-full">
            <TabsList className="w-full justify-start border-b rounded-none h-auto p-0 bg-transparent mb-8 overflow-x-auto overflow-y-hidden">
              <TabsTrigger value="overview" className="rounded-none border-b-2 border-transparent data-[state=active]:border-primary data-[state=active]:bg-transparent py-3 px-6 font-mono text-sm uppercase tracking-wide">Overview</TabsTrigger>
              <TabsTrigger value="technical" className="rounded-none border-b-2 border-transparent data-[state=active]:border-primary data-[state=active]:bg-transparent py-3 px-6 font-mono text-sm uppercase tracking-wide">Technical Specs</TabsTrigger>
              <TabsTrigger value="evaluation" className="rounded-none border-b-2 border-transparent data-[state=active]:border-primary data-[state=active]:bg-transparent py-3 px-6 font-mono text-sm uppercase tracking-wide">Evaluation</TabsTrigger>
            </TabsList>

            <TabsContent value="overview" className="space-y-12 animate-in fade-in-50 duration-500">
              <section className="prose prose-slate dark:prose-invert max-w-none">
                <h3 className="flex items-center gap-2 text-xl font-semibold"><Target className="h-5 w-5 text-primary" /> Mission</h3>
                <p>{challenge.mission}</p>
                
                <h3 className="mt-8 text-xl font-semibold">The Financial Services Problem</h3>
                <p>{challenge.financialServicesProblem}</p>
                
                <h3 className="mt-8 text-xl font-semibold">Why It Matters</h3>
                <p>{challenge.whyItMatters}</p>
                
                <h3 className="mt-8 text-xl font-semibold">Ecosystem Alignment</h3>
                <p>{challenge.ecosystemAlignment}</p>
              </section>
            </TabsContent>

            <TabsContent value="technical" className="space-y-12 animate-in fade-in-50 duration-500">
               <section className="prose prose-slate dark:prose-invert max-w-none">
                <h3 className="flex items-center gap-2 text-xl font-semibold"><Terminal className="h-5 w-5 text-primary" /> Technical Problem</h3>
                <p>{challenge.technicalProblem}</p>
                
                <div className="grid grid-cols-1 md:grid-cols-2 gap-8 mt-8 not-prose">
                  <div className="border rounded-lg p-6 bg-card">
                    <h4 className="font-semibold mb-4 text-sm font-mono uppercase tracking-widest text-muted-foreground flex items-center gap-2">
                      <CheckCircle2 className="h-4 w-4" /> Minimum Outcome
                    </h4>
                    <p className="text-sm">{challenge.minimumOutcome}</p>
                  </div>
                  <div className="border rounded-lg p-6 bg-card border-dashed">
                    <h4 className="font-semibold mb-4 text-sm font-mono uppercase tracking-widest text-muted-foreground flex items-center gap-2">
                      <Target className="h-4 w-4" /> Stretch Goals
                    </h4>
                    <ul className="text-sm space-y-2 list-disc pl-4 text-muted-foreground marker:text-primary">
                      {challenge.stretchGoals.map((goal, i) => <li key={i}>{goal}</li>)}
                    </ul>
                  </div>
                </div>

                <h3 className="mt-8 text-xl font-semibold">Existing Work & Context</h3>
                <p>{challenge.existingWork}</p>

                {(challenge.securityNotes || challenge.privacyNotes) && (
                  <div className="bg-muted/50 p-6 rounded-lg border mt-8 not-prose space-y-6">
                    {challenge.securityNotes && (
                      <div>
                        <h4 className="font-semibold mb-2 flex items-center gap-2 text-foreground">
                          <ShieldAlert className="h-4 w-4 text-amber-500" /> Security Notes
                        </h4>
                        <p className="text-sm text-muted-foreground leading-relaxed">{challenge.securityNotes}</p>
                      </div>
                    )}
                    {challenge.securityNotes && challenge.privacyNotes && <Separator />}
                    {challenge.privacyNotes && (
                      <div>
                        <h4 className="font-semibold mb-2 flex items-center gap-2 text-foreground">
                          <Lock className="h-4 w-4 text-blue-500" /> Privacy Notes
                        </h4>
                        <p className="text-sm text-muted-foreground leading-relaxed">{challenge.privacyNotes}</p>
                      </div>
                    )}
                  </div>
                )}
              </section>
            </TabsContent>

            <TabsContent value="evaluation" className="space-y-12 animate-in fade-in-50 duration-500">
               <section className="prose prose-slate dark:prose-invert max-w-none">
                <h3 className="flex items-center gap-2 text-xl font-semibold"><FileText className="h-5 w-5 text-primary" /> Expected Deliverables</h3>
                <ul className="list-disc pl-5 space-y-2 marker:text-primary">
                  {challenge.expectedDeliverables.map((del, i) => <li key={i}>{del}</li>)}
                </ul>

                <h3 className="mt-8 text-xl font-semibold">Evaluation Criteria</h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mt-6 not-prose">
                  {challenge.evaluationCriteria.map((crit, i) => (
                    <div key={i} className="flex items-start gap-3 p-4 border rounded-lg bg-card">
                      <div className="bg-primary/10 text-primary font-mono text-xs w-6 h-6 rounded flex items-center justify-center shrink-0">{i+1}</div>
                      <p className="text-sm">{crit}</p>
                    </div>
                  ))}
                </div>

                <h3 className="mt-8 text-xl font-semibold">Submission Requirements</h3>
                <ul className="list-disc pl-5 space-y-2 marker:text-primary">
                  {challenge.submissionRequirements.map((req, i) => <li key={i}>{req}</li>)}
                </ul>
              </section>
            </TabsContent>
          </Tabs>
        </div>

        {/* Sidebar */}
        <aside className="w-full lg:w-80 space-y-8">
          <div>
            <h4 className="font-mono text-xs uppercase tracking-widest text-muted-foreground font-semibold mb-4">Technologies</h4>
            <div className="flex flex-wrap gap-2">
              {challenge.technologies.map(tech => (
                <Badge key={tech} variant="secondary" className="font-mono font-normal bg-muted">{tech}</Badge>
              ))}
            </div>
          </div>

          <div>
            <h4 className="font-mono text-xs uppercase tracking-widest text-muted-foreground font-semibold mb-4">Required Skills</h4>
            <div className="flex flex-wrap gap-2">
              {challenge.requiredSkills.map(skill => (
                <span key={skill} className="text-xs px-2 py-1 border rounded-sm text-foreground bg-card shadow-sm">
                  {skill}
                </span>
              ))}
            </div>
          </div>

          <Separator />

          <div>
            <h4 className="font-mono text-xs uppercase tracking-widest text-muted-foreground font-semibold mb-4 flex items-center gap-2">
              <Github className="h-4 w-4" /> Starter Repositories
            </h4>
            {challenge.starterRepositories.length > 0 ? (
              <ul className="space-y-3">
                {challenge.starterRepositories.map((repo, i) => (
                  <li key={i}>
                    <a href={repo} target="_blank" rel="noopener noreferrer" className="text-sm text-primary hover:underline flex items-center gap-2 break-all">
                      <Terminal className="h-3 w-3 shrink-0" />
                      {repo.split('/').slice(-2).join('/')}
                    </a>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-muted-foreground">No starter repositories provided. Start from scratch.</p>
            )}
          </div>

          <div>
            <h4 className="font-mono text-xs uppercase tracking-widest text-muted-foreground font-semibold mb-4 flex items-center gap-2">
              <BookOpen className="h-4 w-4" /> Resources
            </h4>
            {challenge.resources.length > 0 ? (
              <ul className="space-y-3">
                {challenge.resources.map((resource) => (
                  <li key={resource.id} className="border rounded-md p-3 bg-card">
                    <a href={resource.url} target="_blank" rel="noopener noreferrer" className="block group">
                      <div className="text-sm font-medium group-hover:text-primary transition-colors flex items-center justify-between">
                        {resource.title}
                        <ExternalLink className="h-3 w-3 opacity-50 group-hover:opacity-100" />
                      </div>
                      <div className="text-xs text-muted-foreground mt-1 line-clamp-1">{resource.description}</div>
                    </a>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-muted-foreground">No specific resources listed.</p>
            )}
          </div>

          <Separator />
          
          <div className="bg-muted p-4 rounded-lg">
            <h4 className="font-semibold text-sm mb-2">Maintainer Support</h4>
            <p className="text-xs text-muted-foreground mb-4">{challenge.maintainerStatus}</p>
            
            <h4 className="font-semibold text-sm mb-2 mt-4">Mentorship</h4>
            <p className="text-xs text-muted-foreground">{challenge.mentorStatus}</p>
          </div>
        </aside>
      </div>
    </div>
  );
}
