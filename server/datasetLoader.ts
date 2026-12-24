import fs from 'fs';
import path from 'path';
import type {
  ConceptCombinationPair,
  ConceptEvolutionRow,
  DatasetSummary,
  HistoricalQuestion,
  QuestionFeatureRow,
  SimilarityPairRow,
  SyllabusTopicId,
  TopicIntelligenceRow,
  YearlyDifficultyRow,
  YearlyTopicRow,
} from '../src/shared/types.ts';
import {
  ALL_SYLLABUS_TOPIC_IDS,
  normalizeWeightsTo100,
  OFFICIAL_SYLLABUS_TOPICS,
} from '../src/shared/syllabus.ts';

const DATASET_DIR = path.resolve(process.cwd(), 'public', 'assets', 'aistudio');

const FILES = {
  jsonl: 'jam_math_latex_training_e5b13ded.txt',
  conceptEvolution: 'concept_evolution_94f9c1a3.csv',
  similarity: 'question_similarity_6c4af4e8.csv',
  topicIntel: 'topic_preparation_intelligence_5b15027a.csv',
  yearlyDifficulty: 'yearly_difficulty_analysis_5d578857.csv',
  yearlyTopics: 'yearly_topic_distribution_896c8433.csv',
  features: 'question_features_82ad2939.csv',
};

function parseCsvRows(content: string): Array<Record<string, string>> {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < content.length; i++) {
    const ch = content[i];
    const next = content[i + 1];
    if (inQuotes) {
      if (ch === '"' && next === '"') {
        field += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(field);
      field = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && next === '\n') i++;
      row.push(field);
      if (row.some((cell) => cell.length > 0)) {
        rows.push(row);
      }
      row = [];
      field = '';
    } else {
      field += ch;
    }
  }
  if (field.length > 0 || row.length > 0) {
    row.push(field);
    if (row.some((cell) => cell.length > 0)) rows.push(row);
  }
  if (rows.length < 2) return [];
  const headers = rows[0].map((h) => h.trim().replace(/^\uFEFF/, ''));
  return rows.slice(1).map((r) => {
    const obj: Record<string, string> = {};
    headers.forEach((h, idx) => {
      obj[h] = (r[idx] ?? '').trim();
    });
    return obj;
  });
}

function toNum(v: string | undefined, fallback = 0): number {
  if (!v) return fallback;
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
}

function toBool(v: string | undefined): boolean {
  return String(v || '').toLowerCase() === 'true';
}

function mapRawTopicToSyllabus(topicRaw: string, subtopic = ''): SyllabusTopicId | null {
  const t = topicRaw.toLowerCase();
  const s = subtopic.toLowerCase();
  if (t === 'real_analysis') return 'real_analysis';
  if (t === 'linear_algebra') return 'linear_algebra';
  if (t === 'abstract_algebra' || t === 'group_theory') return 'abstract_algebra';
  if (t === 'differential_equations') return 'differential_equations';
  if (t === 'calculus') {
    if (s.includes('integral') || s.includes('double') || s.includes('triple') || s.includes('volume') || s.includes('area')) {
      return 'integral_calculus';
    }
    return 'multivariable_calculus';
  }
  // discrete_math, prob_stats, etc. are outside official JAM 2027 MA syllabus
  return null;
}

function parseRelatedConcepts(raw: string): { label: string; count: number }[] {
  if (!raw) return [];
  return raw
    .split(';')
    .map((item) => item.trim())
    .filter(Boolean)
    .map((item) => {
      const m = item.match(/^(.+?)\s*\((\d+)\)$/);
      if (m) return { label: m[1].trim(), count: Number(m[2]) };
      return { label: item, count: 1 };
    });
}

