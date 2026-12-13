import React from 'react';
import { ShieldCheck, Info } from 'lucide-react';
import { useGetPublicEvent } from '@workspace/api-client-react';

export function AboutPage() {
  const { data: event } = useGetPublicEvent();

  return (
    <div className="w-full bg-background min-h-screen">
      <div className="container mx-auto px-4 lg:px-8 py-16 max-w-4xl">
        <h1 className="text-4xl font-bold tracking-tight mb-12">About {event?.branding.organizationName ?? "FINOS"} · {event?.name ?? "Open Finance Build Lab"}</h1>

        <div className="prose prose-slate dark:prose-invert max-w-none">
          <p className="text-lg leading-relaxed text-muted-foreground mb-12">
            {event?.name ?? "Open Finance Build Lab"} is a {event?.branding.organizationName ?? "FINOS"} open-source hackathon initiative for engineering teams solving structural problems in financial services infrastructure through open collaboration.
          </p>

          <div className="bg-foreground text-background p-8 rounded-lg mb-12 shadow-lg">
            <h2 className="text-background mt-0 flex items-center gap-3">
              <ShieldCheck className="h-6 w-6 text-primary" /> {event?.branding.organizationName ?? "FINOS"} initiative
            </h2>
            <p className="text-background/80 font-mono text-sm leading-relaxed mb-0">
              {event?.branding.legalText || event?.independenceNotice || "Official FINOS hackathon initiative. Final official event and contact details are TBD."}
            </p>
          </div>

          <h3 className="text-2xl font-bold mt-12 mb-4">Our Mission</h3>
          <p>
            Financial infrastructure is critical, complex, and often siloed. We believe the foundational layers of this industry—data models, interoperability protocols, and security standards—should be built in the open. 
          </p>
          <p>
            The Build Lab provides the structure, the challenges, and the expert mentorship needed to turn abstract standards into running code.
          </p>

          <h3 className="text-2xl font-bold mt-12 mb-4">Why Open Source?</h3>
          <p>
            Proprietary implementations of shared protocols lead to fragmentation. By building reference implementations and utilities in the open (Apache 2.0 / MIT), we lower the barrier to entry for all market participants and ensure a higher baseline of security and reliability.
          </p>

          <div className="border-l-4 border-primary pl-6 my-12 py-2">
            <p className="text-xl italic font-medium m-0">
              "We are not here to build toys. We are here to build the plumbing."
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
