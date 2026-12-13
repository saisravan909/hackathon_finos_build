import React from 'react';
import { useListPublicSchedule } from '@workspace/api-client-react';
import { Terminal, MapPin, Clock, Video, Users } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { format, parseISO } from 'date-fns';

export function SchedulePage() {
  const { data: schedule, isLoading } = useListPublicSchedule();

  if (isLoading) {
    return <div role="status" className="container mx-auto p-12 flex justify-center"><Terminal aria-hidden="true" className="h-8 w-8 text-primary animate-pulse" /><span className="sr-only">Loading event schedule</span></div>;
  }

  // Group by date
  const groupedSchedule = schedule?.reduce((acc, item) => {
    const date = format(parseISO(item.startsAt), 'yyyy-MM-dd');
    if (!acc[date]) acc[date] = [];
    acc[date].push(item);
    return acc;
  }, {} as Record<string, typeof schedule>);

  const dates = Object.keys(groupedSchedule || {}).sort();

  return (
    <div className="w-full bg-background min-h-screen">
      <div className="border-b bg-muted/30">
        <div className="container mx-auto px-4 lg:px-8 py-16">
          <h1 className="text-4xl font-bold tracking-tight mb-4">Event Schedule</h1>
          <p className="text-muted-foreground text-lg max-w-2xl">
            Key milestones, check-ins, and workshops. All times are displayed in the event timezone.
          </p>
        </div>
      </div>

      <div className="container mx-auto px-4 lg:px-8 py-16 max-w-4xl">
        {dates.length === 0 ? (
          <div className="text-center py-20 border rounded-lg bg-card border-dashed">
            <Clock className="h-10 w-10 text-muted-foreground mx-auto mb-4 opacity-50" />
            <h3 className="text-lg font-semibold mb-2">Schedule not yet published</h3>
            <p className="text-muted-foreground text-sm">Check back closer to the event date.</p>
          </div>
        ) : (
          <div className="space-y-16">
            {dates.map((date) => (
              <div key={date} className="relative">
                <div className="sticky top-16 bg-background/95 backdrop-blur py-4 z-10 border-b mb-6">
                  <h2 className="text-2xl font-bold">{format(parseISO(date), 'EEEE, MMMM d, yyyy')}</h2>
                </div>
                
                <div className="space-y-6">
                  {groupedSchedule![date]
                    .sort((a, b) => new Date(a.startsAt).getTime() - new Date(b.startsAt).getTime())
                    .map((item) => (
                      <article key={item.id} className="flex flex-col md:flex-row gap-6 p-6 border rounded-lg bg-card hover:border-primary/50 transition-colors">
                        
                        <div className="md:w-48 shrink-0 flex flex-col md:border-r border-border md:pr-6">
                          <div className="text-lg font-mono font-bold text-foreground">
                            {format(parseISO(item.startsAt), 'HH:mm')} - {format(parseISO(item.endsAt), 'HH:mm')}
                          </div>
                          <div className="text-xs text-muted-foreground font-mono mt-1">
                            {item.timezone}
                          </div>
                          <Badge variant="outline" className="mt-4 self-start bg-muted text-[10px] uppercase font-mono py-0.5">
                            {item.type}
                          </Badge>
                        </div>
                        
                        <div className="flex-1 space-y-4">
                          <div>
                            <div className="flex items-center gap-2 mb-2">
                               {item.status !== 'SCHEDULED' && (
                                 <Badge variant={item.status === 'CANCELLED' ? 'destructive' : 'secondary'} className="text-[10px]">
                                   {item.status}
                                 </Badge>
                               )}
                            </div>
                            <h3 className="text-xl font-bold">{item.title}</h3>
                            {item.speaker && <p className="text-sm font-medium mt-1 text-muted-foreground">Speaker: {item.speaker}</p>}
                          </div>
                          
                          <p className="text-sm text-muted-foreground leading-relaxed">{item.description}</p>
                          
                          <div className="flex flex-wrap gap-4 pt-2 text-sm font-mono text-muted-foreground">
                            {item.location && (
                              <div className="flex items-center gap-1.5 bg-muted px-2 py-1 rounded-sm">
                                <MapPin className="h-3.5 w-3.5" /> {item.location} {item.room && `(${item.room})`}
                              </div>
                            )}
                            {item.livestreamUrl && (
                              <a href={item.livestreamUrl} target="_blank" rel="noopener noreferrer" className="flex items-center gap-1.5 text-primary hover:underline bg-primary/10 px-2 py-1 rounded-sm">
                                <Video className="h-3.5 w-3.5" /> Livestream Link
                              </a>
                            )}
                            {item.trackSlug && (
                               <div className="flex items-center gap-1.5 border px-2 py-1 rounded-sm">
                                <Users className="h-3.5 w-3.5" /> Track Specific
                              </div>
                            )}
                          </div>
                        </div>
                        
                      </article>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
