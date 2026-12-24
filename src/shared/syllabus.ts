import type {
  DifficultyLevel,
  ExamSection,
  QuestionCategory,
  QuestionType,
  SyllabusTopicDef,
  SyllabusTopicId,
} from './types.ts';

/**
 * Official IIT JAM 2027 Mathematics (MA) Syllabus (IIT Kharagpur, https://jam.iitkgp.ac.in/syllabus.html)
 * Strictly enforced by the question generator and syllabus validator.
 */
export const OFFICIAL_SYLLABUS_TOPICS: SyllabusTopicDef[] = [
  {
    id: 'real_analysis',
    label: 'Real Analysis',
    shortLabel: 'Real Analysis',
    officialSection: 'Section 1: Real Analysis',
    description:
      'Sequences and series of real numbers, power series, functions of one real variable, and Riemann integration.',
    subtopics: [
      'Sequences of real numbers (bounded, monotone, Cauchy, Bolzano-Weierstrass)',
      'Series of real numbers (comparison, ratio, root, absolute convergence)',
      'Power series (radius and interval of convergence, term-wise diff/int)',
      'Limits, continuity, and Intermediate Value Property',
      'Differentiation, Rolle theorem, Mean Value Theorem, L Hospital rule',
      'Taylor theorem, Taylor series, maxima and minima (one variable)',
      'Riemann integration, definite integrals, Fundamental Theorem of Calculus',
    ],
  },
  {
    id: 'multivariable_calculus',
    label: 'Multivariable Calculus',
    shortLabel: 'Multivar Calc',
    officialSection: 'Section 2: Multivariable Calculus & Differential Equations',
    description: 'Functions of two or three real variables, partial/total derivatives, and optimization.',
    subtopics: [
      'Limits and continuity of functions of two or three real variables',
      'Partial derivatives and directional derivatives',
      'Total derivative and differentiability in R2/R3',
      'Local maxima, minima, and saddle points (two/three variables)',
      'Constrained extrema and Hessian classification',
    ],
  },
  {
    id: 'integral_calculus',
    label: 'Integral Calculus',
    shortLabel: 'Integral Calc',
    officialSection: 'Section 2: Multivariable Calculus & Differential Equations',
    description:
      'Double and triple integrals, change of order of integration, surface areas and volumes.',
    subtopics: [
      'Double integrals over general regions and polar coordinates',
      'Change of order of integration',
      'Triple integrals in Cartesian, cylindrical, and spherical coordinates',
      'Surface areas using double integrals',
      'Volumes using double and triple integrals',
    ],
  },
  {
    id: 'differential_equations',
    label: 'Differential Equations',
    shortLabel: 'Diff Equations',
    officialSection: 'Section 2: Multivariable Calculus & Differential Equations',
    description:
      'First-order ODEs (exact, Bernoulli, integrating factors, orthogonal trajectories) and second-order linear ODEs.',
    subtopics: [
      'Bernoulli equation and reducible first-order ODEs',
      'Exact differential equations and integrating factors',
      'Orthogonal trajectories',
      'Homogeneous differential equations and separation of variables',
      'Second-order linear ODEs with constant coefficients and IVPs',
      'Method of variation of parameters',
      'Cauchy-Euler equation',
    ],
  },
  {
    id: 'linear_algebra',
    label: 'Linear Algebra',
    shortLabel: 'Linear Algebra',
    officialSection: 'Section 3: Linear Algebra and Algebra',
    description: 'Matrices, systems of linear equations, eigenvalues/eigenvectors, vector spaces, and linear transformations.',
    subtopics: [
      'Systems of linear equations and consistency',
      'Rank, nullity, inverse, and determinant of matrices',
      'Eigenvalues, eigenvectors, trace, characteristic polynomial',
      'Linear independence, basis, and dimension of finite-dimensional vector spaces',
      'Linear transformations and matrix representation',
      'Range space, null space, and Rank-Nullity Theorem',
    ],
  },
  {
    id: 'abstract_algebra',
    label: 'Algebra & Group Theory',
    shortLabel: 'Group Theory',
    officialSection: 'Section 3: Linear Algebra and Algebra',
    description: 'Cyclic, abelian, non-abelian, and permutation groups, normal subgroups, quotient groups, Lagrange theorem, homomorphisms.',
    subtopics: [
      'Cyclic groups and generators',
      'Abelian and non-abelian groups, element orders',
      'Permutation groups (cycles, parity, alternating groups)',
      'Normal subgroups and quotient groups',
      'Lagrange theorem for finite groups',
      'Group homomorphisms, kernel, image, isomorphism theorems',
    ],
  },
];

