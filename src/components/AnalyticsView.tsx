import React, { useMemo, useState } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Cell,
} from 'recharts';
import type { AppBootstrap, ExamAttempt, QuestionResultBreakdown } from '../shared/types.ts';
import { TOPIC_MAP } from '../shared/syllabus.ts';
import { MathText } from './MathText.tsx';

interface AnalyticsViewProps {
  attemptsSummary: AppBootstrap['attempts'];
  selectedAttempt: ExamAttempt | null;
  loading: boolean;
  onSelectAttempt: (attemptId: string) => void;
  onGoToHub: () => void;
}

function fmtDuration(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = Math.round(sec % 60);
  return m > 0 ? `${m}m ${s}s` : `${s}s`;
}

function formatUserResponse(q: QuestionResultBreakdown): string {
  if (q.type === 'MCQ') return q.userResponse.mcq || 'Unattempted';
  if (q.type === 'MSQ') return (q.userResponse.msq || []).length > 0 ? q.userResponse.msq!.join(', ') : 'Unattempted';
  return q.userResponse.nat && q.userResponse.nat.trim() !== '' ? q.userResponse.nat : 'Unattempted';
}

export const AnalyticsView: React.FC<AnalyticsViewProps> = ({
  attemptsSummary,
  selectedAttempt,
  loading,
  onSelectAttempt,
  onGoToHub,
}) => {
  const [outcomeFilter, setOutcomeFilter] = useState<'all' | 'correct' | 'incorrect' | 'unattempted'>('all');
  const submittedList = attemptsSummary.filter((a) => a.status === 'submitted');
  const analytics = selectedAttempt?.analytics;

  const filteredQuestions = useMemo(() => {
    if (!analytics) return [];
    if (outcomeFilter === 'all') return analytics.questions;
    return analytics.questions.filter((q) => q.outcome === outcomeFilter);
  }, [analytics, outcomeFilter]);

  if (submittedList.length === 0) {
    return (
      <main className="max-w-[1100px] mx-auto px-6 py-12">
        <div className="bg-white border border-[#D5DCE4] rounded-md p-10 text-center space-y-3">
          <h1 className="text-lg font-bold text-[#111827]">No Submitted Examinations Yet</h1>
          <p className="text-xs text-[#4B5563] max-w-md mx-auto leading-relaxed">
            Complete a mock test or CBT preview to unlock exact Section A/B/C scoring, topic & difficulty breakdowns, time-per-question diagnostics, personalized revision advice, and concise post-exam solutions.
          </p>
          <button
            type="button"
            onClick={onGoToHub}
            className="mt-2 px-5 py-2 text-xs font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded cursor-pointer"
          >
            Go to Mock Test Hub
          </button>
        </div>
      </main>
    );
  }

  return (
    <main className="max-w-[1280px] mx-auto px-6 py-6 space-y-6">
      {/* Attempt Selector Header */}
      <section className="bg-white border border-[#D5DCE4] rounded-md px-5 py-4 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-lg font-bold text-[#111827]">Examination Performance Analytics</h1>
          <p className="text-xs text-[#4B5563] mt-0.5">
            {selectedAttempt
              ? `${selectedAttempt.paperId}: ${selectedAttempt.paperTitle} · Submitted ${new Date(selectedAttempt.submittedAt || '').toLocaleString()}`
              : 'Select a completed attempt'}
            {selectedAttempt?.autoSubmitted ? ' · Auto-submitted on timer expiry' : ''}
          </p>
        </div>

        <select
          value={selectedAttempt?.id || ''}
          onChange={(e) => onSelectAttempt(e.target.value)}
          aria-label="Select exam attempt"
          className="px-3 py-2 text-xs font-medium bg-white border border-[#CBD5E1] rounded focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/40"
        >
          {submittedList.map((a) => (
            <option key={a.id} value={a.id}>
              {a.paperId} — {a.totalScore?.toFixed(2) ?? 0}/{a.maxMarks} ({a.accuracyPct ?? 0}% acc)
            </option>
          ))}
        </select>
      </section>

      {loading || !analytics ? (
        <div className="bg-white border border-[#D5DCE4] rounded-md p-8 text-center text-xs text-[#4B5563]">
          Loading attempt analytics…
        </div>
      ) : (
        <>
          {/* Headline KPI Strip */}
          <section className="bg-white border border-[#D5DCE4] rounded-md grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 divide-y lg:divide-y-0 lg:divide-x divide-[#D5DCE4]">
            <div className="p-4">
              <div className="text-xs text-[#4B5563]">Total Score</div>
              <div className="text-2xl font-bold font-mono font-tabular text-[#1D4ED8] mt-1">
                {analytics.totalScore.toFixed(2)}<span className="text-xs text-[#64748B] font-normal">/{analytics.maxMarks}</span>
              </div>
              <div className="text-[11px] text-[#64748B] font-mono">{analytics.percentage.toFixed(1)}%</div>
            </div>
            <div className="p-4">
              <div className="text-xs text-[#4B5563]">Accuracy</div>
              <div className="text-2xl font-bold font-mono font-tabular text-[#15803D] mt-1">
                {analytics.accuracyPct.toFixed(1)}%
              </div>
              <div className="text-[11px] text-[#64748B]">Of attempted questions</div>
            </div>
            <div className="p-4">
              <div className="text-xs text-[#4B5563]">Correct</div>
              <div className="text-2xl font-bold font-mono font-tabular text-[#15803D] mt-1">{analytics.correctCount}</div>
              <div className="text-[11px] text-[#64748B]">Full credit</div>
            </div>
            <div className="p-4">
              <div className="text-xs text-[#4B5563]">Incorrect</div>
              <div className="text-2xl font-bold font-mono font-tabular text-[#C2410C] mt-1">{analytics.incorrectCount}</div>
              <div className="text-[11px] text-[#64748B]">Unattempted: {analytics.unattemptedCount}</div>
            </div>
            <div className="p-4">
              <div className="text-xs text-[#4B5563]">Negative Lost</div>
              <div className="text-2xl font-bold font-mono font-tabular text-[#C2410C] mt-1">
                −{analytics.negativeMarksLost.toFixed(2)}
              </div>
              <div className="text-[11px] text-[#64748B]">Section A MCQ only</div>
            </div>
            <div className="p-4">
              <div className="text-xs text-[#4B5563]">Avg Solve Time</div>
              <div className="text-2xl font-bold font-mono font-tabular text-[#111827] mt-1">
                {fmtDuration(analytics.avgSolveTimeSeconds)}
              </div>
              <div className="text-[11px] text-[#64748B]">Total: {fmtDuration(analytics.totalTimeSpentSeconds)}</div>
            </div>
          </section>

          {/* Section-wise Breakdown Table */}
          <section className="bg-white border border-[#D5DCE4] rounded-md overflow-hidden">
            <div className="px-5 py-3 bg-[#E9EEF4] border-b border-[#D5DCE4] text-xs font-bold text-[#111827]">
              Section-wise Performance
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs font-tabular">
                <thead className="bg-[#F8FAFC] text-[#4B5563] border-b border-[#D5DCE4]">
                  <tr>
                    <th className="text-left px-4 py-2.5 font-semibold">Section</th>
                    <th className="text-right px-4 py-2.5 font-semibold">Attempted</th>
                    <th className="text-right px-4 py-2.5 font-semibold">Correct</th>
                    <th className="text-right px-4 py-2.5 font-semibold">Incorrect</th>
                    <th className="text-right px-4 py-2.5 font-semibold">Unattempted</th>
                    <th className="text-right px-4 py-2.5 font-semibold">Accuracy</th>
                    <th className="text-right px-4 py-2.5 font-semibold">Negative Lost</th>
                    <th className="text-right px-4 py-2.5 font-semibold">Score</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E5E7EB]">
                  {analytics.sectionStats.map((s) => (
                    <tr key={s.section}>
                      <td className="px-4 py-2.5 font-semibold text-[#111827]">Section {s.section} ({s.type})</td>
                      <td className="px-4 py-2.5 text-right font-mono">{s.attempted}</td>
                      <td className="px-4 py-2.5 text-right font-mono text-[#15803D]">{s.correct}</td>
                      <td className="px-4 py-2.5 text-right font-mono text-[#C2410C]">{s.incorrect}</td>
                      <td className="px-4 py-2.5 text-right font-mono">{s.unattempted}</td>
                      <td className="px-4 py-2.5 text-right font-mono">{s.accuracyPct.toFixed(1)}%</td>
                      <td className="px-4 py-2.5 text-right font-mono text-[#C2410C]">−{s.negativeLost.toFixed(2)}</td>
                      <td className="px-4 py-2.5 text-right font-mono font-semibold text-[#111827]">
                        {s.score.toFixed(2)} / {s.maxMarks}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          {/* Charts: Topic-wise & Difficulty-wise */}
          <section className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="bg-white border border-[#D5DCE4] rounded-md p-5 space-y-3">
              <h2 className="text-xs font-bold text-[#111827]">Topic-wise Accuracy (%)</h2>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={analytics.topicStats.map((t) => ({
                      name: TOPIC_MAP[t.topic]?.shortLabel || t.label,
                      accuracy: t.accuracyPct,
                      score: t.score,
                    }))}
                    margin={{ top: 8, right: 12, left: -12, bottom: 20 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
                    <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#4B5563' }} interval={0} angle={-15} textAnchor="end" />
                    <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: '#4B5563' }} />
                    <Tooltip formatter={(val) => [`${val}%`, 'Accuracy']} />
                    <Bar dataKey="accuracy" fill="#1D4ED8" radius={[3, 3, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="bg-white border border-[#D5DCE4] rounded-md p-5 space-y-3">
              <h2 className="text-xs font-bold text-[#111827]">Difficulty-wise Score Yield (D1–D5 Accuracy %)</h2>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={analytics.difficultyStats.map((d) => ({
                      name: d.difficulty,
                      accuracy: d.accuracyPct,
                      total: d.total,
                    }))}
                    margin={{ top: 8, right: 12, left: -12, bottom: 8 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
                    <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#4B5563' }} />
                    <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: '#4B5563' }} />
                    <Tooltip formatter={(val) => [`${val}%`, 'Accuracy']} />
                    <Bar dataKey="accuracy" radius={[3, 3, 0, 0]}>
                      {analytics.difficultyStats.map((d, idx) => (
                        <Cell
                          key={d.difficulty}
                          fill={['#15803D', '#0284C7', '#1D4ED8', '#6D28D9', '#C2410C'][idx] || '#1D4ED8'}
                        />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </section>

          {/* Diagnostics & Personalized Revision Recommendations */}
          <section className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="bg-white border border-[#D5DCE4] rounded-md overflow-hidden">
              <div className="px-5 py-3 bg-[#E9EEF4] border-b border-[#D5DCE4] text-xs font-bold text-[#111827]">
                Error Diagnostics
              </div>
              <div className="p-5 space-y-4 text-xs text-[#4B5563]">
                <div>
                  <div className="font-semibold text-[#111827] mb-1">Conceptual Weaknesses ({analytics.diagnostics.conceptualWeaknesses.length})</div>
                  {analytics.diagnostics.conceptualWeaknesses.length === 0 ? (
                    <p>No major conceptual gaps flagged in this attempt.</p>
                  ) : (
                    <ul className="space-y-1 list-disc pl-4">
                      {analytics.diagnostics.conceptualWeaknesses.map((item, i) => <li key={i}>{item}</li>)}
                    </ul>
                  )}
                </div>
                <div>
                  <div className="font-semibold text-[#111827] mb-1">Calculation / Precision Errors ({analytics.diagnostics.calculationErrors.length})</div>
                  {analytics.diagnostics.calculationErrors.length === 0 ? (
                    <p>No computational or NAT rounding slips detected.</p>
                  ) : (
                    <ul className="space-y-1 list-disc pl-4">
                      {analytics.diagnostics.calculationErrors.map((item, i) => <li key={i}>{item}</li>)}
                    </ul>
                  )}
                </div>
                <div>
                  <div className="font-semibold text-[#111827] mb-1">Inefficient Selection & Negative-Mark Traps ({analytics.diagnostics.inefficientSelections.length + analytics.diagnostics.negativeMarkAlerts.length})</div>
                  {[...analytics.diagnostics.negativeMarkAlerts, ...analytics.diagnostics.inefficientSelections].length === 0 ? (
                    <p>Strong question-selection pacing and guess control.</p>
                  ) : (
                    <ul className="space-y-1 list-disc pl-4">
                      {[...analytics.diagnostics.negativeMarkAlerts, ...analytics.diagnostics.inefficientSelections].map((item, i) => (
                        <li key={i}>{item}</li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
            </div>

            <div className="bg-white border border-[#D5DCE4] rounded-md overflow-hidden">
              <div className="px-5 py-3 bg-[#E9EEF4] border-b border-[#D5DCE4] text-xs font-bold text-[#111827]">
                Personalized Revision Recommendations
              </div>
              <div className="divide-y divide-[#E5E7EB]">
                {analytics.revisionRecommendations.map((rec) => (
                  <div key={rec.topic} className="px-5 py-3.5 text-xs space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-[#111827]">{rec.label}</span>
                      <span
                        className={`font-semibold ${
                          rec.priority === 'High'
                            ? 'text-[#C2410C]'
                            : rec.priority === 'Medium'
                            ? 'text-[#1D4ED8]'
                            : 'text-[#15803D]'
                        }`}
                      >
                        {rec.priority} Priority
                      </span>
                    </div>
                    <p className="text-[#111827]">{rec.action}</p>
                    <p className="text-[#64748B]">{rec.reason}</p>
                  </div>
                ))}
              </div>
            </div>
          </section>

          {/* Question-by-Question Review with Concise Short Solutions */}
          <section className="bg-white border border-[#D5DCE4] rounded-md overflow-hidden">
            <div className="px-5 py-3 bg-[#E9EEF4] border-b border-[#D5DCE4] flex flex-wrap items-center justify-between gap-3">
              <span className="text-xs font-bold text-[#111827]">
                Question Review & Concise Solutions ({filteredQuestions.length})
              </span>
              <div className="inline-flex items-center gap-1 p-0.5 bg-white border border-[#CBD5E1] rounded">
                {(['all', 'correct', 'incorrect', 'unattempted'] as const).map((tab) => (
                  <button
                    key={tab}
                    type="button"
                    onClick={() => setOutcomeFilter(tab)}
                    className={`px-2.5 py-1 text-[11px] font-medium rounded capitalize cursor-pointer ${
                      outcomeFilter === tab ? 'bg-[#1D4ED8] text-white' : 'text-[#4B5563] hover:text-[#111827]'
                    }`}
                  >
                    {tab}
                  </button>
                ))}
              </div>
            </div>

            <div className="divide-y divide-[#D5DCE4]">
              {filteredQuestions.map((q) => (
                <article key={q.questionId} className="p-5 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="flex flex-wrap items-center gap-2 font-mono text-[#4B5563]">
                      <span className="font-bold text-[#111827]">Q{q.slotNumber}</span>
                      <span>·</span>
                      <span>Sec {q.section} ({q.type})</span>
                      <span>·</span>
                      <span>{TOPIC_MAP[q.topic]?.shortLabel || q.topic}</span>
                      <span>·</span>
                      <span>{q.difficulty}</span>
                      <span>·</span>
                      <span>{fmtDuration(q.timeSpentSeconds)} (target {q.estimatedSolveMinutes}m)</span>
                    </div>
                    <div className="flex items-center gap-2 font-mono font-semibold font-tabular">
                      <span
                        className={
                          q.outcome === 'correct'
                            ? 'text-[#15803D]'
                            : q.outcome === 'incorrect'
                            ? 'text-[#C2410C]'
                            : 'text-[#64748B]'
                        }
                      >
                        {q.outcome.toUpperCase()} ({q.marksAwarded > 0 ? `+${q.marksAwarded}` : q.marksAwarded})
                      </span>
                      <span className="text-[#94A3B8]">·</span>
                      <span className="text-[#4B5563] font-normal font-sans">{q.diagnosticTag}</span>
                    </div>
                  </div>

                  <div className="text-sm text-[#111827]">
                    <MathText text={q.stem} />
                  </div>

                  {q.options.length > 0 && (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-2 text-xs">
                      {q.options.map((opt) => (
                        <div key={opt.id} className="px-3 py-2 border border-[#E5E7EB] rounded bg-[#F8FAFC]">
                          <span className="font-mono font-semibold mr-1.5">({opt.id})</span>
                          <MathText text={opt.text} />
                        </div>
                      ))}
                    </div>
                  )}

                  <div className="flex flex-wrap items-center gap-x-6 gap-y-1 text-xs font-mono pt-1">
                    <span className="text-[#4B5563]">
                      Your Answer: <strong className="text-[#111827]">{formatUserResponse(q)}</strong>
                    </span>
                    <span className="text-[#4B5563]">
                      Correct Answer: <strong className="text-[#15803D]">{q.correctAnswerDisplay}</strong>
                    </span>
                  </div>

                  <div className="p-3.5 bg-[#F8FAFC] border border-[#D5DCE4] rounded text-xs text-[#111827]">
                    <div className="font-semibold text-[#1D4ED8] mb-1">Concise Solution</div>
                    <MathText text={q.shortSolution} />
                  </div>
                </article>
              ))}
            </div>
          </section>
        </>
      )}
    </main>
  );
};
