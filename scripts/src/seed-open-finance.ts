import {
  challengesTable,
  db,
  defaultEventBranding,
  eventConfigsTable,
  eventsTable,
  pool,
  resourcesTable,
  tracksTable,
} from "@workspace/db";

if (
  process.env.NODE_ENV === "production" ||
  process.env.ALLOW_DEMO_SEED !== "true"
) {
  throw new Error(
    "Demo seed is disabled by default and in production. Set ALLOW_DEMO_SEED=true only for a disposable development/demo database.",
  );
}

const EVENT_ID = "open-finance-build-lab";

const tracks = [
  {
    id: "governed-agentic-financial-services",
    name: "Governed Agentic Financial Services",
    description:
      "Build controlled, observable agent workflows for regulated financial-services operations.",
  },
  {
    id: "ai-governance-evaluation-evidence",
    name: "AI Governance, Evaluation & Evidence",
    description:
      "Turn AI policy, evaluation, and control evidence into practical engineering systems.",
  },
  {
    id: "architecture-cloud-governance-code",
    name: "Architecture & Cloud Governance as Code",
    description:
      "Express architecture standards and cloud controls as portable, testable code.",
  },
  {
    id: "financial-workflow-interoperability",
    name: "Financial Workflow & Interoperability",
    description:
      "Connect applications, workflows, and domain models across institutional boundaries.",
  },
  {
    id: "financial-compute-infrastructure",
    name: "Financial Compute & Infrastructure",
    description:
      "Improve the scheduling, utilization, and observability of demanding financial workloads.",
  },
  {
    id: "open-finance-wildcard",
    name: "Open Finance Wildcard",
    description:
      "Propose a high-value contribution that advances shared financial infrastructure.",
  },
] as const;

type ChallengeSeed = {
  slug: string;
  title: string;
  trackId: (typeof tracks)[number]["id"];
  problem: string;
  difficulty: "Intermediate" | "Advanced";
  skills: string[];
  technologies: string[];
  featured?: boolean;
};

