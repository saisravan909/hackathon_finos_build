import React from 'react';
import { Link } from 'wouter';
import { Terminal } from 'lucide-react';
import { Button } from '@/components/ui/button';

export default function NotFound() {
  return (
    <div className="min-h-[80vh] flex flex-col items-center justify-center bg-background text-center px-4">
      <div className="bg-muted p-4 rounded-full mb-6">
        <Terminal className="h-10 w-10 text-muted-foreground" />
      </div>
      <h1 className="text-4xl font-bold tracking-tight mb-2">404 - Route Not Found</h1>
      <p className="text-lg text-muted-foreground mb-8 max-w-md">
        The requested path does not exist in the routing table.
      </p>
      <Button asChild size="lg" className="font-mono uppercase tracking-wide">
        <Link href="/">Return to System Root</Link>
      </Button>
    </div>
  );
}
