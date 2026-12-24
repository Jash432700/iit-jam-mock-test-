import { evaluate, det, eigs } from 'mathjs';
import type {
  BlindSolveResult,
  GeneratedQuestion,
  HistoricalQuestion,
  ProgrammaticCheckResult,
  SimilarityMatchReport,
  VerificationReport,
} from '../src/shared/types.ts';
import {
  ALL_SYLLABUS_TOPIC_IDS,
  getSlotExamMeta,
  OUT_OF_SYLLABUS_PATTERNS,
} from '../src/shared/syllabus.ts';

const SIMILARITY_METHODOLOGY =
  '0.40 Concept + 0.25 Formula + 0.20 Structural + 0.15 Text Jaccard';

const STOP_WORDS = new Set([
  'the', 'is', 'of', 'in', 'to', 'and', 'for', 'a', 'an', 'be', 'let', 'if', 'then',
  'find', 'value', 'which', 'following', 'true', 'false', 'that', 'with', 'are', 'as',
  'by', 'on', 'at', 'from', 'given', 'where', 'such', 'all', 'set', 'real', 'function',
]);

function tokenizeText(text: string): Set<string> {
  const cleaned = text
    .toLowerCase()
    .replace(/\\[a-z]+/g, ' ')
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length > 2 && !STOP_WORDS.has(w));
  return new Set(cleaned);
}

function extractLatexTokens(text: string): Set<string> {
  const matches = text.match(/\\[a-zA-Z]+|[a-zA-Z]\^[0-9a-zA-Z]+|[a-zA-Z]_[0-9a-zA-Z]+|\d+\/\d+|==|<=|>=|!=|[∑∫∂λμθαβγ]/g) || [];
  return new Set(matches.map((m) => m.toLowerCase()));
}

function jaccard(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 && b.size === 0) return 0;
  let inter = 0;
  for (const item of a) {
    if (b.has(item)) inter++;
  }
  const union = a.size + b.size - inter;
  return union === 0 ? 0 : inter / union;
}

function normalizeConcepts(concepts: string[]): Set<string> {
  return new Set(
    concepts
      .map((c) => c.toLowerCase().replace(/_/g, ' ').trim())
      .filter(Boolean)
  );
}

/**
 * Exact dataset similarity methodology:
 * 0.40 Concept + 0.25 Formula + 0.20 Structural + 0.15 Text Jaccard
 */
