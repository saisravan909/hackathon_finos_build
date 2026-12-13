import { lazy, Suspense, useEffect, useRef, type ReactNode } from 'react';
import { ClerkProvider, useAuth } from '@clerk/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ErrorBoundary } from '@/components/error-boundary';
import { Toaster } from '@/components/ui/toaster';
import { TooltipProvider } from '@/components/ui/tooltip';
import { Route, Switch, useLocation, Router as WouterRouter } from 'wouter';
import { Layout } from '@/components/layout';
import { setBaseUrl } from '@workspace/api-client-react';

import NotFound from '@/pages/not-found';
import { AdminPage, DashboardPage, ProtectedRoute, SignInPage, SignUpPage, clerkAppearance } from '@/pages/auth';
import { ProposeChallengePage } from '@/pages/propose-challenge';
import { MentorHelpPage, MentorDashboardPage } from '@/pages/mentoring';
import { SubmissionPage } from '@/pages/submissions';
import { JudgePage } from '@/pages/judge';
import { ContributionsPage } from '@/pages/contributions';

const HomePage = lazy(() => import('@/pages/home').then(({ HomePage }) => ({ default: HomePage })));
const ChallengesPage = lazy(() => import('@/pages/challenges').then(({ ChallengesPage }) => ({ default: ChallengesPage })));
const ChallengeDetailPage = lazy(() => import('@/pages/challenge-detail').then(({ ChallengeDetailPage }) => ({ default: ChallengeDetailPage })));
const TracksPage = lazy(() => import('@/pages/tracks').then(({ TracksPage }) => ({ default: TracksPage })));
const ProjectsPage = lazy(() => import('@/pages/projects').then(({ ProjectsPage }) => ({ default: ProjectsPage })));
const HowItWorksPage = lazy(() => import('@/pages/how-it-works').then(({ HowItWorksPage }) => ({ default: HowItWorksPage })));
const SchedulePage = lazy(() => import('@/pages/schedule').then(({ SchedulePage }) => ({ default: SchedulePage })));
const ResourcesPage = lazy(() => import('@/pages/resources').then(({ ResourcesPage }) => ({ default: ResourcesPage })));
const TeamsPage = lazy(() => import('@/pages/teams').then(({ TeamsPage }) => ({ default: TeamsPage })));
const MentorsPage = lazy(() => import('@/pages/mentors').then(({ MentorsPage }) => ({ default: MentorsPage })));
const JudgingPage = lazy(() => import('@/pages/judging').then(({ JudgingPage }) => ({ default: JudgingPage })));
const AboutPage = lazy(() => import('@/pages/about').then(({ AboutPage }) => ({ default: AboutPage })));
const FaqPage = lazy(() => import('@/pages/faq').then(({ FaqPage }) => ({ default: FaqPage })));
const PoliciesPage = lazy(() => import('@/pages/policies').then(({ PoliciesPage }) => ({ default: PoliciesPage })));
const ProjectDetailPage = lazy(() => import('@/pages/project-detail').then(({ ProjectDetailPage }) => ({ default: ProjectDetailPage })));

const queryClient = new QueryClient({
  defaultOptions: {
    queries: { staleTime: 0, gcTime: 0, refetchOnWindowFocus: true },
    mutations: { retry: false },
  },
});
const apiBaseUrl = import.meta.env.VITE_API_BASE_URL?.trim();
if (apiBaseUrl) setBaseUrl(apiBaseUrl);
const publicQueryDefaults = {
  staleTime: 60_000,
  gcTime: 5 * 60_000,
  refetchOnWindowFocus: false,
};
for (const path of [
  '/api/public/home',
  '/api/public/event',
  '/api/public/tracks',
  '/api/public/challenges',
  '/api/public/resources',
  '/api/public/schedule',
  '/api/public/announcements',
  '/api/public/teams',
  '/api/public/mentors',
  '/api/public/projects',
]) {
  queryClient.setQueryDefaults([path], publicQueryDefaults);
}

