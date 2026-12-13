export type ServerErrorContext = {
  requestId?: string;
  method?: string;
  path?: string;
  userId?: string;
};

export type ServerErrorEvent = {
  name: string;
  message: string;
  context: ServerErrorContext;
};

type ErrorMonitor = (event: ServerErrorEvent) => void;
let monitor: ErrorMonitor | null = null;

export function setErrorMonitor(next: ErrorMonitor | null): void {
  monitor = next;
}

export function captureServerError(error: unknown, context: ServerErrorContext): void {
  const event: ServerErrorEvent = {
    name: error instanceof Error ? error.name : "UnknownError",
    message: "Unhandled API error",
    context: {
      requestId: context.requestId,
      method: context.method,
      path: context.path?.split("?")[0],
      userId: context.userId,
    },
  };
  try {
    monitor?.(event);
  } catch {
    // Monitoring must never change the response path.
  }
}