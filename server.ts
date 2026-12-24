import 'dotenv/config';
import express from 'express';
import path from 'path';
import fs from 'fs';
import { createServer as createViteServer } from 'vite';
import type {
  AppBootstrap,
  DifficultyLevel,
  ExamAttempt,
  ExamQuestionClient,
  ExamSection,
  GeneratedQuestion,
  PaletteStatus,
  QuestionResponse,
  SyllabusTopicId,
  VerificationStatus,
} from './src/shared/types.ts';
import { EXAM_DURATION_SECONDS, normalizeWeightsTo100 } from './src/shared/syllabus.ts';
import { getLoadedDataset } from './server/datasetLoader.ts';
import {
  buildPaperSummaries,
  buildSlotsForPaper,
  getPaperQuestions,
  getStore,
  putQuestion,
  resetStore,
  saveStore,
  updatePaperReadiness,
} from './server/store.ts';
import {
  generateSlotsWithGemini,
  GENERATION_MODEL,
  startBatchGenerationJob,
  startBatchVerificationJob,
  verifyAndSaveQuestion,
} from './server/geminiPipeline.ts';
import { computeExamAnalytics } from './server/scoring.ts';

const PORT = Number(process.env.PORT || 3000);

function stripAnswerKeyForLiveExam(q: GeneratedQuestion): ExamQuestionClient {
  return {
    id: q.id,
    paperId: q.paperId,
    slotNumber: q.slotNumber,
    section: q.section,
    type: q.type,
    marks: q.marks,
    negativeMarks: q.negativeMarks,
    topic: q.topic,
    subtopic: q.subtopic,
    stem: q.stem,
    options: q.options,
  };
}

function getTopicPriorityMap(): Map<string, number> {
  const ds = getLoadedDataset();
  const map = new Map<string, number>();
  for (const row of ds.topicIntelligence) {
    map.set(row.topicId, row.priorityScore);
  }
  return map;
}

