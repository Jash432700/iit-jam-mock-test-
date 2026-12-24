import fs from 'fs';
import path from 'path';
import type {
  BatchJob,
  DifficultyLevel,
  ExamAttempt,
  GeneratedQuestion,
  MockPaperProfile,
  MockPaperSummary,
  QuestionCategory,
  QuestionSlotSpec,
  SyllabusTopicId,
} from '../src/shared/types.ts';
import {
  ALL_SYLLABUS_TOPIC_IDS,
  getSlotExamMeta,
  normalizeWeightsTo100,
  TOPIC_MAP,
} from '../src/shared/syllabus.ts';
import { getBaselineWeights, getLoadedDataset } from './datasetLoader.ts';

const DATA_DIR = path.resolve(process.cwd(), 'data');
const STORE_PATH = path.join(DATA_DIR, 'mathforge_store.json');

export interface PersistedState {
  version: number;
  papers: MockPaperProfile[];
  questions: Record<string, GeneratedQuestion>; // keyed by `${paperId}-Q${slotNumber}` or question.id
  attempts: Record<string, ExamAttempt>;
  jobs: Record<string, BatchJob>;
  updatedAt: string;
}

interface PaperBlueprintDef {
  index: number;
  code: string;
  title: string;
  personality: string;
  description: string;
  hardTargetOver40: boolean;
  weightShifts: Record<SyllabusTopicId, number>;
  difficultyPct: Record<DifficultyLevel, number>;
  categoryMix: Record<QuestionCategory, number>;
}

