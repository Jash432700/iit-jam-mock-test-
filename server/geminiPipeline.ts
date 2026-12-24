import { GoogleGenAI } from '@google/genai';
import type {
  BatchJob,
  BlindSolveResult,
  DifficultyLevel,
  ExamSection,
  GeneratedQuestion,
  MockPaperProfile,
  QuestionOption,
  QuestionSlotSpec,
} from '../src/shared/types.ts';
import { OFFICIAL_SYLLABUS_TOPICS, TOPIC_MAP } from '../src/shared/syllabus.ts';
import { getFewShotExamples, getLoadedDataset } from './datasetLoader.ts';
import { buildVerificationReport } from './verification.ts';
import {
  getAllQuestions,
  getStore,
  hasRunningJobForPaper,
  putQuestion,
  saveStore,
} from './store.ts';

export const GENERATION_MODEL = 'gemini-helium';

function getClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error(
      'GEMINI_API_KEY is not configured. Configure it in the Settings > Secrets panel.'
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function isDailyQuotaError(msg: string): boolean {
  return /requests per day|per day on free tier|quota.*day|daily quota/i.test(msg);
}

function isFatalQuotaOrAuthError(msg: string): boolean {
  return (
    /authorization error|GEMINI_API_KEY is not configured|API_KEY_INVALID|PERMISSION_DENIED/i.test(msg) ||
    isDailyQuotaError(msg) ||
    /rate limit or quota reached \(429\)/i.test(msg)
  );
}

function formatReadableError(err: unknown): string {
  const msg = err instanceof Error ? err.message : String(err);
  if (/API_KEY_INVALID|400|PERMISSION_DENIED|403/i.test(msg)) {
    return `Gemini API authorization error. Check your API key in Settings > Secrets. (${msg})`;
  }
  if (isDailyQuotaError(msg)) {
    return `Daily Gemini API quota exhausted (429). Upgrade billing or wait for the daily reset before retrying. (${msg})`;
  }
  if (/RESOURCE_EXHAUSTED|429/i.test(msg)) {
    return `Gemini API rate limit or quota reached (429). Retry shortly or select a billing-enabled key in Settings > Secrets. (${msg})`;
  }
  return msg;
}

async function callWithRetry<T>(fn: () => Promise<T>, maxRetries = 2): Promise<T> {
  let lastErr: unknown;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastErr = err;
      const msg = err instanceof Error ? err.message : String(err);
      if (/API_KEY_INVALID|PERMISSION_DENIED/i.test(msg) || isDailyQuotaError(msg)) {
        throw err;
      }
      if (attempt < maxRetries && /429|RESOURCE_EXHAUSTED|503|500|fetch failed|timeout/i.test(msg)) {
        await sleep(1500 * Math.pow(2, attempt));
        continue;
      }
      throw err;
    }
  }
  throw lastErr;
}

interface RawGeneratedItem {
  slotNumber: number;
  stem: string;
  options: Array<{ id: 'A' | 'B' | 'C' | 'D'; text: string }>;
  mcqAnswer?: 'A' | 'B' | 'C' | 'D' | '';
  msqAnswers?: Array<'A' | 'B' | 'C' | 'D'>;
  natValue?: number;
  natMin?: number;
  natMax?: number;
  shortSolution: string;
  verificationSolution: string;
  concepts: string[];
  difficulty: DifficultyLevel;
}

const GENERATED_BATCH_SCHEMA = {
  type: 'object',
  properties: {
    questions: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          slotNumber: { type: 'integer' },
          stem: { type: 'string' },
          options: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                id: { type: 'string', enum: ['A', 'B', 'C', 'D'] },
                text: { type: 'string' },
              },
              required: ['id', 'text'],
            },
          },
          mcqAnswer: { type: 'string' },
          msqAnswers: {
            type: 'array',
            items: { type: 'string', enum: ['A', 'B', 'C', 'D'] },
          },
          natValue: { type: 'number' },
          natMin: { type: 'number' },
          natMax: { type: 'number' },
          shortSolution: { type: 'string' },
          verificationSolution: { type: 'string' },
          concepts: {
            type: 'array',
            items: { type: 'string' },
          },
          difficulty: { type: 'string', enum: ['D1', 'D2', 'D3', 'D4', 'D5'] },
        },
        required: [
          'slotNumber',
          'stem',
          'options',
          'shortSolution',
          'verificationSolution',
          'concepts',
          'difficulty',
        ],
      },
    },
  },
  required: ['questions'],
};

