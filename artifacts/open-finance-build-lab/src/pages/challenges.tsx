import React from 'react';
import { useListPublicChallenges, useListPublicTracks } from '@workspace/api-client-react';
import { Link } from 'wouter';
import { Card, CardHeader, CardTitle, CardDescription, CardContent, CardFooter } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Search, Filter, Terminal, Users, ExternalLink } from 'lucide-react';

export function ChallengesPage() {
  const [search, setSearch] = React.useState('');
  const [trackFilter, setTrackFilter] = React.useState<string>('all');
  const [difficultyFilter, setDifficultyFilter] = React.useState<string>('all');
  
  const { data: tracks } = useListPublicTracks();
  const { data: challenges, isLoading } = useListPublicChallenges({
    track: trackFilter !== 'all' ? trackFilter : undefined,
    difficulty: difficultyFilter !== 'all' ? difficultyFilter : undefined,
  });

  const filteredChallenges = challenges?.filter(c => 
    c.title.toLowerCase().includes(search.toLowerCase()) || 
    c.shortProblem.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="flex flex-col w-full min-h-full bg-background">
      {/* Page Header */}
      <div className="border-b bg-muted/30">
        <div className="container mx-auto px-4 lg:px-8 py-12">
          <h1 className="text-3xl font-bold tracking-tight mb-4">Challenge Directory</h1>
          <p className="text-muted-foreground max-w-2xl text-lg">
            Explore seeded demo briefs for validated industry problems. Browse by track, difficulty, or required skills to find the right technical challenge for your team.
          </p>
        </div>
      </div>

      {/* Filters and List */}
      <div className="container mx-auto px-4 lg:px-8 py-8 flex flex-col md:flex-row gap-8">
        
        {/* Sidebar Filters */}
        <aside className="w-full md:w-64 flex-shrink-0 space-y-6">
          <div className="space-y-2">
            <label htmlFor="challenge-search" className="text-xs font-mono uppercase tracking-widest text-muted-foreground font-semibold">Search</label>
            <div className="relative">
              <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                id="challenge-search"
                placeholder="Search challenges..."
                aria-describedby="challenge-results"
                className="pl-9 bg-card"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
          </div>

          <div className="space-y-2">
            <span id="track-filter-label" className="text-xs font-mono uppercase tracking-widest text-muted-foreground font-semibold">Track</span>
            <Select value={trackFilter} onValueChange={setTrackFilter}>
              <SelectTrigger aria-labelledby="track-filter-label" className="bg-card">
                <SelectValue placeholder="All Tracks" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Tracks</SelectItem>
                {tracks?.map((track) => (
                  <SelectItem key={track.id} value={track.slug}>{track.name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-2">
            <span id="difficulty-filter-label" className="text-xs font-mono uppercase tracking-widest text-muted-foreground font-semibold">Difficulty</span>
            <Select value={difficultyFilter} onValueChange={setDifficultyFilter}>
              <SelectTrigger aria-labelledby="difficulty-filter-label" className="bg-card">
                <SelectValue placeholder="All Difficulties" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Difficulties</SelectItem>
                <SelectItem value="Intermediate">Intermediate</SelectItem>
                <SelectItem value="Advanced">Advanced</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="pt-4 border-t">
            <Button variant="outline" className="w-full font-mono text-xs uppercase" onClick={() => {
              setSearch('');
              setTrackFilter('all');
              setDifficultyFilter('all');
            }}>
              Clear Filters
            </Button>
          </div>
          
          <div className="bg-muted p-4 rounded-lg mt-8">
            <h4 className="font-semibold text-sm mb-2 flex items-center gap-2"><Terminal className="h-4 w-4"/> Propose a Challenge</h4>
            <p className="text-xs text-muted-foreground mb-4">Have an infrastructure problem that needs solving? Learn how the future CFP process will work.</p>
            <Button variant="default" size="sm" className="w-full text-xs" asChild>
              <Link href="/how-it-works">Learn about CFP</Link>
            </Button>
          </div>
        </aside>

        {/* Main Content List */}
          <section aria-labelledby="challenge-list-heading" className="flex-1 min-w-0">
          <div className="flex items-center justify-between mb-6">
              <div id="challenge-results" aria-live="polite" className="text-sm text-muted-foreground">
              Showing <span className="font-semibold text-foreground">{filteredChallenges?.length || 0}</span> challenges
            </div>
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <Filter className="h-4 w-4" />
              <span>Sort by:</span>
              <Select defaultValue="newest">
                <SelectTrigger aria-label="Sort challenges" className="h-8 w-[140px] text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="newest">Recently Added</SelectItem>
                  <SelectItem value="teams">Most Teams</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          {isLoading ? (
            <div className="space-y-4">
              {[1, 2, 3, 4].map(i => (
                <div key={i} className="h-40 bg-muted/50 rounded-lg animate-pulse"></div>
              ))}
            </div>
          ) : filteredChallenges?.length === 0 ? (
            <div className="text-center py-20 border rounded-lg bg-card border-dashed">
              <Terminal className="h-10 w-10 text-muted-foreground mx-auto mb-4 opacity-50" />
              <h3 className="text-lg font-semibold mb-2">No challenges found</h3>
              <p className="text-muted-foreground text-sm max-w-sm mx-auto">
                Try adjusting your filters or search terms to find what you're looking for.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {filteredChallenges?.map((challenge) => (
                <Card key={challenge.id} className="hover:border-primary/50 transition-colors overflow-hidden flex flex-col sm:flex-row">
                  <div className="p-6 flex-1 flex flex-col">
                    <div className="flex items-center gap-2 mb-3 flex-wrap">
                      <Badge variant="outline" className="font-mono rounded-sm border-primary/30 text-primary bg-primary/5 text-xs py-0.5">
                        {challenge.trackName}
                      </Badge>
                      <Badge variant="secondary" className="font-mono rounded-sm text-[10px] uppercase py-0.5">
                        {challenge.difficulty}
                      </Badge>
                      {challenge.featured && (
                        <Badge className="font-mono rounded-sm text-[10px] uppercase py-0.5 bg-amber-500 hover:bg-amber-600 text-white">
                          Featured
                        </Badge>
                      )}
                    </div>
                    
                    <h3 className="text-lg font-semibold mb-2 line-clamp-1">
                      <Link href={`/challenges/${challenge.slug}`} className="hover:text-primary transition-colors">
                        {challenge.title}
                      </Link>
                    </h3>
                    
                    <p className="text-sm text-muted-foreground line-clamp-2 mb-4 flex-1">
                      {challenge.shortProblem}
                    </p>
                    
                    <div className="flex items-center gap-2 flex-wrap mt-auto">
                      {challenge.technologies.slice(0, 3).map(tech => (
                        <span key={tech} className="text-xs font-mono text-muted-foreground bg-muted px-2 py-0.5 rounded-sm">
                          {tech}
                        </span>
                      ))}
                      {challenge.technologies.length > 3 && (
                        <span className="text-xs font-mono text-muted-foreground">
                          +{challenge.technologies.length - 3} more
                        </span>
                      )}
                    </div>
                  </div>
                  
                  <div className="bg-muted/30 p-6 sm:w-48 border-t sm:border-t-0 sm:border-l flex sm:flex-col items-center sm:items-end justify-between sm:justify-center gap-4">
                    <div className="text-center sm:text-right">
                      <div className="flex items-center justify-center sm:justify-end gap-1.5 text-muted-foreground mb-1">
                        <Users className="h-4 w-4" />
                        <span className="font-mono text-sm font-medium">{challenge.teamCount || 0}</span>
                      </div>
                      <span className="text-[10px] uppercase tracking-widest text-muted-foreground/70 font-mono">Teams working</span>
                    </div>
                    
                    <Button asChild size="sm" className="w-full sm:w-auto text-xs font-mono uppercase">
                      <Link href={`/challenges/${challenge.slug}`}>
                        View Details
                      </Link>
                    </Button>
                  </div>
                </Card>
              ))}
            </div>
          )}
          <h2 id="challenge-list-heading" className="sr-only">Available challenges</h2>
        </section>
      </div>
    </div>
  );
}
