import { getAuth } from "@clerk/express";
import { and, eq } from "drizzle-orm";
import type { NextFunction, Request, RequestHandler, Response } from "express";
import {
  db,
  userRolesTable,
  usersTable,
  type User,
} from "@workspace/db";

export type AppRole =
  | "PARTICIPANT"
  | "TEAM_CAPTAIN"
  | "MENTOR"
  | "JUDGE"
  | "CHALLENGE_OWNER"
  | "ORGANIZER"
  | "ADMIN";

export type AuthenticatedRequest = Request & {
  dbUser?: User;
  authContext?: AuthContext;
  dbRoles?: AppRole[];
};

type AuthContext = {
  userId: string;
  isAuthenticated: boolean;
  sessionClaims?: Record<string, unknown> | null;
};

function claims(auth: AuthContext): Record<string, unknown> {
  return (auth.sessionClaims ?? {}) as Record<string, unknown>;
}

function claimString(auth: AuthContext, key: string): string | undefined {
  const value = claims(auth)[key];
  return typeof value === "string" && value.trim() ? value.trim() : undefined;
}

async function ensureLocalUser(auth: AuthContext): Promise<{
  user: User;
  roles: AppRole[];
}> {
  const clerkUserId = auth.userId;
  const localId = clerkUserId;
  const email = claimString(auth, "email") ?? "";
  const firstName = claimString(auth, "firstName") ?? "";
  const lastName = claimString(auth, "lastName") ?? "";
  const displayName =
    [firstName, lastName].filter(Boolean).join(" ") ||
    claimString(auth, "username") ||
    email ||
    "Open Finance participant";

  let [user] = await db
    .select()
    .from(usersTable)
    .where(eq(usersTable.id, localId))
    .limit(1);

  if (!user) {
    [user] = await db
      .select()
      .from(usersTable)
      .where(eq(usersTable.clerkUserId, clerkUserId))
      .limit(1);
  }

  if (!user) {
    [user] = await db
      .insert(usersTable)
      .values({
        id: localId,
        clerkUserId,
        displayName,
        email,
      })
      .returning();
  } else if (user.clerkUserId !== clerkUserId) {
    [user] = await db
      .update(usersTable)
      .set({ clerkUserId, updatedAt: new Date() })
      .where(eq(usersTable.id, user.id))
      .returning();
  }

  const existingRoles = await db
    .select({ role: userRolesTable.role })
    .from(userRolesTable)
    .where(eq(userRolesTable.userId, user.id));
  const roles = existingRoles.map(({ role }) => role as AppRole);

  if (!roles.includes("PARTICIPANT")) {
    await db
      .insert(userRolesTable)
      .values({ userId: user.id, role: "PARTICIPANT" })
      .onConflictDoNothing();
    roles.push("PARTICIPANT");
  }

  const hasAdminAllowlist = process.env.ADMIN_EMAILS !== undefined;
  const adminEmails = (process.env.ADMIN_EMAILS ?? "")
    .split(",")
    .map((value) => value.trim().toLowerCase())
    .filter(Boolean);
  if (hasAdminAllowlist) {
    const shouldBeAdmin = Boolean(email && adminEmails.includes(email.toLowerCase()));
    if (shouldBeAdmin && !roles.includes("ADMIN")) {
      await db
        .insert(userRolesTable)
        .values({ userId: user.id, role: "ADMIN" })
        .onConflictDoNothing();
      roles.push("ADMIN");
    } else if (!shouldBeAdmin && roles.includes("ADMIN")) {
      await db
        .delete(userRolesTable)
        .where(and(eq(userRolesTable.userId, user.id), eq(userRolesTable.role, "ADMIN")));
      roles.splice(roles.indexOf("ADMIN"), 1);
      // Revoke only the allowlist-managed administrator role. Other roles
      // remain intact and the next request observes the reduced privileges.
    }
  }

  return { user, roles };
}

export const requireAuth: RequestHandler = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const auth = getAuth(req);
    if (!auth.isAuthenticated || !auth.userId) {
      res.status(401).json({ error: "Authentication required" });
      return;
    }
    const result = await ensureLocalUser(auth as AuthContext);
    const typedReq = req as AuthenticatedRequest;
    typedReq.dbUser = result.user;
    typedReq.dbRoles = result.roles;
    typedReq.authContext = auth as AuthContext;
    next();
  } catch (error) {
    next(error);
  }
};

export function requireRole(...requiredRoles: AppRole[]): RequestHandler {
  return (req, res, next) => {
    const roles = (req as AuthenticatedRequest).dbRoles ?? [];
    if (!requiredRoles.some((role) => roles.includes(role))) {
      res.status(403).json({ error: "Insufficient role for this resource" });
      return;
    }
    next();
  };
}

export function getAuthenticatedRequest(req: Request): AuthenticatedRequest {
  return req as AuthenticatedRequest;
}