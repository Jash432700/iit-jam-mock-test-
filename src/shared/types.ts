export type SyllabusTopicId =
  | 'real_analysis'
  | 'linear_algebra'
  | 'abstract_algebra'
  | 'multivariable_calculus'
  | 'integral_calculus'
  | 'differential_equations';

export type ExamSection = 'A' | 'B' | 'C';
export type QuestionType = 'MCQ' | 'MSQ' | 'NAT';
export type DifficultyLevel = 'D1' | 'D2' | 'D3' | 'D4' | 'D5';

export type QuestionCategory =
  | 'Conceptual'
  | 'Computational'
  | 'Formula-based'
  | 'Theorem-based'
  | 'Multi-concept'
  | 'Unfamiliar application';

export type VerificationStatus =
  | 'Empty'
  | 'Generated'
  | 'Pending verification'
  | 'Verified'
  | 'Rejected'
  | 'Approved for mock test';

export type PaletteStatus =
  | 'not_visited'
  | 'not_answered'
  | 'answered'
  | 'marked_for_review'
  | 'answered_marked_for_review';

export type PaperPublishStatus = 'Draft' | 'Ready for review' | 'Published';

export interface SyllabusTopicDef {
  id: SyllabusTopicId;
  label: string;
  shortLabel: string;
  officialSection: string;
  subtopics: string[];
  description: string;
}

export interface HistoricalQuestion {
  id: string;
  year: number;
  section: string;
  questionNumber: number;
  format: string;
  marks: number;
  negativeMarking: number;
  topicRaw: string;
  topicLabel: string;
  subtopic: string;
  secondaryTopics: string[];
  concepts: string[];
  template: string;
  questionText: string;
  mathLatex: string;
  difficultyMath: number;
  difficultyPerceived: number;
  difficultyBand: string;
  estimatedSolveMinutes: number;
  estimatedSkipPct: number;
  isBlunderZone: boolean;
}

export interface QuestionFeatureRow {
  questionId: string;
  examYear: number;
  primaryTopic: string;
  secondaryTopics: string[];
  conceptCount: number;
  operationCount: number;
  equationCount: number;
  variableCount: number;
  symbolCount: number;
  functionCount: number;
  matrixCount: number;
  integralCount: number;
  derivativeCount: number;
  summationCount: number;
  limitCount: number;
  inequalityCount: number;
  constraintCount: number;
  conditionCount: number;
  wordCount: number;
  mathNotationDensity: number;
  formulaDensity: number;
  proofRequirement: boolean;
  multiConceptIndicator: boolean;
  overallDifficulty: number;
  conceptualDifficulty: number;
  computationalDifficulty: number;
  algebraicComplexity: number;
  logicalReasoningComplexity: number;
  abstractionLevel: number;
  solutionStages: number;
  calculationBurden: number;
  theoremDependency: number;
  estimatedSolveMinutes: number;
  studentPerceivedDifficulty: number;
  psychologyGap: number;
  negativeMarkRisk: number;
  priorUnfamiliarity: number;
  estimatedSkipPct: number;
  isBlunderZone: boolean;
  format: string;
  subtopic: string;
  methodologyVersion: string;
}

export interface ConceptEvolutionRow {
  conceptId: string;
  conceptLabel: string;
  topicId: string;
  topicLabel: string;
  historicalCount: number;
  totalMarks: number;
  yearsAppearedCount: number;
  recurrenceIntervalAvgYrs: number;
  lastSeenYear: number;
  avgDifficulty: number;
  difficultyTrendSlope: number;
  dominantPatternCategory: string;
  topRelatedConcepts: { label: string; count: number }[];
}