const BLIND_SOLVE_SCHEMA = {
  type: 'object',
  properties: {
    independentAnswer: { type: 'string' },
    matchesGenerator: { type: 'boolean' },
    mcqUniqueValid: { type: 'boolean' },
    msqOptionAudits: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          optionId: { type: 'string', enum: ['A', 'B', 'C', 'D'] },
          isTrue: { type: 'boolean' },
          reason: { type: 'string' },
        },
        required: ['optionId', 'isTrue', 'reason'],
      },
    },
    natRangeVerified: { type: 'boolean' },
    assumptionsValid: { type: 'boolean' },
    edgeCasesChecked: { type: 'array', items: { type: 'string' } },
    calibratedDifficulty: { type: 'string', enum: ['D1', 'D2', 'D3', 'D4', 'D5'] },
    concisenessOk: { type: 'boolean' },
    detailedProof: { type: 'string' },
    issues: { type: 'array', items: { type: 'string' } },
  },
  required: [
    'independentAnswer',
    'matchesGenerator',
    'mcqUniqueValid',
    'assumptionsValid',
    'edgeCasesChecked',
    'calibratedDifficulty',
    'concisenessOk',
    'detailedProof',
    'issues',
  ],
};

const BATCH_BLIND_SOLVE_SCHEMA = {
  type: 'object',
  properties: {
    verifications: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          questionId: { type: 'string' },
          independentAnswer: { type: 'string' },
          matchesGenerator: { type: 'boolean' },
          mcqUniqueValid: { type: 'boolean' },
          msqOptionAudits: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                optionId: { type: 'string', enum: ['A', 'B', 'C', 'D'] },
                isTrue: { type: 'boolean' },
                reason: { type: 'string' },
              },
              required: ['optionId', 'isTrue', 'reason'],
            },
          },
          natRangeVerified: { type: 'boolean' },
          assumptionsValid: { type: 'boolean' },
          edgeCasesChecked: { type: 'array', items: { type: 'string' } },
          calibratedDifficulty: { type: 'string', enum: ['D1', 'D2', 'D3', 'D4', 'D5'] },
          concisenessOk: { type: 'boolean' },
          detailedProof: { type: 'string' },
          issues: { type: 'array', items: { type: 'string' } },
        },
        required: [
          'questionId',
          'independentAnswer',
          'matchesGenerator',
          'mcqUniqueValid',
          'assumptionsValid',
          'edgeCasesChecked',
          'calibratedDifficulty',
          'concisenessOk',
          'detailedProof',
          'issues',
        ],
      },
    },
  },
  required: ['verifications'],
};

function buildSyllabusText(): string {
  return OFFICIAL_SYLLABUS_TOPICS.map(
    (t) => `- ${t.label} (${t.id}): ${t.subtopics.join('; ')}`
  ).join('\n');
}

function normalizeAnswerKey(slot: QuestionSlotSpec, raw: RawGeneratedItem): GeneratedQuestion['answerKey'] {
  if (slot.type === 'MCQ') {
    const pick = String(raw.mcqAnswer || 'A').trim().toUpperCase().slice(0, 1);
    return {
      mcq: (['A', 'B', 'C', 'D'].includes(pick) ? pick : 'A') as 'A' | 'B' | 'C' | 'D',
    };
  }
  if (slot.type === 'MSQ') {
    const arr = Array.isArray(raw.msqAnswers)
      ? (Array.from(
          new Set(raw.msqAnswers.filter((x) => ['A', 'B', 'C', 'D'].includes(x)))
        ).sort() as Array<'A' | 'B' | 'C' | 'D'>)
      : [];
    return { msq: arr.length > 0 ? arr : ['A'] };
  }
  const val = typeof raw.natValue === 'number' && Number.isFinite(raw.natValue) ? Math.round(raw.natValue * 1000) / 1000 : 0;
  const tol = Math.max(0.01, Math.abs(val) * 0.005);
  const min =
    typeof raw.natMin === 'number' && Number.isFinite(raw.natMin) && raw.natMin <= val
      ? raw.natMin
      : Math.round((val - tol) * 1000) / 1000;
  const max =
    typeof raw.natMax === 'number' && Number.isFinite(raw.natMax) && raw.natMax >= val
      ? raw.natMax
      : Math.round((val + tol) * 1000) / 1000;
  return { natValue: val, natMin: min, natMax: max };
}

