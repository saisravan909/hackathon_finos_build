import React from 'react';
import { useRoute } from 'wouter';
import { FileText, ShieldAlert, Users, Bot } from 'lucide-react';

export function PoliciesPage() {
  const [, params] = useRoute('/policies/:slug');
  const slug = params?.slug;

  const contentMap: Record<string, { title: string, icon: React.ReactNode, content: React.ReactNode }> = {
    'code-of-conduct': {
      title: 'Code of Conduct',
      icon: <Users className="h-6 w-6 text-primary" />,
      content: (
        <>
          <p>We are committed to providing a welcoming and inspiring community for all.</p>
          <h3 className="text-xl font-bold mt-8 mb-4">Expected Behavior</h3>
          <ul className="list-disc pl-5 space-y-2 mb-6">
             <li>Participate in an authentic and active way.</li>
             <li>Exercise consideration and respect in your speech and actions.</li>
             <li>Attempt collaboration before conflict.</li>
             <li>Refrain from demeaning, discriminatory, or harassing behavior and speech.</li>
          </ul>
          <h3 className="text-xl font-bold mt-8 mb-4">Unacceptable Behavior</h3>
          <p>Unacceptable behaviors include: intimidating, harassing, abusive, discriminatory, derogatory or demeaning speech or actions.</p>
        </>
      )
    },
    'participation': {
      title: 'Participation Rules',
      icon: <FileText className="h-6 w-6 text-primary" />,
      content: (
        <>
          <h3 className="text-xl font-bold mt-8 mb-4">Eligibility</h3>
          <p>Participants must be of legal age in their jurisdiction. Teams are limited to the maximum size specified on the team formation page.</p>
          <h3 className="text-xl font-bold mt-8 mb-4">Original Work</h3>
          <p>All submitted code must be original work created during the lab timeframe, or clear extensions of approved starter repositories. Re-submitting pre-existing proprietary tools is prohibited.</p>
          <h3 className="text-xl font-bold mt-8 mb-4">Licensing</h3>
          <p>By participating, you agree that all code submitted for judging will be licensed under an approved open-source license (Apache 2.0 or MIT preferred) to ensure community benefit.</p>
        </>
      )
    },
    'ai-usage': {
      title: 'AI Usage Policy',
      icon: <Bot className="h-6 w-6 text-primary" />,
      content: (
        <>
          <p>We recognize the utility of AI coding assistants, but emphasize architectural understanding and security.</p>
          <h3 className="text-xl font-bold mt-8 mb-4">Permitted Use</h3>
          <p>You may use AI tools (e.g., Copilot, ChatGPT, Claude) for boilerplate generation, syntax help, and documentation.</p>
          <h3 className="text-xl font-bold mt-8 mb-4">Responsibility</h3>
          <p>You are strictly responsible for all code submitted. AI-generated vulnerabilities, licensing violations (e.g., leaked GPL code), or architectural flaws will be penalized as your own errors.</p>
          <div className="bg-muted p-4 rounded mt-6 border-l-4 border-amber-500">
            <strong>Note:</strong> Judges will ask you to explain your architecture. "The AI wrote it" is an unacceptable defense for structural choices.
          </div>
        </>
      )
    },
    'privacy': {
      title: 'Privacy Notice',
      icon: <ShieldAlert className="h-6 w-6 text-primary" />,
      content: (
        <>
          <p>Your privacy is important to us.</p>
          <h3 className="text-xl font-bold mt-8 mb-4">Data Collection</h3>
          <p>We collect only the information necessary to facilitate the event: name, contact information, professional affiliation, and project submissions.</p>
          <h3 className="text-xl font-bold mt-8 mb-4">Data Usage</h3>
          <p>This data is used to manage team formation, judging, and communications regarding the event. Public profiles will only display information you explicitly choose to share.</p>
          <h3 className="text-xl font-bold mt-8 mb-4">Third Parties</h3>
          <p>We do not sell your data. Sponsor access to participant lists is strictly opt-in.</p>
        </>
      )
    }
  };

  const page = slug ? contentMap[slug] : null;

  if (!page) {
    return (
      <div className="container mx-auto px-4 py-24 text-center">
        <h2 className="text-2xl font-bold mb-4">Policy Not Found</h2>
      </div>
    );
  }

  return (
    <div className="w-full bg-background min-h-screen">
      <div className="container mx-auto px-4 lg:px-8 py-16 max-w-3xl">
        <div className="flex items-center gap-4 mb-12 border-b pb-6">
          <div className="bg-muted p-3 rounded-lg">
            {page.icon}
          </div>
          <h1 className="text-4xl font-bold tracking-tight">{page.title}</h1>
        </div>
        
        <div className="prose prose-slate dark:prose-invert max-w-none text-muted-foreground">
          {page.content}
        </div>
      </div>
    </div>
  );
}
