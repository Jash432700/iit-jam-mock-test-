import type {
  DifficultyLevel,
  ExamAnalytics,
  ExamAttempt,
  ExamSection,
  GeneratedQuestion,
  QuestionResponse,
  QuestionResultBreakdown,
  SyllabusTopicId,
} from '../src/shared/types.ts';
import { TOPIC_MAP } from '../src/shared/syllabus.ts';

function formatCorrectAnswer(q: GeneratedQuestion): string {
  if (q.type === 'MCQ') return q.answerKey.mcq || '—';
  if (q.type === 'MSQ') return (q.answerKey.msq || []).slice().sort().join(', ') || '—';
  if (q.type === 'NAT') {
    const val = q.answerKey.natValue;
    const min = q.answerKey.natMin;
    const max = q.answerKey.natMax;
    if (typeof val !== 'number') return '—';
    if (typeof min === 'number' && typeof max === 'number' && Math.abs(max - min) > 1e-6) {
      return `${val} (range ${min} to ${max})`;
    }
    return String(val);
  }
  return '—';
}

function isAttempted(q: GeneratedQuestion, r: QuestionResponse | undefined): boolean {
  if (!r) return false;
  if (q.type === 'MCQ') return Boolean(r.mcq);
  if (q.type === 'MSQ') return Array.isArray(r.msq) && r.msq.length > 0;
  if (q.type === 'NAT') return typeof r.nat === 'string' && r.nat.trim() !== '';
  return false;
}