function formatKeyForBlindCompare(q: GeneratedQuestion): string {
  if (q.type === 'MCQ') return q.answerKey.mcq || '';
  if (q.type === 'MSQ') return (q.answerKey.msq || []).slice().sort().join(',');
  return `${q.answerKey.natValue} (acceptable: [${q.answerKey.natMin}, ${q.answerKey.natMax}])`;
}

export async function generateSlotsWithGemini(
  paper: MockPaperProfile,
  slots: QuestionSlotSpec[],
  batchId?: string,
  extraInstruction?: string
): Promise<GeneratedQuestion[]> {
  const ai = getClient();
  const ds = getLoadedDataset();

  const uniqueTopics = Array.from(new Set(slots.map((s) => s.targetTopic)));
  const fewShotBlock = uniqueTopics
    .map((tid) => {
      const examples = getFewShotExamples(tid, 2);
      if (examples.length === 0) return '';
      return `Historical style anchors for ${TOPIC_MAP[tid].label}:\n` +
        examples
          .map(
            (ex) =>
              `  - [${ex.id}, ${ex.year}, ${ex.format}, diff ${ex.difficulty.toFixed(1)}] ${ex.text} | Math: ${ex.latex}`
          )
          .join('\n');
    })
    .filter(Boolean)
    .join('\n');

  const slotSpecText = slots
    .map((s) => {
      const topicLabel = TOPIC_MAP[s.targetTopic].label;
      return `Slot ${s.slotNumber}: Section ${s.section} | Type: ${s.type} | Marks: ${s.marks} | Negative: ${s.negativeMarks} | Topic: ${topicLabel} (${s.targetTopic}) | Subtopic: ${s.targetSubtopic} | Concepts to blend: ${s.targetConcepts.join(' + ')} | Category: ${s.targetCategory} | Target Difficulty: ${s.targetDifficulty}`;
    })
    .join('\n');

  const systemInstruction = `You are a senior IIT JAM Mathematics (MA) 2027 question-paper setter.
Strict rules:
1. EVERY question must strictly belong to the official IIT JAM 2027 Mathematics (MA) syllabus:
${buildSyllabusText()}
2. ABSOLUTELY EXCLUDE out-of-syllabus material: NO Green's theorem, Stokes' theorem, Divergence theorem, curl/div, vector line integrals, Laplace transforms, Fourier series, complex analysis, Lebesgue measure, PDEs, probability/statistics, discrete math/graph theory, rings/fields/Galois theory, Jordan canonical form, SVD, or Gram-Schmidt.
3. Generate genuinely ORIGINAL, mathematically rigorous problems—never paraphrase or substitute numbers into the historical examples.
4. Use clean LaTeX math wrapped in $...$ for inline formulas and $$...$$ for display equations. Properly escape backslashes in JSON strings.
5. For MCQ: exactly 4 options A, B, C, D with EXACTLY ONE rigorously correct option and realistic distractors. Set mcqAnswer to "A"/"B"/"C"/"D".
6. For MSQ: exactly 4 options A, B, C, D with 1 to 4 correct options (prefer 2 or 3). Set msqAnswers to the exact sorted array of all true options.
7. For NAT: set options to [] (empty array). Give a clean exact numerical answer (natValue) and tight acceptance interval [natMin, natMax] rounded appropriately (e.g. to 2 decimal places).
8. Provide TWO distinct solutions per question:
   - shortSolution: concise student-facing post-exam solution (2–4 sentences: main idea, key theorem/formula, essential step, final answer explicitly stating the option letter for MCQ/MSQ or number for NAT).
   - verificationSolution: detailed internal step-by-step derivation checking all hypotheses, domains, and boundary/edge cases.
9. Return strictly valid JSON matching the provided schema.`;

  const prompt = `Generate ${slots.length} original IIT JAM 2027 Mathematics questions for paper "${paper.code}: ${paper.title}" (${paper.personality}).
Paper description: ${paper.description}
${paper.hardTargetOver40 ? 'IMPORTANT: This is a peak-difficulty benchmark paper where scoring above 40/100 in 180 minutes must be genuinely challenging—avoid trivial plug-in giveaways.' : ''}
${extraInstruction ? `\nREVIEWER DIFFICULTY / REGENERATION INSTRUCTION:\n${extraInstruction}\n` : ''}
Requested slots:
${slotSpecText}

Reference historical style patterns (for structure & rigor only—DO NOT copy or trivially modify):
${fewShotBlock}`;

  const interaction = await callWithRetry(() =>
    ai.interactions.create({
      model: GENERATION_MODEL,
      system_instruction: systemInstruction,
      input: prompt,
      store: false,
      generation_config: {
        thinking_level: 'high',
      },
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: GENERATED_BATCH_SCHEMA,
      },
    })
  );

  const rawText = interaction.output_text?.trim();
  if (!rawText) {
    throw new Error('Gemini returned an empty response while generating questions.');
  }

  let parsed: { questions?: RawGeneratedItem[] };
  try {
    parsed = JSON.parse(rawText);
  } catch (err) {
    throw new Error(`Failed to parse Gemini JSON output: ${err instanceof Error ? err.message : String(err)}`);
  }

  const rawItems = Array.isArray(parsed.questions) ? parsed.questions : [];
  if (rawItems.length === 0) {
    throw new Error('Gemini returned zero questions for the requested batch.');
  }

  const now = new Date().toISOString();
  const created: GeneratedQuestion[] = [];
  const existingBank = getAllQuestions();

  for (const slot of slots) {
    const raw = rawItems.find((item) => item.slotNumber === slot.slotNumber);
    if (!raw) continue;

    const options: QuestionOption[] =
      slot.type === 'NAT'
        ? []
        : (['A', 'B', 'C', 'D'] as const).map((id) => {
            const found = (raw.options || []).find((o) => o.id === id);
            return { id, text: found?.text?.trim() || '' };
          });

    const qId = `${paper.id}-Q${String(slot.slotNumber).padStart(2, '0')}`;
    const q: GeneratedQuestion = {
      id: qId,
      paperId: paper.id,
      slotNumber: slot.slotNumber,
      section: slot.section,
      type: slot.type,
      marks: slot.marks,
      negativeMarks: slot.negativeMarks,
      topic: slot.targetTopic,
      subtopic: slot.targetSubtopic,
      secondaryTopics: slot.targetSecondaryTopic ? [slot.targetSecondaryTopic] : [],
      concepts: Array.isArray(raw.concepts) && raw.concepts.length > 0 ? raw.concepts : slot.targetConcepts,
      category: slot.targetCategory,
      difficulty: raw.difficulty || slot.targetDifficulty,
      estimatedSolveMinutes: slot.estimatedMinutes,
      stem: String(raw.stem || '').trim(),
      options,
      answerKey: normalizeAnswerKey(slot, raw),
      shortSolution: String(raw.shortSolution || '').trim(),
      verificationSolution: String(raw.verificationSolution || '').trim(),
      status: 'Pending verification',
      verification: null as unknown as GeneratedQuestion['verification'],
      modelUsed: GENERATION_MODEL,
      generationMode: 'Gemini structured generation (feature-conditioned, no fine-tuning)',
      batchId,
      createdAt: now,
      updatedAt: now,
    };

    // Run deterministic Stage 1 + Stage 2 + Stage 4 checks immediately (Pass-2 blind solve follows separately)
    q.verification = buildVerificationReport(
      q,
      ds.questions,
      [...existingBank, ...created],
      null
    );
    created.push(q);
  }

  return created;
}

