import React from 'react';
import { useListPublicResources } from '@workspace/api-client-react';
import { Terminal, ExternalLink, BookOpen, FileCode, PlaySquare } from 'lucide-react';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';

export function ResourcesPage() {
  const { data: resources, isLoading } = useListPublicResources();

  if (isLoading) {
    return <div className="container mx-auto p-12 flex justify-center"><Terminal className="h-8 w-8 text-primary animate-pulse" /></div>;
  }

  const getTypeIcon = (type: string) => {
    if (type.toLowerCase().includes('doc') || type.toLowerCase().includes('guide')) return <BookOpen className="h-5 w-5" />;
    if (type.toLowerCase().includes('repo') || type.toLowerCase().includes('code')) return <FileCode className="h-5 w-5" />;
    if (type.toLowerCase().includes('video') || type.toLowerCase().includes('recording')) return <PlaySquare className="h-5 w-5" />;
    return <ExternalLink className="h-5 w-5" />;
  };

  return (
    <div className="w-full bg-background min-h-screen">
      <div className="border-b bg-muted/30">
        <div className="container mx-auto px-4 lg:px-8 py-16 text-center">
          <h1 className="text-4xl font-bold tracking-tight mb-4">Resource Library</h1>
          <p className="text-muted-foreground max-w-2xl mx-auto text-lg">
            Documentation, API references, tools, and starter kits provided by maintainers.
          </p>
        </div>
      </div>

      <div className="container mx-auto px-4 lg:px-8 py-16">
        {resources?.length === 0 ? (
           <div className="text-center py-20 border rounded-lg bg-card border-dashed">
             <BookOpen className="h-10 w-10 text-muted-foreground mx-auto mb-4 opacity-50" />
             <h3 className="text-lg font-semibold mb-2">No resources available yet</h3>
             <p className="text-muted-foreground text-sm">Maintainers will post materials here shortly.</p>
           </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {resources?.map((resource) => (
              <a key={resource.id} href={resource.url} target="_blank" rel="noopener noreferrer" className="block group h-full">
                <Card className="h-full hover:border-primary/50 transition-colors flex flex-col">
                  <CardHeader className="pb-3 border-b border-border/50 bg-muted/20">
                    <div className="flex justify-between items-start mb-2">
                      <Badge variant="outline" className="font-mono text-[10px] uppercase bg-background">
                        {resource.category}
                      </Badge>
                      {resource.featured && (
                         <Badge className="bg-amber-500 text-white font-mono text-[10px] uppercase">
                           Featured
                         </Badge>
                      )}
                    </div>
                    <div className="flex gap-3">
                      <div className="text-muted-foreground shrink-0 mt-1">
                        {getTypeIcon(resource.type)}
                      </div>
                      <CardTitle className="text-lg group-hover:text-primary transition-colors line-clamp-2">
                        {resource.title}
                      </CardTitle>
                    </div>
                  </CardHeader>
                  <CardContent className="pt-4 flex-1">
                    <p className="text-sm text-muted-foreground mb-4">
                      {resource.description}
                    </p>
                    <div className="text-xs font-mono text-primary flex items-center gap-1 mt-auto">
                      Access Resource <ExternalLink className="h-3 w-3" />
                    </div>
                  </CardContent>
                </Card>
              </a>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
