import type { PrismaClient } from "@prisma/client";

const QUESTION_STOP_WORDS = new Set([
  "what",
  "which",
  "who",
  "whom",
  "whose",
  "when",
  "where",
  "why",
  "how",
  "are",
  "is",
  "was",
  "were",
  "will",
  "would",
  "should",
  "could",
  "can",
  "does",
  "did",
  "the",
  "and",
  "for",
  "with",
  "that",
  "this",
  "from",
  "into",
  "there",
  "any",
  "you",
  "your",
  "like",
  "want",
  "used",
  "using",
  "need",
  "needed",
  "specific",
  "requirements",
  "requirement",
  "handled",
  "handle",
  "managed",
  "manage",
  "integrated",
  "integrate",
  "implemented",
  "implement",
  "processed",
  "process",
  "system",
  "project",
  "online",
  "workflow",
  "provider",
  "option",
  "method",
  "service",
  "tool",
  "platform",
  "detail",
  "process",
  "criteria",
  "preferred",
  "support",
  "supported",
  "available",
  "needed",
  "timeline",
  "day",
  "days",
]);

const GENERIC_ACTOR_OR_DOMAIN_NOUNS = new Set([
  "user",
  "client",
  "customer",
  "patient",
  "doctor",
  "clinic",
  "admin",
  "administrator",
  "staff",
  "owner",
  "partner",
  "member",
  "appointment",
  "booking",
  "order",
  "delivery",
  "restaurant",
  "store",
  "website",
  "portal",
  "platform",
  "app",
  "feature",
  "detail",
]);

const TOPIC_SYNONYMS: Record<string, string> = {
  infrastructure: "hosting",
  deployment: "hosting",
  server: "hosting",
  cloud: "hosting",
  scale: "scalability",
  scalable: "scalability",
  gps: "map",
  mapping: "map",
  navigation: "map",
  rbac: "authentication",
  login: "authentication",
  otp: "authentication",
  password: "authentication",
  oauth: "authentication",
  sso: "authentication",
  cod: "payment",
  cash: "payment",
  prepaid: "payment",
  prepayment: "payment",
  payments: "payment",
  payment: "payment",
  upi: "payment",
  card: "payment",
  cards: "payment",
  gateway: "payment",
  razorpay: "payment",
  stripe: "payment",
  paypal: "payment",
  delhivery: "courier",
  shiprocket: "courier",
};

const UNCERTAINTY_PATTERN =
  /\b(haven'?t decided|have not decided|not decided|undecided|not sure|unsure|don'?t know|do not know|to be decided|tbd|maybe later|decide later|figure out later|not yet decided)\b/i;

function tokenize(text: string): Set<string> {
  const raw = text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
  return new Set(
    raw
      .map((token) => (token.length > 4 && token.endsWith("s") ? token.slice(0, -1) : token))
      .map((token) => TOPIC_SYNONYMS[token] ?? token)
      .filter((token) => token.length > 2 && !QUESTION_STOP_WORDS.has(token)),
  );
}

export function isSemanticallySimilarQuestion(first: string, second: string): boolean {
  if (first.trim().toLowerCase() === second.trim().toLowerCase()) return true;
  // A provider name can be the entire answer/question (e.g. “Razorpay?”),
  // so provider brands must classify the decision even when “payment” or
  // “gateway” is omitted from the generated wording.
  const gatewayDecision = /\b(gateway|provider|processor|razorpay|stripe|paypal)\b/i;
  const paymentMethods = /\b(payment|pay|cod|cash|upi|card|prepaid|prepayment|razorpay|stripe|paypal)\b/i;
  if (
    gatewayDecision.test(first) &&
    gatewayDecision.test(second) &&
    paymentMethods.test(first) &&
    paymentMethods.test(second)
  )
    return true;
  const methodsDecision = (value: string) =>
    paymentMethods.test(value) &&
    /\b(methods?|cod|cash|upi|cards?|prepaid|prepayment)\b/i.test(value) &&
    !gatewayDecision.test(value);
  if (methodsDecision(first) && methodsDecision(second)) return true;
  const a = tokenize(first);
  const b = tokenize(second);
  if (a.size === 0 || b.size === 0) return false;
  let overlap = 0;
  for (const token of a) if (b.has(token)) overlap += 1;
  const minSize = Math.min(a.size, b.size);
  const unionSize = a.size + b.size - overlap;
  return (minSize >= 2 && overlap / minSize >= 0.67) || overlap / unionSize >= 0.55;
}

