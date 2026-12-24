import React, { useState } from 'react';
import { ArrowLeft, AlertCircle } from 'lucide-react';
import type { MockPaperSummary } from '../shared/types.ts';
import { PaletteBadge } from './PaletteBadge.tsx';

interface InstructionsViewProps {
  paper: MockPaperSummary;
  starting: boolean;
  error: string | null;
  onBack: () => void;
  onStartExam: (isPreview: boolean) => void;
}

export const InstructionsView: React.FC<InstructionsViewProps> = ({
  paper,
  starting,
  error,
  onBack,
  onStartExam,
}) => {
  const [declared, setDeclared] = useState(false);
  const isPublishedFull = paper.publishStatus === 'Published' && paper.isComplete60Approved;

  return (
    <main className="max-w-[1040px] mx-auto px-6 py-6 space-y-5">
      <button
        type="button"
        onClick={onBack}
        className="text-xs font-medium text-[#1D4ED8] hover:underline inline-flex items-center gap-1 cursor-pointer"
      >
        <ArrowLeft className="w-3.5 h-3.5" />
        Back to Mock Test Hub
      </button>

      <div className="bg-white border border-[#D5DCE4] rounded-md overflow-hidden">
        <div className="px-6 py-4 bg-[#E9EEF4] border-b border-[#D5DCE4] flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-lg font-bold text-[#111827]">
              General Instructions — {paper.code}: {paper.title}
            </h1>
            <p className="text-xs text-[#4B5563] mt-0.5">
              {paper.personality} · {isPublishedFull ? 'Full 60-question published paper' : `Preview mode (${paper.generatedCount} generated question(s) currently available)`}
            </p>
          </div>
          <div className="text-xs font-mono font-tabular text-[#111827]">
            Duration: {isPublishedFull ? '180' : Math.max(15, Math.round((paper.generatedCount / 60) * 180))} min · Max Marks: {isPublishedFull ? '100' : 'Proportional'}
          </div>
        </div>

        <div className="p-6 space-y-6 text-sm text-[#111827] leading-relaxed">
          {!isPublishedFull && (
            <div className="flex items-start gap-2.5 p-3.5 bg-[#EFF6FF] border border-[#BFDBFE] rounded text-xs text-[#1E3A8A]">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>
                This paper currently has <strong>{paper.generatedCount}/60</strong> generated questions ({paper.approvedCount}/60 approved). You can launch a live CBT preview with all currently generated questions; publishing requires all 60 questions to be approved.
              </span>
            </div>
          )}

          <section className="space-y-2">
            <h2 className="text-sm font-bold text-[#111827]">1. Examination Structure & Marking Scheme</h2>
            <div className="overflow-x-auto border border-[#D5DCE4] rounded">
              <table className="w-full text-xs border-collapse font-tabular">
                <thead className="bg-[#F8FAFC] text-[#4B5563]">
                  <tr className="border-b border-[#D5DCE4]">
                    <th className="text-left px-4 py-2.5 font-semibold">Section</th>
                    <th className="text-left px-4 py-2.5 font-semibold">Question Type</th>
                    <th className="text-right px-4 py-2.5 font-semibold">Questions</th>
                    <th className="text-left px-4 py-2.5 font-semibold">Marks Scheme</th>
                    <th className="text-left px-4 py-2.5 font-semibold">Negative Marking</th>
                    <th className="text-right px-4 py-2.5 font-semibold">Section Marks</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E5E7EB]">
                  <tr>
                    <td className="px-4 py-2.5 font-semibold">Section A</td>
                    <td className="px-4 py-2.5">Multiple Choice (MCQ)</td>
                    <td className="px-4 py-2.5 text-right font-mono">30</td>
                    <td className="px-4 py-2.5">Q1–10: 1 mark · Q11–30: 2 marks</td>
                    <td className="px-4 py-2.5 text-[#C2410C] font-medium">−1/3 (1m) · −2/3 (2m)</td>
                    <td className="px-4 py-2.5 text-right font-mono font-semibold">50</td>
                  </tr>
                  <tr>
                    <td className="px-4 py-2.5 font-semibold">Section B</td>
                    <td className="px-4 py-2.5">Multiple Select (MSQ)</td>
                    <td className="px-4 py-2.5 text-right font-mono">10</td>
                    <td className="px-4 py-2.5">Q31–40: 2 marks each (no partial marks)</td>
                    <td className="px-4 py-2.5">None (0)</td>
                    <td className="px-4 py-2.5 text-right font-mono font-semibold">20</td>
                  </tr>
                  <tr>
                    <td className="px-4 py-2.5 font-semibold">Section C</td>
                    <td className="px-4 py-2.5">Numerical Answer (NAT)</td>
                    <td className="px-4 py-2.5 text-right font-mono">20</td>
                    <td className="px-4 py-2.5">Q41–50: 1 mark · Q51–60: 2 marks</td>
                    <td className="px-4 py-2.5">None (0)</td>
                    <td className="px-4 py-2.5 text-right font-mono font-semibold">30</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </section>

          <section className="space-y-2.5">
            <h2 className="text-sm font-bold text-[#111827]">2. Question Palette Symbols</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs text-[#4B5563]">
              <div className="flex items-center gap-3 p-2.5 border border-[#D5DCE4] rounded">
                <PaletteBadge status="not_visited" label="1" size="sm" />
                <span>You have not visited the question yet.</span>
              </div>
              <div className="flex items-center gap-3 p-2.5 border border-[#D5DCE4] rounded">
                <PaletteBadge status="not_answered" label="2" size="sm" />
                <span>You have not answered the question.</span>
              </div>
              <div className="flex items-center gap-3 p-2.5 border border-[#D5DCE4] rounded">
                <PaletteBadge status="answered" label="3" size="sm" />
                <span>You have answered the question.</span>
              </div>
              <div className="flex items-center gap-3 p-2.5 border border-[#D5DCE4] rounded">
                <PaletteBadge status="marked_for_review" label="4" size="sm" />
                <span>Marked for review without an answer.</span>
              </div>
              <div className="flex items-center gap-3 p-2.5 border border-[#D5DCE4] rounded sm:col-span-2">
                <PaletteBadge status="answered_marked_for_review" label="5" size="sm" />
                <span>Answered and marked for review (will be considered for evaluation).</span>
              </div>
            </div>
          </section>

          <section className="space-y-1.5 text-xs text-[#4B5563]">
            <h2 className="text-sm font-bold text-[#111827]">3. Navigation & Exam Rules</h2>
            <p>• Total time is managed by the server-synced countdown timer. When it reaches 00:00:00, your responses are submitted automatically.</p>
            <p>• Use the on-screen Scientific Calculator and virtual numeric keypad (for Section C NAT questions). Keyboard input is also supported for NAT values.</p>
            <p>• Every save, clear, mark-for-review, and section switch auto-saves your draft and per-question elapsed time to the workspace store.</p>
            <p>• Answer keys and concise solutions remain strictly hidden on the server until after submission.</p>
          </section>

          {error && (
            <div className="p-3 bg-[#FEE2E2] border border-[#FECACA] text-[#991B1B] text-xs rounded">
              {error}
            </div>
          )}

          <div className="pt-4 border-t border-[#D5DCE4] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <label className="flex items-start gap-2.5 text-xs text-[#111827] cursor-pointer select-none">
              <input
                type="checkbox"
                checked={declared}
                onChange={(e) => setDeclared(e.target.checked)}
                className="mt-0.5 w-4 h-4 accent-[#1D4ED8]"
              />
              <span>
                I have read and understood the examination instructions, marking scheme, and negative-marking rules. I am ready to begin.
              </span>
            </label>

            <button
              type="button"
              disabled={!declared || starting}
              onClick={() => onStartExam(!isPublishedFull)}
              className={`px-6 py-2.5 text-xs font-semibold rounded transition-colors whitespace-nowrap shrink-0 ${
                !declared || starting
                  ? 'bg-[#E5E7EB] text-[#64748B] cursor-not-allowed'
                  : 'bg-[#1D4ED8] hover:bg-[#1E40AF] text-white cursor-pointer'
              }`}
            >
              {starting ? 'Starting CBT Session…' : isPublishedFull ? 'I am Ready to Begin' : 'Launch CBT Preview'}
            </button>
          </div>
        </div>
      </div>
    </main>
  );
};
