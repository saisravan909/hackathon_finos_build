import React from 'react';
import { useListPublicProjects, useGetPublicEvent } from '@workspace/api-client-react';
import { Terminal, Construction, ExternalLink, Github } from 'lucide-react';
import { Link } from 'wouter';
import { Card, CardHeader, CardTitle, CardContent, CardFooter } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';

export function ProjectsPage() {
  const { data: projects, isLoading } = useListPublicProjects();
  const { data: event } = useGetPublicEvent();

  const isPreSubmission = event?.state === 'DRAFT' || event?.state === 'CFP' || event?.state === 'REGISTRATION' || event?.state === 'TEAM_FORMATION' || event?.state === 'PRE_EVENT' || event?.state === 'LIVE';

  if (isLoading) {
    return <div role="status" className="container mx-auto p-12 flex justify-center"><Terminal aria-hidden="true" className="h-8 w-8 text-primary animate-pulse" /><span className="sr-only">Loading project gallery</span></div>;
  }

  return (
    <div className="w-full bg-background min-h-screen">
      <div className="border-b bg-muted/30">
        <div className="container mx-auto px-4 lg:px-8 py-16 text-center">
          <h1 className="text-4xl font-bold tracking-tight mb-4">Project Gallery</h1>
          <p className="text-muted-foreground max-w-2xl mx-auto text-lg">
            Explore the open-source infrastructure and tools built during the lab.
          </p>
        </div>
      </div>

      <div className="container mx-auto px-4 lg:px-8 py-16">
        {isPreSubmission || projects?.length === 0 ? (
          <div className="max-w-2xl mx-auto text-center py-20 border rounded-lg bg-card shadow-sm">
            <Construction className="h-16 w-16 text-muted-foreground mx-auto mb-6 opacity-50" />
            <h2 className="text-2xl font-bold mb-2">Projects in Progress</h2>
            <p className="text-muted-foreground mb-8 max-w-md mx-auto">
              Teams are currently building. Projects will be published here once the submission period opens.
            </p>
            <div className="bg-muted p-4 rounded-md inline-flex items-center gap-4 text-sm font-mono border">
              <span className="flex h-2 w-2 rounded-full bg-primary animate-pulse"></span>
              Event Phase: <span className="font-semibold text-foreground">{event?.state.replace('_', ' ')}</span>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
             {projects?.map(project => (
              <Card key={project.id} className="flex flex-col h-full overflow-hidden hover:shadow-md transition-shadow">
                <CardHeader className="bg-muted/30 border-b pb-4">
                  <div className="flex justify-between items-start mb-2">
                    <Badge variant="outline" className="font-mono text-[10px] bg-background">
                      {project.teamName}
                    </Badge>
                    {project.award && (
                      <Badge className="bg-amber-500 hover:bg-amber-600 text-white font-mono text-[10px] uppercase">
                        {project.award}
                      </Badge>
                    )}
                  </div>
                   <Link href={`/projects/${project.id}`} className="group/title"><CardTitle className="text-xl line-clamp-1 group-hover/title:text-primary">{project.title}</CardTitle></Link>
                </CardHeader>
                <CardContent className="pt-6 flex-1">
                  <p className="text-sm text-muted-foreground line-clamp-3 mb-6">
                    {project.summary}
                  </p>
                  <div className="space-y-3">
                    <h4 className="text-xs font-mono uppercase tracking-widest text-muted-foreground font-semibold">Tech Stack</h4>
                    <div className="flex flex-wrap gap-2">
                      {project.technologies.slice(0, 4).map(tech => (
                        <span key={tech} className="text-xs px-2 py-0.5 bg-muted text-muted-foreground rounded-sm font-mono">
                          {tech}
                        </span>
                      ))}
                    </div>
                  </div>
                </CardContent>
                 <CardFooter className="pt-0 border-t p-4 bg-muted/10 gap-3 flex-wrap">
                    <Link href={`/projects/${project.id}`} className="w-full text-center text-xs font-mono uppercase tracking-wider text-primary hover:underline">Open project page</Link>
                   <a href={project.repositoryUrl} target="_blank" rel="noopener noreferrer" className="flex-1 flex items-center justify-center gap-2 text-xs font-mono uppercase tracking-wider py-2 border rounded-md hover:bg-muted transition-colors">
                     <Github className="h-4 w-4" /> Source
                   </a>
                   {project.demoUrl && (
                     <a href={project.demoUrl} target="_blank" rel="noopener noreferrer" className="flex-1 flex items-center justify-center gap-2 text-xs font-mono uppercase tracking-wider py-2 border rounded-md bg-primary text-primary-foreground hover:bg-primary/90 transition-colors">
                       <ExternalLink className="h-4 w-4" /> Demo
                     </a>
                   )}
                </CardFooter>
              </Card>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
