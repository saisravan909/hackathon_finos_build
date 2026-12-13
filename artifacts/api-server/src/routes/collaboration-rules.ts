export const challengeReadinessRubric = {
  financialProblem: 15,
  finosAlignment: 20,
  openSourceValue: 15,
  feasibility: 15,
  dataAvailability: 10,
  reproducibility: 10,
  support: 10,
  securityLegal: 5,
} as const;

export function calculateReadinessScore(scores: Record<string, number>) {
  return Object.entries(challengeReadinessRubric).reduce((total, [key, maximum]) => {
    const score = scores[key];
    if (typeof score !== "number" || score < 0 || score > maximum) {
      throw new RangeError(`${key} must be between 0 and ${maximum}`);
    }
    return total + score;
  }, 0);
}

export type TeamJoinDecision = "JOIN" | "REQUEST" | "REJECT";

export function evaluateTeamJoin(input: {
  status: "OPEN" | "REQUEST_ONLY" | "CLOSED";
  memberCount: number;
  maximumMembers: number;
  hasActiveMembership: boolean;
  hasPendingRequest: boolean;
}): TeamJoinDecision {
  if (input.hasActiveMembership || input.memberCount >= input.maximumMembers || input.status === "CLOSED" || input.hasPendingRequest) return "REJECT";
  return input.status === "REQUEST_ONLY" ? "REQUEST" : "JOIN";
}

export function nextCaptainAfterLeave(members: Array<{ userId: string; joinedAt: Date }>, leavingUserId: string) {
  return members.filter((member) => member.userId !== leavingUserId).sort((a, b) => a.joinedAt.getTime() - b.joinedAt.getTime())[0]?.userId ?? null;
}

export function canPublishProposal(status: string, explicitlyApproved: boolean) {
  return status === "APPROVED" && explicitlyApproved;
}