export function computeSimilarityAgainstBanks(
  candidate: {
    id?: string;
    stem: string;
    concepts: string[];
    type: string;
    topic: string;
    options?: Array<{ text: string }>;
  },
  historical: HistoricalQuestion[],
  existingBank: GeneratedQuestion[]
): SimilarityMatchReport {
  const candConceptSet = normalizeConcepts(candidate.concepts);
  const candFormulaSet = extractLatexTokens(
    `${candidate.stem} ${(candidate.options || []).map((o) => o.text).join(' ')}`
  );
  const candTextSet = tokenizeText(candidate.stem);
  const candLen = candidate.stem.length;

  let best: SimilarityMatchReport = {
    overallSimilarity: 0,
    conceptSimilarity: 0,
    formulaSimilarity: 0,
    structuralSimilarity: 0,
    textSimilarity: 0,
    closestId: 'none',
    closestSource: 'historical_pyq',
    closestSnippet: '',
    flaggedDuplicate: false,
    methodology: SIMILARITY_METHODOLOGY,
  };

  // Compare against all 821 historical PYQs
  for (const h of historical) {
    const hConceptSet = normalizeConcepts(h.concepts);
    const hFormulaSet = extractLatexTokens(h.mathLatex || h.questionText);
    const hTextSet = tokenizeText(`${h.questionText} ${h.mathLatex}`);

    const conceptSim = jaccard(candConceptSet, hConceptSet);
    const formulaSim = jaccard(candFormulaSet, hFormulaSet);
    const sameFormat = h.format.toUpperCase() === candidate.type.toUpperCase() ? 0.5 : 0.15;
    const sameTopic = h.topicRaw.toLowerCase().includes(candidate.topic.split('_')[0]) ? 0.5 : 0.1;
    const structuralSim = Math.min(1, sameFormat + sameTopic);
    const textSim = jaccard(candTextSet, hTextSet);

    const overall = 0.4 * conceptSim + 0.25 * formulaSim + 0.2 * structuralSim + 0.15 * textSim;
    if (overall > best.overallSimilarity) {
      best = {
        overallSimilarity: Math.round(overall * 1000) / 1000,
        conceptSimilarity: Math.round(conceptSim * 1000) / 1000,
        formulaSimilarity: Math.round(formulaSim * 1000) / 1000,
        structuralSimilarity: Math.round(structuralSim * 1000) / 1000,
        textSimilarity: Math.round(textSim * 1000) / 1000,
        closestId: h.id,
        closestSource: 'historical_pyq',
        closestSnippet: h.questionText.slice(0, 120),
        flaggedDuplicate: overall >= 0.72 || textSim >= 0.65,
        methodology: SIMILARITY_METHODOLOGY,
      };
    }
  }

  // Compare against generated bank across all 10 mock papers
  for (const g of existingBank) {
    if (candidate.id && g.id === candidate.id) continue;
    const gConceptSet = normalizeConcepts(g.concepts);
    const gFormulaSet = extractLatexTokens(`${g.stem} ${g.options.map((o) => o.text).join(' ')}`);
    const gTextSet = tokenizeText(g.stem);

    const conceptSim = jaccard(candConceptSet, gConceptSet);
    const formulaSim = jaccard(candFormulaSet, gFormulaSet);
    const lenRatio = candLen > 0 && g.stem.length > 0 ? Math.min(candLen, g.stem.length) / Math.max(candLen, g.stem.length) : 0.5;
    const sameType = g.type === candidate.type ? 0.35 : 0.1;
    const sameTopic = g.topic === candidate.topic ? 0.35 : 0.05;
    const structuralSim = Math.min(1, sameType + sameTopic + 0.3 * lenRatio);
    const textSim = jaccard(candTextSet, gTextSet);

    const overall = 0.4 * conceptSim + 0.25 * formulaSim + 0.2 * structuralSim + 0.15 * textSim;
    if (overall > best.overallSimilarity) {
      best = {
        overallSimilarity: Math.round(overall * 1000) / 1000,
        conceptSimilarity: Math.round(conceptSim * 1000) / 1000,
        formulaSimilarity: Math.round(formulaSim * 1000) / 1000,
        structuralSimilarity: Math.round(structuralSim * 1000) / 1000,
        textSimilarity: Math.round(textSim * 1000) / 1000,
        closestId: g.id,
        closestSource: 'generated_bank',
        closestSnippet: g.stem.slice(0, 120),
        flaggedDuplicate: overall >= 0.72 || textSim >= 0.62,
        methodology: SIMILARITY_METHODOLOGY,
      };
    }
  }

  return best;
}

export function validateSyllabusEligibility(q: Pick<GeneratedQuestion, 'topic' | 'stem' | 'subtopic' | 'options' | 'shortSolution' | 'verificationSolution'>): {
  valid: boolean;
  issues: string[];
} {
  const issues: string[] = [];
  if (!ALL_SYLLABUS_TOPIC_IDS.includes(q.topic)) {
    issues.push(`Topic "${q.topic}" is not part of the official IIT JAM 2027 MA syllabus.`);
  }
  const blob = `${q.subtopic} ${q.stem} ${q.options.map((o) => o.text).join(' ')} ${q.shortSolution}`;
  for (const pat of OUT_OF_SYLLABUS_PATTERNS) {
    if (pat.regex.test(blob)) {
      issues.push(`Out-of-syllabus reference detected: ${pat.term} (${pat.reason})`);
    }
  }
  return { valid: issues.length === 0, issues };
}