const challengeSeeds: ChallengeSeed[] = [
  {
    slug: "governed-trade-exception-agent",
    title: "Governed Trade Exception Agent",
    trackId: "governed-agentic-financial-services",
    problem:
      "Trade exceptions still require fragmented investigation across systems, controls, and human approvals.",
    difficulty: "Advanced",
    skills: ["Agent systems", "Controls", "Trade operations"],
    technologies: ["CDM", "Agent governance"],
    featured: true,
  },
  {
    slug: "agent-permission-gateway",
    title: "Agent Permission Gateway",
    trackId: "governed-agentic-financial-services",
    problem:
      "Financial agents need a portable way to enforce identity, purpose, limits, and human approval.",
    difficulty: "Advanced",
    skills: ["Authorization", "Policy engines", "APIs"],
    technologies: ["AIGF", "MCP"],
    featured: true,
  },
  {
    slug: "cross-agent-financial-workflow",
    title: "Cross-Agent Financial Workflow",
    trackId: "governed-agentic-financial-services",
    problem:
      "Independent agents cannot safely coordinate multi-step financial work with shared evidence.",
    difficulty: "Advanced",
    skills: ["Workflow orchestration", "Distributed systems", "Audit"],
    technologies: ["MCP", "FDC3"],
  },
  {
    slug: "human-in-the-loop-control-engine",
    title: "Human-in-the-Loop Control Engine",
    trackId: "governed-agentic-financial-services",
    problem:
      "High-impact automated decisions need consistent escalation, review, and approval controls.",
    difficulty: "Intermediate",
    skills: ["Workflow design", "Risk controls", "Frontend"],
    technologies: ["AIGF", "Open standards"],
  },
  {
    slug: "aigf-evaluation-evidence-pack",
    title: "AIGF Evaluation Evidence Pack",
    trackId: "ai-governance-evaluation-evidence",
    problem:
      "AI evaluations produce scattered outputs that are difficult to review or reuse as evidence.",
    difficulty: "Intermediate",
    skills: ["AI evaluation", "Evidence modeling", "Reporting"],
    technologies: ["AIGF"],
    featured: true,
  },
  {
    slug: "aigf-mcp-risk-assessment-assistant",
    title: "AIGF MCP Risk Assessment Assistant",
    trackId: "ai-governance-evaluation-evidence",
    problem:
      "Teams need a consistent way to assess the risks of agent tools and external capabilities.",
    difficulty: "Advanced",
    skills: ["Agent security", "Risk assessment", "MCP"],
    technologies: ["AIGF", "MCP"],
  },
  {
    slug: "ai-deployment-conformance-manifest",
    title: "AI Deployment Conformance Manifest",
    trackId: "ai-governance-evaluation-evidence",
    problem:
      "AI deployments lack a portable declaration of models, controls, evaluations, and obligations.",
    difficulty: "Intermediate",
    skills: ["Schema design", "Policy as code", "DevOps"],
    technologies: ["AIGF", "CALM"],
  },
  {
    slug: "continuous-agent-evaluation",
    title: "Continuous Agent Evaluation",
    trackId: "ai-governance-evaluation-evidence",
    problem:
      "Agent behavior can drift after release without repeatable, production-oriented evaluation.",
    difficulty: "Advanced",
    skills: ["Evaluation", "Observability", "CI/CD"],
    technologies: ["AIGF", "OpenTelemetry"],
  },
  {
    slug: "calm-ccc-architecture-validator",
    title: "CALM + CCC Architecture Validator",
    trackId: "architecture-cloud-governance-code",
    problem:
      "Architecture descriptions and cloud controls are reviewed separately and too late.",
    difficulty: "Advanced",
    skills: ["Architecture as code", "Cloud controls", "Validation"],
    technologies: ["CALM", "CCC"],
    featured: true,
  },
  {
    slug: "architecture-drift-detector",
    title: "Architecture Drift Detector",
    trackId: "architecture-cloud-governance-code",
    problem:
      "Implemented systems diverge from approved architecture without timely, explainable signals.",
    difficulty: "Advanced",
    skills: ["Graph analysis", "DevOps", "Architecture"],
    technologies: ["CALM"],
  },
  {
    slug: "automated-control-evidence-collector",
    title: "Automated Control Evidence Collector",
    trackId: "architecture-cloud-governance-code",
    problem:
      "Control evidence is assembled manually from infrastructure and delivery systems.",
    difficulty: "Intermediate",
    skills: ["Cloud", "Evidence automation", "APIs"],
    technologies: ["CCC", "CALM"],
  },
  {
    slug: "portable-financial-architecture",
    title: "Portable Financial Architecture",
    trackId: "architecture-cloud-governance-code",
    problem:
      "Financial architectures are difficult to compare and move across cloud and runtime boundaries.",
    difficulty: "Advanced",
    skills: ["Platform engineering", "Architecture", "Cloud"],
    technologies: ["CALM", "CCC"],
  },
  {
    slug: "fdc3-intent-to-agent-tool",
    title: "FDC3 Intent to Agent Tool",
    trackId: "financial-workflow-interoperability",
    problem:
      "Desktop intents and agent tools lack a clear, governed interoperability bridge.",
    difficulty: "Intermediate",
    skills: ["TypeScript", "Desktop interoperability", "Agent tools"],
    technologies: ["FDC3", "MCP"],
    featured: true,
  },
  {
    slug: "cdm-trade-break-resolver",
    title: "CDM Trade Break Resolver",
    trackId: "financial-workflow-interoperability",
    problem:
      "Trade breaks are described inconsistently across firms, products, and operational systems.",
    difficulty: "Advanced",
    skills: ["Trade lifecycle", "Domain modeling", "Workflow"],
    technologies: ["CDM"],
  },
  {
    slug: "fluxnova-agentic-workflow",
    title: "Fluxnova Agentic Workflow",
    trackId: "financial-workflow-interoperability",
    problem:
      "Complex financial workflows need transparent orchestration across deterministic and agentic steps.",
    difficulty: "Advanced",
    skills: ["Workflow", "Agent systems", "Observability"],
    technologies: ["Fluxnova", "MCP"],
  },
  {
    slug: "cross-application-investigation-workspace",
    title: "Cross-Application Investigation Workspace",
    trackId: "financial-workflow-interoperability",
    problem:
      "Investigators lose context while moving between financial applications and data views.",
    difficulty: "Intermediate",
    skills: ["Frontend", "Integration", "UX"],
    technologies: ["FDC3", "CDM"],
  },
  {
    slug: "intelligent-compute-broker",
    title: "Intelligent Compute Broker",
    trackId: "financial-compute-infrastructure",
    problem:
      "Financial workloads are routed without a shared view of urgency, cost, capacity, and policy.",
    difficulty: "Advanced",
    skills: ["Distributed systems", "Scheduling", "Optimization"],
    technologies: ["Open standards", "HPC"],
    featured: true,
  },
  {
    slug: "risk-workload-deadline-scheduler",
    title: "Risk Workload Deadline Scheduler",
    trackId: "financial-compute-infrastructure",
    problem:
      "Risk calculations compete for capacity despite materially different deadlines and priorities.",
    difficulty: "Advanced",
    skills: ["Scheduling", "Risk systems", "Optimization"],
    technologies: ["HPC", "OpenTelemetry"],
  },
  {
    slug: "idle-capacity-harvester",
    title: "Idle Capacity Harvester",
    trackId: "financial-compute-infrastructure",
    problem:
      "Safe spare compute capacity remains unused while batch demand and infrastructure costs rise.",
    difficulty: "Advanced",
    skills: ["Cloud", "Scheduling", "Resilience"],
    technologies: ["HPC", "CCC"],
  },
  {
    slug: "hpc-observability",
    title: "HPC Observability",
    trackId: "financial-compute-infrastructure",
    problem:
      "Teams cannot explain performance, contention, or failure across complex compute estates.",
    difficulty: "Intermediate",
    skills: ["Observability", "HPC", "Data visualization"],
    technologies: ["OpenTelemetry", "HPC"],
  },
  {
    slug: "open-contribution-proposal",
    title: "Open Contribution Proposal",
    trackId: "open-finance-wildcard",
    problem:
      "Important shared financial infrastructure problems do not always fit a predefined track.",
    difficulty: "Intermediate",
    skills: ["Open source", "Financial services", "Technical writing"],
    technologies: ["Open standards"],
  },
];

