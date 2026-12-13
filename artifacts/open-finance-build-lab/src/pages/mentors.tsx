import React from 'react';
import { useListPublicMentors } from '@workspace/api-client-react';
import { Terminal, Shield, Briefcase, Mail } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';

export function MentorsPage() {
  const { data: mentors, isLoading } = useListPublicMentors();

  if (isLoading) {
    return <div className="container mx-auto p-12 flex justify-center"><Terminal className="h-8 w-8 text-primary animate-pulse" /></div>;
  }

  return (
    <div className="w-full bg-background min-h-screen">
      <div className="border-b bg-muted/30">
        <div className="container mx-auto px-4 lg:px-8 py-16 text-center">
           <Shield className="h-12 w-12 text-primary mx-auto mb-6" />
          <h1 className="text-4xl font-bold tracking-tight mb-4">Mentors & Maintainers</h1>
          <p className="text-muted-foreground text-lg max-w-2xl mx-auto">
            Industry experts and open-source maintainers providing technical guidance, architectural review, and challenge support.
          </p>
        </div>
      </div>

      <div className="container mx-auto px-4 lg:px-8 py-16">
        {mentors?.length === 0 ? (
          <div className="text-center py-20 border rounded-lg bg-card border-dashed">
            <h3 className="text-lg font-semibold mb-2">Mentor roster being finalized</h3>
            <p className="text-muted-foreground text-sm">The list of participating mentors will be published soon.</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
            {mentors?.map(mentor => (
              <Card key={mentor.id} className="overflow-hidden">
                <CardContent className="p-0">
                  <div className="p-6 border-b bg-card">
                    <div className="flex gap-4 items-start">
                      <div className="h-16 w-16 rounded-lg bg-muted border flex items-center justify-center shrink-0 overflow-hidden">
                        {mentor.profileImageUrl ? (
                          <img src={mentor.profileImageUrl} alt={mentor.name} className="h-full w-full object-cover" />
                        ) : (
                          <span className="text-xl font-bold font-mono text-muted-foreground">{mentor.name.charAt(0)}</span>
                        )}
                      </div>
                      <div>
                        <h3 className="text-xl font-bold line-clamp-1">{mentor.name}</h3>
                        <p className="text-sm font-medium text-foreground line-clamp-1">{mentor.title}</p>
                        <p className="text-xs text-muted-foreground flex items-center gap-1 mt-1">
                          <Briefcase className="h-3 w-3" /> {mentor.organization}
                        </p>
                      </div>
                    </div>
                  </div>
                  
                  <div className="p-6 space-y-6">
                    <p className="text-sm text-muted-foreground line-clamp-4">
                      {mentor.bio}
                    </p>

                    <div>
                      <h4 className="text-xs font-mono uppercase tracking-widest text-foreground font-semibold mb-2">Expertise</h4>
                      <div className="flex flex-wrap gap-1.5">
                        {mentor.expertise.map(exp => (
                          <Badge key={exp} variant="secondary" className="font-mono font-normal text-[10px] bg-muted/50">
                            {exp}
                          </Badge>
                        ))}
                      </div>
                    </div>

                    {mentor.finosTechnologies.length > 0 && (
                      <div>
                        <h4 className="text-xs font-mono uppercase tracking-widest text-foreground font-semibold mb-2">Technologies</h4>
                        <div className="flex flex-wrap gap-1.5">
                          {mentor.finosTechnologies.map(tech => (
                            <span key={tech} className="text-[10px] font-mono px-2 py-0.5 border rounded-sm">
                              {tech}
                            </span>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="p-4 border-t bg-muted/10 flex justify-between items-center">
                    <span className="text-xs font-mono text-muted-foreground">Mode: {mentor.participationMode}</span>
                    <Button variant="outline" size="sm" className="h-8 text-xs font-mono" onClick={() => alert("Platform auth required to message mentors.")}>
                      <Mail className="h-3 w-3 mr-2" /> Connect
                    </Button>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