export async function runBlindSolveVerification(q: GeneratedQuestion): Promise<BlindSolveResult> {
  const ai = getClient();
  const optionsText =
    q.type === 'NAT'
      ? '(Numerical Answer Type — no options)'
      : q.options.map((o) => `(${o.id}) ${o.text}`).join('\n');

  const systemInstruction = `You are an independent IIT JAM Mathematics (MA) 2027 mathematical verifier.
You MUST solve the given problem from scratch, carefully verifying all hypotheses, domains, convergence conditions, edge cases, and arithmetic.
Then compare your independent answer against the proposed answer key provided strictly at the end for audit comparison.
Be ruthless: if an MCQ has 0 or >1 true options, if an MSQ option's truth value disagrees, if a NAT numeric answer falls outside tolerance, or if any hypothesis is missing, mark matchesGenerator=false and record the exact issue in issues[].
Return strictly valid JSON matching the schema.`;

  const prompt = `Solve this ${q.type} (${q.marks} mark) problem independently and audit it:

Topic: ${TOPIC_MAP[q.topic].label} (${q.subtopic})
Question:
${q.stem}

Options:
${optionsText}

---
After completing your independent derivation, compare against:
Proposed Generator Answer Key: ${formatKeyForBlindCompare(q)}
Proposed Concise Solution: ${q.shortSolution}

Verify:
1. Does your independent answer strictly match the proposed answer key?
2. For MCQ: is the correct option strictly unique?
3. For MSQ: provide msqOptionAudits for all four options A, B, C, D.
4. For NAT: is the numerical value inside the acceptable tolerance interval?
5. Are all assumptions mathematically valid and edge cases handled?
6. Is the concise solution accurate and concise?
7. Calibrated difficulty (D1 to D5).`;

  const interaction = await callWithRetry(() =>
    ai.interactions.create({
      model: GENERATION_MODEL,
      system_instruction: systemInstruction,
      input: prompt,
      store: false,
      generation_config: {
        thinking_level: 'high',
      },
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: BLIND_SOLVE_SCHEMA,
      },
    })
  );

  const rawText = interaction.output_text?.trim();
  if (!rawText) {
    throw new Error('Gemini blind verifier returned an empty response.');
  }

  const parsed = JSON.parse(rawText) as Omit<BlindSolveResult, 'solvedAt' | 'model'>;
  return {
    ...parsed,
    solvedAt: new Date().toISOString(),
    model: GENERATION_MODEL,
  };
}

