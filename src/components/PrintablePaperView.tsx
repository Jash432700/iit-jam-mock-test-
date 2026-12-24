import React, { useEffect, useState } from 'react';
import { ArrowLeft, Printer } from 'lucide-react';
import type { GeneratedQuestion, MockPaperSummary } from '../shared/types.ts';
import { TOPIC_MAP } from '../shared/syllabus.ts';
import { MathText } from './MathText.tsx';

interface PrintablePaperViewProps {
  paperId: string;
  onBack: () => void;
}

function formatAnswer(q: GeneratedQuestion): string {
  if (q.type === 'MCQ') {
    return q.answerKey.mcq ? `Option (${q.answerKey.mcq})` : '—';
  }
  if (q.type === 'MSQ') {
    const arr = q.answerKey.msq || [];
    return arr.length > 0 ? arr.map((x) => `(${x})`).join(', ') : '—';
  }
  if (typeof q.answerKey.natValue === 'number') {
    return `${q.answerKey.natValue} (acceptable range: ${q.answerKey.natMin} to ${q.answerKey.natMax})`;
  }
  return '—';
}

export const PrintablePaperView: React.FC<PrintablePaperViewProps> = ({ paperId, onBack }) => {
  const [paper, setPaper] = useState<MockPaperSummary | null>(null);
  const [questions, setQuestions] = useState<GeneratedQuestion[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [includeSolutions, setIncludeSolutions] = useState(true);

  useEffect(() => {
    let active = true;
    const load = async () => {
      setLoading(true);
      setError(null);
      try {
        const res = await fetch(`/api/papers/${paperId}`);
        const data = await res.json();
        if (!active) return;
        if (!res.ok) {
          setError(data.error || 'Could not load mock test paper.');
          return;
        }
        setPaper(data.summary as MockPaperSummary);
        setQuestions((data.questions || []) as GeneratedQuestion[]);
      } catch {
        if (active) setError('Network error loading mock paper for printing.');
      } finally {
        if (active) setLoading(false);
      }
    };
    void load();
    return () => {
      active = false;
    };
  }, [paperId]);

  const sections: Array<{
    code: 'A' | 'B' | 'C';
    title: string;
    subtitle: string;
  }> = [
    {
      code: 'A',
      title: 'Section A — Multiple Choice Questions (MCQ)',
      subtitle: 'Single correct option. Q1–Q10 carry 1 mark (−1/3 negative); Q11–Q30 carry 2 marks (−2/3 negative).',
    },
    {
      code: 'B',
      title: 'Section B — Multiple Select Questions (MSQ)',
      subtitle: 'One or more correct options. 2 marks each. No negative marking and no partial marking.',
    },
    {
      code: 'C',
      title: 'Section C — Numerical Answer Type (NAT)',
      subtitle: 'Numerical value entry. Q41–Q50 carry 1 mark; Q51–Q60 carry 2 marks. No negative marking.',
    },
  ];

  const totalMarks = questions.reduce((sum, q) => sum + q.marks, 0);

  return (
    <div className="min-h-screen bg-[#F4F6F9] print:bg-white">
      {/* Sticky Print Toolbar — hidden when printing */}
      <div className="print:hidden sticky top-0 z-20 bg-white border-b border-[#D5DCE4] px-6 py-3 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onBack}
            className="px-3 py-1.5 text-xs font-medium text-[#111827] bg-white border border-[#CBD5E1] hover:bg-[#F8FAFC] rounded inline-flex items-center gap-1.5 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Back
          </button>
          {paper && (
            <div className="text-xs text-[#4B5563]">
              <span className="font-mono font-bold text-[#111827]">{paper.code}</span>
              <span className="mx-1.5">·</span>
              <span>{paper.title}</span>
              <span className="mx-1.5">·</span>
              <span className="font-mono font-tabular">
                {questions.length} Qs / {totalMarks} marks
              </span>
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-4">
          <label className="inline-flex items-center gap-2 text-xs font-medium text-[#111827] cursor-pointer select-none">
            <input
              type="checkbox"
              checked={includeSolutions}
              onChange={(e) => setIncludeSolutions(e.target.checked)}
              className="accent-[#1D4ED8] w-3.5 h-3.5"
            />
            <span>Include Answers &amp; Explanations Below Each Question</span>
          </label>

          <button
            type="button"
            disabled={loading || questions.length === 0}
            onClick={() => window.print()}
            className="px-4 py-2 text-xs font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] disabled:bg-[#E5E7EB] disabled:text-[#64748B] rounded inline-flex items-center gap-1.5 cursor-pointer disabled:cursor-not-allowed"
          >
            <Printer className="w-3.5 h-3.5" />
            Print / Save as PDF
          </button>
        </div>
      </div>

      <main className="max-w-[900px] mx-auto px-6 py-8 print:max-w-none print:px-0 print:py-0">
        {loading && (
          <div className="bg-white border border-[#D5DCE4] rounded-md p-8 text-center text-xs text-[#4B5563]">
            Preparing printable mock paper…
          </div>
        )}

        {error && (
          <div className="bg-[#FEE2E2] border border-[#FECACA] text-[#991B1B] rounded-md p-4 text-xs">
            {error}
          </div>
        )}

        {!loading && !error && questions.length === 0 && (
          <div className="bg-white border border-[#D5DCE4] rounded-md p-10 text-center space-y-2">
            <div className="text-sm font-bold text-[#111827]">No generated questions to print yet</div>
            <p className="text-xs text-[#4B5563]">
              Generate questions for this paper in the Admin Console first, then return here to print the booklet with answers and explanations.
            </p>
          </div>
        )}

        {!loading && !error && paper && questions.length > 0 && (
          <article className="bg-white border border-[#D5DCE4] print:border-0 rounded-md p-8 print:p-0 space-y-7 text-[#111827]">
            {/* Official Question Paper Header */}
            <header className="border-b-2 border-[#111827] pb-4 space-y-2">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <div className="text-[11px] font-mono uppercase tracking-wider text-[#4B5563]">
                    MathForge AI · IIT JAM 2027 Mathematics (MA)
                  </div>
                  <h1 className="text-xl font-bold text-[#111827] mt-0.5">
                    {paper.code}: {paper.title}
                  </h1>
                  <p className="text-xs text-[#4B5563] mt-0.5">{paper.personality}</p>
                </div>
                <div className="text-right font-mono font-tabular text-xs shrink-0 space-y-0.5">
                  <div>
                    <span className="text-[#4B5563]">Duration:</span> <strong>180 min</strong>
                  </div>
                  <div>
                    <span className="text-[#4B5563]">Questions:</span> <strong>{questions.length}/60</strong>
                  </div>
                  <div>
                    <span className="text-[#4B5563]">Total Marks:</span> <strong>{totalMarks}</strong>
                  </div>
                </div>
              </div>

              <div className="pt-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#4B5563] border-t border-[#D5DCE4]">
                <span>
                  {includeSolutions
                    ? 'Edition: Question Paper with Answer Keys & Explanations Below Each Question'
                    : 'Edition: Question Paper Only (No Answers)'}
                </span>
                <span>Syllabus Reference: jam.iitkgp.ac.in/syllabus.html</span>
              </div>
            </header>

            {/* Sections */}
            {sections.map((sec) => {
              const secQs = questions.filter((q) => q.section === sec.code);
              if (secQs.length === 0) return null;
              const secMarks = secQs.reduce((s, q) => s + q.marks, 0);

              return (
                <section key={sec.code} className="space-y-4">
                  <div className="print-section-heading bg-[#F8FAFC] print:bg-[#F3F4F6] border border-[#CBD5E1] px-4 py-2.5 flex flex-wrap items-baseline justify-between gap-2">
                    <div>
                      <h2 className="text-sm font-bold text-[#111827]">{sec.title}</h2>
                      <p className="text-[11px] text-[#4B5563]">{sec.subtitle}</p>
                    </div>
                    <span className="font-mono font-tabular text-xs font-semibold text-[#111827]">
                      {secQs.length} Qs · {secMarks} marks
                    </span>
                  </div>

                  <div className="space-y-5">
                    {secQs.map((q) => (
                      <div
                        key={q.id}
                        className="print-question border-b border-[#E5E7EB] pb-5 space-y-2.5"
                      >
                        <div className="flex flex-wrap items-baseline justify-between gap-2 text-xs">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono font-bold text-[#111827]">Q{q.slotNumber}.</span>
                            <span className="text-[#4B5563]">
                              {TOPIC_MAP[q.topic]?.label || q.topic}
                            </span>
                            <span className="text-[#94A3B8]">·</span>
                            <span className="text-[#4B5563] font-mono">{q.difficulty}</span>
                          </div>
                          <span className="font-mono font-tabular text-[11px] text-[#4B5563]">
                            [{q.marks} {q.marks === 1 ? 'mark' : 'marks'}
                            {q.negativeMarks > 0 ? `, −${q.negativeMarks.toFixed(2)} neg` : ', no negative'}]
                          </span>
                        </div>

                        <div className="text-[13px] leading-relaxed text-[#111827]">
                          <MathText text={q.stem} />
                        </div>

                        {q.options.length > 0 ? (
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-1.5 pt-1 text-[13px]">
                            {q.options.map((opt) => (
                              <div key={opt.id} className="flex items-start gap-2">
                                <span className="font-mono font-semibold text-[#111827] shrink-0">
                                  ({opt.id})
                                </span>
                                <div className="min-w-0">
                                  <MathText text={opt.text} />
                                </div>
                              </div>
                            ))}
                          </div>
                        ) : (
                          !includeSolutions && (
                            <div className="pt-2 text-xs text-[#4B5563] font-mono">
                              Answer: ___________________________
                            </div>
                          )
                        )}

                        {includeSolutions && (
                          <div className="mt-2.5 p-3 bg-[#F8FAFC] print:bg-[#F9FAFB] border border-[#CBD5E1] rounded-sm text-xs space-y-1.5">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-bold text-[#15803D]">Answer:</span>
                              <span className="font-mono font-semibold text-[#111827]">
                                {formatAnswer(q)}
                              </span>
                            </div>
                            <div className="text-[#1F2937] leading-relaxed">
                              <span className="font-semibold text-[#111827] mr-1">Explanation:</span>
                              <MathText text={q.shortSolution || q.verificationSolution || 'Solution pending.'} />
                            </div>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </section>
              );
            })}
          </article>
        )}
      </main>
    </div>
  );
};
