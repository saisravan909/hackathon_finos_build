export const analyticsEvents = [
  "challenge_view",
  "registration_started",
  "registration_completed",
  "team_created",
  "team_joined",
  "mentor_requested",
  "submission_started",
  "submission_completed",
] as const;

export type AnalyticsEvent = (typeof analyticsEvents)[number];

function eventPayload(event: AnalyticsEvent) {
  return {
    event,
    path: window.location.pathname,
  };
}

export function trackEvent(event: AnalyticsEvent): void {
  const payload = eventPayload(event);
  const endpoint = import.meta.env.VITE_ANALYTICS_ENDPOINT as string | undefined;
  if (endpoint) {
    void fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      keepalive: true,
    }).catch(() => undefined);
  } else if (import.meta.env.DEV) {
    console.info("Analytics event", payload);
  }
}