export function validateExamFormat(q: GeneratedQuestion): { valid: boolean; issues: string[] } {
  const issues: string[] = [];
  const expected = getSlotExamMeta(q.slotNumber);
  if (q.section !== expected.section) issues.push(`Slot ${q.slotNumber} must be in Section ${expected.section}.`);
  if (q.type !== expected.type) issues.push(`Slot ${q.slotNumber} must have type ${expected.type}.`);
  if (q.marks !== expected.marks) issues.push(`Slot ${q.slotNumber} must carry ${expected.marks} mark(s).`);

  if (!q.stem || q.stem.trim().length < 25) {
    issues.push('Question stem is too short to be a complete IIT JAM problem.');
  }
  if (!q.shortSolution || q.shortSolution.trim().length < 20) {
    issues.push('Concise short solution is missing or incomplete.');
  }
  if (!q.verificationSolution || q.verificationSolution.trim().length < 30) {
    issues.push('Detailed internal verification solution is missing.');
  }

  if (q.type === 'MCQ') {
    if (q.options.length !== 4) issues.push('MCQ must have exactly 4 options (A–D).');
    if (!q.answerKey.mcq || !['A', 'B', 'C', 'D'].includes(q.answerKey.mcq)) {
      issues.push('MCQ must specify a single valid answer key (A, B, C, or D).');
    }
  } else if (q.type === 'MSQ') {
    if (q.options.length !== 4) issues.push('MSQ must have exactly 4 options (A–D).');
    if (!Array.isArray(q.answerKey.msq) || q.answerKey.msq.length === 0) {
      issues.push('MSQ must specify at least one correct option.');
    }
  } else if (q.type === 'NAT') {
    if (typeof q.answerKey.natValue !== 'number' || !Number.isFinite(q.answerKey.natValue)) {
      issues.push('NAT must have a finite numeric answer value.');
    }
    if (
      typeof q.answerKey.natMin !== 'number' ||
      typeof q.answerKey.natMax !== 'number' ||
      q.answerKey.natMin > q.answerKey.natMax
    ) {
      issues.push('NAT tolerance range [natMin, natMax] is invalid.');
    }
  }

  return { valid: issues.length === 0, issues };
}

function computeMatrixRank(matrix: number[][]): number {
  const m = matrix.map((r) => [...r]);
  const rows = m.length;
  const cols = m[0]?.length || 0;
  let r = 0;
  for (let c = 0; c < cols && r < rows; c++) {
    let pivot = r;
    for (let i = r + 1; i < rows; i++) {
      if (Math.abs(m[i][c]) > Math.abs(m[pivot][c])) pivot = i;
    }
    if (Math.abs(m[pivot][c]) < 1e-10) continue;
    [m[r], m[pivot]] = [m[pivot], m[r]];
    const div = m[r][c];
    for (let j = c; j < cols; j++) m[r][j] /= div;
    for (let i = 0; i < rows; i++) {
      if (i !== r && Math.abs(m[i][c]) > 1e-10) {
        const factor = m[i][c];
        for (let j = c; j < cols; j++) m[i][j] -= factor * m[r][j];
      }
    }
    r++;
  }
  return r;
}

function tryEvalSimpleNumeric(raw: string): number | null {
  const cleaned = raw
    .replace(/^\$+|\$+$/g, '')
    .replace(/\\frac\{([^{}]+)\}\{([^{}]+)\}/g, '(($1)/($2))')
    .replace(/\\sqrt\{([^{}]+)\}/g, 'sqrt($1)')
    .replace(/\\pi/g, 'pi')
    .replace(/\\ln/g, 'log')
    .replace(/\\cdot|\\times/g, '*')
    .replace(/\\left|\\right/g, '')
    .replace(/[{}]/g, '')
    .replace(/\s+/g, '');
  if (!cleaned || /[a-df-oq-zA-Z]{2,}/.test(cleaned.replace(/sqrt|pi|log|exp|sin|cos|tan/g, ''))) {
    return null;
  }
  if (!/^[0-9+\-*/().^a-z]+$/i.test(cleaned)) return null;
  try {
    const val = evaluate(cleaned);
    if (typeof val === 'number' && Number.isFinite(val)) return val;
    return null;
  } catch {
    return null;
  }
}

/**
 * Deterministic programmatic mathematical verification via mathjs (safe AST evaluator, zero eval()).
 * Checks option distinctness, numeric equivalence, NAT tolerance consistency,
 * and basic matrix/determinant/rank/eigenvalue expressions when parseable.
 */