export interface LoadedDataset {
  questions: HistoricalQuestion[];
  featuresById: Map<string, QuestionFeatureRow>;
  features: QuestionFeatureRow[];
  concepts: ConceptEvolutionRow[];
  topicIntelligence: TopicIntelligenceRow[];
  yearlyDifficulty: YearlyDifficultyRow[];
  yearlyTopics: YearlyTopicRow[];
  similarityPairs: SimilarityPairRow[];
  conceptCombinations: ConceptCombinationPair[];
  summary: DatasetSummary;
}

let cachedDataset: LoadedDataset | null = null;

export function getLoadedDataset(): LoadedDataset {
  if (cachedDataset) return cachedDataset;

  // 1. Read JSONL historical questions directly (no re-extraction)
  const jsonlPath = path.join(DATASET_DIR, FILES.jsonl);
  const questions: HistoricalQuestion[] = [];
  if (fs.existsSync(jsonlPath)) {
    const rawLines = fs.readFileSync(jsonlPath, 'utf-8').split(/\r?\n/);
    for (const line of rawLines) {
      const trimmed = line.trim();
      if (!trimmed) continue;
      try {
        const rec = JSON.parse(trimmed);
        questions.push({
          id: String(rec.id || ''),
          year: Number(rec.year || 0),
          section: String(rec.section || ''),
          questionNumber: Number(rec.q || rec.question_number || 0),
          format: String(rec.format || 'MCQ'),
          marks: Number(rec.marks || 1),
          negativeMarking: Number(rec.neg ?? rec.negative_marking ?? 0),
          topicRaw: String(rec.primary_topic || rec.topic || rec.topic_id || ''),
          topicLabel: String(rec.primary_topic_label || rec.topic_label || rec.primary_topic || rec.topic || ''),
          subtopic: String(rec.subtopic || ''),
          secondaryTopics: Array.isArray(rec.secondary_topics) ? rec.secondary_topics.map(String) : [],
          concepts: Array.isArray(rec.concepts) ? rec.concepts.map(String) : [],
          template: String(rec.template || ''),
          questionText: String(rec.question_text || ''),
          mathLatex: String(rec.math_latex || rec.math_expr_raw || ''),
          difficultyMath: Number(rec.difficulty_math || 4),
          difficultyPerceived: Number(rec.difficulty_perceived || 4.5),
          difficultyBand: String(rec.difficulty_band || 'moderate'),
          estimatedSolveMinutes: Number(rec.estimated_solve_minutes || 2.5),
          estimatedSkipPct: Number(rec.estimated_skip_pct || 25),
          isBlunderZone: Boolean(rec.is_blunder_zone),
        });
      } catch {
        // Skip malformed line without modifying source data
      }
    }
  }

  // 2. Read pre-extracted features (JAM-FE112-v2.0.0)
  const featuresPath = path.join(DATASET_DIR, FILES.features);
  const features: QuestionFeatureRow[] = [];
  const featuresById = new Map<string, QuestionFeatureRow>();
  if (fs.existsSync(featuresPath)) {
    const rows = parseCsvRows(fs.readFileSync(featuresPath, 'utf-8'));
    for (const r of rows) {
      const f: QuestionFeatureRow = {
        questionId: r.f01_question_id || '',
        examYear: toNum(r.f02_exam_year),
        primaryTopic: r.f08_primary_topic || '',
        secondaryTopics: r.f09_secondary_topics
          ? r.f09_secondary_topics.split(/[;,]/).map((s) => s.trim()).filter(Boolean)
          : [],
        conceptCount: toNum(r.f10_concept_count),
        operationCount: toNum(r.f11_operation_count),
        equationCount: toNum(r.f12_equation_count),
        variableCount: toNum(r.f13_variable_count),
        symbolCount: toNum(r.f14_symbol_count),
        functionCount: toNum(r.f15_function_count),
        matrixCount: toNum(r.f16_matrix_count),
        integralCount: toNum(r.f17_integral_count),
        derivativeCount: toNum(r.f18_derivative_count),
        summationCount: toNum(r.f19_summation_count),
        limitCount: toNum(r.f20_limit_count),
        inequalityCount: toNum(r.f21_inequality_count),
        constraintCount: toNum(r.f22_constraint_count),
        conditionCount: toNum(r.f23_condition_count),
        wordCount: toNum(r.f25_word_count),
        mathNotationDensity: toNum(r.f26_math_notation_density),
        formulaDensity: toNum(r.f27_formula_density),
        proofRequirement: toBool(r.f29_proof_requirement),
        multiConceptIndicator: toBool(r.f30_multi_concept_indicator),
        overallDifficulty: toNum(r.f31_overall_difficulty, 4.2),
        conceptualDifficulty: toNum(r.f32_conceptual_difficulty, 4.2),
        computationalDifficulty: toNum(r.f33_computational_difficulty, 4.2),
        algebraicComplexity: toNum(r.f34_algebraic_complexity, 4),
        logicalReasoningComplexity: toNum(r.f35_logical_reasoning_complexity, 4),
        abstractionLevel: toNum(r.f36_abstraction_level, 4),
        solutionStages: toNum(r.f37_solution_stages, 2),
        calculationBurden: toNum(r.f38_calculation_burden, 4),
        theoremDependency: toNum(r.f39_theorem_dependency, 4),
        estimatedSolveMinutes: toNum(r.f44_estimated_solve_minutes, 2.5),
        studentPerceivedDifficulty: toNum(r.f101_student_perceived_difficulty, 4.8),
        psychologyGap: toNum(r.f102_psychology_gap, 0.5),
        negativeMarkRisk: toNum(r.f104_negative_mark_risk, 0),
        priorUnfamiliarity: toNum(r.f105_prior_unfamiliarity, 4),
        estimatedSkipPct: toNum(r.f106_estimated_skip_pct, 25),
        isBlunderZone: toBool(r.f108_is_blunder_zone),
        format: r.format || '',
        subtopic: r.subtopic || '',
        methodologyVersion: r.methodologyVersion || 'JAM-FE112-v2.0.0',
      };
      features.push(f);
      if (f.questionId) featuresById.set(f.questionId, f);
    }
  }

  // 3. Read concept evolution
  const conceptsPath = path.join(DATASET_DIR, FILES.conceptEvolution);
  const concepts: ConceptEvolutionRow[] = [];
  if (fs.existsSync(conceptsPath)) {
    const rows = parseCsvRows(fs.readFileSync(conceptsPath, 'utf-8'));
    for (const r of rows) {
      concepts.push({
        conceptId: r.concept_id || '',
        conceptLabel: r.concept_label || '',
        topicId: r.topic_id || '',
        topicLabel: r.topic_label || '',
        historicalCount: toNum(r.historical_count),
        totalMarks: toNum(r.total_marks),
        yearsAppearedCount: toNum(r.years_appeared_count),
        recurrenceIntervalAvgYrs: toNum(r.recurrence_interval_avg_yrs),
        lastSeenYear: toNum(r.last_seen_year),
        avgDifficulty: toNum(r.avg_difficulty, 4),
        difficultyTrendSlope: toNum(r.difficulty_trend_slope, 0),
        dominantPatternCategory: r.dominant_pattern_category || 'computation',
        topRelatedConcepts: parseRelatedConcepts(r.top_related_concepts || ''),
      });
    }
  }

  // 4. Read topic preparation intelligence
  const topicIntelPath = path.join(DATASET_DIR, FILES.topicIntel);
  const topicIntelligence: TopicIntelligenceRow[] = [];
  if (fs.existsSync(topicIntelPath)) {
    const rows = parseCsvRows(fs.readFileSync(topicIntelPath, 'utf-8'));
    for (const r of rows) {
      topicIntelligence.push({
        topicId: r.topic_id || '',
        topicLabel: r.topic_label || '',
        priorityTier: r.priority_tier || '',
        priorityScore: toNum(r.f99_preparation_priority_score_not_probability),
        demandScore: toNum(r.f100_historical_topic_demand_score),
        totalHistoricalQuestions: toNum(r.total_historical_questions),
        totalHistoricalMarks: toNum(r.total_historical_marks),
        yearsPresent: toNum(r.years_present),
        historicalMarksPct: toNum(r.f91_historical_marks_contribution_pct),
        frequencyStabilityIndex: toNum(r.f92_frequency_stability_index),
        difficultyAdjustedWeight: toNum(r.f93_difficulty_adjusted_weight),
        questionDiversityIndex: toNum(r.f96_question_diversity_index),
        recent3YrAvgMarksPct: toNum(r.recent_3yr_avg_marks_pct),
        avgDifficulty: toNum(r.avg_difficulty, 4.5),
        difficultyStdDev: toNum(r.difficulty_std_dev, 0.8),
        difficultySlope: toNum(r.difficulty_slope, 0),
      });
    }
  }

  // 5. Read yearly difficulty
  const yearlyDiffPath = path.join(DATASET_DIR, FILES.yearlyDifficulty);
  const yearlyDifficulty: YearlyDifficultyRow[] = [];
  if (fs.existsSync(yearlyDiffPath)) {
    const rows = parseCsvRows(fs.readFileSync(yearlyDiffPath, 'utf-8'));
    for (const r of rows) {
      yearlyDifficulty.push({
        year: toNum(r.year),
        paperId: r.paper_id || '',
        era: r.era || '',
        totalQuestions: toNum(r.total_questions),
        totalMarks: toNum(r.total_marks),
        avgDifficulty: toNum(r.avg_difficulty),
        marksWeightedDifficulty: toNum(r.marks_weighted_difficulty),
        avgPerceivedDifficulty: toNum(r.avg_perceived_difficulty),
        officialCutoffPct: r.official_cutoff_pct ? toNum(r.official_cutoff_pct) : null,
        cutoffVerified: toBool(r.cutoff_verified),
        blunderZoneCount: toNum(r.blunder_zone_count),
        avgSkipPct: toNum(r.avg_skip_pct),
        timeCrunchRatio: toNum(r.time_crunch_ratio),
        easyPct: toNum(r.easy_pct),
        moderatePct: toNum(r.moderate_pct),
        difficultPct: toNum(r.difficult_pct),
        veryDifficultPct: toNum(r.very_difficult_pct),
        estimatedTotalMinutes: toNum(r.estimated_total_minutes),
      });
    }
  }

  // 6. Read yearly topic distribution
  const yearlyTopicPath = path.join(DATASET_DIR, FILES.yearlyTopics);
  const yearlyTopics: YearlyTopicRow[] = [];
  if (fs.existsSync(yearlyTopicPath)) {
    const rows = parseCsvRows(fs.readFileSync(yearlyTopicPath, 'utf-8'));
    for (const r of rows) {
      yearlyTopics.push({
        year: toNum(r.year),
        paperId: r.paper_id || '',
        realAnalysisPct: toNum(r.real_analysis_marks_pct),
        linearAlgebraPct: toNum(r.linear_algebra_marks_pct),
        calculusPct: toNum(r.calculus_marks_pct),
        differentialEquationsPct: toNum(r.differential_equations_marks_pct),
        abstractAlgebraPct: toNum(r.abstract_algebra_marks_pct),
        discreteMathPct: toNum(r.discrete_math_marks_pct),
        mixedTopicQuestions: toNum(r.mixed_topic_questions),
      });
    }
  }

  // 7. Read similarity pairs
  const simPath = path.join(DATASET_DIR, FILES.similarity);
  const similarityPairs: SimilarityPairRow[] = [];
  if (fs.existsSync(simPath)) {
    const rows = parseCsvRows(fs.readFileSync(simPath, 'utf-8'));
    for (const r of rows) {
      similarityPairs.push({
        pairId: r.pair_id || '',
        questionIdA: r.question_id_a || '',
        questionIdB: r.question_id_b || '',
        yearA: toNum(r.year_a),
        yearB: toNum(r.year_b),
        topicA: r.topic_a || '',
        topicB: r.topic_b || '',
        conceptSimilarity: toNum(r.concept_similarity),
        formulaSimilarity: toNum(r.formula_similarity),
        structuralSimilarity: toNum(r.structural_similarity),
        textSimilarity: toNum(r.text_similarity),
        overallSimilarity: toNum(r.overall_similarity),
        sharedConcepts: r.shared_concepts || '',
        confidenceScore: toNum(r.confidence_score),
        methodology: r.methodology || '0.40 Concept + 0.25 Formula + 0.20 Structural + 0.15 Text Jaccard',
      });
    }
  }

  // Compute baseline weights across the 6 OFFICIAL IIT JAM 2027 MA syllabus areas
  // Split legacy `calculus` proportionally between multivariable_calculus and integral_calculus using actual subtopic counts in JSONL
  const rawCalculus = questions.filter((q) => q.topicRaw.toLowerCase() === 'calculus');
  const integralCount = rawCalculus.filter((q) => {
    const s = (q.subtopic + ' ' + q.concepts.join(' ')).toLowerCase();
    return s.includes('integral') || s.includes('double') || s.includes('triple') || s.includes('volume') || s.includes('surface');
  }).length;
  const integralRatio = rawCalculus.length > 0 ? Math.min(0.6, Math.max(0.35, integralCount / rawCalculus.length)) : 0.48;

  const intelById = new Map(topicIntelligence.map((t) => [t.topicId, t]));
  const calcPct = intelById.get('calculus')?.historicalMarksPct ?? 26.82;
  const rawBaseline: Record<SyllabusTopicId, number> = {
    real_analysis: intelById.get('real_analysis')?.historicalMarksPct ?? 27.53,
    linear_algebra: intelById.get('linear_algebra')?.historicalMarksPct ?? 19.59,
    abstract_algebra: intelById.get('abstract_algebra')?.historicalMarksPct ?? 12.65,
    differential_equations: intelById.get('differential_equations')?.historicalMarksPct ?? 13.06,
    multivariable_calculus: Math.round(calcPct * (1 - integralRatio) * 100) / 100,
    integral_calculus: Math.round(calcPct * integralRatio * 100) / 100,
  };
  const baselineWeightsPct = normalizeWeightsTo100(rawBaseline);

  // Build curated + data-driven concept-combination pairs leveraging top_related_concepts
  const conceptLookup = new Map<string, ConceptEvolutionRow>();
  concepts.forEach((c) => conceptLookup.set(c.conceptLabel.toLowerCase(), c));

  const combinationMap = new Map<string, ConceptCombinationPair>();
  const addCombo = (
    pLabel: string,
    sLabel: string,
    pTopic: SyllabusTopicId,
    sTopic: SyllabusTopicId,
    count: number,
    rationale: string
  ) => {
    const key = [pLabel.toLowerCase(), sLabel.toLowerCase()].sort().join('||');
    if (combinationMap.has(key)) return;
    combinationMap.set(key, {
      id: `COMBO-${combinationMap.size + 1}`,
      primaryConcept: pLabel,
      secondaryConcept: sLabel,
      primaryTopic: pTopic,
      secondaryTopic: sTopic,
      coOccurrenceCount: count,
      isCrossTopic: pTopic !== sTopic,
      rationale,
    });
  };

  // Seed meaningful cross-topic & intra-topic JAM 2027 pairs first
  const curatedPairs: Array<[string, string, SyllabusTopicId, SyllabusTopicId, number, string]> = [
    ['eigenvalues', 'characteristic polynomial', 'linear_algebra', 'linear_algebra', 12, 'Relates spectral bounds, Cayley-Hamilton, and polynomial identities.'],
    ['rank-nullity', 'linear transformations', 'linear_algebra', 'linear_algebra', 14, 'Connects kernel/image dimensions with matrix representation on polynomial/matrix spaces.'],
    ['group homomorphism', 'element order', 'abstract_algebra', 'abstract_algebra', 11, 'Uses divisibility of image orders and kernel size constraints.'],
    ['normal subgroups', 'quotient groups', 'abstract_algebra', 'abstract_algebra', 10, 'Combines index arguments with abelian/cyclic quotient structure.'],
    ['Taylor series', 'limits', 'real_analysis', 'real_analysis', 13, 'Higher-order expansions to resolve delicate indeterminate forms.'],
    ['sequences', 'continuity', 'real_analysis', 'real_analysis', 11, 'Sequential characterization of continuity and Cauchy preservation.'],
    ['partial derivatives', 'optimization', 'multivariable_calculus', 'multivariable_calculus', 10, 'Hessian test paired with boundary/constrained extrema reasoning.'],
    ['double integrals', 'change of order', 'integral_calculus', 'integral_calculus', 12, 'Region inversion combined with polar transformation.'],
    ['second-order ODE', 'initial conditions', 'differential_equations', 'differential_equations', 13, 'Wronskian, resonance, and uniqueness constraints on solution curves.'],
    ['Riemann integration', 'power series', 'real_analysis', 'real_analysis', 8, 'Term-wise integration and Fundamental Theorem of Calculus.'],
    ['eigenvalues', 'differential equations', 'linear_algebra', 'differential_equations', 6, 'Characteristic roots and linear operator perspectives on constant-coefficient ODEs.'],
    ['Mean Value Theorem', 'monotonicity', 'real_analysis', 'real_analysis', 9, 'Derives sharp inequalities and counts real roots via Rolle/MVT.'],
    ['permutation groups', 'Lagrange theorem', 'abstract_algebra', 'abstract_algebra', 9, 'Cycle-type counting and subgroup order existence in S_n and A_n.'],
    ['orthogonal trajectories', 'exact ODE', 'differential_equations', 'differential_equations', 7, 'Differentiates curve families and integrates resulting exact differential forms.'],
    ['triple integrals', 'volume', 'integral_calculus', 'integral_calculus', 10, 'Spherical/cylindrical bounds for solids of intersection.'],
    ['differentiability in R2', 'directional derivative', 'multivariable_calculus', 'multivariable_calculus', 9, 'Distinguishes existence of directional derivatives from total differentiability.'],
    ['Cauchy-Euler ODE', 'Taylor series', 'differential_equations', 'real_analysis', 5, 'Connects Frobenius-type power-law solutions with local asymptotic limits.'],
    ['matrix rank', 'system consistency', 'linear_algebra', 'linear_algebra', 11, 'Parameter-dependent linear systems with augmented-matrix rank analysis.'],
  ];
  for (const [a, b, ta, tb, c, r] of curatedPairs) {
    addCombo(a, b, ta, tb, c, r);
  }

  // Augment with top co-occurring pairs directly from concept_evolution.csv
  for (const row of concepts.slice(0, 60)) {
    const pTopic = mapRawTopicToSyllabus(row.topicId);
    if (!pTopic) continue;
    for (const rel of row.topRelatedConcepts.slice(0, 2)) {
      if (rel.count < 3) continue;
      const relRow = conceptLookup.get(rel.label.toLowerCase());
      const sTopic = relRow ? mapRawTopicToSyllabus(relRow.topicId) ?? pTopic : pTopic;
      // Avoid out-of-syllabus terms
      const combined = `${row.conceptLabel} ${rel.label}`.toLowerCase();
      if (/stokes|green|divergence|curl|laplace|fourier|graph|bayes|random/.test(combined)) continue;
      addCombo(
        row.conceptLabel,
        rel.label,
        pTopic,
        sTopic,
        rel.count,
        `Observed together ${rel.count} times in historical IIT JAM records.`
      );
    }
  }

  const excludedQs = questions.filter((q) => mapRawTopicToSyllabus(q.topicRaw, q.subtopic) === null);
  const vectorCalcCount = questions.filter((q) => {
    const txt = `${q.subtopic} ${q.concepts.join(' ')} ${q.questionText}`.toLowerCase();
    return /green|stokes|divergence\s+theorem|curl|line\s+integral/.test(txt);
  }).length;

  const years = Array.from(new Set(questions.map((q) => q.year).filter(Boolean))).sort((a, b) => a - b);
  const yearsCovered = years.length > 0 ? `${years[0]}–${years[years.length - 1]}` : '2012–2026';

  const summary: DatasetSummary = {
    totalHistoricalQuestions: questions.length,
    totalFeatureRows: features.length,
    totalConcepts: concepts.length,
    totalSimilarityPairs: similarityPairs.length,
    featureMethodologyVersion: features[0]?.methodologyVersion || 'JAM-FE112-v2.0.0',
    similarityMethodology:
      similarityPairs[0]?.methodology ||
      '0.40 Concept + 0.25 Formula + 0.20 Structural + 0.15 Text Jaccard',
    yearsCovered,
    excludedOutOfSyllabusCount: excludedQs.length + vectorCalcCount,
    excludedNotes: [
      `Excluded ${excludedQs.length} discrete_math/prob_stats legacy record(s) from mock generation.`,
      `Flagged ${vectorCalcCount} historical vector-calculus theorem item(s) outside the official IIT JAM 2027 MA syllabus.`,
      'Legacy "calculus" historical marks share is proportionally split across Multivariable Calculus and Integral Calculus using actual subtopic counts.',
    ],
    baselineWeightsPct,
    topicIntelligence,
    yearlyDifficulty,
    yearlyTopics,
    topConcepts: concepts.slice(0, 40),
    conceptCombinations: Array.from(combinationMap.values()).slice(0, 45),
    sampleSimilarityPairs: similarityPairs.slice(0, 35),
    syllabusTopics: OFFICIAL_SYLLABUS_TOPICS,
  };

  cachedDataset = {
    questions,
    featuresById,
    features,
    concepts,
    topicIntelligence,
    yearlyDifficulty,
    yearlyTopics,
    similarityPairs,
    conceptCombinations: Array.from(combinationMap.values()),
    summary,
  };

  return cachedDataset;
}