export interface TopicIntelligenceRow {
  topicId: string;
  topicLabel: string;
  priorityTier: string;
  priorityScore: number;
  demandScore: number;
  totalHistoricalQuestions: number;
  totalHistoricalMarks: number;
  yearsPresent: number;
  historicalMarksPct: number;
  frequencyStabilityIndex: number;
  difficultyAdjustedWeight: number;
  questionDiversityIndex: number;
  recent3YrAvgMarksPct: number;
  avgDifficulty: number;
  difficultyStdDev: number;
  difficultySlope: number;
}

export interface YearlyDifficultyRow {
  year: number;
  paperId: string;
  era: string;
  totalQuestions: number;
  totalMarks: number;
  avgDifficulty: number;
  marksWeightedDifficulty: number;
  avgPerceivedDifficulty: number;
  officialCutoffPct: number | null;
  cutoffVerified: boolean;
  blunderZoneCount: number;
  avgSkipPct: number;
  timeCrunchRatio: number;
  easyPct: number;
  moderatePct: number;
  difficultPct: number;
  veryDifficultPct: number;
  estimatedTotalMinutes: number;
}

export interface YearlyTopicRow {
  year: number;
  paperId: string;
  realAnalysisPct: number;
  linearAlgebraPct: number;
  calculusPct: number;
  differentialEquationsPct: number;
  abstractAlgebraPct: number;
  discreteMathPct: number;
  mixedTopicQuestions: number;
}

export interface SimilarityPairRow {
  pairId: string;
  questionIdA: string;
  questionIdB: string;
  yearA: number;
  yearB: number;
  topicA: string;
  topicB: string;
  conceptSimilarity: number;
  formulaSimilarity: number;
  structuralSimilarity: number;
  textSimilarity: number;
  overallSimilarity: number;
  sharedConcepts: string;
  confidenceScore: number;
  methodology: string;
}

export interface ConceptCombinationPair {
  id: string;
  primaryConcept: string;
  secondaryConcept: string;
  primaryTopic: SyllabusTopicId;
  secondaryTopic: SyllabusTopicId;
  coOccurrenceCount: number;
  isCrossTopic: boolean;
  rationale: string;
}

export interface DatasetSummary {
  totalHistoricalQuestions: number;
  totalFeatureRows: number;
  totalConcepts: number;
  totalSimilarityPairs: number;
  featureMethodologyVersion: string;
  similarityMethodology: string;
  yearsCovered: string;
  excludedOutOfSyllabusCount: number;
  excludedNotes: string[];
  baselineWeightsPct: Record<SyllabusTopicId, number>;
  topicIntelligence: TopicIntelligenceRow[];
  yearlyDifficulty: YearlyDifficultyRow[];
  yearlyTopics: YearlyTopicRow[];
  topConcepts: ConceptEvolutionRow[];
  conceptCombinations: ConceptCombinationPair[];
  sampleSimilarityPairs: SimilarityPairRow[];
  syllabusTopics: SyllabusTopicDef[];
}

export interface QuestionOption {
  id: 'A' | 'B' | 'C' | 'D';
  text: string;
}

export interface SimilarityMatchReport {
  overallSimilarity: number;
  conceptSimilarity: number;
  formulaSimilarity: number;
  structuralSimilarity: number;
  textSimilarity: number;
  closestId: string;
  closestSource: 'historical_pyq' | 'generated_bank';
  closestSnippet: string;
  flaggedDuplicate: boolean;
  methodology: string;
}

export interface ProgrammaticCheckResult {
  passed: boolean;
  checksRun: string[];
  issues: string[];
  notes: string[];
}

export interface BlindSolveResult {
  solvedAt: string;
  model: string;
  independentAnswer: string;
  matchesGenerator: boolean;
  mcqUniqueValid: boolean;
  msqOptionAudits?: { optionId: 'A' | 'B' | 'C' | 'D'; isTrue: boolean; reason: string }[];
  natRangeVerified?: boolean;
  assumptionsValid: boolean;
  edgeCasesChecked: string[];
  calibratedDifficulty: DifficultyLevel;
  concisenessOk: boolean;
  detailedProof: string;
  issues: string[];
}

