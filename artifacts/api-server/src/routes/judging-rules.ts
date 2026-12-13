export const RUBRIC = [
  { key: "technical-execution", label: "Technical execution", maximum: 20 },
  { key: "open-source-contribution-value", label: "Open-source contribution value", maximum: 20 },
  { key: "financial-services-relevance", label: "Financial-services relevance", maximum: 15 },
  { key: "reusability-interoperability", label: "Reusability/interoperability", maximum: 15 },
  { key: "governance-security-resilience", label: "Governance/security/resilience", maximum: 10 },
  { key: "originality", label: "Originality", maximum: 10 },
  { key: "reproducibility-documentation", label: "Reproducibility/documentation", maximum: 5 },
  { key: "demo-clarity", label: "Demo clarity", maximum: 5 },
] as const;

export const RUBRIC_TOTAL = RUBRIC.reduce((total, criterion) => total + criterion.maximum, 0);
export const REQUIRED_REVIEW_CHECKS = [
  "submissionValid",
  "repositoryAccessible",
  "eligibilityChecked",
  "conflictsResolved",
  "scoringComplete",
  "manualReviewComplete",
] as const;

export type JudgeCandidate = {
  id: string;
  organization: string;
  expertise: string[];
  tracks: string[];
  conflictOrganizations: string[];
  conflictTeamsProjects: string[];
  ownTeamIds?: string[];
  declared: boolean;
  active: boolean;
};

export type AssignmentProject = {
  id: string;
  title: string;
  repositoryUrl: string;
  teamId: string;
  teamName: string;
  trackName?: string | null;
  trackSlug?: string | null;
  technologies: string[];
  teamOrganizations?: string[];
};

export type AssignmentSuggestion = {
  projectId: string;
  judgeId: string;
  matchScore: number;
  matchReasons: string[];
};

export function isConflictOverrideAuthorized(
  roles: readonly string[],
  overrideConflict: boolean,
  reason: string | undefined,
) {
  return overrideConflict &&
    roles.some((role) => role === "ADMIN" || role === "ORGANIZER") &&
    typeof reason === "string" &&
    reason.trim().length >= 10;
}

const normalize = (value: string) => value.trim().toLowerCase();
const overlaps = (values: string[], target: string) => values.some((value) => normalize(value) && normalize(target).includes(normalize(value)));

export function criterionFor(key: string) {
  return RUBRIC.find((criterion) => criterion.key === key);
}

export function validateCriteria(criteria: Array<{ criterionKey: string; score: number }>, overallComments: string) {
  const errors: string[] = [];
  if (criteria.length !== RUBRIC.length) errors.push(`Every rubric criterion is required (${RUBRIC.length} total)`);
  const seen = new Set<string>();
  for (const criterion of criteria) {
    const definition = criterionFor(criterion.criterionKey);
    if (!definition) {
      errors.push(`Unknown rubric criterion: ${criterion.criterionKey}`);
      continue;
    }
    if (seen.has(criterion.criterionKey)) errors.push(`Duplicate rubric criterion: ${definition.label}`);
    seen.add(criterion.criterionKey);
    if (!Number.isInteger(criterion.score) || criterion.score < 0 || criterion.score > definition.maximum) {
      errors.push(`${definition.label} must be an integer from 0 to ${definition.maximum}`);
    }
  }
  if (!overallComments.trim()) errors.push("Overall judge comments are required");
  return errors;
}

export function totalScore(criteria: Array<{ criterionKey: string; score: number }>) {
  return criteria.reduce((total, criterion) => total + criterion.score, 0);
}

export function hasConflict(judge: JudgeCandidate, project: AssignmentProject) {
  if (!judge.declared || !judge.active) return { conflict: true, reason: "Judge is not active with a conflict declaration" };
  if (judge.ownTeamIds?.includes(project.teamId)) return { conflict: true, reason: "Judge is a member of the submitted team's active roster" };
  if (overlaps(judge.conflictOrganizations, project.teamOrganizations?.join(" ") ?? "")) return { conflict: true, reason: "Judge disclosed a conflict with the team's organization" };
  const projectText = [project.title, project.repositoryUrl, project.teamName, project.trackName ?? "", project.trackSlug ?? ""].join(" ");
  if (overlaps(judge.conflictTeamsProjects, projectText)) return { conflict: true, reason: "Judge disclosed a conflict with this team or project" };
  if (judge.organization && overlaps([judge.organization], project.teamOrganizations?.join(" ") ?? "")) return { conflict: true, reason: "Judge's organization matches the team's organization" };
  return { conflict: false as const };
}