async function createServer() {
  const app = express();
  app.use(express.json({ limit: '4mb' }));

  // Warm up dataset and persistent store on boot
  getLoadedDataset();
  getStore();

  // ---------------- Bootstrap & Dataset Routes ----------------
  app.get('/api/bootstrap', (_req, res) => {
    const ds = getLoadedDataset();
    const store = getStore();
    const papers = buildPaperSummaries();
    const attempts = Object.values(store.attempts)
      .sort((a, b) => (b.startedAt || '').localeCompare(a.startedAt || ''))
      .map((a) => ({
        id: a.id,
        paperId: a.paperId,
        paperTitle: a.paperTitle,
        isPreview: a.isPreview,
        status: a.status,
        startedAt: a.startedAt,
        submittedAt: a.submittedAt,
        totalQuestions: a.totalQuestions,
        maxMarks: a.maxMarks,
        totalScore: a.analytics?.totalScore,
        accuracyPct: a.analytics?.accuracyPct,
        remainingSeconds: a.remainingSeconds,
      }));
    const activeJobs = Object.values(store.jobs)
      .sort((a, b) => (b.startedAt || '').localeCompare(a.startedAt || ''))
      .slice(0, 12);

    const payload: AppBootstrap = {
      dataset: ds.summary,
      papers,
      attempts,
      activeJobs,
      pipelineInfo: {
        model: GENERATION_MODEL,
        mode: 'Structured Gemini Interactions pipeline',
        fineTuned: false,
        explanation:
          'Uses server-side Gemini structured generation conditioned on your 821 existing historical JSONL records, JAM-FE112-v2.0.0 pre-extracted features, and concept_evolution co-occurrences, followed by independent blind-solve and mathjs verification. Supervised fine-tuning is not claimed.',
      },
    };
    res.json(payload);
  });

  app.get('/api/dataset/summary', (_req, res) => {
    res.json(getLoadedDataset().summary);
  });

  app.post('/api/workspace/reset', (_req, res) => {
    try {
      resetStore();
      res.json({ reset: true, papers: buildPaperSummaries() });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : String(err) });
    }
  });

  app.get('/api/papers', (_req, res) => {
    res.json({ papers: buildPaperSummaries() });
  });

  app.get('/api/papers/:paperId', (req, res) => {
    const store = getStore();
    const paper = store.papers.find((p) => p.id === req.params.paperId);
    if (!paper) return res.status(404).json({ error: 'Paper not found.' });
    const questions = getPaperQuestions(paper.id);
    const summary = buildPaperSummaries().find((p) => p.id === paper.id);
    res.json({ paper, summary, questions });
  });

  // ---------------- Admin Profile & Topic Weightage Routes ----------------
  app.patch('/api/papers/:paperId/config', async (req, res) => {
    const store = getStore();
    const paper = store.papers.find((p) => p.id === req.params.paperId);
    if (!paper) return res.status(404).json({ error: 'Paper not found.' });

    const { title, personality, description, targetTopicWeightsPct, targetDifficultyPct, rebuildEmptySlots } =
      req.body as {
        title?: string;
        personality?: string;
        description?: string;
        targetTopicWeightsPct?: Record<SyllabusTopicId, number>;
        targetDifficultyPct?: Record<DifficultyLevel, number>;
        rebuildEmptySlots?: boolean;
      };

    if (typeof title === 'string' && title.trim()) paper.title = title.trim();
    if (typeof personality === 'string' && personality.trim()) paper.personality = personality.trim();
    if (typeof description === 'string' && description.trim()) paper.description = description.trim();
    if (targetTopicWeightsPct) {
      paper.targetTopicWeightsPct = normalizeWeightsTo100(targetTopicWeightsPct);
    }
    if (targetDifficultyPct) {
      paper.targetDifficultyPct = targetDifficultyPct;
    }

    if (rebuildEmptySlots) {
      const rebuilt = buildSlotsForPaper(
        paper.index,
        paper.targetTopicWeightsPct,
        paper.targetDifficultyPct,
        paper.targetCategoryMix
      );
      const existingBySlot = new Set(getPaperQuestions(paper.id).map((q) => q.slotNumber));
      paper.slots = paper.slots.map((oldSlot, idx) =>
        existingBySlot.has(oldSlot.slotNumber) ? oldSlot : rebuilt[idx]
      );
    }

    paper.updatedAt = new Date().toISOString();
    await saveStore();
    res.json({ paper, summary: buildPaperSummaries().find((s) => s.id === paper.id) });
  });

  app.post('/api/papers/:paperId/publish', async (req, res) => {
    const store = getStore();
    const paper = store.papers.find((p) => p.id === req.params.paperId);
    if (!paper) return res.status(404).json({ error: 'Paper not found.' });

    const qs = getPaperQuestions(paper.id);
    const approvedCount = qs.filter((q) => q.status === 'Approved for mock test').length;
    if (approvedCount !== 60) {
      return res.status(400).json({
        error: `Publish blocked: only ${approvedCount}/60 questions are approved for mock test. All 60 must reach "Approved for mock test" before publishing.`,
      });
    }
    paper.publishStatus = 'Published';
    paper.updatedAt = new Date().toISOString();
    await saveStore();
    res.json({ paper, summary: buildPaperSummaries().find((s) => s.id === paper.id) });
  });

  app.post('/api/papers/:paperId/unpublish', async (req, res) => {
    const store = getStore();
    const paper = store.papers.find((p) => p.id === req.params.paperId);
    if (!paper) return res.status(404).json({ error: 'Paper not found.' });
    updatePaperReadiness(paper.id);
    if (paper.publishStatus === 'Published') paper.publishStatus = 'Ready for review';
    await saveStore();
    res.json({ paper, summary: buildPaperSummaries().find((s) => s.id === paper.id) });
  });

  // ---------------- Batch Generation & Live Regeneration Routes ----------------
  app.post('/api/jobs/generate', (req, res) => {
    try {
      const { paperId, sectionFilter, limit, overwriteExisting, runBlindVerification, specificSlotNumber } =
        req.body as {
          paperId: string;
          sectionFilter?: ExamSection | 'ALL';
          limit?: number;
          overwriteExisting?: boolean;
          runBlindVerification?: boolean;
          specificSlotNumber?: number;
        };
      const job = startBatchGenerationJob({
        paperId,
        sectionFilter,
        limit,
        overwriteExisting,
        runBlindVerification,
        specificSlotNumber,
      });
      res.status(202).json({ job });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      res.status(/already running/i.test(msg) ? 409 : 400).json({ error: msg });
    }
  });

  app.post('/api/jobs/verify-paper', (req, res) => {
    try {
      const { paperId, scope } = req.body as {
        paperId: string;
        scope?: 'unverified' | 'flagged' | 'all';
      };
      const job = startBatchVerificationJob({ paperId, scope });
      res.status(202).json({ job });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      res.status(/already running/i.test(msg) ? 409 : 400).json({ error: msg });
    }
  });

  app.get('/api/jobs', (_req, res) => {
    const store = getStore();
    const jobs = Object.values(store.jobs)
      .sort((a, b) => (b.startedAt || '').localeCompare(a.startedAt || ''))
      .slice(0, 25);
    res.json({ jobs });
  });

  app.get('/api/jobs/:jobId', (req, res) => {
    const job = getStore().jobs[req.params.jobId];
    if (!job) return res.status(404).json({ error: 'Job not found.' });
    res.json({ job });
  });

  app.post('/api/questions/regenerate', async (req, res) => {
    try {
      const {
        paperId,
        slotNumber,
        runBlindVerification,
        suggestedDifficulty,
        difficultySuggestionNote,
      } = req.body as {
        paperId: string;
        slotNumber: number;
        runBlindVerification?: boolean;
        suggestedDifficulty?: DifficultyLevel;
        difficultySuggestionNote?: string;
      };
      const store = getStore();
      const paper = store.papers.find((p) => p.id === paperId);
      if (!paper) return res.status(404).json({ error: 'Paper not found.' });
      const slot = paper.slots.find((s) => s.slotNumber === Number(slotNumber));
      if (!slot) return res.status(404).json({ error: 'Slot not found.' });

      const previousQ = Object.values(store.questions).find(
        (x) => x.paperId === paperId && x.slotNumber === Number(slotNumber)
      );
      const prevDiff = previousQ?.difficulty || slot.targetDifficulty;

      const validDiffs: DifficultyLevel[] = ['D1', 'D2', 'D3', 'D4', 'D5'];
      let effectiveSlot = slot;
      const instructionParts: string[] = [];

      if (suggestedDifficulty && validDiffs.includes(suggestedDifficulty)) {
        slot.targetDifficulty = suggestedDifficulty;
        effectiveSlot = { ...slot, targetDifficulty: suggestedDifficulty };
        const prevIdx = validDiffs.indexOf(prevDiff);
        const nextIdx = validDiffs.indexOf(suggestedDifficulty);
        const direction =
          nextIdx > prevIdx
            ? `HARDER (raise from ${prevDiff} to ${suggestedDifficulty})`
            : nextIdx < prevIdx
            ? `EASIER (lower from ${prevDiff} to ${suggestedDifficulty})`
            : `calibrated strictly at ${suggestedDifficulty}`;
        instructionParts.push(
          `The reviewer requested changing this question's difficulty to be ${direction}. Design a fresh original problem matching ${suggestedDifficulty} rigor (D1=direct formula/1-2 step, D2=standard 2-3 step, D3=non-routine multi-step, D4=multi-concept/subtle traps, D5=deep reasoning/peak pressure).`
        );
      }
      if (typeof difficultySuggestionNote === 'string' && difficultySuggestionNote.trim()) {
        instructionParts.push(`Reviewer note: "${difficultySuggestionNote.trim()}"`);
      }

      const [generated] = await generateSlotsWithGemini(
        paper,
        [effectiveSlot],
        undefined,
        instructionParts.length > 0 ? instructionParts.join(' ') : undefined
      );
      if (!generated) {
        return res.status(500).json({ error: 'Gemini did not return a question for this slot.' });
      }
      if (suggestedDifficulty && validDiffs.includes(suggestedDifficulty)) {
        generated.difficulty = suggestedDifficulty;
      }
      if (typeof difficultySuggestionNote === 'string' && difficultySuggestionNote.trim()) {
        generated.reviewerNotes = difficultySuggestionNote.trim();
      }
      putQuestion(generated);
      await saveStore();

      const finalQ =
        runBlindVerification === true
          ? await verifyAndSaveQuestion(generated, true)
          : generated;
      res.json({ question: finalQ });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : String(err) });
    }
  });

  app.post('/api/questions/:questionId/verify', async (req, res) => {
    try {
      const q = getStore().questions[req.params.questionId];
      if (!q) return res.status(404).json({ error: 'Question not found.' });
      const updated = await verifyAndSaveQuestion(q, true);
      res.json({ question: updated });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : String(err) });
    }
  });

  app.patch('/api/questions/:questionId', async (req, res) => {
    const store = getStore();
    const q = store.questions[req.params.questionId];
    if (!q) return res.status(404).json({ error: 'Question not found.' });

    const { status, difficulty, reviewerNotes } = req.body as {
      status?: VerificationStatus;
      difficulty?: DifficultyLevel;
      reviewerNotes?: string;
    };

    if (status) {
      const validStatuses: VerificationStatus[] = [
        'Generated',
        'Pending verification',
        'Verified',
        'Rejected',
        'Approved for mock test',
      ];
      if (!validStatuses.includes(status)) {
        return res.status(400).json({ error: 'Invalid verification status.' });
      }
      if (status === 'Approved for mock test' && !q.verification?.syllabusValid) {
        return res.status(400).json({ error: 'Cannot approve a question that violates the official JAM 2027 syllabus.' });
      }
      q.status = status;
    }
    if (difficulty && ['D1', 'D2', 'D3', 'D4', 'D5'].includes(difficulty)) {
      q.difficulty = difficulty;
    }
    if (typeof reviewerNotes === 'string') {
      q.reviewerNotes = reviewerNotes;
    }
    q.updatedAt = new Date().toISOString();
    updatePaperReadiness(q.paperId);
    await saveStore();
    res.json({ question: q });
  });

  app.post('/api/papers/:paperId/approve-verified', async (req, res) => {
    const qs = getPaperQuestions(req.params.paperId);
    let approved = 0;
    for (const q of qs) {
      if (q.status === 'Verified' && q.verification?.overallPassed) {
        q.status = 'Approved for mock test';
        q.updatedAt = new Date().toISOString();
        approved++;
      }
    }
    updatePaperReadiness(req.params.paperId);
    await saveStore();
    res.json({ approvedCount: approved, summary: buildPaperSummaries().find((p) => p.id === req.params.paperId) });
  });

  app.get('/api/questions', (req, res) => {
    const { paperId, status, topic, difficulty } = req.query as Record<string, string | undefined>;
    let qs = Object.values(getStore().questions);
    if (paperId && paperId !== 'ALL') qs = qs.filter((q) => q.paperId === paperId);
    if (status && status !== 'ALL') qs = qs.filter((q) => q.status === status);
    if (topic && topic !== 'ALL') qs = qs.filter((q) => q.topic === topic);
    if (difficulty && difficulty !== 'ALL') qs = qs.filter((q) => q.difficulty === difficulty);
    qs.sort((a, b) => a.paperId.localeCompare(b.paperId) || a.slotNumber - b.slotNumber);
    res.json({ questions: qs });
  });

  // ---------------- Live CBT Examination & Scoring Routes ----------------
  app.post('/api/attempts/start', async (req, res) => {
    const { paperId, isPreview } = req.body as { paperId: string; isPreview?: boolean };
    const store = getStore();
    const paper = store.papers.find((p) => p.id === paperId);
    if (!paper) return res.status(404).json({ error: 'Mock paper not found.' });

    const allQs = getPaperQuestions(paper.id);
    const examQs = isPreview
      ? allQs
      : paper.publishStatus === 'Published'
      ? allQs.filter((q) => q.status === 'Approved for mock test')
      : allQs;

    if (examQs.length === 0) {
      return res.status(400).json({
        error: 'This mock paper has no generated questions yet. Open Admin Controls to run a Gemini batch generation job first.',
      });
    }

    const paletteStates: Record<number, PaletteStatus> = {};
    const timeSpentSeconds: Record<number, number> = {};
    const responses: Record<number, QuestionResponse> = {};
    for (const q of examQs) {
      paletteStates[q.slotNumber] = 'not_visited';
      timeSpentSeconds[q.slotNumber] = 0;
      responses[q.slotNumber] = {};
    }
    paletteStates[examQs[0].slotNumber] = 'not_answered';

    const maxMarks = examQs.reduce((s, q) => s + q.marks, 0);
    const durationSeconds = examQs.length === 60 ? EXAM_DURATION_SECONDS : Math.max(900, Math.round((examQs.length / 60) * EXAM_DURATION_SECONDS));

    const attempt: ExamAttempt = {
      id: `ATT-${Date.now()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`,
      paperId: paper.id,
      paperTitle: paper.title,
      isPreview: Boolean(isPreview || paper.publishStatus !== 'Published'),
      status: 'in_progress',
      startedAt: new Date().toISOString(),
      durationSeconds,
      remainingSeconds: durationSeconds,
      totalQuestions: examQs.length,
      maxMarks,
      responses,
      paletteStates,
      timeSpentSeconds,
      lastActiveSlot: examQs[0].slotNumber,
    };

    store.attempts[attempt.id] = attempt;
    await saveStore();

    // STRICTLY strip answer keys and solutions during live exam
    res.status(201).json({
      attempt,
      questions: examQs.map(stripAnswerKeyForLiveExam),
    });
  });

  app.get('/api/attempts/:attemptId', (req, res) => {
    const attempt = getStore().attempts[req.params.attemptId];
    if (!attempt) return res.status(404).json({ error: 'Attempt not found.' });
    const allQs = getPaperQuestions(attempt.paperId);
    const allowedSlots = new Set(Object.keys(attempt.paletteStates).map(Number));
    const examQs = allQs.filter((q) => allowedSlots.has(q.slotNumber));

    if (attempt.status === 'submitted') {
      return res.json({ attempt, questions: [] });
    }
    // Live exam: strip keys and solutions
    res.json({
      attempt,
      questions: examQs.map(stripAnswerKeyForLiveExam),
    });
  });

  app.patch('/api/attempts/:attemptId/autosave', async (req, res) => {
    const store = getStore();
    const attempt = store.attempts[req.params.attemptId];
    if (!attempt) return res.status(404).json({ error: 'Attempt not found.' });
    if (attempt.status === 'submitted') {
      return res.status(409).json({ error: 'Attempt has already been submitted.' });
    }

    const { responses, paletteStates, timeSpentSeconds, remainingSeconds, lastActiveSlot } =
      req.body as Partial<ExamAttempt>;

    if (responses && typeof responses === 'object') attempt.responses = responses;
    if (paletteStates && typeof paletteStates === 'object') attempt.paletteStates = paletteStates;
    if (timeSpentSeconds && typeof timeSpentSeconds === 'object') attempt.timeSpentSeconds = timeSpentSeconds;
    if (typeof remainingSeconds === 'number' && Number.isFinite(remainingSeconds)) {
      attempt.remainingSeconds = Math.max(0, Math.round(remainingSeconds));
    }
    if (typeof lastActiveSlot === 'number') attempt.lastActiveSlot = lastActiveSlot;

    await saveStore();
    res.json({ saved: true, remainingSeconds: attempt.remainingSeconds });
  });

  app.post('/api/attempts/:attemptId/submit', async (req, res) => {
    const store = getStore();
    const attempt = store.attempts[req.params.attemptId];
    if (!attempt) return res.status(404).json({ error: 'Attempt not found.' });
    if (attempt.status === 'submitted') {
      return res.json({ attempt });
    }

    const { responses, paletteStates, timeSpentSeconds, remainingSeconds, autoSubmitted } =
      req.body as Partial<ExamAttempt>;
    if (responses) attempt.responses = responses;
    if (paletteStates) attempt.paletteStates = paletteStates;
    if (timeSpentSeconds) attempt.timeSpentSeconds = timeSpentSeconds;
    if (typeof remainingSeconds === 'number') attempt.remainingSeconds = Math.max(0, Math.round(remainingSeconds));

    const allowedSlots = new Set(Object.keys(attempt.paletteStates).map(Number));
    const examQs = getPaperQuestions(attempt.paperId).filter((q) => allowedSlots.has(q.slotNumber));

    attempt.status = 'submitted';
    attempt.submittedAt = new Date().toISOString();
    attempt.autoSubmitted = Boolean(autoSubmitted);
    attempt.analytics = computeExamAnalytics(attempt, examQs, getTopicPriorityMap());

    await saveStore();
    res.json({ attempt });
  });

  // ---------------- Vite Middleware / Production Static Serving ----------------
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`MathForge AI server running on http://localhost:${PORT}`);
  });
}

createServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