export async function runBatchBlindSolveVerification(
  questions: GeneratedQuestion[]
): Promise<Map<string, BlindSolveResult>> {
  const ai = getClient();
  const blocks = questions
    .map((q) => {
      const optionsText =
        q.type === 'NAT'
          ? '(Numerical Answer Type — no options)'
          : q.options.map((o) => `(${o.id}) ${o.text}`).join(' | ');
      return `[ID: ${q.id}] Q${q.slotNumber} (${q.type}, ${q.marks}m, ${TOPIC_MAP[q.topic].label} / ${q.subtopic})
Stem: ${q.stem}
Options: ${optionsText}
Proposed Answer Key (compare AFTER independent solve): ${formatKeyForBlindCompare(q)}
Proposed Concise Solution: ${q.shortSolution}`;
    })
    .join('\n\n---\n\n');

  const systemInstruction = `You are an independent IIT JAM Mathematics (MA) 2027 mathematical verifier.
You will audit a batch of questions. For EVERY question in the batch:
1. Solve the problem independently from scratch checking all hypotheses, domains, convergence, edge cases, and arithmetic.
2. Compare your independent answer against the proposed answer key strictly after solving.
3. Mark matchesGenerator=false and record exact issues if an MCQ lacks a unique valid option, any MSQ option truth value disagrees, a NAT numeric value falls outside tolerance, or any assumption is flawed.
4. For MSQ questions, include msqOptionAudits for all 4 options A, B, C, D.
5. Return strictly valid JSON matching the schema with one verification entry per questionId.`;

  const prompt = `Independently solve and audit all ${questions.length} IIT JAM Mathematics questions below:\n\n${blocks}`;

  const interaction = await callWithRetry(() =>
    ai.interactions.create({
      model: GENERATION_MODEL,
      system_instruction: systemInstruction,
      input: prompt,
      store: false,
      generation_config: {
        thinking_level: 'high',
      },
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: BATCH_BLIND_SOLVE_SCHEMA,
      },
    })
  );

  const rawText = interaction.output_text?.trim();
  if (!rawText) {
    throw new Error('Gemini batch blind verifier returned an empty response.');
  }

  let parsed: { verifications?: Array<Omit<BlindSolveResult, 'solvedAt' | 'model'> & { questionId: string }> };
  try {
    parsed = JSON.parse(rawText);
  } catch (err) {
    throw new Error(
      `Failed to parse batch verification JSON: ${err instanceof Error ? err.message : String(err)}`
    );
  }

  const now = new Date().toISOString();
  const map = new Map<string, BlindSolveResult>();
  for (const item of parsed.verifications || []) {
    if (!item?.questionId) continue;
    const { questionId, ...rest } = item;
    map.set(questionId, {
      ...rest,
      solvedAt: now,
      model: GENERATION_MODEL,
    });
  }
  return map;
}

