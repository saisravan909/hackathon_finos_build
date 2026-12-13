export type MentorStatus = "OPEN" | "ASSIGNED" | "IN_PROGRESS" | "RESOLVED" | "CANCELLED";

const allowedTransitions: Record<MentorStatus, MentorStatus[]> = {
  OPEN: ["ASSIGNED", "CANCELLED"],
  ASSIGNED: ["IN_PROGRESS", "OPEN", "CANCELLED"],
  IN_PROGRESS: ["RESOLVED", "CANCELLED"],
  RESOLVED: [],
  CANCELLED: [],
};

export function canTransitionMentorRequest(current: MentorStatus, next: MentorStatus) {
  return current === next || allowedTransitions[current].includes(next);
}

export function assertMentorStatusTransition(current: MentorStatus, next: MentorStatus) {
  if (!canTransitionMentorRequest(current, next)) {
    throw new Error(`Cannot move a ${current} request to ${next}`);
  }
}

export function publicMentorFields(profile: {
  id: string;
  name: string;
  title: string;
  organization: string;
  bio: string;
  expertise: string[];
  finosTechnologies: string[];
  availableTimes: Array<{ label: string; value: string }>;
  participationMode: string;
  profileImageUrl: string | null;
  contactVisibility: "PUBLIC" | "PRIVATE";
}) {
  return {
    id: profile.id,
    name: profile.name,
    title: profile.title,
    organization: profile.organization,
    bio: profile.bio,
    expertise: profile.expertise,
    finosTechnologies: profile.finosTechnologies,
    availableTimes: profile.availableTimes,
    participationMode: profile.participationMode,
    profileImageUrl: profile.profileImageUrl,
    contactVisibility: profile.contactVisibility,
  };
}

export function isPublicResource(resource: { isPublished: boolean; archivedAt: Date | null }) {
  return resource.isPublished && resource.archivedAt === null;
}

export function onboardingPercentage(completedCount: number, totalCount: number) {
  return totalCount === 0 ? 0 : Math.round((completedCount / totalCount) * 100);
}