export function hasSubstantiveAnswer(
  question: string,
  messageContent: string,
): { answered: boolean; excerpt?: string } {
  const qTokens = tokenize(question);
  if (qTokens.size === 0) return { answered: false };

  const sentences = messageContent
    .split(/(?<=[.!?])\s+|\n+/)
    .map((s) => s.trim())
    .filter(Boolean);

  // If any sentence in the message explicitly expresses uncertainty on this question's topic, keep it open.
  for (const sentence of sentences) {
    if (!UNCERTAINTY_PATTERN.test(sentence)) continue;
    const uTokens = tokenize(sentence);
    for (const token of qTokens) {
      if (uTokens.has(token)) return { answered: false };
    }
  }

  for (const sentence of sentences) {
    if (UNCERTAINTY_PATTERN.test(sentence)) continue;
    const sTokens = tokenize(sentence);
    let overlap = 0;
    let nonGenericOverlap = 0;
    let newConcreteTokens = 0;
    const qRoots = Array.from(qTokens).map((t) => t.slice(0, 5));
    for (const token of qTokens) {
      if (sTokens.has(token)) {
        overlap += 1;
        if (!GENERIC_ACTOR_OR_DOMAIN_NOUNS.has(token)) {
          nonGenericOverlap += 1;
        }
      }
    }
    for (const token of sTokens) {
      if (!qTokens.has(token) && !qRoots.some((root) => token.startsWith(root))) {
        newConcreteTokens += 1;
      }
    }
    if (nonGenericOverlap >= 1 && ((overlap >= 2 && newConcreteTokens >= 1) || newConcreteTokens >= 2)) {
      return { answered: true, excerpt: sentence };
    }
  }
  return { answered: false };
}

export function isAnswerRelevantToClarification(question: string, answer: string): boolean {
  const trimmed = answer.trim();
  if (!trimmed) return false;
  if (hasSubstantiveAnswer(question, trimmed).answered) return true;
  // A bare acknowledgement is not evidence for an arbitrary business question.
  // Only accept a short answer when it actually names a topic in the question.
  const qTokens = tokenize(question);
  const aTokens = tokenize(trimmed);
  for (const token of qTokens) {
    if (!GENERIC_ACTOR_OR_DOMAIN_NOUNS.has(token) && aTokens.has(token)) {
      return true;
    }
  }
  return false;
}

export function filterNewClarifications<T extends { question: string; priority: "HIGH" | "MEDIUM" | "LOW" }>(
  candidates: T[],
  existingClarifications: Array<{ id: string; question: string; status: string }>,
  openConflicts: Array<{ description: string }>,
): T[] {
  const accepted: T[] = [];
  for (const candidate of candidates) {
    const matchesExisting = existingClarifications.find((existing) =>
      isSemanticallySimilarQuestion(existing.question, candidate.question),
    );
    if (matchesExisting) {
      // Never reopen a resolved/dismissed clarification unless an open conflict explicitly overlaps it.
      if (matchesExisting.status === "OPEN") continue;
      const hasConflict = openConflicts.some((conflict) =>
        isSemanticallySimilarQuestion(conflict.description, candidate.question),
      );
      if (!hasConflict) continue;
    }
    if (accepted.some((item) => isSemanticallySimilarQuestion(item.question, candidate.question))) continue;
    accepted.push(candidate);
  }
  return accepted;
}

