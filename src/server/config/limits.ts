/**
 * ALL hard caps live here (project hard rule 3). Code reads from this file and fails closed
 * when a cap is exceeded. Changing a number here is a deliberate, reviewed decision.
 */
export const LIMITS = {
  /** Fix rounds after the first attempt. Never more than 3. */
  maxFixRounds: 3,

  projects: {
    maxActivePerUser: 50,
    maxIdeaChars: 2000,
  },

  build: {
    maxPromptChars: 4000,
    /** Total wall-clock time for one build, from queue pickup to final state. */
    wallClockMs: 15 * 60_000,
  },

  sandbox: {
    /** The sandbox is destroyed after this time even if our code forgets to kill it. */
    ttlMs: 20 * 60_000,
    /**
     * Daytona snapshot. Empty = Daytona's own default snapshot. The 'daytona-medium' preset was refused on the first
     * real run: its sandboxes have no zsh, so no command could run ("fork/exec /usr/bin/zsh: no such file").
     * Can be overridden with the plain variable DAYTONA_SNAPSHOT.
     */
    snapshot: '',
    memoryMb: 4096,
    vcpus: 2,
    diskGb: 8,
    /** Daytona stops an idle sandbox after this many minutes (the hard stop is ttlMs). */
    autoStopMinutes: 5,
    /** How long a preview link stays open. */
    previewTtlMs: 15 * 60_000,
  },

  /** Per-step time caps inside the sandbox. */
  stepTimeoutMs: {
    install: 180_000,
    typecheck: 120_000,
    lint: 120_000,
    build: 180_000,
    smoke: 45_000,
    preview: 30_000,
  },

  output: {
    maxFiles: 80,
    maxFileBytes: 200_000,
    maxTotalBytes: 1_500_000,
    maxPathLength: 200,
    /** Log text kept per check step (the tail is kept). */
    maxLogBytesPerStep: 16_000,
    maxEventPayloadBytes: 8_000,
    maxEventsPerBuild: 400,
    /** The packed preview page (all scripts and styles inlined). */
    maxPreviewBytes: 1_500_000,
  },

  /** Model calls. Every build has a hard budget; a call that would exceed it is not made. */
  ai: {
    requestTimeoutMs: 120_000,
    /**
     * Ceiling for the architect's answer. It is asked for a compact JSON blueprint (about 600-900 tokens), so the
     * ceiling is only a safety net: it is paid for only when used. A cut-off blueprint fails the build.
     */
    architectMaxOutputTokens: 4_000,
    /** A short piece of advice from the architect after two failed repairs. */
    adviceMaxOutputTokens: 500,
    adviceFromRound: 3,
    /** Output limits of the code worker (the model allows at most 16 000 output tokens). */
    coderMaxOutputTokens: 16_000,
    fixerMaxOutputTokens: 12_000,
    /** Prompt + answer tokens, all calls of one build together. */
    maxTotalTokensPerBuild: 150_000,
    maxModelUsdPerBuild: 0.8,
    /** The first build is a lean core (App, main components, style and data); details come in later rounds. */
    maxPlannedFiles: 4,
    minPlannedFiles: 2,
    /** Characters of project files sent along with an edit or a fix request. */
    maxContextChars: 60_000,
    maxIdeaChars: 2_000,
    /** One chat answer: its text, the question and how much history and code the model gets. */
    chatMaxOutputTokens: 900,
    chatMaxMessageChars: 2_000,
    chatHistoryMessages: 8,
    chatContextChars: 12_000,
    maxMessagesPerProject: 500,
  },

  /** Fixed-window request caps per signed-in user. */
  rate: {
    buildStart: { limit: 10, windowSeconds: 3600 },
    buildBurst: { limit: 3, windowSeconds: 60 },
    projectCreate: { limit: 30, windowSeconds: 3600 },
    /** Chat is free for the user, so it is capped hard. */
    chatMessage: { limit: 40, windowSeconds: 3600 },
    chatBurst: { limit: 6, windowSeconds: 60 },
    /** Pushing a project to the person's own GitHub account. */
    githubExport: { limit: 5, windowSeconds: 3600 },
    supabaseConnect: { limit: 20, windowSeconds: 3600 },
    /** Publishing a site, and asking whether an address is free. */
    publish: { limit: 20, windowSeconds: 3600 },
    slugCheck: { limit: 60, windowSeconds: 60 },
    /** Restoring an older version (no model call, but it writes a new version). */
    restore: { limit: 30, windowSeconds: 3600 },
    /** A chat message with a picture: the picture goes to a vision model, which costs us money. */
    chatImage: { limit: 10, windowSeconds: 3600 },
  },

  /** A build with no progress for this long counts as stuck and is refunded by the watchdog. */
  watchdog: {
    stuckAfterMs: 25 * 60_000,
    /** A running build nobody has advanced for this long (tab closed, phone locked) is taken over by the server. */
    idleSeconds: 15,
    /** One background run drives a build on step by step until it ends, within these caps. */
    maxStepsPerRun: 80,
    maxRunMs: 12 * 60_000,
  },
} as const

export type RateBucket = keyof typeof LIMITS.rate