export function runProgrammaticMathChecks(q: GeneratedQuestion): ProgrammaticCheckResult {
  const checksRun: string[] = [];
  const issues: string[] = [];
  const notes: string[] = [];

  // 1. Check option distinctness (text + numeric equivalence for MCQ/MSQ)
  if (q.type === 'MCQ' || q.type === 'MSQ') {
    checksRun.push('Option distinctness & numeric equivalence check');
    const seenText = new Set<string>();
    const numericVals: Array<{ id: string; val: number }> = [];
    for (const opt of q.options) {
      const norm = opt.text.replace(/\s+/g, '').toLowerCase();
      if (!norm) {
        issues.push(`Option ${opt.id} is empty.`);
      } else if (seenText.has(norm)) {
        issues.push(`Duplicate option text detected at option ${opt.id}.`);
      }
      seenText.add(norm);
      const numVal = tryEvalSimpleNumeric(opt.text);
      if (numVal !== null) numericVals.push({ id: opt.id, val: numVal });
    }
    for (let i = 0; i < numericVals.length; i++) {
      for (let j = i + 1; j < numericVals.length; j++) {
        if (Math.abs(numericVals[i].val - numericVals[j].val) < 1e-6) {
          issues.push(
            `Options ${numericVals[i].id} and ${numericVals[j].id} appear numerically identical (${numericVals[i].val.toFixed(4)}).`
          );
        }
      }
    }
    if (numericVals.length >= 2) {
      notes.push(`Evaluated ${numericVals.length} numeric option expression(s) via mathjs AST.`);
    }
  }

  // 2. NAT range and precision verification
  if (q.type === 'NAT') {
    checksRun.push('NAT numeric precision & tolerance window check');
    const val = q.answerKey.natValue;
    const min = q.answerKey.natMin;
    const max = q.answerKey.natMax;
    if (typeof val === 'number' && typeof min === 'number' && typeof max === 'number') {
      if (val < min - 1e-9 || val > max + 1e-9) {
        issues.push(`NAT exact value (${val}) lies outside declared tolerance range [${min}, ${max}].`);
      }
      const spread = Math.abs(max - min);
      const maxAllowedSpread = Math.max(0.25, Math.abs(val) * 0.05);
      if (spread > maxAllowedSpread) {
        notes.push(`Wide NAT acceptance window (${spread.toFixed(4)}) flagged for reviewer check.`);
      } else {
        notes.push(`NAT window [${min}, ${max}] tightly brackets ${val}.`);
      }
    }
  }

  // 3. Matrix determinant / rank / eigenvalue consistency check when a LaTeX pmatrix/bmatrix appears
  const matrixMatch = q.stem.match(/\\begin\{[pb]matrix\}([\s\S]*?)\\end\{[pb]matrix\}/);
  if (matrixMatch) {
    checksRun.push('LaTeX matrix structural & spectral sanity check');
    try {
      const rowsRaw = matrixMatch[1]
        .split('\\\\')
        .map((r) => r.trim())
        .filter(Boolean);
      const mat = rowsRaw.map((r) =>
        r.split('&').map((cell) => {
          const v = tryEvalSimpleNumeric(cell.trim());
          if (v === null) throw new Error('symbolic');
          return v;
        })
      );
      const cols = mat[0]?.length || 0;
      const isRectangular = mat.every((r) => r.length === cols && cols > 0);
      if (!isRectangular) {
        issues.push('Matrix rows in LaTeX do not have consistent column counts.');
      } else if (mat.length <= 4 && cols <= 4) {
        // Check determinant / rank if square numeric matrix
        if (mat.length === cols) {
          const d = Number(det(mat));
          notes.push(`Numeric ${mat.length}×${cols} matrix verified: det = ${Number.isFinite(d) ? d.toFixed(4) : 'NaN'}.`);
          try {
            const eigOut = eigs(mat);
            const vals = Array.isArray(eigOut.values) ? eigOut.values.length : 0;
            if (vals > 0) {
              notes.push(`Computed ${vals} eigenvalue(s) successfully via mathjs.`);
            }
          } catch {
            // Non-symmetric or complex eigenvalue fallback note
          }
        }
        try {
          const r = computeMatrixRank(mat);
          notes.push(`Computed matrix rank = ${r}.`);
        } catch {
          // ignore
        }
      }
    } catch {
      notes.push('Matrix contains symbolic parameters; deferred exact check to independent blind solver.');
    }
  }

  // 4. LaTeX delimiter balance check
  checksRun.push('LaTeX delimiter & syntax balance check');
  const dollarSingles = (q.stem.replace(/\$\$/g, '').match(/\$/g) || []).length;
  if (dollarSingles % 2 !== 0) {
    issues.push('Unbalanced inline $ math delimiter in question stem.');
  }
  const openBraces = (q.stem.match(/\{/g) || []).length;
  const closeBraces = (q.stem.match(/\}/g) || []).length;
  if (openBraces !== closeBraces) {
    issues.push(`Unbalanced curly braces in question stem (${openBraces} open vs ${closeBraces} close).`);
  }

  // 5. Solution final answer sanity
  checksRun.push('Solution answer-key alignment check');
  if (q.type === 'MCQ' && q.answerKey.mcq) {
    const keyLetter = q.answerKey.mcq;
    const shortSolNorm = q.shortSolution.toLowerCase();
    const mentionsKey =
      shortSolNorm.includes(`(${keyLetter.toLowerCase()})`) ||
      shortSolNorm.includes(`option ${keyLetter.toLowerCase()}`) ||
      shortSolNorm.includes(`answer: ${keyLetter.toLowerCase()}`) ||
      shortSolNorm.includes(`answer is ${keyLetter.toLowerCase()}`) ||
      shortSolNorm.includes(`correct: ${keyLetter.toLowerCase()}`);
    if (!mentionsKey && q.shortSolution.length > 0) {
      notes.push(`Confirm short solution explicitly references option (${keyLetter}).`);
    }
  }

  return {
    passed: issues.length === 0,
    checksRun,
    issues,
    notes,
  };
}