function Router() {
  return (
    <Layout>
      <RoutedErrorBoundary>
        <Suspense fallback={<RouteLoading />}>
          <Switch>
          <Route path="/" component={HomePage} />
          <Route path="/challenges" component={ChallengesPage} />
          <Route path="/challenges/:slug" component={ChallengeDetailPage} />
          <Route path="/tracks" component={TracksPage} />
          <Route path="/tracks/:slug" component={TracksPage} />
          <Route path="/projects" component={ProjectsPage} />
          <Route path="/projects/:id" component={ProjectDetailPage} />
          <Route path="/how-it-works" component={HowItWorksPage} />
          <Route path="/schedule" component={SchedulePage} />
          <Route path="/resources" component={ResourcesPage} />
          <Route path="/teams" component={TeamsPage} />
          <Route path="/mentors" component={MentorsPage} />
          <Route path="/judging" component={JudgingPage} />
          <Route path="/about" component={AboutPage} />
          <Route path="/faq" component={FaqPage} />
          <Route path="/policies/:slug" component={PoliciesPage} />
          <Route path="/sign-in/*?" component={SignInPage} />
          <Route path="/sign-up/*?" component={SignUpPage} />
          <Route path="/propose-challenge">
            <ProtectedRoute><ProposeChallengePage /></ProtectedRoute>
          </Route>
          <Route path="/mentor-help">
            <ProtectedRoute><MentorHelpPage /></ProtectedRoute>
          </Route>
          <Route path="/mentor-dashboard">
            <ProtectedRoute><MentorDashboardPage /></ProtectedRoute>
          </Route>
          <Route path="/submission">
            <ProtectedRoute><SubmissionPage /></ProtectedRoute>
          </Route>
          <Route path="/dashboard">
            <ProtectedRoute><DashboardPage /></ProtectedRoute>
          </Route>
          <Route path="/judge">
            <ProtectedRoute><JudgePage /></ProtectedRoute>
          </Route>
          <Route path="/admin">
            <ProtectedRoute admin><AdminPage /></ProtectedRoute>
          </Route>
          <Route path="/contributions">
            <ProtectedRoute admin><ContributionsPage /></ProtectedRoute>
          </Route>
          <Route component={NotFound} />
          </Switch>
        </Suspense>
      </RoutedErrorBoundary>
    </Layout>
  );
}

function RouteLoading() {
  return <div role="status" className="container mx-auto px-4 py-20 text-center font-mono text-xs uppercase tracking-widest text-muted-foreground">Loading page…</div>;
}

function RoutedErrorBoundary({ children }: { children: ReactNode }) {
  const [location] = useLocation();
  return <ErrorBoundary resetKey={location}>{children}</ErrorBoundary>;
}

function App() {
  return (
    <ClerkProvider publishableKey={import.meta.env.VITE_CLERK_PUBLISHABLE_KEY} appearance={clerkAppearance}>
      <QueryClientProvider client={queryClient}>
        <AuthCacheBoundary>
          <TooltipProvider>
            <WouterRouter base={import.meta.env.BASE_URL.replace(/\/$/, '')}>
              <Router />
            </WouterRouter>
            <Toaster />
          </TooltipProvider>
        </AuthCacheBoundary>
      </QueryClientProvider>
    </ClerkProvider>
  );
}

function AuthCacheBoundary({ children }: { children: ReactNode }) {
  const { isLoaded, isSignedIn } = useAuth();
  const previousSignedIn = useRef<boolean | undefined>(undefined);
  useEffect(() => {
    if (!isLoaded) return;
    if (previousSignedIn.current === true && !isSignedIn) {
      queryClient.clear();
    }
    previousSignedIn.current = isSignedIn;
  }, [isLoaded, isSignedIn]);
  return <>{children}</>;
}

export default App;