const PAPER_BLUEPRINTS: PaperBlueprintDef[] = [
  {
    index: 1,
    code: 'MOCK-01',
    title: 'Standard IIT JAM Simulation',
    personality: 'Balanced benchmark paper',
    description: 'Closely tracks the 15-year historical distribution and typical exam tempo with realistic negative-mark traps.',
    hardTargetOver40: false,
    weightShifts: { real_analysis: 0, linear_algebra: 0, abstract_algebra: 0, multivariable_calculus: 0, integral_calculus: 0, differential_equations: 0 },
    difficultyPct: { D1: 15, D2: 30, D3: 32, D4: 18, D5: 5 },
    categoryMix: { Conceptual: 22, Computational: 30, 'Formula-based': 16, 'Theorem-based': 12, 'Multi-concept': 14, 'Unfamiliar application': 6 },
  },
  {
    index: 2,
    code: 'MOCK-02',
    title: 'Conceptual Reasoning-Oriented',
    personality: 'Proofs, counterexamples & implications',
    description: 'Emphasizes necessary/sufficient conditions, converse traps, and subtle topological or algebraic counterexamples.',
    hardTargetOver40: false,
    weightShifts: { real_analysis: 5, linear_algebra: 3, abstract_algebra: 4, multivariable_calculus: -4, integral_calculus: -5, differential_equations: -3 },
    difficultyPct: { D1: 10, D2: 25, D3: 35, D4: 22, D5: 8 },
    categoryMix: { Conceptual: 38, Computational: 12, 'Formula-based': 8, 'Theorem-based': 22, 'Multi-concept': 14, 'Unfamiliar application': 6 },
  },
  {
    index: 3,
    code: 'MOCK-03',
    title: 'Calculation-Intensive',
    personality: 'Multi-step computational endurance',
    description: 'Tests algebraic stamina across eigenvalues, iterated integrals, polar/spherical Jacobians, and second-order ODE IVPs.',
    hardTargetOver40: false,
    weightShifts: { real_analysis: -5, linear_algebra: 4, abstract_algebra: -5, multivariable_calculus: 2, integral_calculus: 6, differential_equations: 5 },
    difficultyPct: { D1: 12, D2: 30, D3: 33, D4: 20, D5: 5 },
    categoryMix: { Conceptual: 10, Computational: 48, 'Formula-based': 18, 'Theorem-based': 6, 'Multi-concept': 12, 'Unfamiliar application': 6 },
  },
  {
    index: 4,
    code: 'MOCK-04',
    title: 'Multi-Concept & Hybrid Questions',
    personality: 'Cross-topic synthesis',
    description: 'Blends mathematically connected syllabus concepts such as eigenvalues with ODEs, Taylor series with limits, and homomorphisms with element orders.',
    hardTargetOver40: false,
    weightShifts: { real_analysis: 3, linear_algebra: 5, abstract_algebra: 3, multivariable_calculus: 2, integral_calculus: -4, differential_equations: 1 },
    difficultyPct: { D1: 8, D2: 22, D3: 35, D4: 25, D5: 10 },
    categoryMix: { Conceptual: 18, Computational: 18, 'Formula-based': 8, 'Theorem-based': 12, 'Multi-concept': 36, 'Unfamiliar application': 8 },
  },
  {
    index: 5,
    code: 'MOCK-05',
    title: 'Balanced but Challenging',
    personality: 'Upper-quartile JAM simulation',
    description: 'Preserves historical syllabus balance while shifting weight toward D3–D4 precision questions across all three sections.',
    hardTargetOver40: false,
    weightShifts: { real_analysis: 2, linear_algebra: 2, abstract_algebra: 1, multivariable_calculus: -1, integral_calculus: -2, differential_equations: -2 },
    difficultyPct: { D1: 8, D2: 20, D3: 37, D4: 25, D5: 10 },
    categoryMix: { Conceptual: 24, Computational: 26, 'Formula-based': 12, 'Theorem-based': 14, 'Multi-concept': 16, 'Unfamiliar application': 8 },
  },
  {
    index: 6,
    code: 'MOCK-06',
    title: 'Time-Management-Intensive',
    personality: 'Skip-discipline & length traps',
    description: 'Mixes swift 1-minute structural checks with deceptive 6-minute calculations to reward smart question selection.',
    hardTargetOver40: false,
    weightShifts: { real_analysis: -3, linear_algebra: -2, abstract_algebra: 3, multivariable_calculus: 4, integral_calculus: 5, differential_equations: 4 },
    difficultyPct: { D1: 15, D2: 25, D3: 30, D4: 22, D5: 8 },
    categoryMix: { Conceptual: 16, Computational: 38, 'Formula-based': 16, 'Theorem-based': 8, 'Multi-concept': 14, 'Unfamiliar application': 8 },
  },
  {
    index: 7,
    code: 'MOCK-07',
    title: 'Unfamiliar Applications',
    personality: 'Novel framing of standard theory',
    description: 'High-difficulty paper presenting standard undergraduate theorems in non-routine settings. Scoring above 40/100 in 180 minutes requires selective accuracy.',
    hardTargetOver40: true,
    weightShifts: { real_analysis: 4, linear_algebra: 4, abstract_algebra: 2, multivariable_calculus: 3, integral_calculus: -3, differential_equations: -2 },
    difficultyPct: { D1: 5, D2: 15, D3: 30, D4: 32, D5: 18 },
    categoryMix: { Conceptual: 20, Computational: 16, 'Formula-based': 12, 'Theorem-based': 10, 'Multi-concept': 16, 'Unfamiliar application': 26 },
  },
  {
    index: 8,
    code: 'MOCK-08',
    title: 'Advanced Mathematical Reasoning',
    personality: 'Deep theorem & deduction paper',
    description: 'Heavy MSQ/MCQ logical traps with subtle hypotheses checks (continuity vs differentiability, finite group invariants, spectral bounds). Hard >40/100 benchmark.',
    hardTargetOver40: true,
    weightShifts: { real_analysis: 7, linear_algebra: 4, abstract_algebra: 6, multivariable_calculus: -2, integral_calculus: -7, differential_equations: -4 },
    difficultyPct: { D1: 3, D2: 14, D3: 28, D4: 35, D5: 20 },
    categoryMix: { Conceptual: 30, Computational: 10, 'Formula-based': 6, 'Theorem-based': 22, 'Multi-concept': 18, 'Unfamiliar application': 14 },
  },
  {
    index: 9,
    code: 'MOCK-09',
    title: 'Unpredictable Mixed-Pattern',
    personality: 'High-entropy exam curveball',
    description: 'Re-weights less-tested syllabus corners (Cauchy-Euler, orthogonal trajectories, surface areas, alternating groups) with rapid context switches. Hard >40/100 benchmark.',
    hardTargetOver40: true,
    weightShifts: { real_analysis: -6, linear_algebra: -3, abstract_algebra: 7, multivariable_calculus: 5, integral_calculus: 4, differential_equations: 6 },
    difficultyPct: { D1: 5, D2: 15, D3: 32, D4: 30, D5: 18 },
    categoryMix: { Conceptual: 20, Computational: 22, 'Formula-based': 14, 'Theorem-based': 10, 'Multi-concept': 18, 'Unfamiliar application': 16 },
  },
  {
    index: 10,
    code: 'MOCK-10',
    title: 'Comprehensive High-Difficulty',
    personality: 'Peak IIT JAM stress test',
    description: 'Full-spectrum peak difficulty examination combining tight negative-mark risk, non-partial MSQ clusters, and multi-stage NAT derivations. Hard >40/100 benchmark.',
    hardTargetOver40: true,
    weightShifts: { real_analysis: 4, linear_algebra: 4, abstract_algebra: 2, multivariable_calculus: 1, integral_calculus: -2, differential_equations: -1 },
    difficultyPct: { D1: 2, D2: 10, D3: 28, D4: 35, D5: 25 },
    categoryMix: { Conceptual: 20, Computational: 20, 'Formula-based': 8, 'Theorem-based': 14, 'Multi-concept': 22, 'Unfamiliar application': 16 },
  },
];