export function getFewShotExamples(
  topic: SyllabusTopicId,
  limit = 3
): Array<{ id: string; year: number; format: string; text: string; latex: string; difficulty: number; concepts: string[] }> {
  const ds = getLoadedDataset();
  const candidates = ds.questions.filter((q) => {
    const mapped = mapRawTopicToSyllabus(q.topicRaw, q.subtopic);
    if (mapped !== topic) return false;
    const blob = `${q.questionText} ${q.subtopic} ${q.concepts.join(' ')}`.toLowerCase();
    if (/green|stokes|divergence\s+theorem|curl|line\s+integral|fourier|laplace/.test(blob)) return false;
    return q.questionText.length > 20;
  });
  // Spread across years deterministically
  const sorted = [...candidates].sort((a, b) => b.year - a.year);
  const picked: typeof candidates = [];
  const step = Math.max(1, Math.floor(sorted.length / Math.max(1, limit)));
  for (let i = 0; i < sorted.length && picked.length < limit; i += step) {
    picked.push(sorted[i]);
  }
  return picked.map((q) => ({
    id: q.id,
    year: q.year,
    format: q.format,
    text: q.questionText,
    latex: q.mathLatex,
    difficulty: q.difficultyMath,
    concepts: q.concepts,
  }));
}

export function getBaselineWeights(): Record<SyllabusTopicId, number> {
  return { ...getLoadedDataset().summary.baselineWeightsPct };
}

export function getValidTopicIds(): SyllabusTopicId[] {
  return [...ALL_SYLLABUS_TOPIC_IDS];
}