async function seed() {
  await db
    .insert(eventsTable)
    .values({
      id: EVENT_ID,
      slug: EVENT_ID,
      name: "Open Finance Build Lab",
      tagline: "Build the open infrastructure finance can share.",
      state: "DRAFT",
      timezone: "America/New_York",
      startsAt: null,
      endsAt: null,
      location: null,
      format: null,
    })
    .onConflictDoUpdate({
      target: eventsTable.id,
      set: {
        name: "Open Finance Build Lab",
        tagline: "Build the open infrastructure finance can share.",
        state: "DRAFT",
        startsAt: null,
        endsAt: null,
        location: null,
        format: null,
      },
    });

  await db
    .insert(eventConfigsTable)
    .values({
      eventId: EVENT_ID,
      brandMode: "official",
      registrationOpen: false,
      cfpOpen: false,
      supportContact: null,
      socialLinks: [],
      branding: defaultEventBranding,
      independenceNotice:
        "FINOS official hackathon initiative. Final official event and contact details are TBD.",
    })
    .onConflictDoUpdate({
      target: eventConfigsTable.eventId,
      set: {
        brandMode: "official",
        registrationOpen: false,
        cfpOpen: false,
        supportContact: null,
        socialLinks: [],
        branding: defaultEventBranding,
        independenceNotice:
          "FINOS official hackathon initiative. Final official event and contact details are TBD.",
      },
    });

  for (const [index, track] of tracks.entries()) {
    await db
      .insert(tracksTable)
      .values({
        id: track.id,
        eventId: EVENT_ID,
        slug: track.id,
        name: track.name,
        description: track.description,
        sortOrder: index,
      })
      .onConflictDoUpdate({
        target: tracksTable.id,
        set: {
          name: track.name,
          description: track.description,
          sortOrder: index,
        },
      });
  }

  const commonEvaluation = [
    "Technical execution",
    "Open-source contribution value",
    "Financial-services relevance",
    "Reusability and interoperability",
    "Governance, security, and resilience",
    "Reproducibility and documentation",
  ];

  for (const challenge of challengeSeeds) {
    await db
      .insert(challengesTable)
      .values({
        id: challenge.slug,
        eventId: EVENT_ID,
        trackId: challenge.trackId,
        slug: challenge.slug,
        title: challenge.title,
        shortProblem: challenge.problem,
        difficulty: challenge.difficulty,
        skills: challenge.skills,
        technologies: challenge.technologies,
        status: "PUBLISHED",
        teamCount: null,
        featured: challenge.featured ?? false,
        mission: `Create an open, reviewable approach to ${challenge.title.toLowerCase()} that financial institutions can evaluate and extend.`,
        financialServicesProblem: challenge.problem,
        technicalProblem:
          "Design a portable implementation with explicit interfaces, evidence, failure behavior, and human control points.",
        whyItMatters:
          "Shared infrastructure reduces duplicated effort while making controls and operational assumptions easier to examine.",
        ecosystemAlignment:
          "This demo brief references relevant open-source standards and projects factually. Final alignment should be confirmed with maintainers.",
        existingWork:
          "Participants should review existing open standards and repositories before proposing a new abstraction.",
        whatToBuild:
          "Build a working reference implementation, document its architecture, and demonstrate a realistic financial-services workflow using public or synthetic data.",
        minimumOutcome:
          "A reproducible public repository with a working demonstration, clear setup instructions, and documented limitations.",
        stretchGoals: [
          "Add interoperable interfaces",
          "Produce machine-readable control evidence",
          "Document a credible post-event contribution path",
        ],
        starterRepositories: [],
        requiredSkills: challenge.skills,
        expectedDeliverables: [
          "Public source repository",
          "Architecture overview",
          "Working demonstration",
          "Reproduction instructions",
          "Security and privacy notes",
        ],
        securityNotes:
          "Use synthetic or public data, apply least privilege, and document trust boundaries. Never include credentials in a submission.",
        privacyNotes:
          "Do not use customer, employee, or other sensitive personal data. Minimize all collected and retained information.",
        evaluationCriteria: commonEvaluation,
        mentorStatus: "To be announced",
        maintainerStatus: "To be announced",
        submissionRequirements: [
          "Public repository",
          "README with setup instructions",
          "Demo or recorded walkthrough",
          "Known limitations",
          "Proposed continuation milestone",
        ],
      })
      .onConflictDoUpdate({
        target: challengesTable.id,
        set: {
          title: challenge.title,
          shortProblem: challenge.problem,
          trackId: challenge.trackId,
          difficulty: challenge.difficulty,
          skills: challenge.skills,
          technologies: challenge.technologies,
          featured: challenge.featured ?? false,
        },
      });
  }

  const resources = [
    {
      id: "finos-overview",
      title: "FINOS ecosystem overview",
      description:
        "Explore the open-source foundation and its financial-services community.",
      url: "https://www.finos.org/",
      category: "FINOS",
      type: "Website",
      featured: true,
    },
    {
      id: "finos-github",
      title: "FINOS repositories",
      description:
        "Review public repositories, contribution activity, and project documentation.",
      url: "https://github.com/finos",
      category: "Open Source Contribution",
      type: "Repository collection",
      featured: true,
    },
  ];

  for (const resource of resources) {
    await db
      .insert(resourcesTable)
      .values({ ...resource, eventId: EVENT_ID })
      .onConflictDoUpdate({
        target: resourcesTable.id,
        set: {
          title: resource.title,
          description: resource.description,
          url: resource.url,
          category: resource.category,
          type: resource.type,
          featured: resource.featured,
        },
      });
  }
}

seed()
  .then(async () => {
    console.info(
      `Seeded ${tracks.length} tracks and ${challengeSeeds.length} challenges.`,
    );
    await pool.end();
  })
  .catch(async (error: unknown) => {
    console.error(error);
    await pool.end();
    process.exitCode = 1;
  });