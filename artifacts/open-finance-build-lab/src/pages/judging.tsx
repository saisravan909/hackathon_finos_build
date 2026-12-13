import type { ReactNode, SVGProps } from "react";
import { ArrowRight, CheckCircle2, FileCheck, Scale, Shield, Target, Zap } from 'lucide-react';

const RUBRIC = [
  { key: "technical-execution", label: "Technical execution", maximum: 20, detail: "Working code, sound structure, appropriate engineering decisions, and an honest treatment of constraints." },
  { key: "open-source-contribution-value", label: "Open-source contribution value", maximum: 20, detail: "A useful artifact for shared financial infrastructure and a clear path for community contribution." },
  { key: "financial-services-relevance", label: "Financial-services relevance", maximum: 15, detail: "Accuracy of the financial-services problem framing and understanding of the domain's constraints." },
  { key: "reusability-interoperability", label: "Reusability/interoperability", maximum: 15, detail: "Standards alignment, composability, clean interfaces, and potential to work across ecosystems." },
  { key: "governance-security-resilience", label: "Governance/security/resilience", maximum: 10, detail: "Secure defaults, resilience, privacy awareness, and maintainable governance choices." },
  { key: "originality", label: "Originality", maximum: 10, detail: "A distinct insight, approach, or contribution that moves the shared problem forward." },
  { key: "reproducibility-documentation", label: "Reproducibility/documentation", maximum: 5, detail: "Clear setup, documentation, licensing, and a reasonable path for evaluators to reproduce the result." },
  { key: "demo-clarity", label: "Demo clarity", maximum: 5, detail: "A focused demonstration that communicates the solution, evidence, limitations, and trade-offs." },
];

export function JudgingPage() {
  return (
    <div className="min-h-[100dvh] bg-background">
      <div className="border-b border-border bg-foreground text-background">
        <div className="container mx-auto max-w-5xl px-4 py-16 lg:px-8">
          <div className="flex items-start gap-5"><div className="grid h-12 w-12 shrink-0 place-items-center border border-background/20 bg-primary text-primary-foreground"><Scale className="h-6 w-6" /></div><div><p className="font-mono text-[10px] uppercase tracking-[0.24em] text-primary">Open Finance Build Lab / public standard</p><h1 className="mt-3 text-4xl font-semibold tracking-tight sm:text-6xl">Judging, made legible.</h1><p className="mt-5 max-w-2xl text-base leading-7 text-background/70">Every project is assessed against the same eight criteria. The rubric rewards useful, secure, reusable infrastructure over a polished surface without a durable contribution.</p></div></div>
          <div className="mt-12 grid gap-px border border-background/15 bg-background/15 sm:grid-cols-3"><div className="bg-foreground p-4"><p className="font-mono text-[10px] uppercase tracking-wider text-background/50">Criteria</p><p className="mt-2 font-mono text-2xl text-primary">08</p></div><div className="bg-foreground p-4"><p className="font-mono text-[10px] uppercase tracking-wider text-background/50">Maximum</p><p className="mt-2 font-mono text-2xl text-primary">100 pts</p></div><div className="bg-foreground p-4"><p className="font-mono text-[10px] uppercase tracking-wider text-background/50">Decision record</p><p className="mt-2 text-sm">Evidence, not consensus</p></div></div>
        </div>
      </div>

      <div className="container mx-auto max-w-5xl px-4 py-12 lg:px-8 lg:py-16">
        <div className="grid gap-12 lg:grid-cols-[0.75fr_1.25fr]">
          <aside className="grid content-start gap-5">
            <div><p className="font-mono text-[10px] uppercase tracking-[0.2em] text-primary">How decisions work</p><h2 className="mt-2 text-2xl font-semibold tracking-tight">Prepared and impartial.</h2><p className="mt-3 text-sm leading-6 text-muted-foreground">Judges review assigned submissions independently. Peer scores stay inside the judging process; participants see the rubric, not raw judging data.</p></div>
            <Principle icon={<TerminalIcon />} title="Working code wins">Projects should be runnable from source and demonstrated in a functional environment.</Principle>
            <Principle icon={<Zap />} title="Structure matters">We look for thoughtful systems, safe defaults, useful interfaces, and clear trade-offs.</Principle>
            <Principle icon={<FileCheck />} title="Open-source viability">Licensing, documentation, and a credible continuation path are part of the contribution.</Principle>
            <Principle icon={<Shield />} title="Financial infrastructure needs care">Security, privacy, resilience, and governance are evaluated as first-class concerns.</Principle>
          </aside>
          <section>
            <div className="flex items-end justify-between gap-4 border-b border-border pb-4"><div><p className="font-mono text-[10px] uppercase tracking-[0.2em] text-primary">The public rubric</p><h2 className="mt-2 text-2xl font-semibold tracking-tight">Eight criteria. One hundred points.</h2></div><span className="font-mono text-sm text-muted-foreground">100 total</span></div>
            <div className="mt-5 grid gap-2">
              {RUBRIC.map((criterion, index) => <RubricRow key={criterion.key} index={index + 1} label={criterion.label} maximum={criterion.maximum} detail={criterion.detail} />)}
            </div>
            <div className="mt-6 flex items-start gap-3 border border-primary/20 bg-primary/5 p-4"><CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-primary" /><p className="text-sm leading-6"><strong>For participants:</strong> use this as your build checklist. A strong submission makes the evidence for each criterion easy to find.</p></div>
            <a href="/how-it-works" className="mt-6 inline-flex items-center gap-2 text-sm font-semibold text-primary hover:underline">Read how the event works <ArrowRight className="h-4 w-4" /></a>
          </section>
        </div>
        
      </div>
    </div>
  );
}

function Principle({ icon, title, children }: { icon: ReactNode; title: string; children: ReactNode }) {
  return <div className="border border-border bg-card p-4"><h3 className="flex items-center gap-2 text-sm font-semibold">{icon}<span>{title}</span></h3><p className="mt-2 text-xs leading-5 text-muted-foreground">{children}</p></div>;
}

function TerminalIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg {...props} xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <polyline points="4 17 10 11 4 5" />
      <line x1="12" x2="20" y1="19" y2="19" />
    </svg>
  )
}

function RubricRow({ index, label, maximum, detail }: { index: number; label: string; maximum: number; detail: string }) {
  return (
    <div className="group grid gap-4 border border-border bg-card p-4 hover:border-primary sm:grid-cols-[42px_1fr_auto] sm:items-start">
      <span className="font-mono text-xs text-muted-foreground">0{index}</span>
      <div><h3 className="text-sm font-semibold">{label}</h3><p className="mt-1 text-xs leading-5 text-muted-foreground">{detail}</p></div>
      <div className="flex items-center gap-2 sm:block sm:text-right"><Target className="h-4 w-4 text-primary sm:ml-auto" /><p className="font-mono text-lg font-bold text-primary">{maximum}<span className="ml-1 text-[10px] font-normal uppercase tracking-wider text-muted-foreground">pts</span></p></div>
    </div>
  )
}