export function shouldReconcileRequirementFromClarifications(
  requirement: {
    id: string;
    description: string;
    classification: string;
    clarificationStatus: string;
    unresolvedDecisions: string[];
  },
  openClarifications: Array<{ requirementId: string | null; question: string }>,
  resolvedClarifications: Array<{ requirementId: string | null; question: string }>,
): boolean {
  if (requirement.classification !== "UNCLEAR" && requirement.clarificationStatus !== "OPEN") {
    return false;
  }
  const hasOpenMatch = openClarifications.some(
    (c) => c.requirementId === requirement.id || isSemanticallySimilarQuestion(c.question, requirement.description),
  );
  if (hasOpenMatch) return false;

  return resolvedClarifications.some(
    (c) =>
      c.requirementId === requirement.id ||
      isSemanticallySimilarQuestion(c.question, requirement.description) ||
      requirement.unresolvedDecisions.some((decision) => isSemanticallySimilarQuestion(c.question, decision)),
  );
}

export async function reconcileProjectClarifications(
  prisma: PrismaClient,
  input: {
    projectId: string;
    actorId?: string;
    messages?: Array<{ id: string; content: string; createdAt: Date }>;
    openQuestionsFromAnalysis?: Array<{ question: string }>;
  },
): Promise<{ deduplicated: number; resolved: number; resolvedSkippedQuestions: number }> {
  const [clarifications, messages, skippedInterviewQuestions, openConflicts, confirmedRequirements] = await Promise.all(
    [
      prisma.clarification.findMany({
        where: { projectId: input.projectId },
        orderBy: { createdAt: "asc" },
      }),
      input.messages
        ? Promise.resolve(input.messages)
        : prisma.sourceMessage.findMany({
            where: { projectId: input.projectId },
            orderBy: { createdAt: "asc" },
            select: { id: true, content: true, createdAt: true },
          }),
      prisma.interviewQuestion.findMany({
        where: { session: { projectId: input.projectId }, status: "SKIPPED" },
        select: { id: true, question: true, createdAt: true },
      }),
      prisma.requirementConflict.findMany({
        where: { projectId: input.projectId, status: "OPEN" },
        include: {
          firstMessage: { select: { createdAt: true } },
          secondMessage: { select: { createdAt: true } },
        },
      }),
      prisma.requirement.findMany({
        where: { projectId: input.projectId, classification: "CONFIRMED", validationStatus: "VALID" },
        include: { evidence: { include: { sourceMessage: { select: { id: true, content: true, createdAt: true } } } } },
      }),
    ],
  );

  let deduplicated = 0;
  let resolved = 0;
  let resolvedSkippedQuestions = 0;

  // Recover records produced by the old answer flow, which closed a linked
  // clarification before EGRR had attached validated evidence to its current
  // requirement version. A later analysis reopens only records with a known
  // resolution source and missing current-version evidence.
  const resolutionEvents = await prisma.auditEvent.findMany({
    where: { projectId: input.projectId, action: "CLARIFICATION_RESOLVED" },
    orderBy: { createdAt: "desc" },
    select: { metadata: true },
  });
  for (const item of clarifications.filter((clarification) => clarification.status === "RESOLVED")) {
    const resolution = resolutionEvents
      .map((event) => event.metadata as { clarificationId?: unknown; sourceMessageId?: unknown } | null)
      .find((metadata) => metadata?.clarificationId === item.id && typeof metadata.sourceMessageId === "string");
    if (typeof resolution?.sourceMessageId !== "string") continue;
    if (!item.requirementId) {
      const requirements = await prisma.requirement.findMany({
        where: { projectId: input.projectId, approvalStatus: { not: "REJECTED" } },
        select: { id: true, description: true, unresolvedDecisions: true },
      });
      const matches = requirements.filter((candidate) => {
        const decisions = Array.isArray(candidate.unresolvedDecisions)
          ? candidate.unresolvedDecisions.filter((decision): decision is string => typeof decision === "string")
          : [];
        return (
          decisions.some((decision) => isSemanticallySimilarQuestion(decision, item.question)) ||
          isSemanticallySimilarQuestion(candidate.description, item.question)
        );
      });
      if (matches.length === 1) {
        item.requirementId = matches[0]!.id;
        await prisma.clarification.update({ where: { id: item.id }, data: { requirementId: item.requirementId } });
      }
    }
    if (!item.requirementId) continue;
    const requirement = await prisma.requirement.findFirst({
      where: { id: item.requirementId, projectId: input.projectId },
      select: {
        id: true,
        version: true,
        unresolvedDecisions: true,
        evidence: {
          where: {
            sourceMessageId: resolution.sourceMessageId,
            validationStatus: "VALID",
            semanticSupport: true,
          },
          select: { version: true },
        },
      },
    });
    const resolutionIsGrounded = Boolean(
      requirement?.evidence.some((evidence) => evidence.version === requirement.version),
    );
    if (!requirement || resolutionIsGrounded) continue;

    await prisma.clarification.update({ where: { id: item.id }, data: { status: "OPEN" } });
    const existingDecisions = Array.isArray(requirement.unresolvedDecisions)
      ? requirement.unresolvedDecisions.filter((decision): decision is string => typeof decision === "string")
      : [];
    const hasQuestion = existingDecisions.some((decision) => isSemanticallySimilarQuestion(decision, item.question));
    await prisma.requirement.update({
      where: { id: requirement.id },
      data: {
        clarificationStatus: "OPEN",
        unresolvedDecisions: hasQuestion ? existingDecisions : [...existingDecisions, item.question],
      },
    });
    item.status = "OPEN";
    await prisma.auditEvent.create({
      data: {
        projectId: input.projectId,
        ...(input.actorId ? { actorId: input.actorId } : {}),
        action: "CLARIFICATION_REOPENED",
        metadata: {
          clarificationId: item.id,
          sourceMessageId: resolution.sourceMessageId,
          reason: "The prior resolution had no validated evidence on the current requirement version.",
        },
      },
    });
  }

  // Interview status alone is not sufficient evidence: older sessions could mark
  // a question ANSWERED while its clarification remained open. Reconcile only
  // from a later substantive source message below.

  // 1. Deduplicate semantically equivalent OPEN clarifications (preserve earliest, dismiss duplicates).
  const canonicalOpen: typeof clarifications = [];
  for (const item of clarifications) {
    if (item.status !== "OPEN") continue;
    const duplicateOf = canonicalOpen.find((kept) => isSemanticallySimilarQuestion(kept.question, item.question));
    if (duplicateOf) {
      await prisma.clarification.update({
        where: { id: item.id },
        data: { status: "DISMISSED" },
      });
      await prisma.auditEvent.create({
        data: {
          projectId: input.projectId,
          ...(input.actorId ? { actorId: input.actorId } : {}),
          action: "CLARIFICATION_DISMISSED",
          metadata: {
            clarificationId: item.id,
            duplicateOfId: duplicateOf.id,
            reason: "Semantically duplicate clarification",
          },
        },
      });
      deduplicated += 1;
      continue;
    }
    canonicalOpen.push(item);
  }

  // 2. Reconcile remaining OPEN clarifications against already-RESOLVED clarifications, linked answered interview questions, and later messages.
  // A later, substantive answer to a resolved clarification also closes older
  // conflicts on that same topic. Keep conflicts open when no answer supports it.
  for (const conflict of openConflicts) {
    const afterConflict = new Date(
      Math.max(conflict.firstMessage.createdAt.getTime(), conflict.secondMessage.createdAt.getTime()),
    );
    const relatedQuestion = clarifications.find((topic) =>
      isSemanticallySimilarQuestion(topic.question, conflict.description),
    );
    const questionToAnswer = relatedQuestion?.question ?? conflict.description;
    const answer = messages.find(
      (message) =>
        message.createdAt > afterConflict &&
        (hasSubstantiveAnswer(questionToAnswer, message.content).answered ||
          hasSubstantiveAnswer(conflict.description, message.content).answered),
    );
    if (!answer) continue;
    await prisma.requirementConflict.updateMany({
      where: { id: conflict.id, projectId: input.projectId, status: "OPEN" },
      data: { status: "RESOLVED", resolvedAt: answer.createdAt },
    });
  }
  const unresolvedConflictDescriptions = new Set(
    (
      await prisma.requirementConflict.findMany({
        where: { projectId: input.projectId, status: "OPEN" },
        select: { description: true },
      })
    ).map((conflict) => conflict.description),
  );
  const clearLinkedRequirementIfResolved = async (requirementId: string | null) => {
    if (!requirementId) return;
    const remainingOpen = await prisma.clarification.count({
      where: { projectId: input.projectId, requirementId, status: "OPEN" },
    });
    if (remainingOpen === 0) {
      const linkedReq = await prisma.requirement.findUnique({
        where: { id: requirementId },
        include: { evidence: true },
      });
      if (!linkedReq) return;
      const hasValidEvidence = linkedReq.evidence.some(
        (ev) => ev.version === linkedReq.version && ev.validationStatus === "VALID" && ev.semanticSupport,
      );
      await prisma.requirement.update({
        where: { id: requirementId },
        data: {
          clarificationStatus: "RESOLVED",
          unresolvedDecisions: [],
          ...(linkedReq.classification === "UNCLEAR" && hasValidEvidence ? { classification: "CONFIRMED" } : {}),
        },
      });
    }
  };

  for (const item of canonicalOpen) {
    const hasOpenConflict = [...unresolvedConflictDescriptions].some((description) =>
      isSemanticallySimilarQuestion(description, item.question),
    );
    if (hasOpenConflict) continue;

    const laterMessages = messages.filter((m) => m.createdAt.getTime() > item.createdAt.getTime());
    let matchedEvidence: { sourceMessageId: string; excerpt: string } | null = null;
    for (const msg of laterMessages) {
      const check = hasSubstantiveAnswer(item.question, msg.content);
      if (check.answered && check.excerpt) {
        matchedEvidence = { sourceMessageId: msg.id, excerpt: check.excerpt };
      }
    }
    if (!matchedEvidence) {
      for (const req of confirmedRequirements) {
        const validatedLinkedAnswer = req.evidence.find(
          (evidence) =>
            evidence.version === req.version &&
            evidence.validationStatus === "VALID" &&
            evidence.semanticSupport &&
            evidence.sourceMessage.createdAt.getTime() > item.createdAt.getTime() &&
            (req.id === item.requirementId || isSemanticallySimilarQuestion(req.description, item.question)),
        );
        if (validatedLinkedAnswer) {
          matchedEvidence = {
            sourceMessageId: validatedLinkedAnswer.sourceMessageId,
            excerpt: validatedLinkedAnswer.quotation,
          };
          break;
        }
        const laterEv = req.evidence.find(
          (ev) => ev.version === req.version && ev.sourceMessage.createdAt.getTime() > item.createdAt.getTime(),
        );
        if (!laterEv) continue;
        const check = hasSubstantiveAnswer(item.question, req.description);
        if (check.answered) {
          matchedEvidence = { sourceMessageId: laterEv.sourceMessageId, excerpt: laterEv.quotation };
          break;
        }
      }
    }

    const stillFlaggedByAnalysis = input.openQuestionsFromAnalysis?.some((q) =>
      isSemanticallySimilarQuestion(q.question, item.question),
    );

    let linkedRequirementHasAnswerEvidence = true;
    if (item.requirementId && matchedEvidence) {
      const linkedRequirement = await prisma.requirement.findFirst({
        where: { id: item.requirementId, projectId: input.projectId },
        select: {
          version: true,
          evidence: {
            where: {
              sourceMessageId: matchedEvidence.sourceMessageId,
              validationStatus: "VALID",
              semanticSupport: true,
            },
            select: { version: true },
          },
        },
      });
      linkedRequirementHasAnswerEvidence = Boolean(
        linkedRequirement?.evidence.some((evidence) => evidence.version === linkedRequirement.version),
      );
    }

    // A related source message alone is not enough to resolve a clarification
    // tied to a requirement. EGRR must first validate and persist that answer
    // against the linked requirement's current version.
    if (matchedEvidence && linkedRequirementHasAnswerEvidence && !stillFlaggedByAnalysis) {
      await prisma.clarification.update({ where: { id: item.id }, data: { status: "RESOLVED" } });
      await clearLinkedRequirementIfResolved(item.requirementId);
      await prisma.auditEvent.create({
        data: {
          projectId: input.projectId,
          ...(input.actorId ? { actorId: input.actorId } : {}),
          action: "CLARIFICATION_RESOLVED",
          metadata: {
            clarificationId: item.id,
            sourceMessageId: matchedEvidence.sourceMessageId,
            answer: matchedEvidence.excerpt,
            reconciledAutomatically: true,
          },
        },
      });
      resolved += 1;
    }
  }

  // 2b. Reconcile any unlinked or still-flagged UNCLEAR / OPEN requirements whose clarifications are now RESOLVED.
  const [remainingOpenClarifications, allResolvedClarifications, pendingRequirements] = await Promise.all([
    prisma.clarification.findMany({
      where: { projectId: input.projectId, status: "OPEN" },
      select: { requirementId: true, question: true },
    }),
    prisma.clarification.findMany({
      where: { projectId: input.projectId, status: "RESOLVED" },
      select: { requirementId: true, question: true },
    }),
    prisma.requirement.findMany({
      where: {
        projectId: input.projectId,
        approvalStatus: { not: "REJECTED" },
        OR: [{ classification: "UNCLEAR" }, { clarificationStatus: "OPEN" }],
      },
      include: { evidence: true },
    }),
  ]);

  for (const req of pendingRequirements) {
    const unresolvedList = Array.isArray(req.unresolvedDecisions)
      ? req.unresolvedDecisions.filter((d): d is string => typeof d === "string")
      : [];
    if (
      !shouldReconcileRequirementFromClarifications(
        {
          id: req.id,
          description: req.description,
          classification: req.classification,
          clarificationStatus: req.clarificationStatus,
          unresolvedDecisions: unresolvedList,
        },
        remainingOpenClarifications,
        allResolvedClarifications,
      )
    ) {
      continue;
    }
    const hasValidEvidence = req.evidence.some(
      (ev) => ev.version === req.version && ev.validationStatus === "VALID" && ev.semanticSupport,
    );
    await prisma.requirement.update({
      where: { id: req.id },
      data: {
        clarificationStatus: "RESOLVED",
        unresolvedDecisions: [],
        ...(req.classification === "UNCLEAR" && hasValidEvidence ? { classification: "CONFIRMED" } : {}),
      },
    });
  }

  // 3. Reconcile SKIPPED interview questions if a later client message substantively answered them.
  for (const skipped of skippedInterviewQuestions) {
    const laterMessages = messages.filter((m) => m.createdAt.getTime() > skipped.createdAt.getTime());
    const answeredByLater = laterMessages.some((m) => hasSubstantiveAnswer(skipped.question, m.content).answered);
    if (answeredByLater) {
      await prisma.interviewQuestion.update({
        where: { id: skipped.id },
        data: { status: "ANSWERED", answeredAt: new Date() },
      });
      resolvedSkippedQuestions += 1;
    }
  }

  return { deduplicated, resolved, resolvedSkippedQuestions };
}
