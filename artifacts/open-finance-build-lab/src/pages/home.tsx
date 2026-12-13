import React from 'react';
import { useGetPublicHome } from '@workspace/api-client-react';
import { Link } from 'wouter';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { ArrowRight, ChevronRight, Terminal, Network, Megaphone, Radio, Trophy, Clock } from 'lucide-react';
import { format } from 'date-fns';

export function HomePage() {
  const { data: home, isLoading, error } = useGetPublicHome();

  if (isLoading) {
    return (
      <div className="w-full flex-1 flex flex-col">
        <div role="status" aria-label="Loading event overview" className="h-[60vh] bg-muted animate-pulse"></div>
        <div className="container mx-auto px-4 py-16">
          <div className="h-8 bg-muted animate-pulse w-1/4 mb-8"></div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {[1, 2, 3].map(i => <div key={i} className="h-64 bg-muted animate-pulse rounded-lg"></div>)}
          </div>
        </div>
      </div>
    );
  }

  if (error || !home) {
    return (
      <div className="container mx-auto px-4 py-24 text-center">
        <h2 className="text-2xl font-bold mb-4">Unable to load event data</h2>
        <p className="text-muted-foreground">Please check your connection and try again.</p>
      </div>
    );
  }

  const { event, tracks, featuredChallenges, featuredResources, ecosystemTechnologies, lifecycle, mode, currentSession, nextSession, announcements, results } = home;
  const modeTitle = mode === 'LIVE' ? 'The build room is live.' : mode === 'RESULTS' ? 'Built in the Open.' : 'Build the Next Generation of Market Infrastructure';
  const modeDescription = mode === 'LIVE' ? 'Follow the run of show, join the active sessions, and keep building shared infrastructure in public.' : mode === 'RESULTS' ? 'Explore every valid project, the teams behind them, and the next contribution milestone beyond the event.' : 'A production-minded lab for open-source financial infrastructure.';

  return (
    <div className="flex flex-col w-full">
      {/* Hero Section */}
      <section className="relative overflow-hidden bg-foreground text-background border-b border-border">
        {/* Subtle abstract grid background */}
        <div className="absolute inset-0 opacity-10 pointer-events-none" style={{ backgroundImage: 'radial-gradient(circle at 2px 2px, white 1px, transparent 0)', backgroundSize: '32px 32px' }}></div>
        
        <div className="container mx-auto px-4 lg:px-8 py-24 md:py-32 relative z-10">
          <div className="max-w-3xl space-y-6">
            <Badge variant="outline" className="bg-background/10 text-background border-background/20 font-mono rounded-sm px-3 py-1">
              <span className="w-2 h-2 rounded-full bg-primary mr-2 animate-pulse"></span>
              {mode === 'LIVE' ? 'LIVE NOW' : mode === 'RESULTS' ? 'RESULTS' : event.state.replace('_', ' ')}
            </Badge>
            
            {mode === 'MARKETING' ? (
              <>
                <p className="font-mono text-xs uppercase tracking-[0.24em] text-primary">
                  {event.branding.organizationName} Open Source Hackathon
                </p>
                <h1 className="text-4xl md:text-6xl font-bold tracking-tight leading-[1.1]">
                  {event.name}
                </h1>
                <p className="text-lg md:text-xl text-background/80 max-w-2xl leading-relaxed">
                  {event.tagline}
                </p>
              </>
            ) : (
              <>
                <h1 className="text-4xl md:text-6xl font-bold tracking-tight leading-[1.1]">{modeTitle}</h1>
                <p className="text-lg md:text-xl text-background/80 max-w-2xl leading-relaxed">{modeDescription}</p>
              </>
            )}
            
            <div className="flex flex-col sm:flex-row gap-4 pt-4">
              <Button asChild size="lg" className="font-mono uppercase tracking-wide text-sm h-12">
                <Link href={mode === 'RESULTS' ? '/projects' : mode === 'LIVE' ? '/schedule' : '/challenges'}>{mode === 'RESULTS' ? 'Explore Projects' : mode === 'LIVE' ? 'Open Live Schedule' : 'Explore Challenges'} <ArrowRight className="ml-2 h-4 w-4" /></Link>
              </Button>
              <Button asChild variant="outline" size="lg" className="bg-transparent border-background/20 text-background hover:bg-background/10 font-mono uppercase tracking-wide text-sm h-12">
                <Link href="/how-it-works">How It Works</Link>
              </Button>
            </div>
            
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-6 pt-12 border-t border-background/20 mt-12">
              <div>
                <p className="text-xs font-mono text-background/50 uppercase tracking-widest mb-1">Starts</p>
                <p className="font-medium text-sm">
                  {event.startsAt ? format(new Date(event.startsAt), 'MMM d, yyyy') : 'TBA'}
                </p>
              </div>
              <div>
                <p className="text-xs font-mono text-background/50 uppercase tracking-widest mb-1">Format</p>
                <p className="font-medium text-sm">{event.format || 'TBA'}</p>
              </div>
              <div>
                <p className="text-xs font-mono text-background/50 uppercase tracking-widest mb-1">Location</p>
                <p className="font-medium text-sm">{event.location || 'TBA'}</p>
              </div>
              <div>
                <p className="text-xs font-mono text-background/50 uppercase tracking-widest mb-1">Status</p>
                <p className="font-medium text-sm flex items-center gap-1.5">
                  {event.registrationOpen ? <><span className="w-1.5 h-1.5 rounded-full bg-green-500"></span> Registration Open</> : 'Closed'}
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {mode !== 'MARKETING' && (
        <section className="border-b bg-primary/5">
          <div className="container mx-auto grid gap-4 px-4 py-6 lg:grid-cols-[1fr_auto_auto] lg:items-center lg:px-8">
            <div className="flex items-start gap-3">
              {mode === 'LIVE' ? <Radio className="mt-1 h-5 w-5 shrink-0 text-primary" /> : <Trophy className="mt-1 h-5 w-5 shrink-0 text-primary" />}
              <div><p className="font-mono text-[10px] uppercase tracking-[0.2em] text-primary">{mode === 'LIVE' ? 'Live event mode' : 'Results mode'}</p><p className="mt-1 text-sm leading-6">{mode === 'LIVE' ? currentSession ? `Now: ${currentSession.title}` : nextSession ? `Next: ${nextSession.title}` : 'The run of show is being prepared.' : `${results?.validProjectCount ?? 0} valid projects are published for the community.`}</p></div>
            </div>
            {mode === 'LIVE' && nextSession && <div className="border bg-background px-4 py-3 text-xs"><p className="font-mono uppercase tracking-wider text-muted-foreground">Next up</p><p className="mt-1 font-semibold">{nextSession.title}</p><p className="mt-1 text-muted-foreground">{format(new Date(nextSession.startsAt), 'MMM d · h:mm a')}</p></div>}
            {mode === 'RESULTS' && <Link href="/projects" className="inline-flex items-center justify-center gap-2 bg-primary px-4 py-3 text-xs font-bold uppercase tracking-wider text-primary-foreground">View all projects <ArrowRight className="h-4 w-4" /></Link>}
          </div>
        </section>
      )}

      {mode === 'RESULTS' && results && (
        <section className="border-b bg-muted/20">
          <div className="container mx-auto px-4 py-12 lg:px-8">
            <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
              <div><p className="font-mono text-xs uppercase tracking-widest text-primary">Results</p><h2 className="mt-2 text-3xl font-bold tracking-tight">Built in the Open</h2><p className="mt-2 text-sm text-muted-foreground">Awards and finalist recognition are public. Judge assignments, scores, and comments remain private.</p></div>
              <Link href="/projects" className="text-sm font-semibold text-primary hover:underline">Browse every valid project <ArrowRight className="ml-1 inline h-4 w-4" /></Link>
            </div>
            <div className="grid gap-6 md:grid-cols-2">
              <div className="border bg-card p-5"><div className="flex items-center gap-2"><Trophy className="h-4 w-4 text-amber-600" /><p className="font-mono text-xs uppercase tracking-widest text-amber-700">Award recipients</p></div><div className="mt-4 grid gap-3">{results.awardRecipients.map((project) => <Link key={project.id} href={`/projects/${project.id}`} className="flex items-center justify-between gap-3 border-b pb-3 last:border-0 last:pb-0 hover:text-primary"><span><span className="block font-semibold">{project.title}</span><span className="text-xs text-muted-foreground">{project.teamName} · {project.award}</span></span><ArrowRight className="h-4 w-4 shrink-0" /></Link>)}{results.awardRecipients.length === 0 && <p className="text-sm text-muted-foreground">Awards will appear when organizers confirm them.</p>}</div></div>
              <div className="border bg-card p-5"><div className="flex items-center gap-2"><Trophy className="h-4 w-4 text-primary" /><p className="font-mono text-xs uppercase tracking-widest text-primary">Finalists</p></div><div className="mt-4 grid gap-3">{results.finalists.map((project) => <Link key={project.id} href={`/projects/${project.id}`} className="flex items-center justify-between gap-3 border-b pb-3 last:border-0 last:pb-0 hover:text-primary"><span><span className="block font-semibold">{project.title}</span><span className="text-xs text-muted-foreground">{project.teamName} · {project.trackName ?? "Open track"}</span></span><ArrowRight className="h-4 w-4 shrink-0" /></Link>)}{results.finalists.length === 0 && <p className="text-sm text-muted-foreground">Finalist recognition will appear when reviews are complete.</p>}</div></div>
            </div>
          </div>
        </section>
      )}

      {announcements.length > 0 && (
        <section className="border-b bg-background">
          <div className="container mx-auto grid gap-3 px-4 py-8 lg:px-8">
            <div className="flex items-center gap-2"><Megaphone className="h-4 w-4 text-primary" /><p className="font-mono text-xs uppercase tracking-widest text-primary">Latest announcements</p></div>
            <div className="grid gap-3 md:grid-cols-2">{announcements.slice(0, 4).map((announcement) => <div key={announcement.id} className={`border p-4 ${announcement.type === 'URGENT' ? 'border-destructive/40 bg-destructive/5' : 'bg-card'}`}><div className="flex items-center justify-between gap-3"><p className="font-semibold">{announcement.title}</p><span className="font-mono text-[10px] uppercase text-muted-foreground">{announcement.type}</span></div><p className="mt-2 text-sm leading-6 text-muted-foreground">{announcement.body}</p></div>)}</div>
          </div>
        </section>
      )}

      {/* Tracks Section */}
      <section className="py-20 bg-background">
        <div className="container mx-auto px-4 lg:px-8">
          <div className="flex justify-between items-end mb-10">
            <div>
              <h2 className="text-3xl font-bold tracking-tight mb-2">Build Tracks</h2>
              <p className="text-muted-foreground">Targeted areas of focus for infrastructure development.</p>
            </div>
            <Link href="/challenges" className="hidden sm:flex items-center text-sm font-medium text-primary hover:underline group">
              View all tracks <ArrowRight className="ml-1 h-4 w-4 transition-transform group-hover:translate-x-1" />
            </Link>
          </div>
          
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {tracks.map((track) => (
              <Card key={track.id} className="group hover:border-primary/50 transition-colors bg-card">
                <CardHeader>
                  <div className="h-10 w-10 bg-primary/10 rounded flex items-center justify-center mb-4 text-primary">
                    <Network className="h-5 w-5" />
                  </div>
                  <CardTitle className="text-xl">{track.name}</CardTitle>
                </CardHeader>
                <CardContent>
                  <p className="text-muted-foreground text-sm line-clamp-3">
                    {track.description}
                  </p>
                </CardContent>
                <CardFooter className="pt-0 flex justify-between items-center border-t px-6 py-4 mt-auto">
                  <Badge variant="secondary" className="font-mono text-xs rounded-sm">
                    {track.challengeCount} Challenges
                  </Badge>
                  <Link href={`/tracks/${track.slug}`} className="text-primary group-hover:translate-x-1 transition-transform">
                    <ArrowRight className="h-5 w-5" />
                  </Link>
                </CardFooter>
              </Card>
            ))}
          </div>
        </div>
      </section>

      {/* Featured Challenges */}
      <section className="py-20 bg-muted/30 border-y border-border">
        <div className="container mx-auto px-4 lg:px-8">
          <div className="flex justify-between items-end mb-10">
            <div>
              <h2 className="text-3xl font-bold tracking-tight mb-2">Featured Challenges</h2>
              <p className="text-muted-foreground">Seeded demo briefs for high-impact infrastructure problems.</p>
            </div>
            <Link href="/challenges" className="hidden sm:flex items-center text-sm font-medium text-primary hover:underline group">
              View all <ArrowRight className="ml-1 h-4 w-4 transition-transform group-hover:translate-x-1" />
            </Link>
          </div>
          
          <div className="grid grid-cols-1 gap-4">
            {featuredChallenges.map((challenge) => (
              <Link key={challenge.id} href={`/challenges/${challenge.slug}`}>
                <div className="bg-card border rounded-lg p-6 hover:shadow-md transition-shadow group flex flex-col md:flex-row gap-6 items-start md:items-center justify-between">
                  <div className="flex-1 space-y-3">
                    <div className="flex items-center gap-3 flex-wrap">
                      <Badge variant="outline" className="font-mono rounded-sm border-primary/30 text-primary bg-primary/5">
                        {challenge.trackName}
                      </Badge>
                      <Badge variant="secondary" className="font-mono rounded-sm">
                        {challenge.difficulty}
                      </Badge>
                    </div>
                    <h3 className="text-xl font-semibold group-hover:text-primary transition-colors">{challenge.title}</h3>
                    <p className="text-muted-foreground text-sm max-w-3xl">
                      {challenge.shortProblem}
                    </p>
                  </div>
                  <div className="flex items-center gap-6 text-sm font-mono text-muted-foreground min-w-[200px] justify-end">
                    <div className="flex flex-col items-end">
                      <span className="uppercase text-[10px] tracking-widest text-muted-foreground/70 mb-1">Teams</span>
                      <span className="font-medium text-foreground">{challenge.teamCount ?? 0}</span>
                    </div>
                    <div className="flex flex-col items-end">
                      <span className="uppercase text-[10px] tracking-widest text-muted-foreground/70 mb-1">Status</span>
                      <span className="font-medium text-foreground">{challenge.status}</span>
                    </div>
                    <ChevronRight className="h-5 w-5 text-muted-foreground/50 group-hover:text-primary transition-colors" />
                  </div>
                </div>
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* Ecosystem & Technologies */}
      <section className="py-24 bg-foreground text-background">
        <div className="container mx-auto px-4 lg:px-8 text-center max-w-4xl">
          <Terminal className="h-10 w-10 mx-auto text-primary mb-6" />
          <h2 className="text-3xl font-bold tracking-tight mb-6">Built on Open Standards</h2>
          <p className="text-background/80 text-lg mb-12">
            The lab focuses on extending and implementing established open-source financial technologies and standards.
          </p>
          <div className="flex flex-wrap justify-center gap-4">
            {ecosystemTechnologies.map((tech) => (
              <div key={tech} className="px-6 py-3 rounded-md border border-background/20 bg-background/5 font-mono text-sm tracking-wide">
                {tech}
              </div>
            ))}
          </div>
        </div>
      </section>
      
    </div>
  );
}
