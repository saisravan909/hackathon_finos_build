import type { NextFunction, Request, RequestHandler, Response } from "express";

export const DEFAULT_EVENT_ID = "open-finance-build-lab";

export type EventContext = {
  eventId: string;
};

export type EventContextRequest = Request & {
  eventContext?: EventContext;
};

export function configuredEventId() {
  const value = process.env.EVENT_ID?.trim();
  return value || DEFAULT_EVENT_ID;
}

/**
 * Event selection is established by server configuration, not by a body,
 * query string, or path parameter. A deployment that serves multiple events
 * can install a trusted host/router resolver before this middleware and set
 * eventContext on the request.
 */
export const eventContextMiddleware: RequestHandler = (
  req: Request,
  _res: Response,
  next: NextFunction,
) => {
  const typedRequest = req as EventContextRequest;
  typedRequest.eventContext ??= { eventId: configuredEventId() };
  next();
};

export function eventIdForRequest(req: Request) {
  return (req as EventContextRequest).eventContext?.eventId ?? configuredEventId();
}

export function eventContextForRequest(req: Request): EventContext {
  return { eventId: eventIdForRequest(req) };
}