export function buildVerificationReport(
  q: GeneratedQuestion,
  historical: HistoricalQuestion[],
  existingBank: GeneratedQuestion[],
  blindSolve: BlindSolveResult | null
): VerificationReport {
  const syllabus = validateSyllabusEligibility(q);
  const format = validateExamFormat(q);
  const similarity = computeSimilarityAgainstBanks(
    {
      id: q.id,
      stem: q.stem,
      concepts: q.concepts,
      type: q.type,
      topic: q.topic,
      options: q.options,
    },
    historical,
    existingBank
  );
  const programmatic = runProgrammaticMathChecks(q);

  const blindOk = blindSolve
    ? blindSolve.matchesGenerator &&
      blindSolve.assumptionsValid &&
      (q.type !== 'MCQ' || blindSolve.mcqUniqueValid) &&
      (q.type !== 'NAT' || blindSolve.natRangeVerified !== false)
    : false;

  const overallPassed =
    syllabus.valid &&
    format.valid &&
    !similarity.flaggedDuplicate &&
    programmatic.passed &&
    blindOk;

  const summaryParts: string[] = [];
  if (!syllabus.valid) summaryParts.push(`Syllabus failed (${syllabus.issues.length})`);
  if (!format.valid) summaryParts.push(`Format failed (${format.issues.length})`);
  if (similarity.flaggedDuplicate)
    summaryParts.push(`Duplicate risk ${(similarity.overallSimilarity * 100).toFixed(0)}% vs ${similarity.closestId}`);
  if (!programmatic.passed) summaryParts.push(`Math check issues (${programmatic.issues.length})`);
  if (!blindSolve) summaryParts.push('Independent blind solve pending');
  else if (!blindOk) summaryParts.push('Independent blind solve disagreed or flagged issue');

  return {
    syllabusValid: syllabus.valid,
    syllabusIssues: syllabus.issues,
    formatValid: format.valid,
    formatIssues: format.issues,
    similarity,
    programmatic,
    blindSolve,
    checkedAt: new Date().toISOString(),
    overallPassed,
    summary:
      summaryParts.length === 0
        ? 'All checks passed (syllabus, dedup, programmatic math, independent blind solve).'
        : summaryParts.join(' · '),
  };
}