export interface VerificationReport {
  syllabusValid: boolean;
  syllabusIssues: string[];
  formatValid: boolean;
  formatIssues: string[];
  similarity: SimilarityMatchReport;
  programmatic: ProgrammaticCheckResult;
  blindSolve: BlindSolveResult | null;
  checkedAt: string;
  overallPassed: boolean;
  summary: string;
}

export interface QuestionSlotSpec {
  slotNumber: number; // 1..60
  section: ExamSection;
  type: QuestionType;
  marks: 1 | 2;
  negativeMarks: number; // -0.3333, -0.6667, or 0
  targetTopic: SyllabusTopicId;
  targetSubtopic: string;
  targetSecondaryTopic?: SyllabusTopicId;
  targetConcepts: string[];
  targetCategory: QuestionCategory;
  targetDifficulty: DifficultyLevel;
  estimatedMinutes: number;
}

export interface GeneratedQuestion {
  id: string;
  paperId: string;
  slotNumber: number;
  section: ExamSection;
  type: QuestionType;
  marks: 1 | 2;
  negativeMarks: number;
  topic: SyllabusTopicId;
  subtopic: string;
  secondaryTopics: SyllabusTopicId[];
  concepts: string[];
  category: QuestionCategory;
  difficulty: DifficultyLevel;
  estimatedSolveMinutes: number;
  stem: string; // Supports LaTeX ($...$ and $$...$$)
  options: QuestionOption[]; // Empty for NAT
  // Server-guarded during live exam!
  answerKey: {
    mcq?: 'A' | 'B' | 'C' | 'D';
    msq?: Array<'A' | 'B' | 'C' | 'D'>;
    natValue?: number;
    natMin?: number;
    natMax?: number;
  };
  shortSolution: string; // Concise post-exam solution
  verificationSolution: string; // Detailed internal proof
  status: VerificationStatus;
  verification: VerificationReport;
  modelUsed: string;
  generationMode: string;
  batchId?: string;
  createdAt: string;
  updatedAt: string;
  reviewerNotes?: string;
}

export interface ExamQuestionClient {
  id: string;
  paperId: string;
  slotNumber: number;
  section: ExamSection;
  type: QuestionType;
  marks: 1 | 2;
  negativeMarks: number;
  topic: SyllabusTopicId;
  subtopic: string;
  stem: string;
  options: QuestionOption[];
  difficulty?: DifficultyLevel; // Hidden during live exam if desired; omitted in strict exam mode
}

export interface MockPaperProfile {
  id: string;
  index: number;
  code: string;
  title: string;
  personality: string;
  description: string;
  hardTargetOver40: boolean;
  targetTopicWeightsPct: Record<SyllabusTopicId, number>;
  targetDifficultyPct: Record<DifficultyLevel, number>;
  targetCategoryMix: Record<QuestionCategory, number>;
  publishStatus: PaperPublishStatus;
  slots: QuestionSlotSpec[];
  updatedAt: string;
}

export interface MockPaperSummary extends Omit<MockPaperProfile, 'slots'> {
  totalSlots: number;
  generatedCount: number;
  pendingCount: number;
  verifiedCount: number;
  rejectedCount: number;
  approvedCount: number;
  duplicateFlagCount: number;
  isComplete60Approved: boolean;
  activeAttemptId?: string;
  latestScore?: number;
  attemptCount: number;
}

export interface BatchJob {
  id: string;
  paperId: string;
  jobKind?: 'generate' | 'verify';
  status: 'running' | 'completed' | 'completed_with_errors' | 'failed';
  startedAt: string;
  finishedAt?: string;
  totalRequested: number;
  completedCount: number;
  verifiedCount: number;
  rejectedCount: number;
  failedSlots: { slotNumber: number; error: string }[];
  logs: string[];
  currentSlotLabel?: string;
  model: string;
  sectionFilter?: ExamSection | 'ALL';
}

