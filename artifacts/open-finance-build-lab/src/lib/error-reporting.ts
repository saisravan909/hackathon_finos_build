type ClientError = { name: string; route: string };

export function reportClientError(error: unknown): void {
  const event: ClientError = {
    name: error instanceof Error ? error.name : "UnknownError",
    route: window.location.pathname,
  };
  const endpoint = import.meta.env.VITE_ERROR_REPORTING_URL as string | undefined;
  if (endpoint) {
    void fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(event),
      keepalive: true,
    }).catch(() => undefined);
  } else if (import.meta.env.DEV) {
    console.warn("Client rendering error captured", event);
  }
}