function seededPick<T>(arr: T[], seed: number): T {
  const idx = Math.abs(seed) % arr.length;
  return arr[idx];
}

function allocateCounts(total: number, percentages: Record<string, number>, keys: string[]): Record<string, number> {
  const raw = keys.map((k) => {
    const exact = ((percentages[k] || 0) / 100) * total;
    return { key: k, floor: Math.floor(exact), frac: exact - Math.floor(exact) };
  });
  let sum = raw.reduce((s, r) => s + r.floor, 0);
  const byFrac = [...raw].sort((a, b) => b.frac - a.frac);
  let i = 0;
  while (sum < total && byFrac.length > 0) {
    byFrac[i % byFrac.length].floor++;
    sum++;
    i++;
  }
  const out: Record<string, number> = {};
  for (const r of raw) out[r.key] = r.floor;
  return out;
}

function shuffleDeterministic<T>(arr: T[], seed: number): T[] {
  const out = [...arr];
  let s = seed * 2654435761;
  for (let i = out.length - 1; i > 0; i--) {
    s = (s * 1664525 + 1013904223) >>> 0;
    const j = s % (i + 1);
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

export function buildSlotsForPaper(
  paperIndex: number,
  weightsPct: Record<SyllabusTopicId, number>,
  difficultyPct: Record<DifficultyLevel, number>,
  categoryMix: Record<QuestionCategory, number>
): QuestionSlotSpec[] {
  const ds = getLoadedDataset();
  const topicCounts = allocateCounts(60, weightsPct, ALL_SYLLABUS_TOPIC_IDS);
  const diffKeys: DifficultyLevel[] = ['D1', 'D2', 'D3', 'D4', 'D5'];
  const diffCounts = allocateCounts(60, difficultyPct, diffKeys);
  const catKeys = Object.keys(categoryMix) as QuestionCategory[];
  const catCounts = allocateCounts(60, categoryMix, catKeys);

  const topicPool: SyllabusTopicId[] = [];
  for (const tid of ALL_SYLLABUS_TOPIC_IDS) {
    for (let i = 0; i < (topicCounts[tid] || 0); i++) topicPool.push(tid);
  }
  const diffPool: DifficultyLevel[] = [];
  for (const dk of diffKeys) {
    for (let i = 0; i < (diffCounts[dk] || 0); i++) diffPool.push(dk);
  }
  const catPool: QuestionCategory[] = [];
  for (const ck of catKeys) {
    for (let i = 0; i < (catCounts[ck] || 0); i++) catPool.push(ck);
  }

  const shuffledTopics = shuffleDeterministic(topicPool, paperIndex * 17 + 3);
  // Keep Q1–Q10 slightly gentler while maintaining overall paper difficulty
  const diffOrderAsc = [...diffPool].sort((a, b) => a.localeCompare(b));
  const easyBand = shuffleDeterministic(diffOrderAsc.slice(0, 10), paperIndex * 11 + 5);
  const restBand = shuffleDeterministic(diffOrderAsc.slice(10), paperIndex * 23 + 7);
  const orderedDiffs = [...easyBand, ...restBand];
  const shuffledCats = shuffleDeterministic(catPool, paperIndex * 31 + 9);

  const slots: QuestionSlotSpec[] = [];
  for (let slotNumber = 1; slotNumber <= 60; slotNumber++) {
    const meta = getSlotExamMeta(slotNumber);
    const targetTopic = shuffledTopics[slotNumber - 1] || 'real_analysis';
    const targetDifficulty = orderedDiffs[slotNumber - 1] || 'D3';
    const targetCategory = shuffledCats[slotNumber - 1] || 'Conceptual';

    const topicDef = TOPIC_MAP[targetTopic];
    const targetSubtopic = seededPick(topicDef.subtopics, paperIndex * 7 + slotNumber);

    // Pick a meaningful concept combination from the dataset
    const relevantCombos = ds.conceptCombinations.filter(
      (c) => c.primaryTopic === targetTopic || c.secondaryTopic === targetTopic
    );
    const combo = relevantCombos.length > 0 ? seededPick(relevantCombos, paperIndex * 13 + slotNumber * 3) : null;
    const targetConcepts = combo
      ? [combo.primaryConcept, combo.secondaryConcept]
      : [topicDef.shortLabel, targetSubtopic.split('(')[0].trim()];
    const targetSecondaryTopic =
      combo && combo.isCrossTopic
        ? combo.primaryTopic === targetTopic
          ? combo.secondaryTopic
          : combo.primaryTopic
        : undefined;

    const baseMin = meta.marks === 1 ? 2.1 : 3.4;
    const diffMult: Record<DifficultyLevel, number> = { D1: 0.7, D2: 0.9, D3: 1.15, D4: 1.45, D5: 1.8 };
    const estimatedMinutes = Math.round(baseMin * diffMult[targetDifficulty] * 10) / 10;

    slots.push({
      slotNumber,
      section: meta.section,
      type: meta.type,
      marks: meta.marks,
      negativeMarks: meta.negativeMarks,
      targetTopic,
      targetSubtopic,
      targetSecondaryTopic,
      targetConcepts,
      targetCategory,
      targetDifficulty,
      estimatedMinutes,
    });
  }
  return slots;
}

function initializeDefaultState(): PersistedState {
  const baseline = getBaselineWeights();
  const now = new Date().toISOString();
  const papers: MockPaperProfile[] = PAPER_BLUEPRINTS.map((bp) => {
    const shifted = {} as Record<SyllabusTopicId, number>;
    for (const tid of ALL_SYLLABUS_TOPIC_IDS) {
      shifted[tid] = Math.max(6, baseline[tid] + (bp.weightShifts[tid] || 0));
    }
    const targetTopicWeightsPct = normalizeWeightsTo100(shifted);
    return {
      id: bp.code,
      index: bp.index,
      code: bp.code,
      title: bp.title,
      personality: bp.personality,
      description: bp.description,
      hardTargetOver40: bp.hardTargetOver40,
      targetTopicWeightsPct,
      targetDifficultyPct: bp.difficultyPct,
      targetCategoryMix: bp.categoryMix,
      publishStatus: 'Draft',
      slots: buildSlotsForPaper(bp.index, targetTopicWeightsPct, bp.difficultyPct, bp.categoryMix),
      updatedAt: now,
    };
  });

  return {
    version: 1,
    papers,
    questions: {},
    attempts: {},
    jobs: {},
    updatedAt: now,
  };
}

let stateCache: PersistedState | null = null;
let writeQueue: Promise<void> = Promise.resolve();

export function getStore(): PersistedState {
  if (stateCache) return stateCache;
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (fs.existsSync(STORE_PATH)) {
    try {
      const parsed = JSON.parse(fs.readFileSync(STORE_PATH, 'utf-8')) as PersistedState;
      if (parsed && Array.isArray(parsed.papers) && parsed.papers.length === 10) {
        // Recover any jobs left "running" during server restart
        for (const job of Object.values(parsed.jobs || {})) {
          if (job.status === 'running') {
            job.status = 'completed_with_errors';
            job.finishedAt = new Date().toISOString();
            job.logs.push('Server restarted while job was running; completed work is preserved.');
          }
        }
        stateCache = parsed;
        return stateCache;
      }
    } catch {
      // Fallback to fresh initialization if corrupted
    }
  }
  stateCache = initializeDefaultState();
  persistStoreSync();
  return stateCache;
}

function persistStoreSync() {
  if (!stateCache) return;
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
  stateCache.updatedAt = new Date().toISOString();
  const tmpPath = `${STORE_PATH}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(stateCache, null, 2), 'utf-8');
  fs.renameSync(tmpPath, STORE_PATH);
}

export function saveStore(): Promise<void> {
  if (!stateCache) return Promise.resolve();
  stateCache.updatedAt = new Date().toISOString();
  const snapshot = JSON.stringify(stateCache, null, 2);
  writeQueue = writeQueue.then(async () => {
    if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
    const tmpPath = `${STORE_PATH}.tmp`;
    await fs.promises.writeFile(tmpPath, snapshot, 'utf-8');
    await fs.promises.rename(tmpPath, STORE_PATH);
  });
  return writeQueue;
}

export function getPaperQuestions(paperId: string): GeneratedQuestion[] {
  const store = getStore();
  return Object.values(store.questions)
    .filter((q) => q.paperId === paperId)
    .sort((a, b) => a.slotNumber - b.slotNumber);
}

export function getAllQuestions(): GeneratedQuestion[] {
  return Object.values(getStore().questions);
}

export function putQuestion(q: GeneratedQuestion): void {
  const store = getStore();
  store.questions[q.id] = q;
  // Remove any previous version occupying the same paper+slot
  for (const [key, existing] of Object.entries(store.questions)) {
    if (key !== q.id && existing.paperId === q.paperId && existing.slotNumber === q.slotNumber) {
      delete store.questions[key];
    }
  }
  updatePaperReadiness(q.paperId);
}

export function updatePaperReadiness(paperId: string): void {
  const store = getStore();
  const paper = store.papers.find((p) => p.id === paperId);
  if (!paper) return;
  const qs = getPaperQuestions(paperId);
  const approvedCount = qs.filter((q) => q.status === 'Approved for mock test').length;
  if (approvedCount === 60) {
    if (paper.publishStatus === 'Draft') paper.publishStatus = 'Ready for review';
  } else {
    paper.publishStatus = 'Draft';
  }
  paper.updatedAt = new Date().toISOString();
}

export function hasRunningJobForPaper(paperId: string): boolean {
  const store = getStore();
  return Object.values(store.jobs).some(
    (j) => j.paperId === paperId && j.status === 'running'
  );
}

export function resetStore(): PersistedState {
  stateCache = initializeDefaultState();
  persistStoreSync();
  return stateCache;
}

export function buildPaperSummaries(): MockPaperSummary[] {
  const store = getStore();
  const allAttempts = Object.values(store.attempts);
  return store.papers.map((p) => {
    const qs = getPaperQuestions(p.id);
    const pAttempts = allAttempts.filter((a) => a.paperId === p.id);
    const activeAttempt = pAttempts.find((a) => a.status === 'in_progress');
    const submitted = pAttempts
      .filter((a) => a.status === 'submitted' && a.analytics)
      .sort((a, b) => (b.submittedAt || '').localeCompare(a.submittedAt || ''));

    const approvedCount = qs.filter((q) => q.status === 'Approved for mock test').length;
    return {
      id: p.id,
      index: p.index,
      code: p.code,
      title: p.title,
      personality: p.personality,
      description: p.description,
      hardTargetOver40: p.hardTargetOver40,
      targetTopicWeightsPct: p.targetTopicWeightsPct,
      targetDifficultyPct: p.targetDifficultyPct,
      targetCategoryMix: p.targetCategoryMix,
      publishStatus: p.publishStatus,
      updatedAt: p.updatedAt,
      totalSlots: 60,
      generatedCount: qs.length,
      pendingCount: qs.filter((q) => q.status === 'Pending verification' || q.status === 'Generated').length,
      verifiedCount: qs.filter((q) => q.status === 'Verified').length,
      rejectedCount: qs.filter((q) => q.status === 'Rejected').length,
      approvedCount,
      duplicateFlagCount: qs.filter((q) => q.verification?.similarity?.flaggedDuplicate).length,
      isComplete60Approved: approvedCount === 60,
      activeAttemptId: activeAttempt?.id,
      latestScore: submitted[0]?.analytics?.totalScore,
      attemptCount: submitted.length,
    };
  });
}
