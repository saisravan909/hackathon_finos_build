import React from 'react';
import { Link } from 'wouter';
import { useGetPublicHome } from '@workspace/api-client-react';
import { Terminal, CheckCircle2 } from 'lucide-react';
import { Button } from '@/components/ui/button';

export function HowItWorksPage() {
  const { data: home, isLoading } = useGetPublicHome();

  if (isLoading) {
    return <div className="container mx-auto p-12 flex justify-center"><Terminal className="h-8 w-8 text-primary animate-pulse" /></div>;
  }

  const lifecycle = home?.lifecycle || [];

  return (
    <div className="w-full bg-background min-h-screen">
      <div className="border-b bg-foreground text-background">
        <div className="container mx-auto px-4 lg:px-8 py-16 md:py-24">
          <div className="max-w-3xl">
            <h1 className="text-4xl md:text-5xl font-bold tracking-tight mb-6">How to Participate</h1>
            <p className="text-xl text-background/80 leading-relaxed mb-8">
              Open Finance Build Lab is an engineering-first event focused on production-ready solutions, not just prototypes.
            </p>
            <div className="flex gap-4">
              <Button asChild size="lg" className="font-mono uppercase tracking-wide text-sm bg-primary text-primary-foreground hover:bg-primary/90 border-transparent h-12">
                <Link href="/sign-up">Register as Builder</Link>
              </Button>
              <Button asChild variant="outline" size="lg" className="font-mono uppercase tracking-wide text-sm border-background/20 bg-transparent text-background hover:bg-background/10 h-12">
                <Link href="/propose-challenge">Propose Challenge</Link>
              </Button>
            </div>
          </div>
        </div>
      </div>

      <div className="container mx-auto px-4 lg:px-8 py-20 max-w-5xl">
        <div className="mb-16">
          <h2 className="text-3xl font-bold tracking-tight mb-4">The Lifecycle</h2>
          <p className="text-muted-foreground text-lg">Follow the path from problem definition to merged contribution.</p>
        </div>

        <div className="relative border-l-2 border-muted ml-4 md:ml-8 space-y-12">
          {lifecycle.map((step, index) => (
            <div key={index} className="relative pl-8 md:pl-12">
              <div className="absolute -left-[21px] top-1 h-10 w-10 rounded-full bg-background border-4 border-muted flex items-center justify-center text-primary font-bold font-mono">
                {index + 1}
              </div>
              <div className="bg-card border rounded-lg p-6 shadow-sm">
                <h3 className="text-xl font-bold mb-3">{step.label}</h3>
                <p className="text-muted-foreground leading-relaxed">
                  {step.description}
                </p>
              </div>
            </div>
          ))}
        </div>

        <div className="mt-24 grid md:grid-cols-2 gap-8">
          <div className="bg-muted p-8 rounded-lg border">
            <h3 className="text-xl font-bold mb-4 flex items-center gap-2">
              <CheckCircle2 className="h-5 w-5 text-primary" /> Expectations for Builders
            </h3>
            <ul className="space-y-3 text-muted-foreground">
              <li className="flex items-start gap-2"><span className="text-primary mt-1">•</span> Focus on solving real structural problems.</li>
              <li className="flex items-start gap-2"><span className="text-primary mt-1">•</span> Code must be open source (Apache 2.0 / MIT).</li>
              <li className="flex items-start gap-2"><span className="text-primary mt-1">•</span> Prioritize architecture, security, and documentation.</li>
              <li className="flex items-start gap-2"><span className="text-primary mt-1">•</span> Work closely with track mentors and maintainers.</li>
            </ul>
          </div>
          
          <div className="bg-muted p-8 rounded-lg border">
            <h3 className="text-xl font-bold mb-4 flex items-center gap-2">
              <CheckCircle2 className="h-5 w-5 text-primary" /> Expectations for Maintainers
            </h3>
            <ul className="space-y-3 text-muted-foreground">
              <li className="flex items-start gap-2"><span className="text-primary mt-1">•</span> Provide well-scoped, realistic technical challenges.</li>
              <li className="flex items-start gap-2"><span className="text-primary mt-1">•</span> Supply starter repos or clear architectural boundaries.</li>
              <li className="flex items-start gap-2"><span className="text-primary mt-1">•</span> Commit to reviewing and potentially merging successful work.</li>
              <li className="flex items-start gap-2"><span className="text-primary mt-1">•</span> Be available for technical guidance during the build.</li>
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
}
