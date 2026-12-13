import React from 'react';
import { Link, useLocation } from 'wouter';
import { UserButton, useAuth } from '@clerk/react';
import { useGetPublicEvent } from '@workspace/api-client-react';
import { Menu, X, ArrowRight, ShieldCheck } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button } from './ui/button';

export function Layout({ children }: { children: React.ReactNode }) {
  const [location] = useLocation();
  const [mobileMenuOpen, setMobileMenuOpen] = React.useState(false);
  const { data: event } = useGetPublicEvent();
  const { isLoaded, isSignedIn } = useAuth();
  const branding = event?.branding;

  React.useEffect(() => {
    if (!branding) return;

    const root = document.documentElement;
    const palette = root.classList.contains("dark")
      ? branding.approvedColors.dark
      : branding.approvedColors.light;
    for (const [token, value] of Object.entries(palette)) {
      root.style.setProperty(`--${token.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`)}`, value);
    }
    root.style.setProperty("--app-font-sans", `'${branding.typography.sans}', sans-serif`);
    root.style.setProperty("--app-font-mono", `'${branding.typography.mono}', monospace`);

    document.title = branding.socialMetadata.title;
    const metadata = [
      ["meta[property='og:site_name']", "property", "og:site_name", branding.organizationName],
      ["meta[property='og:title']", "property", "og:title", branding.socialMetadata.title],
      ["meta[property='og:description']", "property", "og:description", branding.socialMetadata.description],
      ["meta[name='twitter:title']", "name", "twitter:title", branding.socialMetadata.title],
      ["meta[name='twitter:description']", "name", "twitter:description", branding.socialMetadata.description],
      ["meta[name='description']", "name", "description", branding.socialMetadata.description],
    ] as const;
    for (const [selector, attribute, key, content] of metadata) {
      const element = document.querySelector<HTMLMetaElement>(selector);
      if (element) element.content = content;
      else {
        const created = document.createElement("meta");
        created.setAttribute(attribute, key);
        created.content = content;
        document.head.appendChild(created);
      }
    }
    for (const selector of ["meta[property='og:image']", "meta[name='twitter:image']"]) {
      const element = document.querySelector<HTMLMetaElement>(selector);
      if (branding.socialMetadata.imageUrl) {
        const attribute = selector.includes("twitter") ? "name" : "property";
        const key = selector.includes("twitter") ? "twitter:image" : "og:image";
        const imageMeta = element ?? document.createElement("meta");
        imageMeta.setAttribute(attribute, key);
        imageMeta.content = branding.socialMetadata.imageUrl;
        if (!element) document.head.appendChild(imageMeta);
      } else {
        element?.remove();
      }
    }

    const existingFavicon = document.querySelector<HTMLLinkElement>("link[rel='icon']");
    if (branding.faviconAssetUrl) {
      const favicon = existingFavicon ?? document.createElement("link");
      favicon.rel = "icon";
      favicon.href = branding.faviconAssetUrl;
      if (!existingFavicon) document.head.appendChild(favicon);
    } else {
      existingFavicon?.remove();
    }
  }, [branding]);

  const organizationName = branding?.organizationName ?? "FINOS";
  const eventName = event?.name ?? "Open Finance Build Lab";
  React.useEffect(() => {
    if (!mobileMenuOpen) return;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMobileMenuOpen(false);
    };
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [mobileMenuOpen]);

  const navLinks = [
    { href: '/', label: 'Overview' },
    { href: '/challenges', label: 'Challenges' },
    { href: '/schedule', label: 'Schedule' },
    { href: '/projects', label: 'Projects' },
    { href: '/resources', label: 'Resources' },
  ];

  return (
    <div className="min-h-screen flex flex-col">
      <a href="#main-content" className="sr-only z-[100] bg-background px-4 py-3 text-sm font-semibold text-foreground focus:not-sr-only focus:absolute focus:left-4 focus:top-4">
        Skip to main content
      </a>
      {/* Organization notice */}
      {event?.independenceNotice && (
        <aside aria-label={`${organizationName} event notice`} className="bg-foreground text-background text-xs py-2 px-4 flex items-center justify-center text-center gap-2 font-mono">
          <ShieldCheck className="h-4 w-4 text-primary" />
          <span><strong>{organizationName}</strong> · {event.independenceNotice}</span>
        </aside>
      )}

      {/* Header */}
      <header className="sticky top-0 z-50 w-full border-b bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60">
        <div className="container mx-auto px-4 lg:px-8 h-16 flex items-center justify-between">
          <Link href="/" aria-label={`${eventName} home`} className="flex items-center gap-3">
            {branding?.logoAssetUrl ? (
              <img src={branding.logoAssetUrl} alt={`${organizationName} logo`} className="h-9 w-auto object-contain" />
            ) : (
              <span className="border border-primary px-2 py-1 font-mono text-xs font-bold tracking-widest text-primary">{organizationName}</span>
            )}
            <div className="flex flex-col leading-tight">
              <span className="font-bold tracking-tight text-sm">{eventName}</span>
              <span className="text-xs font-mono text-muted-foreground uppercase tracking-widest">{organizationName} initiative</span>
            </div>
          </Link>

          {/* Desktop Nav */}
          <nav aria-label="Primary navigation" className="hidden md:flex items-center gap-6">
            {navLinks.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                className={cn(
                  "text-sm font-medium transition-colors hover:text-foreground",
                  location === link.href ? "text-foreground" : "text-muted-foreground"
                )}
                aria-current={location === link.href ? "page" : undefined}
              >
                {link.label}
              </Link>
            ))}
            <div className="w-px h-4 bg-border mx-2" />
            {isLoaded && isSignedIn ? (
              <>
              <Link href="/dashboard" className="text-sm font-medium text-muted-foreground transition-colors hover:text-foreground">Workspace</Link>
              <UserButton />
              </>
            ) : isLoaded ? (
              <Button asChild variant="outline" size="sm" className="font-mono uppercase tracking-wider text-xs">
                <Link href="/sign-in">Sign in</Link>
              </Button>
            ) : null}
            <Button asChild size="sm" className="font-mono uppercase tracking-wider text-xs">
              <Link href="/how-it-works">{event?.registrationOpen ? 'Join the Build' : 'Read how it works'}</Link>
            </Button>
          </nav>

          {/* Mobile Toggle */}
          <button
            className="md:hidden p-2 -mr-2 text-foreground"
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            aria-label={mobileMenuOpen ? "Close navigation menu" : "Open navigation menu"}
            aria-expanded={mobileMenuOpen}
            aria-controls="mobile-navigation"
          >
            {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </header>

      {/* Mobile Nav */}
      {mobileMenuOpen && (
        <nav id="mobile-navigation" aria-label="Mobile navigation" className="md:hidden border-b bg-background border-border py-4 px-4 flex flex-col gap-4 shadow-lg">
          {navLinks.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              onClick={() => setMobileMenuOpen(false)}
              className={cn(
                "text-sm font-medium py-2 px-3 rounded-md transition-colors",
                location === link.href ? "bg-muted text-foreground" : "text-muted-foreground hover:bg-muted hover:text-foreground"
              )}
              aria-current={location === link.href ? "page" : undefined}
            >
              {link.label}
            </Link>
          ))}
          {isLoaded && isSignedIn ? (
            <>
            <Link href="/dashboard" onClick={() => setMobileMenuOpen(false)} className="text-sm font-medium py-2 px-3 rounded-md text-muted-foreground hover:bg-muted hover:text-foreground">Participant workspace</Link>
            <div className="flex items-center gap-3 px-3 py-2"><UserButton /><span className="text-sm text-muted-foreground">Account</span></div>
            </>
          ) : isLoaded ? (
            <Button asChild variant="outline" className="w-full font-mono uppercase tracking-wider text-xs">
              <Link href="/sign-in" onClick={() => setMobileMenuOpen(false)}>Sign in</Link>
            </Button>
          ) : null}
          <Button asChild className="w-full mt-2 font-mono uppercase tracking-wider text-xs">
            <Link href="/how-it-works" onClick={() => setMobileMenuOpen(false)}>
              {event?.registrationOpen ? 'Join the Build' : 'Read how it works'}
            </Link>
          </Button>
        </nav>
      )}

      {/* Main Content */}
      <main id="main-content" className="flex-1 w-full relative">
        {children}
      </main>

      {/* Footer */}
      <footer className="border-t bg-muted/40 text-sm mt-auto">
        <div className="container mx-auto px-4 py-12 lg:px-8 grid grid-cols-1 md:grid-cols-4 gap-8">
          <div className="md:col-span-1 flex flex-col gap-4">
             <div className="flex items-center gap-3">
              <span className="font-mono text-xs font-bold tracking-widest text-primary">{organizationName}</span>
              <span className="font-bold tracking-tight">{branding?.footerIdentity ?? eventName}</span>
            </div>
            <p className="text-muted-foreground text-xs leading-relaxed max-w-xs">
              {event?.tagline || 'Build the open infrastructure finance can share.'}
            </p>
            {branding?.contactInformation && <p className="text-muted-foreground text-xs leading-relaxed max-w-xs">{branding.contactInformation}</p>}
          </div>
          
          <div>
            <h4 className="font-mono text-xs uppercase tracking-wider mb-4 font-semibold text-foreground">Explore</h4>
            <ul className="flex flex-col gap-2.5">
              <li><Link href="/challenges" className="text-muted-foreground hover:text-foreground transition-colors">Challenges</Link></li>
              <li><Link href="/projects" className="text-muted-foreground hover:text-foreground transition-colors">Projects</Link></li>
              <li><Link href="/teams" className="text-muted-foreground hover:text-foreground transition-colors">Teams Directory</Link></li>
              <li><Link href="/mentors" className="text-muted-foreground hover:text-foreground transition-colors">Mentors Directory</Link></li>
            </ul>
          </div>

          <div>
            <h4 className="font-mono text-xs uppercase tracking-wider mb-4 font-semibold text-foreground">Event</h4>
            <ul className="flex flex-col gap-2.5">
              <li><Link href="/schedule" className="text-muted-foreground hover:text-foreground transition-colors">Schedule</Link></li>
              <li><Link href="/how-it-works" className="text-muted-foreground hover:text-foreground transition-colors">How it Works</Link></li>
              <li><Link href="/judging" className="text-muted-foreground hover:text-foreground transition-colors">Judging Rubric</Link></li>
              <li><Link href="/faq" className="text-muted-foreground hover:text-foreground transition-colors">FAQ</Link></li>
              <li><Link href="/about" className="text-muted-foreground hover:text-foreground transition-colors">About the FINOS initiative</Link></li>
            </ul>
          </div>

          <div>
            <h4 className="font-mono text-xs uppercase tracking-wider mb-4 font-semibold text-foreground">Policies</h4>
            <ul className="flex flex-col gap-2.5">
              <li><Link href="/policies/code-of-conduct" className="text-muted-foreground hover:text-foreground transition-colors">Code of Conduct</Link></li>
              <li><Link href="/policies/participation" className="text-muted-foreground hover:text-foreground transition-colors">Participation Rules</Link></li>
              <li><Link href="/policies/ai-usage" className="text-muted-foreground hover:text-foreground transition-colors">AI Usage Policy</Link></li>
              <li><Link href="/policies/privacy" className="text-muted-foreground hover:text-foreground transition-colors">Privacy Notice</Link></li>
            </ul>
          </div>
        </div>
        <div className="container mx-auto px-4 lg:px-8 py-6 border-t flex flex-col md:flex-row items-center justify-between gap-4">
          <p className="text-xs text-muted-foreground font-mono">
            {branding?.copyrightText?.replace("{year}", String(new Date().getFullYear())) ?? `© ${new Date().getFullYear()} ${organizationName}. ${eventName}.`}
          </p>
          {branding?.legalText && <p className="max-w-xl text-center text-xs text-muted-foreground">{branding.legalText}</p>}
          {event?.socialLinks && event.socialLinks.length > 0 && (
            <div className="flex gap-4">
              {event.socialLinks.map(link => (
                <a key={link.url} href={link.url} target="_blank" rel="noopener noreferrer" className="text-muted-foreground hover:text-foreground text-xs font-mono">
                  {link.label}
                </a>
              ))}
            </div>
          )}
        </div>
      </footer>
    </div>
  );
}