function evaluateResponse(
  q: GeneratedQuestion,
  r: QuestionResponse | undefined
): { outcome: 'correct' | 'incorrect' | 'unattempted'; marksAwarded: number } {
  if (!isAttempted(q, r)) {
    return { outcome: 'unattempted', marksAwarded: 0 };
  }

  if (q.type === 'MCQ') {
    if (r!.mcq === q.answerKey.mcq) {
      return { outcome: 'correct', marksAwarded: q.marks };
    }
    return { outcome: 'incorrect', marksAwarded: q.negativeMarks }; // -1/3 or -2/3
  }

  if (q.type === 'MSQ') {
    const userSet = Array.from(new Set(r!.msq || [])).sort().join(',');
    const keySet = Array.from(new Set(q.answerKey.msq || [])).sort().join(',');
    // Zero partial marking, zero negative marking
    if (userSet === keySet && keySet.length > 0) {
      return { outcome: 'correct', marksAwarded: q.marks };
    }
    return { outcome: 'incorrect', marksAwarded: 0 };
  }

  // NAT: zero negative marking
  const parsed = Number(String(r!.nat || '').trim());
  if (!Number.isFinite(parsed)) {
    return { outcome: 'incorrect', marksAwarded: 0 };
  }
  const min = q.answerKey.natMin ?? (q.answerKey.natValue ?? 0) - 0.01;
  const max = q.answerKey.natMax ?? (q.answerKey.natValue ?? 0) + 0.01;
  if (parsed >= min - 1e-6 && parsed <= max + 1e-6) {
    return { outcome: 'correct', marksAwarded: q.marks };
  }
  return { outcome: 'incorrect', marksAwarded: 0 };
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

export function computeExamAnalytics(
  attempt: ExamAttempt,
  questions: GeneratedQuestion[],
  topicPriorityById: Map<string, number>
): ExamAnalytics {
  const ordered = [...questions].sort((a, b) => a.slotNumber - b.slotNumber);
  const breakdowns: QuestionResultBreakdown[] = [];

  let totalScore = 0;
  let maxMarks = 0;
  let correctCount = 0;
  let incorrectCount = 0;
  let unattemptedCount = 0;
  let negativeMarksLost = 0;
  let totalTimeSpentSeconds = 0;

  const conceptualWeaknesses: string[] = [];
  const calculationErrors: string[] = [];
  const inefficientSelections: string[] = [];
  const negativeMarkAlerts: string[] = [];

  for (const q of ordered) {
    const resp = attempt.responses[q.slotNumber] || {};
    const timeSec = attempt.timeSpentSeconds[q.slotNumber] || 0;
    const { outcome, marksAwarded } = evaluateResponse(q, resp);

    totalScore += marksAwarded;
    maxMarks += q.marks;
    totalTimeSpentSeconds += timeSec;

    if (outcome === 'correct') correctCount++;
    else if (outcome === 'incorrect') {
      incorrectCount++;
      if (marksAwarded < 0) negativeMarksLost += Math.abs(marksAwarded);
    } else {
      unattemptedCount++;
    }

    const estSec = Math.max(60, q.estimatedSolveMinutes * 60);
    let diagnosticTag: QuestionResultBreakdown['diagnosticTag'] = 'Strong';
    if (outcome === 'correct') {
      diagnosticTag = timeSec > estSec * 1.9 ? 'Inefficient selection' : 'Strong';
      if (timeSec > estSec * 1.9) {
        inefficientSelections.push(
          `Q${q.slotNumber} (${TOPIC_MAP[q.topic]?.shortLabel || q.topic}): solved correctly in ${Math.round(timeSec / 60)}m vs ${q.estimatedSolveMinutes.toFixed(1)}m target.`
        );
      }
    } else if (outcome === 'incorrect') {
      if (q.section === 'A' && timeSec < 75) {
        diagnosticTag = 'Negative-mark trap';
        negativeMarkAlerts.push(
          `Q${q.slotNumber} (${TOPIC_MAP[q.topic]?.shortLabel || q.topic}): rapid wrong guess (${timeSec}s) cost ${Math.abs(q.negativeMarks).toFixed(2)} marks.`
        );
      } else if (q.category === 'Computational' || q.type === 'NAT') {
        diagnosticTag = 'Calculation error';
        calculationErrors.push(
          `Q${q.slotNumber} (${q.subtopic}): check arithmetic, sign, or numerical precision.`
        );
      } else {
        diagnosticTag = 'Conceptual gap';
        conceptualWeaknesses.push(
          `Q${q.slotNumber} (${TOPIC_MAP[q.topic]?.shortLabel || q.topic} · ${q.subtopic}): review core theorem/counterexample.`
        );
      }
    } else {
      if (timeSec > estSec * 1.4) {
        diagnosticTag = 'Inefficient selection';
        inefficientSelections.push(
          `Q${q.slotNumber} (${TOPIC_MAP[q.topic]?.shortLabel || q.topic}): spent ${Math.round(timeSec / 60)}m then left unattempted.`
        );
      } else if (q.difficulty === 'D1' || q.difficulty === 'D2') {
        diagnosticTag = 'Missed easy';
      } else {
        diagnosticTag = 'Skipped wisely';
      }
    }

    breakdowns.push({
      slotNumber: q.slotNumber,
      questionId: q.id,
      section: q.section,
      type: q.type,
      marks: q.marks,
      negativeMarks: q.negativeMarks,
      topic: q.topic,
      subtopic: q.subtopic,
      category: q.category,
      difficulty: q.difficulty,
      stem: q.stem,
      options: q.options,
      userResponse: resp,
      correctAnswerDisplay: formatCorrectAnswer(q),
      outcome,
      marksAwarded: round2(marksAwarded),
      timeSpentSeconds: timeSec,
      estimatedSolveMinutes: q.estimatedSolveMinutes,
      shortSolution: q.shortSolution,
      diagnosticTag,
    });
  }

  const attempted = correctCount + incorrectCount;
  const accuracyPct = attempted > 0 ? round2((correctCount / attempted) * 100) : 0;
  const avgSolveTimeSeconds = attempted > 0 ? Math.round(totalTimeSpentSeconds / attempted) : 0;

  // Section-wise stats
  const sectionStats = (['A', 'B', 'C'] as ExamSection[]).map((sec) => {
    const rows = breakdowns.filter((b) => b.section === sec);
    const sAtt = rows.filter((b) => b.outcome !== 'unattempted').length;
    const sCor = rows.filter((b) => b.outcome === 'correct').length;
    const sInc = rows.filter((b) => b.outcome === 'incorrect').length;
    const sUn = rows.filter((b) => b.outcome === 'unattempted').length;
    const sScore = round2(rows.reduce((sum, b) => sum + b.marksAwarded, 0));
    const sMax = rows.reduce((sum, b) => sum + b.marks, 0);
    const sNeg = round2(
      rows.filter((b) => b.marksAwarded < 0).reduce((sum, b) => sum + Math.abs(b.marksAwarded), 0)
    );
    return {
      section: sec,
      type: (sec === 'A' ? 'MCQ' : sec === 'B' ? 'MSQ' : 'NAT') as 'MCQ' | 'MSQ' | 'NAT',
      attempted: sAtt,
      correct: sCor,
      incorrect: sInc,
      unattempted: sUn,
      score: sScore,
      maxMarks: sMax,
      negativeLost: sNeg,
      accuracyPct: sAtt > 0 ? round2((sCor / sAtt) * 100) : 0,
    };
  });

  // Topic-wise stats
  const topicIds = Array.from(new Set(breakdowns.map((b) => b.topic))) as SyllabusTopicId[];
  const topicStats = topicIds
    .map((tid) => {
      const rows = breakdowns.filter((b) => b.topic === tid);
      const tAtt = rows.filter((b) => b.outcome !== 'unattempted').length;
      const tCor = rows.filter((b) => b.outcome === 'correct').length;
      const tInc = rows.filter((b) => b.outcome === 'incorrect').length;
      const tScore = round2(rows.reduce((sum, b) => sum + b.marksAwarded, 0));
      const tMax = rows.reduce((sum, b) => sum + b.marks, 0);
      const tTime = rows.reduce((sum, b) => sum + b.timeSpentSeconds, 0);
      return {
        topic: tid,
        label: TOPIC_MAP[tid]?.label || tid,
        total: rows.length,
        attempted: tAtt,
        correct: tCor,
        incorrect: tInc,
        score: tScore,
        maxMarks: tMax,
        accuracyPct: tAtt > 0 ? round2((tCor / tAtt) * 100) : 0,
        avgTimeSeconds: rows.length > 0 ? Math.round(tTime / rows.length) : 0,
      };
    })
    .sort((a, b) => b.maxMarks - a.maxMarks);

  // Difficulty-wise stats (D1–D5)
  const difficultyStats = (['D1', 'D2', 'D3', 'D4', 'D5'] as DifficultyLevel[]).map((d) => {
    const rows = breakdowns.filter((b) => b.difficulty === d);
    const dAtt = rows.filter((b) => b.outcome !== 'unattempted').length;
    const dCor = rows.filter((b) => b.outcome === 'correct').length;
    const dInc = rows.filter((b) => b.outcome === 'incorrect').length;
    return {
      difficulty: d,
      total: rows.length,
      attempted: dAtt,
      correct: dCor,
      incorrect: dInc,
      score: round2(rows.reduce((s, b) => s + b.marksAwarded, 0)),
      maxMarks: rows.reduce((s, b) => s + b.marks, 0),
      accuracyPct: dAtt > 0 ? round2((dCor / dAtt) * 100) : 0,
    };
  });

  // Personalized revision recommendations grounded in historical priority + current score
  const revisionRecommendations = topicStats
    .map((ts) => {
      const scorePct = ts.maxMarks > 0 ? (ts.score / ts.maxMarks) * 100 : 0;
      const histPriority =
        topicPriorityById.get(ts.topic) ??
        (ts.topic === 'multivariable_calculus' || ts.topic === 'integral_calculus'
          ? topicPriorityById.get('calculus') ?? 75
          : 60);
      let priority: 'High' | 'Medium' | 'Maintain' = 'Maintain';
      let action = 'Keep practicing timed mixed sets to preserve speed and accuracy.';
      let reason = `Scored ${ts.score}/${ts.maxMarks} (${ts.accuracyPct}% accuracy) · Historical priority ${histPriority.toFixed(1)}.`;

      if (scorePct < 40 && histPriority >= 70) {
        priority = 'High';
        action = 'Rebuild core theorems, solve 15–20 D2–D3 problems, and drill negative-mark discipline.';
        reason = `High-weightage area (priority ${histPriority.toFixed(1)}) with low current yield (${ts.score}/${ts.maxMarks}).`;
      } else if (scorePct < 55) {
        priority = 'Medium';
        action = 'Review missed subtopics and short solutions; focus on eliminating calculation slips.';
        reason = `Moderate gap (${ts.score}/${ts.maxMarks}, ${ts.accuracyPct}% accuracy).`;
      }
      return {
        topic: ts.topic,
        label: ts.label,
        priority,
        action,
        reason,
      };
    })
    .sort((a, b) => {
      const rank = { High: 0, Medium: 1, Maintain: 2 };
      return rank[a.priority] - rank[b.priority];
    });

  return {
    totalScore: round2(totalScore),
    maxMarks,
    percentage: maxMarks > 0 ? round2((totalScore / maxMarks) * 100) : 0,
    correctCount,
    incorrectCount,
    unattemptedCount,
    accuracyPct,
    negativeMarksLost: round2(negativeMarksLost),
    totalTimeSpentSeconds,
    avgSolveTimeSeconds,
    sectionStats,
    topicStats,
    difficultyStats,
    diagnostics: {
      conceptualWeaknesses: conceptualWeaknesses.slice(0, 8),
      calculationErrors: calculationErrors.slice(0, 8),
      inefficientSelections: inefficientSelections.slice(0, 8),
      negativeMarkAlerts: negativeMarkAlerts.slice(0, 8),
    },
    revisionRecommendations,
    questions: breakdowns,
  };
}