function matchQuality(judge: JudgeCandidate, project: AssignmentProject, currentLoad: number) {
  let score = Math.max(0, 100 - currentLoad * 5);
  const reasons: string[] = [];
  const judgeTerms = [...judge.expertise, ...judge.tracks].map(normalize);
  const projectTerms = [project.trackName, project.trackSlug, ...project.technologies].filter(Boolean).map((value) => normalize(value!));
  const matches = projectTerms.filter((term) => judgeTerms.some((judgeTerm) => term === judgeTerm || term.includes(judgeTerm) || judgeTerm.includes(term)));
  if (matches.length) {
    score += Math.min(35, matches.length * 12);
    reasons.push(`Expertise match: ${matches.slice(0, 3).join(", ")}`);
  } else {
    reasons.push("No direct expertise match; workload balance applied");
  }
  if (project.trackSlug && judge.tracks.map(normalize).includes(normalize(project.trackSlug))) {
    score += 20;
    reasons.push(`Track match: ${project.trackSlug}`);
  }
  score = Math.min(100, score);
  return { score, reasons };
}

export function generateAssignmentSuggestions(projects: AssignmentProject[], judges: JudgeCandidate[], target: number) {
  const safeTarget = Math.max(1, Math.min(10, Math.floor(target)));
  const loads = new Map(judges.map((judge) => [judge.id, 0]));
  const suggestions: AssignmentSuggestion[] = [];
  const selectedPairs = new Set<string>();
  const excluded: Array<{ projectId: string; judgeId: string; reason: string }> = [];
  for (const project of projects) {
    const eligible = judges
      .map((judge) => ({ judge, conflict: hasConflict(judge, project) }))
      .filter(({ judge, conflict }) => {
        if (conflict.conflict) excluded.push({ projectId: project.id, judgeId: judge.id, reason: conflict.reason! });
        return !conflict.conflict;
      })
      .sort((a, b) => {
        const aMatch = matchQuality(a.judge, project, loads.get(a.judge.id) ?? 0);
        const bMatch = matchQuality(b.judge, project, loads.get(b.judge.id) ?? 0);
        return bMatch.score - aMatch.score || a.judge.id.localeCompare(b.judge.id);
      });
    const selected = eligible.slice(0, safeTarget);
    for (const { judge } of selected) {
      const pairKey = `${project.id}:${judge.id}`;
      if (selectedPairs.has(pairKey)) continue;
      const match = matchQuality(judge, project, loads.get(judge.id) ?? 0);
      suggestions.push({ projectId: project.id, judgeId: judge.id, matchScore: match.score, matchReasons: match.reasons });
      selectedPairs.add(pairKey);
      loads.set(judge.id, (loads.get(judge.id) ?? 0) + 1);
    }
  }
  return {
    suggestions,
    excluded,
    workload: judges.map((judge) => ({ judgeId: judge.id, assignments: loads.get(judge.id) ?? 0 })),
    coverage: projects.map((project) => ({ projectId: project.id, assigned: suggestions.filter((suggestion) => suggestion.projectId === project.id).length, target: safeTarget })),
  };
}

export function median(values: number[]) {
  if (!values.length) return null;
  const ordered = [...values].sort((a, b) => a - b);
  const middle = Math.floor(ordered.length / 2);
  return ordered.length % 2 ? ordered[middle] : (ordered[middle - 1] + ordered[middle]) / 2;
}

export function standardDeviation(values: number[]) {
  if (values.length < 2) return 0;
  const mean = values.reduce((sum, value) => sum + value, 0) / values.length;
  return Math.sqrt(values.reduce((sum, value) => sum + (value - mean) ** 2, 0) / values.length);
}

export function scoreAnalytics(values: number[], outlierThreshold: number) {
  const mean = values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : null;
  const medianValue = median(values);
  const standardDeviationValue = standardDeviation(values);
  const variance = values.length ? values.reduce((sum, value) => sum + ((value - (mean ?? 0)) ** 2), 0) / values.length : null;
  const outliers = mean === null ? [] : values.map((value, index) => ({ index, distance: Math.abs(value - mean) })).filter((item) => item.distance >= outlierThreshold).map((item) => item.index);
  return { mean, median: medianValue, standardDeviation: standardDeviationValue, judgeVariance: variance, outlierFlags: outliers, outlierThreshold };
}

type ChecklistState = {
  submissionValid: boolean;
  repositoryAccessible: boolean;
  eligibilityChecked: boolean;
  conflictsResolved: boolean;
  scoringComplete: boolean;
  manualReviewComplete: boolean;
};

export function winnerChecklistComplete(checklist: ChecklistState) {
  return REQUIRED_REVIEW_CHECKS.every((key) => checklist[key] === true);
}