export async function verifyAndSaveQuestion(q: GeneratedQuestion, runBlindPass = true): Promise<GeneratedQuestion> {
  const ds = getLoadedDataset();
  const existingBank = getAllQuestions().filter((x) => x.id !== q.id);

  let blindSolve: BlindSolveResult | null = q.verification?.blindSolve || null;
  if (runBlindPass) {
    blindSolve = await runBlindSolveVerification(q);
  }

  q.verification = buildVerificationReport(q, ds.questions, existingBank, blindSolve);
  q.updatedAt = new Date().toISOString();

  if (q.status !== 'Approved for mock test') {
    if (q.verification.overallPassed) {
      q.status = 'Verified';
    } else if (
      !q.verification.syllabusValid ||
      !q.verification.formatValid ||
      q.verification.similarity.flaggedDuplicate ||
      !q.verification.programmatic.passed ||
      (blindSolve && !blindSolve.matchesGenerator)
    ) {
      q.status = 'Rejected';
    } else {
      q.status = 'Pending verification';
    }
  }

  putQuestion(q);
  await saveStore();
  return q;
}

export function startBatchGenerationJob(options: {
  paperId: string;
  sectionFilter?: ExamSection | 'ALL';
  limit?: number;
  overwriteExisting?: boolean;
  runBlindVerification?: boolean;
  specificSlotNumber?: number;
}): BatchJob {
  const store = getStore();
  const paper = store.papers.find((p) => p.id === options.paperId);
  if (!paper) throw new Error(`Mock paper "${options.paperId}" not found.`);
  if (hasRunningJobForPaper(paper.id)) {
    throw new Error(
      `A batch job is already running for ${paper.code}. Wait for it to finish before starting another.`
    );
  }

  const existingBySlot = new Map<number, GeneratedQuestion>();
  for (const q of Object.values(store.questions)) {
    if (q.paperId === paper.id) existingBySlot.set(q.slotNumber, q);
  }

  let targetSlots = paper.slots;
  if (options.specificSlotNumber) {
    targetSlots = targetSlots.filter((s) => s.slotNumber === options.specificSlotNumber);
  } else {
    if (options.sectionFilter && options.sectionFilter !== 'ALL') {
      targetSlots = targetSlots.filter((s) => s.section === options.sectionFilter);
    }
    if (!options.overwriteExisting) {
      targetSlots = targetSlots.filter((s) => !existingBySlot.has(s.slotNumber));
    }
    if (options.limit && options.limit > 0) {
      targetSlots = targetSlots.slice(0, options.limit);
    }
  }

  if (targetSlots.length === 0) {
    throw new Error('No empty slots match the selected criteria. Enable overwrite to regenerate existing slots.');
  }

  const jobId = `GEN-${Date.now()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
  const runBlind = options.runBlindVerification === true;
  const job: BatchJob = {
    id: jobId,
    paperId: paper.id,
    jobKind: 'generate',
    status: 'running',
    startedAt: new Date().toISOString(),
    totalRequested: targetSlots.length,
    completedCount: 0,
    verifiedCount: 0,
    rejectedCount: 0,
    failedSlots: [],
    logs: [
      `Queued ${targetSlots.length} slot(s) for ${paper.code} (${paper.title}) using ${GENERATION_MODEL}${
        runBlind ? ' with inline blind verification.' : ' (generate first; run Verify All afterwards).'
      }`,
    ],
    model: GENERATION_MODEL,
    sectionFilter: options.sectionFilter || 'ALL',
  };

  store.jobs[jobId] = job;
  void saveStore();

  // Execute async batch chunks of 10 slots (6 API calls for all 60 questions)
  const chunkSize = 10;

  (async () => {
    try {
      for (let i = 0; i < targetSlots.length; i += chunkSize) {
        // Stop cleanly if workspace was reset while this job was in flight
        if (!getStore().jobs[jobId]) return;

        const chunk = targetSlots.slice(i, i + chunkSize);
        const label = chunk.map((c) => `Q${c.slotNumber}`).join(', ');
        job.currentSlotLabel = `Generating ${label}`;
        job.logs.push(`Generating batch (${chunk.length} slots): ${label}...`);
        await saveStore();

        let generatedBatch: GeneratedQuestion[] = [];
        try {
          generatedBatch = await generateSlotsWithGemini(paper, chunk, jobId);
        } catch (err) {
          const readable = formatReadableError(err);
          job.logs.push(`Batch error (${label}): ${readable}`);
          for (const slot of chunk) {
            job.failedSlots.push({ slotNumber: slot.slotNumber, error: readable });
          }
          if (!getStore().jobs[jobId]) return;
          await saveStore();
          if (isFatalQuotaOrAuthError(readable)) {
            job.status = 'failed';
            job.finishedAt = new Date().toISOString();
            job.currentSlotLabel = undefined;
            await saveStore();
            return;
          }
          continue;
        }

        if (!getStore().jobs[jobId]) return;

        // Persist generated questions immediately
        for (const q of generatedBatch) {
          putQuestion(q);
          job.completedCount++;
        }

        if (runBlind && generatedBatch.length > 0) {
          job.currentSlotLabel = `Verifying ${label} (batch blind solve + mathjs)`;
          await saveStore();
          try {
            const blindResults = await runBatchBlindSolveVerification(generatedBatch);
            if (!getStore().jobs[jobId]) return;
            const ds = getLoadedDataset();
            for (const q of generatedBatch) {
              const blindSolve = blindResults.get(q.id) || null;
              const existingBank = getAllQuestions().filter((x) => x.id !== q.id);
              q.verification = buildVerificationReport(q, ds.questions, existingBank, blindSolve);
              q.updatedAt = new Date().toISOString();
              if (q.status !== 'Approved for mock test') {
                if (q.verification.overallPassed) {
                  q.status = 'Verified';
                } else if (
                  !q.verification.syllabusValid ||
                  !q.verification.formatValid ||
                  q.verification.similarity.flaggedDuplicate ||
                  !q.verification.programmatic.passed ||
                  (blindSolve && !blindSolve.matchesGenerator)
                ) {
                  q.status = 'Rejected';
                } else {
                  q.status = 'Pending verification';
                }
              }
              putQuestion(q);
              if (q.status === 'Verified' || q.status === 'Approved for mock test') {
                job.verifiedCount++;
              } else {
                job.rejectedCount++;
              }
            }
            job.logs.push(`Verified batch ${label}: ${generatedBatch.length} checked.`);
          } catch (vErr) {
            const vMsg = formatReadableError(vErr);
            job.logs.push(`Batch verification error (${label}): ${vMsg}`);
            if (isFatalQuotaOrAuthError(vMsg)) {
              job.status = 'failed';
              job.finishedAt = new Date().toISOString();
              job.currentSlotLabel = undefined;
              await saveStore();
              return;
            }
          }
          await saveStore();
        } else {
          job.logs.push(`Generated batch ${label} (pending Verify All).`);
          await saveStore();
        }
      }

      if (!getStore().jobs[jobId]) return;
      job.currentSlotLabel = undefined;
      job.finishedAt = new Date().toISOString();
      job.status = job.failedSlots.length > 0 ? 'completed_with_errors' : 'completed';
      job.logs.push(
        `Finished: ${job.completedCount}/${job.totalRequested} generated, ${job.verifiedCount} verified, ${job.rejectedCount} flagged/rejected.`
      );
      await saveStore();
    } catch (fatal) {
      if (!getStore().jobs[jobId]) return;
      job.status = 'failed';
      job.finishedAt = new Date().toISOString();
      job.currentSlotLabel = undefined;
      job.logs.push(`Fatal job error: ${formatReadableError(fatal)}`);
      await saveStore();
    }
  })();

  return job;
}

export function startBatchVerificationJob(options: {
  paperId: string;
  scope?: 'unverified' | 'flagged' | 'all';
}): BatchJob {
  const store = getStore();
  const paper = store.papers.find((p) => p.id === options.paperId);
  if (!paper) throw new Error(`Mock paper "${options.paperId}" not found.`);
  if (hasRunningJobForPaper(paper.id)) {
    throw new Error(
      `A batch job is already running for ${paper.code}. Wait for it to finish before starting verification.`
    );
  }

  const scope = options.scope || 'unverified';
  const paperQuestions = Object.values(store.questions)
    .filter((q) => q.paperId === paper.id)
    .sort((a, b) => a.slotNumber - b.slotNumber);

  const targetQuestions = paperQuestions.filter((q) => {
    if (scope === 'all') return true;
    if (scope === 'flagged') {
      return q.status === 'Rejected' || Boolean(q.verification?.similarity?.flaggedDuplicate);
    }
    return (
      q.status === 'Generated' ||
      q.status === 'Pending verification' ||
      !q.verification?.blindSolve
    );
  });

  if (targetQuestions.length === 0) {
    throw new Error(
      scope === 'unverified'
        ? 'All generated questions in this paper have already been verified. Switch scope to "All generated" to re-verify everything.'
        : 'No questions match the selected verification scope.'
    );
  }

  const jobId = `VER-${Date.now()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
  const job: BatchJob = {
    id: jobId,
    paperId: paper.id,
    jobKind: 'verify',
    status: 'running',
    startedAt: new Date().toISOString(),
    totalRequested: targetQuestions.length,
    completedCount: 0,
    verifiedCount: 0,
    rejectedCount: 0,
    failedSlots: [],
    logs: [
      `Queued batched dual-pass verification for ${targetQuestions.length} question(s) in ${paper.code} (10 questions per Gemini call, scope: ${scope}).`,
    ],
    model: GENERATION_MODEL,
  };

  store.jobs[jobId] = job;
  void saveStore();

  // Verify 10 questions per Gemini blind-solve call (only 6 calls for all 60 questions)
  const verifyChunkSize = 10;
  (async () => {
    try {
      for (let i = 0; i < targetQuestions.length; i += verifyChunkSize) {
        if (!getStore().jobs[jobId]) return;

        const chunk = targetQuestions.slice(i, i + verifyChunkSize);
        const chunkLabel = chunk.map((q) => `Q${q.slotNumber}`).join(', ');
        job.currentSlotLabel = `Verifying ${chunkLabel}`;
        await saveStore();

        let blindResults: Map<string, BlindSolveResult>;
        try {
          blindResults = await runBatchBlindSolveVerification(chunk);
        } catch (err) {
          const readable = formatReadableError(err);
          for (const q of chunk) {
            job.completedCount++;
            job.rejectedCount++;
            job.failedSlots.push({ slotNumber: q.slotNumber, error: readable });
          }
          job.logs.push(`Batch verification error (${chunkLabel}): ${readable}`);
          if (!getStore().jobs[jobId]) return;
          await saveStore();
          if (isFatalQuotaOrAuthError(readable)) {
            job.status = 'failed';
            job.finishedAt = new Date().toISOString();
            job.currentSlotLabel = undefined;
            await saveStore();
            return;
          }
          continue;
        }

        if (!getStore().jobs[jobId]) return;
        const ds = getLoadedDataset();
        for (const orig of chunk) {
          const q = getStore().questions[orig.id] || orig;
          const blindSolve = blindResults.get(q.id) || null;
          const existingBank = getAllQuestions().filter((x) => x.id !== q.id);

          q.verification = buildVerificationReport(q, ds.questions, existingBank, blindSolve);
          q.updatedAt = new Date().toISOString();

          if (!blindSolve) {
            job.rejectedCount++;
            job.failedSlots.push({
              slotNumber: q.slotNumber,
              error: 'Verifier omitted this question in batch response.',
            });
            q.status = 'Pending verification';
            job.logs.push(`Q${q.slotNumber} missing from verifier batch; left pending.`);
          } else if (q.status !== 'Approved for mock test') {
            if (q.verification.overallPassed) {
              q.status = 'Verified';
              job.verifiedCount++;
              job.logs.push(
                `Q${q.slotNumber} verified (${(q.verification.similarity.overallSimilarity * 100).toFixed(0)}% max sim).`
              );
            } else if (
              !q.verification.syllabusValid ||
              !q.verification.formatValid ||
              q.verification.similarity.flaggedDuplicate ||
              !q.verification.programmatic.passed ||
              !blindSolve.matchesGenerator
            ) {
              q.status = 'Rejected';
              job.rejectedCount++;
              job.logs.push(`Q${q.slotNumber} flagged (Rejected): ${q.verification.summary}`);
            } else {
              q.status = 'Pending verification';
              job.rejectedCount++;
              job.logs.push(`Q${q.slotNumber} needs review: ${q.verification.summary}`);
            }
          } else {
            job.verifiedCount++;
            job.logs.push(`Q${q.slotNumber} re-checked (Approved for mock test).`);
          }

          putQuestion(q);
          job.completedCount++;
        }

        await saveStore();
      }

      if (!getStore().jobs[jobId]) return;
      job.currentSlotLabel = undefined;
      job.finishedAt = new Date().toISOString();
      job.status = job.failedSlots.length > 0 ? 'completed_with_errors' : 'completed';
      job.logs.push(
        `Bulk verification complete: ${job.completedCount}/${job.totalRequested} processed, ${job.verifiedCount} verified, ${job.rejectedCount} flagged/rejected.`
      );
      await saveStore();
    } catch (fatal) {
      if (!getStore().jobs[jobId]) return;
      job.status = 'failed';
      job.finishedAt = new Date().toISOString();
      job.currentSlotLabel = undefined;
      job.logs.push(`Fatal verification error: ${formatReadableError(fatal)}`);
      await saveStore();
    }
  })();

  return job;
}