export interface QuestionResponse {
  mcq?: 'A' | 'B' | 'C' | 'D' | null;
  msq?: Array<'A' | 'B' | 'C' | 'D'>;
  nat?: string; // string while typing, e.g. "-3.25"
}

export interface ExamAttempt {
  id: string;
  paperId: string;
  paperTitle: string;
  isPreview: boolean;
  status: 'in_progress' | 'submitted';
  startedAt: string;
  submittedAt?: string;
  durationSeconds: number;
  remainingSeconds: number;
  totalQuestions: number;
  maxMarks: number;
  responses: Record<number, QuestionResponse>; // keyed by slotNumber
  paletteStates: Record<number, PaletteStatus>;
  timeSpentSeconds: Record<number, number>;
  lastActiveSlot: number;
  autoSubmitted?: boolean;
  analytics?: ExamAnalytics;
}

export interface QuestionResultBreakdown {
  slotNumber: number;
  questionId: string;
  section: ExamSection;
  type: QuestionType;
  marks: 1 | 2;
  negativeMarks: number;
  topic: SyllabusTopicId;
  subtopic: string;
  category: QuestionCategory;
  difficulty: DifficultyLevel;
  stem: string;
  options: QuestionOption[];
  userResponse: QuestionResponse;
  correctAnswerDisplay: string;
  outcome: 'correct' | 'incorrect' | 'unattempted';
  marksAwarded: number;
  timeSpentSeconds: number;
  estimatedSolveMinutes: number;
  shortSolution: string;
  diagnosticTag: 'Strong' | 'Conceptual gap' | 'Calculation error' | 'Inefficient selection' | 'Negative-mark trap' | 'Skipped wisely' | 'Missed easy';
}

export interface ExamAnalytics {
  totalScore: number;
  maxMarks: number;
  percentage: number;
  correctCount: number;
  incorrectCount: number;
  unattemptedCount: number;
  accuracyPct: number;
  negativeMarksLost: number;
  totalTimeSpentSeconds: number;
  avgSolveTimeSeconds: number;
  sectionStats: Array<{
    section: ExamSection;
    type: QuestionType;
    attempted: number;
    correct: number;
    incorrect: number;
    unattempted: number;
    score: number;
    maxMarks: number;
    negativeLost: number;
    accuracyPct: number;
  }>;
  topicStats: Array<{
    topic: SyllabusTopicId;
    label: string;
    total: number;
    attempted: number;
    correct: number;
    incorrect: number;
    score: number;
    maxMarks: number;
    accuracyPct: number;
    avgTimeSeconds: number;
  }>;
  difficultyStats: Array<{
    difficulty: DifficultyLevel;
    total: number;
    attempted: number;
    correct: number;
    incorrect: number;
    score: number;
    maxMarks: number;
    accuracyPct: number;
  }>;
  diagnostics: {
    conceptualWeaknesses: string[];
    calculationErrors: string[];
    inefficientSelections: string[];
    negativeMarkAlerts: string[];
  };
  revisionRecommendations: Array<{
    topic: SyllabusTopicId;
    label: string;
    priority: 'High' | 'Medium' | 'Maintain';
    action: string;
    reason: string;
  }>;
  questions: QuestionResultBreakdown[];
}

export interface AppBootstrap {
  dataset: DatasetSummary;
  papers: MockPaperSummary[];
  attempts: Array<{
    id: string;
    paperId: string;
    paperTitle: string;
    isPreview: boolean;
    status: 'in_progress' | 'submitted';
    startedAt: string;
    submittedAt?: string;
    totalQuestions: number;
    maxMarks: number;
    totalScore?: number;
    accuracyPct?: number;
    remainingSeconds: number;
  }>;
  activeJobs: BatchJob[];
  pipelineInfo: {
    model: string;
    mode: string;
    fineTuned: boolean;
    explanation: string;
  };
}