export const TOPIC_MAP: Record<SyllabusTopicId, SyllabusTopicDef> = OFFICIAL_SYLLABUS_TOPICS.reduce(
  (acc, t) => {
    acc[t.id] = t;
    return acc;
  },
  {} as Record<SyllabusTopicId, SyllabusTopicDef>
);

export const ALL_SYLLABUS_TOPIC_IDS: SyllabusTopicId[] = OFFICIAL_SYLLABUS_TOPICS.map((t) => t.id);

/**
 * Terms that fall OUTSIDE the official IIT JAM 2027 Mathematics (MA) syllabus.
 * Any generated question referencing these concepts is automatically flagged/rejected.
 */
export const OUT_OF_SYLLABUS_PATTERNS: Array<{ term: string; regex: RegExp; reason: string }> = [
  { term: "Green's theorem", regex: /green'?s\s+theorem/i, reason: 'Vector calculus theorem excluded from JAM 2027 MA syllabus.' },
  { term: "Stokes' theorem", regex: /stokes'?\s+theorem/i, reason: 'Vector calculus theorem excluded from JAM 2027 MA syllabus.' },
  { term: 'Divergence theorem', regex: /(gauss\s+)?divergence\s+theorem/i, reason: 'Vector calculus theorem excluded from JAM 2027 MA syllabus.' },
  { term: 'Curl of a vector field', regex: /\bcurl\s*\(/i, reason: 'Vector calculus operator excluded from JAM 2027 MA syllabus.' },
  { term: 'Line integral of vector field', regex: /line\s+integral/i, reason: 'Vector line integrals are outside the JAM 2027 MA syllabus.' },
  { term: 'Laplace transform', regex: /laplace\s+transform/i, reason: 'Laplace transforms are not in the JAM 2027 MA syllabus.' },
  { term: 'Fourier series', regex: /fourier\s+(series|transform)/i, reason: 'Fourier series/transforms are outside the JAM 2027 MA syllabus.' },
  { term: 'Complex contour integral', regex: /(cauchy\s+integral\s+formula|residue\s+theorem|contour\s+integral|analytic\s+function|holomorphic)/i, reason: 'Complex analysis is outside the JAM 2027 MA syllabus.' },
  { term: 'Lebesgue integration', regex: /\blebesgue\b/i, reason: 'Measure theory / Lebesgue integration is outside JAM 2027 MA syllabus.' },
  { term: 'Partial differential equation', regex: /\b(pde|wave\s+equation|heat\s+equation|laplace\s+equation)\b/i, reason: 'PDEs are outside the JAM 2027 MA syllabus.' },
  { term: 'Probability / Random variables', regex: /\b(random\s+variable|probability\s+density|bayes'?\s+theorem|markov\s+chain|variance\s+of\s+x)\b/i, reason: 'Probability & statistics belong to MS, not MA 2027 syllabus.' },
  { term: 'Discrete math / Graph theory', regex: /\b(graph\s+theory|chromatic\s+number|planar\s+graph|boolean\s+algebra|recurrence\s+tree)\b/i, reason: 'Discrete math / graph theory is outside JAM 2027 MA syllabus.' },
  { term: 'Ring / Field theory', regex: /\b(galois|principal\s+ideal\s+domain|ufd|maximal\s+ideal|euclidean\s+domain|polynomial\s+ring\s+quotient)\b/i, reason: 'Ring and field theory are outside the JAM 2027 MA syllabus.' },
  { term: 'Inner product / Spectral theorem', regex: /\b(jordan\s+canonical|singular\s+value\s+decomposition|hermitian\s+spectral|gram[\s-]schmidt)\b/i, reason: 'Advanced matrix decompositions beyond core JAM 2027 MA vector spaces.' },
  { term: 'Uniform convergence of series of functions', regex: /weierstrass\s+m[\s-]test|uniform\s+convergence\s+of\s+series\s+of\s+functions/i, reason: 'Sequences/series of functions (outside power series) are outside JAM 2027 MA syllabus.' },
];

export const EXAM_DURATION_MINUTES = 180;
export const EXAM_DURATION_SECONDS = EXAM_DURATION_MINUTES * 60;
export const EXAM_MAX_MARKS = 100;
export const EXAM_TOTAL_QUESTIONS = 60;

export function getSlotExamMeta(slotNumber: number): {
  section: ExamSection;
  type: QuestionType;
  marks: 1 | 2;
  negativeMarks: number;
} {
  if (slotNumber >= 1 && slotNumber <= 10) {
    return { section: 'A', type: 'MCQ', marks: 1, negativeMarks: -(1 / 3) };
  }
  if (slotNumber >= 11 && slotNumber <= 30) {
    return { section: 'A', type: 'MCQ', marks: 2, negativeMarks: -(2 / 3) };
  }
  if (slotNumber >= 31 && slotNumber <= 40) {
    return { section: 'B', type: 'MSQ', marks: 2, negativeMarks: 0 };
  }
  if (slotNumber >= 41 && slotNumber <= 50) {
    return { section: 'C', type: 'NAT', marks: 1, negativeMarks: 0 };
  }
  return { section: 'C', type: 'NAT', marks: 2, negativeMarks: 0 };
}

export const DIFFICULTY_META: Record<DifficultyLevel, { label: string; shortLabel: string; description: string }> = {
  D1: { label: 'D1 — Easy', shortLabel: 'D1 Easy', description: 'Direct definition, formula, or 1–2 step check.' },
  D2: { label: 'D2 — Moderate', shortLabel: 'D2 Mod', description: 'Standard JAM 2–3 step application or property.' },
  D3: { label: 'D3 — Difficult', shortLabel: 'D3 Diff', description: 'Non-routine theorem application or multi-step computation.' },
  D4: { label: 'D4 — Very Difficult', shortLabel: 'D4 V.Diff', description: 'Multi-concept synthesis, subtle counterexamples, or tight traps.' },
  D5: { label: 'D5 — Advanced', shortLabel: 'D5 Adv', description: 'Deep mathematical reasoning under 180-minute exam pressure.' },
};

export const QUESTION_CATEGORIES: QuestionCategory[] = [
  'Conceptual',
  'Computational',
  'Formula-based',
  'Theorem-based',
  'Multi-concept',
  'Unfamiliar application',
];

export function normalizeWeightsTo100(weights: Record<SyllabusTopicId, number>): Record<SyllabusTopicId, number> {
  const sum = ALL_SYLLABUS_TOPIC_IDS.reduce((s, id) => s + Math.max(0, Number(weights[id]) || 0), 0);
  if (sum <= 0) {
    const even = Math.round((100 / ALL_SYLLABUS_TOPIC_IDS.length) * 100) / 100;
    return ALL_SYLLABUS_TOPIC_IDS.reduce((acc, id) => {
      acc[id] = even;
      return acc;
    }, {} as Record<SyllabusTopicId, number>);
  }
  const normalized = {} as Record<SyllabusTopicId, number>;
  let running = 0;
  ALL_SYLLABUS_TOPIC_IDS.forEach((id, idx) => {
    if (idx === ALL_SYLLABUS_TOPIC_IDS.length - 1) {
      normalized[id] = Math.round((100 - running) * 100) / 100;
    } else {
      const val = Math.round(((Math.max(0, Number(weights[id]) || 0) / sum) * 100) * 100) / 100;
      normalized[id] = val;
      running += val;
    }
  });
  return normalized;
}
