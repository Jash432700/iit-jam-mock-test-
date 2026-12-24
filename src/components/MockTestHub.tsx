import React, { useState } from 'react';
import { Play, RotateCcw, Settings2, BarChart3, Clock, FileCheck2, Printer } from 'lucide-react';
import type { AppBootstrap, MockPaperSummary } from '../shared/types.ts';
import { TOPIC_MAP } from '../shared/syllabus.ts';

interface MockTestHubProps {
  bootstrap: AppBootstrap;
  onSelectPaperInstructions: (paper: MockPaperSummary) => void;
  onResumeAttempt: (attemptId: string) => void;
  onOpenAdminForPaper: (paperId: string) => void;
  onOpenAnalytics: () => void;
  onPrintPaper: (paperId: string) => void;
}

export const MockTestHub: React.FC<MockTestHubProps> = ({
  bootstrap,
  onSelectPaperInstructions,
  onResumeAttempt,
  onOpenAdminForPaper,
  onOpenAnalytics,
  onPrintPaper,
}) => {
  const [filter, setFilter] = useState<'all' | 'hard' | 'ready' | 'published'>('all');

  const totalGenerated = bootstrap.papers.reduce((s, p) => s + p.generatedCount, 0);
  const totalVerified = bootstrap.papers.reduce((s, p) => s + p.verifiedCount + p.approvedCount, 0);
  const totalApproved = bootstrap.papers.reduce((s, p) => s + p.approvedCount, 0);
  const totalPublished = bootstrap.papers.filter((p) => p.publishStatus === 'Published').length;
  const submittedAttempts = bootstrap.attempts.filter((a) => a.status === 'submitted');

  const visiblePapers = bootstrap.papers.filter((p) => {
    if (filter === 'hard') return p.hardTargetOver40;
    if (filter === 'ready') return p.generatedCount > 0;
    if (filter === 'published') return p.publishStatus === 'Published';
    return true;
  });

  return (
    <main className="max-w-[1280px] mx-auto px-6 py-7 space-y-6">
      {/* Header banner styled as authentic CBT Examination Portal */}
      <section className="bg-white border border-[#D5DCE4] rounded-md overflow-hidden">
        <div className="bg-[#E9EEF4] border-b border-[#D5DCE4] px-5 py-3 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-xl font-bold text-[#111827] text-balance">
              IIT JAM 2027 Mathematics (MA) — Mock Test Series
            </h1>
            <p className="text-xs text-[#4B5563] mt-0.5">
              10 distinct mock papers · 60 questions each · 100 marks · 180 minutes · Grounded in {bootstrap.dataset.totalHistoricalQuestions} historical records ({bootstrap.dataset.yearsCovered})
            </p>
          </div>
          <div className="flex items-center gap-2 text-xs font-mono text-[#111827]">
            <span>Model: {bootstrap.pipelineInfo.model}</span>
            <span aria-hidden="true" className="text-[#94A3B8]">·</span>
            <span>No fine-tuning claimed</span>
          </div>
        </div>

        {/* Summary KPI Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-5 divide-y lg:divide-y-0 lg:divide-x divide-[#D5DCE4]">
          <div className="px-5 py-4">
            <div className="text-xs text-[#4B5563]">Mock Papers</div>
            <div className="text-2xl font-bold font-mono font-tabular text-[#111827] mt-1">10</div>
            <div className="text-[11px] text-[#64748B] mt-0.5">{totalPublished} published (60/60 approved)</div>
          </div>
          <div className="px-5 py-4">
            <div className="text-xs text-[#4B5563]">Generated Slots</div>
            <div className="text-2xl font-bold font-mono font-tabular text-[#111827] mt-1">
              {totalGenerated}<span className="text-sm font-normal text-[#64748B]">/600</span>
            </div>
            <div className="text-[11px] text-[#64748B] mt-0.5">Batch Gemini generator</div>
          </div>
          <div className="px-5 py-4">
            <div className="text-xs text-[#4B5563]">Passed Dual Verification</div>
            <div className="text-2xl font-bold font-mono font-tabular text-[#15803D] mt-1">
              {totalVerified}
            </div>
            <div className="text-[11px] text-[#64748B] mt-0.5">Blind solve + mathjs + dedup</div>
          </div>
          <div className="px-5 py-4">
            <div className="text-xs text-[#4B5563]">Approved for Tests</div>
            <div className="text-2xl font-bold font-mono font-tabular text-[#1D4ED8] mt-1">
              {totalApproved}<span className="text-sm font-normal text-[#64748B]">/600</span>
            </div>
            <div className="text-[11px] text-[#64748B] mt-0.5">Strict publish gate</div>
          </div>
          <div className="px-5 py-4 col-span-2 lg:col-span-1 flex flex-col justify-between">
            <div>
              <div className="text-xs text-[#4B5563]">Completed Attempts</div>
              <div className="text-2xl font-bold font-mono font-tabular text-[#111827] mt-1">
                {submittedAttempts.length}
              </div>
            </div>
            {submittedAttempts.length > 0 ? (
              <button
                type="button"
                onClick={onOpenAnalytics}
                className="text-xs font-medium text-[#1D4ED8] hover:underline inline-flex items-center gap-1 mt-1 cursor-pointer"
              >
                <BarChart3 className="w-3.5 h-3.5" />
                View Analytics
              </button>
            ) : (
              <div className="text-[11px] text-[#64748B] mt-0.5">No submissions yet</div>
            )}
          </div>
        </div>
      </section>

      {/* Official Examination Pattern Strip */}
      <section className="bg-white border border-[#D5DCE4] rounded-md overflow-hidden">
        <div className="px-5 py-2.5 bg-[#F8FAFC] border-b border-[#D5DCE4] flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="font-semibold text-[#111827]">Official Examination Pattern (180 min · 100 marks)</span>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[#4B5563] font-mono font-tabular">
            <span>Sec A (MCQ): Q1–10 (1m, −1/3) · Q11–30 (2m, −2/3) = 50m</span>
            <span aria-hidden="true">·</span>
            <span>Sec B (MSQ): Q31–40 (2m, no neg/partial) = 20m</span>
            <span aria-hidden="true">·</span>
            <span>Sec C (NAT): Q41–50 (1m) · Q51–60 (2m) = 30m</span>
          </div>
        </div>
      </section>

      {/* Filter Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="inline-flex items-center gap-1 p-1 bg-[#E9EEF4] border border-[#D5DCE4] rounded">
          {(
            [
              { id: 'all', label: 'All 10 Papers' },
              { id: 'hard', label: 'High Difficulty (>40 Benchmark)' },
              { id: 'ready', label: 'Has Generated Qs' },
              { id: 'published', label: 'Published' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                filter === tab.id
                  ? 'bg-white text-[#111827] shadow-sm'
                  : 'text-[#4B5563] hover:text-[#111827]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={() => onOpenAdminForPaper('MOCK-01')}
          className="px-3.5 py-2 text-xs font-semibold text-[#1D4ED8] bg-white border border-[#1D4ED8] hover:bg-[#EFF6FF] rounded transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Settings2 className="w-3.5 h-3.5" />
          Manage Batch Generation & Approvals
        </button>
      </div>

      {/* 10 Mock Papers Authentic Directory Table/Grid */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {visiblePapers.map((paper) => {
          const genPct = Math.round((paper.generatedCount / 60) * 100);
          const appPct = Math.round((paper.approvedCount / 60) * 100);
          const topTopics = Object.entries(paper.targetTopicWeightsPct)
            .sort(([, a], [, b]) => b - a)
            .slice(0, 3);

          return (
            <article
              key={paper.id}
              className="bg-white border border-[#D5DCE4] rounded-md flex flex-col justify-between overflow-hidden"
            >
              <div>
                <div className="px-5 py-3 bg-[#F8FAFC] border-b border-[#D5DCE4] flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2 text-xs font-mono text-[#4B5563]">
                    <span className="font-semibold text-[#111827]">{paper.code}</span>
                    <span aria-hidden="true">·</span>
                    <span>{paper.personality}</span>
                  </div>
                  <span
                    className={`text-[11px] font-semibold whitespace-nowrap shrink-0 ${
                      paper.publishStatus === 'Published'
                        ? 'text-[#15803D]'
                        : paper.isComplete60Approved
                        ? 'text-[#1D4ED8]'
                        : 'text-[#4B5563]'
                    }`}
                  >
                    {paper.publishStatus}
                  </span>
                </div>

                <div className="px-5 py-4 space-y-3">
                  <div>
                    <h2 className="text-base font-bold text-[#111827]">{paper.title}</h2>
                    <p className="text-xs text-[#4B5563] mt-1 leading-relaxed">{paper.description}</p>
                  </div>

                  {/* Unboxed metadata row */}
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#4B5563] font-tabular">
                    <span>
                      {topTopics
                        .map(([tid, w]) => `${TOPIC_MAP[tid as keyof typeof TOPIC_MAP]?.shortLabel || tid} ${w.toFixed(0)}%`)
                        .join(' · ')}
                    </span>
                    {paper.hardTargetOver40 && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="font-medium text-[#C2410C]">Scoring &gt;40/100 difficult</span>
                      </>
                    )}
                  </div>

                  {/* Difficulty distribution compact bar */}
                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-[11px] text-[#4B5563] font-mono font-tabular">
                      <span>
                        D1 {paper.targetDifficultyPct.D1}% · D2 {paper.targetDifficultyPct.D2}% · D3 {paper.targetDifficultyPct.D3}% · D4 {paper.targetDifficultyPct.D4}% · D5 {paper.targetDifficultyPct.D5}%
                      </span>
                      <span>
                        {paper.generatedCount}/60 gen · {paper.approvedCount}/60 appr
                      </span>
                    </div>
                    <div className="h-1.5 w-full bg-[#E5E7EB] rounded overflow-hidden flex">
                      <div
                        className="h-full bg-[#15803D] transition-all"
                        style={{ width: `${appPct}%` }}
                        title={`${paper.approvedCount} approved`}
                      />
                      <div
                        className="h-full bg-[#1D4ED8]/60 transition-all"
                        style={{ width: `${Math.max(0, genPct - appPct)}%` }}
                        title={`${paper.generatedCount - paper.approvedCount} generated/verified`}
                      />
                    </div>
                  </div>
                </div>
              </div>

              <div className="px-5 py-3 border-t border-[#D5DCE4] bg-[#F8FAFC] flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3 text-xs text-[#4B5563] font-mono font-tabular">
                  <span className="inline-flex items-center gap-1">
                    <Clock className="w-3.5 h-3.5" />
                    180m
                  </span>
                  {typeof paper.latestScore === 'number' && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="text-[#111827] font-medium">
                        Last: {paper.latestScore.toFixed(2)}/100
                      </span>
                    </>
                  )}
                  {paper.duplicateFlagCount > 0 && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="text-[#C2410C] font-medium">
                        {paper.duplicateFlagCount} dup flag(s)
                      </span>
                    </>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {paper.generatedCount > 0 && (
                    <button
                      type="button"
                      onClick={() => onPrintPaper(paper.id)}
                      title="Print mock test with answers and explanations below each question"
                      className="px-3 py-1.5 text-xs font-medium text-[#111827] bg-white border border-[#CBD5E1] hover:bg-[#E9EEF4] rounded transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <Printer className="w-3.5 h-3.5" />
                      Print Paper
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => onOpenAdminForPaper(paper.id)}
                    className="px-3 py-1.5 text-xs font-medium text-[#111827] bg-white border border-[#CBD5E1] hover:bg-[#E9EEF4] rounded transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <FileCheck2 className="w-3.5 h-3.5" />
                    {paper.generatedCount === 0 ? 'Generate Paper' : 'Manage / Verify'}
                  </button>

                  {paper.activeAttemptId ? (
                    <button
                      type="button"
                      onClick={() => onResumeAttempt(paper.activeAttemptId!)}
                      className="px-3 py-1.5 text-xs font-semibold text-white bg-[#15803D] hover:bg-[#166534] rounded transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      Resume CBT
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={paper.generatedCount === 0}
                      onClick={() => onSelectPaperInstructions(paper)}
                      title={paper.generatedCount === 0 ? 'Generate questions in Admin first' : 'Open CBT Instructions'}
                      className={`px-3 py-1.5 text-xs font-semibold rounded transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 ${
                        paper.generatedCount === 0
                          ? 'bg-[#E5E7EB] text-[#64748B] cursor-not-allowed'
                          : 'bg-[#1D4ED8] hover:bg-[#1E40AF] text-white cursor-pointer'
                      }`}
                    >
                      <Play className="w-3.5 h-3.5" />
                      {paper.publishStatus === 'Published' ? 'Start Exam' : 'Preview CBT'}
                    </button>
                  )}
                </div>
              </div>
            </article>
          );
        })}
      </section>

      {visiblePapers.length === 0 && (
        <div className="bg-white border border-[#D5DCE4] rounded-md px-6 py-12 text-center">
          <p className="text-sm font-medium text-[#111827]">No mock papers match this filter yet.</p>
          <p className="text-xs text-[#4B5563] mt-1">
            Generate and verify questions in Admin Controls to populate and publish papers.
          </p>
          <button
            type="button"
            onClick={() => setFilter('all')}
            className="mt-4 px-4 py-2 text-xs font-semibold text-white bg-[#1D4ED8] rounded hover:bg-[#1E40AF] cursor-pointer"
          >
            Show All 10 Papers
          </button>
        </div>
      )}
    </main>
  );
};
