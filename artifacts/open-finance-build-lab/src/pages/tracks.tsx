import React from 'react';
import { useListPublicTracks } from '@workspace/api-client-react';
import { Link, useRoute } from 'wouter';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Network, Terminal, ArrowRight, FolderKanban } from 'lucide-react';
import { Button } from '@/components/ui/button';
import NotFound from '@/pages/not-found';

export function TracksPage() {
  const [, params] = useRoute('/tracks/:slug');
  const activeSlug = params?.slug;
  const { data: tracks, isLoading } = useListPublicTracks();

  if (isLoading) {
    return <div className="container mx-auto p-12 flex justify-center"><Terminal className="h-8 w-8 text-primary animate-pulse" /></div>;
  }

  const activeTrack = activeSlug
    ? tracks?.find((track) => track.slug === activeSlug)
    : tracks?.[0];

  if (activeSlug && tracks && !activeTrack) {
    return <NotFound />;
  }

  return (
    <div className="w-full bg-background min-h-screen">
      <div className="border-b bg-foreground text-background">
        <div className="container mx-auto px-4 lg:px-8 py-16 text-center">
          <FolderKanban className="h-12 w-12 mx-auto text-primary mb-6" />
          <h1 className="text-4xl font-bold tracking-tight mb-4">Build Tracks</h1>
          <p className="text-background/80 max-w-2xl mx-auto text-lg">
            Domains of focus for infrastructure development. Each track categorizes challenges by technical domain and ecosystem impact.
          </p>
        </div>
      </div>

      <div className="container mx-auto px-4 lg:px-8 py-16 flex flex-col md:flex-row gap-12">
        {/* Track Nav */}
        <aside className="w-full md:w-64 shrink-0">
          <div className="sticky top-24 flex flex-col gap-2">
            <h3 className="font-mono text-xs uppercase tracking-widest text-muted-foreground font-semibold mb-4">Available Tracks</h3>
            {tracks?.map(track => (
              <Link 
                key={track.id} 
                href={`/tracks/${track.slug}`}
                className={`px-4 py-3 rounded-md transition-colors text-sm font-medium border flex items-center justify-between ${
                  activeTrack?.id === track.id 
                  ? 'bg-primary text-primary-foreground border-primary' 
                  : 'bg-card text-foreground hover:bg-muted'
                }`}
              >
                {track.name}
                <span className={`text-[10px] px-2 py-0.5 rounded-full font-mono ${
                  activeTrack?.id === track.id ? 'bg-primary-foreground/20' : 'bg-muted-foreground/10 text-muted-foreground'
                }`}>
                  {track.challengeCount}
                </span>
              </Link>
            ))}
          </div>
        </aside>

        {/* Track Content */}
        <section aria-labelledby="track-list-heading" className="flex-1">
          <h2 id="track-list-heading" className="sr-only">Available tracks</h2>
          {activeTrack ? (
            <div className="space-y-8">
              <div>
                <div className="flex items-center gap-3 mb-4">
                  <div className="h-10 w-10 bg-primary/10 rounded flex items-center justify-center text-primary">
                    <Network className="h-5 w-5" />
                  </div>
                  <h2 className="text-3xl font-bold tracking-tight">{activeTrack.name}</h2>
                </div>
                <p className="text-lg text-muted-foreground leading-relaxed">
                  {activeTrack.description}
                </p>
              </div>
              
              <div className="pt-8 border-t">
                <div className="flex items-center justify-between mb-6">
                  <h3 className="text-xl font-semibold">Track Challenges</h3>
                  <Button variant="outline" size="sm" asChild>
                    <Link href={`/challenges?track=${activeTrack.slug}`}>
                      View All in Directory <ArrowRight className="ml-2 h-4 w-4" />
                    </Link>
                  </Button>
                </div>
                
                {activeTrack.challengeCount === 0 ? (
                  <div className="text-center py-12 border rounded-lg bg-card border-dashed">
                    <p className="text-muted-foreground text-sm">Challenges are currently being finalized for this track.</p>
                  </div>
                ) : (
                  <div className="bg-muted p-8 rounded-lg text-center border">
                    <p className="mb-4">This track contains {activeTrack.challengeCount} active challenges.</p>
                    <Button asChild>
                      <Link href={`/challenges?track=${activeTrack.slug}`}>Browse {activeTrack.name} Challenges</Link>
                    </Button>
                  </div>
                )}
              </div>
            </div>
          ) : (
             <div className="text-center py-20">
               <p className="text-muted-foreground">Select a track to view details.</p>
             </div>
          )}
        </section>
      </div>
    </div>
  );
}
