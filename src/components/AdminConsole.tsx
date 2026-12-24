import React, { useEffect, useState } from 'react';
import {
  Play,
  RefreshCw,
  CheckCircle2,
  XCircle,
  X,
  ShieldCheck,
  Sparkles,
  Upload,
  Printer,
  RotateCcw,
} from 'lucide-react';
import type {
  AppBootstrap,
  BatchJob,
  DifficultyLevel,
  ExamSection,
  GeneratedQuestion,
  MockPaperSummary,
  SyllabusTopicId,
  VerificationStatus,
} from '../shared/types.ts';
import {
  ALL_SYLLABUS_TOPIC_IDS,
  normalizeWeightsTo100,
  TOPIC_MAP,
} from '../shared/syllabus.ts';
import { MathText } from './MathText.tsx';

interface AdminConsoleProps {
  bootstrap: AppBootstrap;
  initialPaperId: string;
  onRefreshBootstrap: () => Promise<void>;
  onPreviewPaper: (paper: MockPaperSummary) => void;
  onPrintPaper: (paperId: string) => void;
  onWorkspaceReset: () => Promise<void>;
}

export const AdminConsole: React.FC<AdminConsoleProps> = ({
  bootstrap,
  initialPaperId,
  onRefreshBootstrap,
  onPreviewPaper,
  onPrintPaper,
  onWorkspaceReset,
}) => {
  const [selectedPaperId, setSelectedPaperId] = useState<string>(initialPaperId || 'MOCK-01');
  const [questions, setQuestions] = useState<GeneratedQuestion[]>([]);
  const [loadingQs, setLoadingQs] = useState(false);
  const [jobs, setJobs] = useState<BatchJob[]>(bootstrap.activeJobs || []);

  // Generator controls (default: generate all 60 first, then verify all at once)
  const [sectionFilter, setSectionFilter] = useState<ExamSection | 'ALL'>('ALL');
  const [batchLimit, setBatchLimit] = useState<number>(60);
  const [overwriteExisting, setOverwriteExisting] = useState(false);
  const [runBlindPass, setRunBlindPass] = useState(false);
  const [verifyScope, setVerifyScope] = useState<'unverified' | 'flagged' | 'all'>('unverified');
  const [busyMessage, setBusyMessage] = useState<string | null>(null);
  const [verifyBusy, setVerifyBusy] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);
  const [resetBusy, setResetBusy] = useState(false);
  const [showPastJobs, setShowPastJobs] = useState(false);

  // Filters
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [topicFilter, setTopicFilter] = useState<string>('ALL');
  const [inspectQ, setInspectQ] = useState<GeneratedQuestion | null>(null);
  const [actionBusyId, setActionBusyId] = useState<string | null>(null);

  // Difficulty suggestion state inside Audit Drawer
  const [suggestedDiff, setSuggestedDiff] = useState<DifficultyLevel>('D3');
  const [suggestionNote, setSuggestionNote] = useState<string>('');
  const [verifyAfterRegen, setVerifyAfterRegen] = useState<boolean>(false);

  // Topic weightage editor
  const selectedPaper = bootstrap.papers.find((p) => p.id === selectedPaperId) || bootstrap.papers[0];
  const [draftWeights, setDraftWeights] = useState<Record<SyllabusTopicId, number>>(
    selectedPaper.targetTopicWeightsPct
  );
  const [weightsOpen, setWeightsOpen] = useState(false);

  useEffect(() => {
    if (selectedPaper) setDraftWeights(selectedPaper.targetTopicWeightsPct);
  }, [selectedPaperId, selectedPaper?.updatedAt]);

  useEffect(() => {
    if (inspectQ) {
      setSuggestedDiff(inspectQ.difficulty);
      setSuggestionNote(inspectQ.reviewerNotes || '');
    }
  }, [inspectQ?.id]);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    window.setTimeout(() => setToastMsg((prev) => (prev === msg ? null : prev)), 4000);
  };

  const loadPaperQuestions = async (pid = selectedPaperId) => {
    setLoadingQs(true);
    try {
      const res = await fetch(`/api/papers/${pid}`);
      const data = await res.json();
      if (res.ok) {
        setQuestions(data.questions || []);
        if (inspectQ) {
          const updated = (data.questions || []).find((q: GeneratedQuestion) => q.id === inspectQ.id);
          if (updated) setInspectQ(updated);
        }
      }
    } catch {
      // handled silently on refresh
    } finally {
      setLoadingQs(false);
    }
  };

  const refreshJobs = async () => {
    try {
      const res = await fetch('/api/jobs');
      const data = await res.json();
      if (res.ok && Array.isArray(data.jobs)) {
        setJobs(data.jobs);
        return data.jobs as BatchJob[];
      }
    } catch {
      // ignore transient network poll error
    }
    return jobs;
  };

  useEffect(() => {
    void loadPaperQuestions(selectedPaperId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedPaperId]);

  const hasRunningJob = jobs.some((j) => j.status === 'running');
  const isPaperJobRunning = jobs.some(
    (j) => j.paperId === selectedPaperId && j.status === 'running'
  );

  // Poll running jobs cleanly without recreating intervals or firing popup toasts
  useEffect(() => {
    if (!hasRunningJob) return;
    let cancelled = false;
    const id = window.setInterval(async () => {
      if (cancelled) return;
      await refreshJobs();
      await loadPaperQuestions(selectedPaperId);
      await onRefreshBootstrap();
    }, 3000);
    return () => {
      cancelled = true;
      window.clearInterval(id);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hasRunningJob, selectedPaperId]);

  const handleResetWorkspace = async () => {
    setResetBusy(true);
    setErrorMsg(null);
    setToastMsg(null);
    try {
      const res = await fetch('/api/workspace/reset', { method: 'POST' });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || 'Could not reset progress.');
        return;
      }
      setQuestions([]);
      setJobs([]);
      setInspectQ(null);
      setConfirmResetOpen(false);
      setShowPastJobs(false);
      await onWorkspaceReset();
      showToast('All progress has been reset to 0/60 across all 10 mock papers.');
    } catch {
      setErrorMsg('Network error resetting workspace progress.');
    } finally {
      setResetBusy(false);
    }
  };

  const handleStartBatch = async () => {
    setErrorMsg(null);
    setBusyMessage('Queuing Gemini batch job…');
    try {
      const res = await fetch('/api/jobs/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          paperId: selectedPaperId,
          sectionFilter,
          limit: batchLimit,
          overwriteExisting,
          runBlindVerification: runBlindPass,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || 'Could not start batch job.');
      } else {
        setJobs((prev) => [data.job, ...prev.filter((j) => j.id !== data.job.id)]);
      }
    } catch {
      setErrorMsg('Network error starting batch generation.');
    } finally {
      setBusyMessage(null);
    }
  };

  const handleVerifyAll = async () => {
    setErrorMsg(null);
    setVerifyBusy(true);
    try {
      const res = await fetch('/api/jobs/verify-paper', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          paperId: selectedPaperId,
          scope: verifyScope,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || 'Could not start bulk verification.');
      } else {
        setJobs((prev) => [data.job, ...prev.filter((j) => j.id !== data.job.id)]);
      }
    } catch {
      setErrorMsg('Network error starting bulk verification.');
    } finally {
      setVerifyBusy(false);
    }
  };

  const handleSaveWeights = async () => {
    setErrorMsg(null);
    const normalized = normalizeWeightsTo100(draftWeights);
    try {
      const res = await fetch(`/api/papers/${selectedPaperId}/config`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ targetTopicWeightsPct: normalized, rebuildEmptySlots: true }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || 'Failed to update weights.');
      } else {
        setDraftWeights(normalized);
        await onRefreshBootstrap();
        showToast('Topic weightages renormalized to 100% and empty slots updated.');
        setWeightsOpen(false);
      }
    } catch {
      setErrorMsg('Network error updating topic weights.');
    }
  };

  const handleApproveAllVerified = async () => {
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/papers/${selectedPaperId}/approve-verified`, {
        method: 'POST',
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || 'Bulk approval failed.');
      } else {
        showToast(`Approved ${data.approvedCount} verified question(s).`);
        await loadPaperQuestions(selectedPaperId);
        await onRefreshBootstrap();
      }
    } catch {
      setErrorMsg('Network error approving verified questions.');
    }
  };

  const handlePublishPaper = async () => {
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/papers/${selectedPaperId}/publish`, { method: 'POST' });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || 'Publish blocked.');
      } else {
        showToast(`${selectedPaperId} is now published!`);
        await onRefreshBootstrap();
      }
    } catch {
      setErrorMsg('Network error publishing paper.');
    }
  };

  const handleUpdateQuestion = async (
    qId: string,
    patch: { status?: VerificationStatus; difficulty?: DifficultyLevel; reviewerNotes?: string }
  ) => {
    setActionBusyId(qId);
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/questions/${qId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(patch),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || 'Update failed.');
      } else {
        setQuestions((prev) => prev.map((x) => (x.id === qId ? data.question : x)));
        if (inspectQ?.id === qId) setInspectQ(data.question);
        await onRefreshBootstrap();
        if (patch.difficulty) {
          showToast(`Updated ${qId} difficulty tag to ${patch.difficulty}.`);
        }
      }
    } catch {
      setErrorMsg('Network error updating question.');
    } finally {
      setActionBusyId(null);
    }
  };

  const handleRerunBlindVerify = async (qId: string) => {
    setActionBusyId(qId);
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/questions/${qId}/verify`, { method: 'POST' });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || 'Verification failed.');
      } else {
        setQuestions((prev) => prev.map((x) => (x.id === qId ? data.question : x)));
        if (inspectQ?.id === qId) setInspectQ(data.question);
        await onRefreshBootstrap();
        showToast(`Re-verified ${qId}.`);
      }
    } catch {
      setErrorMsg('Network error running blind verification.');
    } finally {
      setActionBusyId(null);
    }
  };

  const handleRegenerateSlot = async (
    slotNumber: number,
    options?: { suggestedDifficulty?: DifficultyLevel; note?: string; verifyNow?: boolean }
  ) => {
    const key = `regen-${slotNumber}`;
    setActionBusyId(key);
    setErrorMsg(null);
    try {
      const res = await fetch('/api/questions/regenerate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          paperId: selectedPaperId,
          slotNumber,
          runBlindVerification: Boolean(options?.verifyNow),
          suggestedDifficulty: options?.suggestedDifficulty,
          difficultySuggestionNote: options?.note,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || 'Regeneration failed.');
      } else {
        await loadPaperQuestions(selectedPaperId);
        setInspectQ(data.question);
        await onRefreshBootstrap();
        showToast(
          options?.suggestedDifficulty
            ? `Regenerated Q${slotNumber} at suggested difficulty ${options.suggestedDifficulty}${
                options.verifyNow ? ' and verified.' : ' (pending verification).'
              }`
            : `Regenerated Q${slotNumber}${options?.verifyNow ? ' and verified.' : ' (pending verification).'}`
        );
      }
    } catch {
      setErrorMsg('Network error regenerating question.');
    } finally {
      setActionBusyId(null);
    }
  };

  const filteredQuestions = questions.filter((q) => {
    if (statusFilter !== 'ALL' && q.status !== statusFilter) return false;
    if (topicFilter !== 'ALL' && q.topic !== topicFilter) return false;
    return true;
  });

  const paperJobs = jobs.filter((j) => j.paperId === selectedPaperId).slice(0, 4);
  const weightSum = Object.values(draftWeights).reduce((s, n) => s + (Number(n) || 0), 0);
  const unverifiedCount = questions.filter(
    (q) => q.status === 'Generated' || q.status === 'Pending verification' || !q.verification?.blindSolve
  ).length;
  const flaggedCount = questions.filter(
    (q) => q.status === 'Rejected' || Boolean(q.verification?.similarity?.flaggedDuplicate)
  ).length;
  const verifyTargetCount =
    verifyScope === 'all' ? questions.length : verifyScope === 'flagged' ? flaggedCount : unverifiedCount;

  return (
    <main className="max-w-[1320px] mx-auto px-6 py-6 space-y-5">
      {/* Top Paper Switcher & Status */}
      <section className="bg-white border border-[#D5DCE4] rounded-md overflow-hidden">
        <div className="px-5 py-3.5 bg-[#E9EEF4] border-b border-[#D5DCE4] flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-lg font-bold text-[#111827]">Admin Governance & Verification Console</h1>
            <select
              value={selectedPaperId}
              onChange={(e) => setSelectedPaperId(e.target.value)}
              aria-label="Select mock paper"
              className="px-3 py-1.5 text-xs font-semibold bg-white border border-[#94A3B8] rounded"
            >
              {bootstrap.papers.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.code}: {p.title} ({p.approvedCount}/60 appr)
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setWeightsOpen((v) => !v)}
              className="px-3 py-1.5 text-xs font-semibold bg-white border border-[#94A3B8] hover:bg-[#F8FAFC] rounded cursor-pointer"
            >
              {weightsOpen ? 'Hide Topic Weights' : 'Adjust Topic Weights'}
            </button>
            <button
              type="button"
              disabled={selectedPaper.generatedCount === 0}
              onClick={() => onPrintPaper(selectedPaper.id)}
              title="Print mock paper with answers and explanations below each question"
              className="px-3 py-1.5 text-xs font-semibold bg-white border border-[#94A3B8] text-[#111827] hover:bg-[#F8FAFC] disabled:opacity-40 rounded inline-flex items-center gap-1.5 cursor-pointer disabled:cursor-not-allowed"
            >
              <Printer className="w-3.5 h-3.5" />
              Print &amp; Solutions
            </button>
            <button
              type="button"
              disabled={selectedPaper.generatedCount === 0}
              onClick={() => onPreviewPaper(selectedPaper)}
              className="px-3 py-1.5 text-xs font-semibold bg-white border border-[#1D4ED8] text-[#1D4ED8] hover:bg-[#EFF6FF] disabled:opacity-40 rounded cursor-pointer"
            >
              Preview CBT
            </button>
            <button
              type="button"
              onClick={() => setConfirmResetOpen((v) => !v)}
              className="px-3 py-1.5 text-xs font-semibold bg-white border border-[#FECACA] text-[#991B1B] hover:bg-[#FEF2F2] rounded inline-flex items-center gap-1.5 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reset All
            </button>
            <button
              type="button"
              disabled={!selectedPaper.isComplete60Approved || selectedPaper.publishStatus === 'Published'}
              onClick={handlePublishPaper}
              title={
                selectedPaper.isComplete60Approved
                  ? 'Publish this approved mock paper'
                  : 'All 60 questions must be Approved for mock test first'
              }
              className={`px-3.5 py-1.5 text-xs font-semibold rounded inline-flex items-center gap-1.5 ${
                selectedPaper.isComplete60Approved && selectedPaper.publishStatus !== 'Published'
                  ? 'bg-[#15803D] hover:bg-[#166534] text-white cursor-pointer'
                  : 'bg-[#E5E7EB] text-[#64748B] cursor-not-allowed'
              }`}
            >
              <Upload className="w-3.5 h-3.5" />
              {selectedPaper.publishStatus === 'Published' ? 'Published' : `Publish (${selectedPaper.approvedCount}/60)`}
            </button>
          </div>
        </div>

        {/* Inline Reset Confirmation Strip (no window.confirm popup) */}
        {confirmResetOpen && (
          <div className="px-5 py-3 bg-[#FEF2F2] border-b border-[#FECACA] flex flex-wrap items-center justify-between gap-3 text-xs">
            <span className="text-[#991B1B] font-medium">
              Reset all progress? This will permanently clear generated questions, verification logs, jobs, and exam attempts across all 10 mock papers (datasets remain untouched).
            </span>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                disabled={resetBusy}
                onClick={() => setConfirmResetOpen(false)}
                className="px-3 py-1.5 bg-white border border-[#CBD5E1] text-[#111827] font-medium rounded hover:bg-[#F8FAFC] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={resetBusy}
                onClick={() => void handleResetWorkspace()}
                className="px-3.5 py-1.5 bg-[#B91C1C] hover:bg-[#991B1B] text-white font-semibold rounded disabled:opacity-60 cursor-pointer"
              >
                {resetBusy ? 'Resetting…' : 'Confirm Reset All'}
              </button>
            </div>
          </div>
        )}

        {/* Status Summary Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 divide-y sm:divide-y-0 sm:divide-x divide-[#D5DCE4] text-xs font-tabular">
          <div className="px-4 py-3">
            <span className="text-[#4B5563]">Generated</span>
            <div className="text-lg font-bold font-mono text-[#111827]">{selectedPaper.generatedCount}/60</div>
          </div>
          <div className="px-4 py-3">
            <span className="text-[#4B5563]">Pending Check</span>
            <div className="text-lg font-bold font-mono text-[#4B5563]">{selectedPaper.pendingCount}</div>
          </div>
          <div className="px-4 py-3">
            <span className="text-[#4B5563]">Verified</span>
            <div className="text-lg font-bold font-mono text-[#1D4ED8]">{selectedPaper.verifiedCount}</div>
          </div>
          <div className="px-4 py-3">
            <span className="text-[#4B5563]">Rejected / Flagged</span>
            <div className="text-lg font-bold font-mono text-[#C2410C]">{selectedPaper.rejectedCount}</div>
          </div>
          <div className="px-4 py-3">
            <span className="text-[#4B5563]">Approved</span>
            <div className="text-lg font-bold font-mono text-[#15803D]">{selectedPaper.approvedCount}/60</div>
          </div>
          <div className="px-4 py-3">
            <span className="text-[#4B5563]">Duplicate Flags</span>
            <div className="text-lg font-bold font-mono text-[#C2410C]">{selectedPaper.duplicateFlagCount}</div>
          </div>
        </div>

        {/* Collapsible Topic Weightage Editor */}
        {weightsOpen && (
          <div className="p-5 bg-[#F8FAFC] border-t border-[#D5DCE4] space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-xs font-bold text-[#111827]">Topic Weightages (auto-renormalized to 100%)</h2>
                <p className="text-[11px] text-[#4B5563]">
                  Current raw sum: <span className="font-mono font-semibold">{weightSum.toFixed(1)}%</span> · Updates only empty ungenerated slots.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setDraftWeights(bootstrap.dataset.baselineWeightsPct)}
                  className="px-3 py-1 text-xs bg-white border border-[#CBD5E1] rounded hover:bg-[#E9EEF4] cursor-pointer"
                >
                  Reset to Historical Baseline
                </button>
                <button
                  type="button"
                  onClick={handleSaveWeights}
                  className="px-3.5 py-1 text-xs font-semibold text-white bg-[#1D4ED8] rounded hover:bg-[#1E40AF] cursor-pointer"
                >
                  Normalize & Save
                </button>
              </div>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {ALL_SYLLABUS_TOPIC_IDS.map((tid) => (
                <div key={tid} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-[#111827]">{TOPIC_MAP[tid].label}</span>
                    <span className="font-mono font-tabular text-[#4B5563]">
                      {Number(draftWeights[tid]).toFixed(1)}% (base {bootstrap.dataset.baselineWeightsPct[tid].toFixed(1)}%)
                    </span>
                  </div>
                  <input
                    type="range"
                    min={5}
                    max={40}
                    step={0.5}
                    value={draftWeights[tid]}
                    onChange={(e) =>
                      setDraftWeights((prev) => ({ ...prev, [tid]: Number(e.target.value) }))
                    }
                    className="w-full accent-[#1D4ED8]"
                  />
                </div>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* Honest Feedback Banners */}
      {errorMsg && (
        <div className="p-3 bg-[#FEE2E2] border border-[#FECACA] text-[#991B1B] text-xs rounded flex items-center justify-between gap-2">
          <span>{errorMsg}</span>
          <button type="button" onClick={() => setErrorMsg(null)} className="p-0.5 hover:bg-red-200 rounded cursor-pointer">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
      {toastMsg && (
        <div className="p-3 bg-[#DCFCE7] border border-[#86EFAC] text-[#14532D] text-xs rounded">
          {toastMsg}
        </div>
      )}

      {/* Two-Stage Workflow: Generate All 60 -> Verify All at Once -> Approve & Publish */}
      <section className="bg-white border border-[#D5DCE4] rounded-md p-5 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-bold text-[#111827]">
              Generate All 60 → Verify All at Once ({bootstrap.pipelineInfo.model})
            </h2>
            <p className="text-xs text-[#4B5563] mt-0.5">
              First generate the full 60-question paper without waiting on inline checks, then run bulk dual-pass verification across all questions in one step. Adjust difficulty on any question before approving.
            </p>
          </div>

          <button
            type="button"
            disabled={selectedPaper.verifiedCount === 0}
            onClick={handleApproveAllVerified}
            className="px-3.5 py-2 text-xs font-semibold text-[#15803D] bg-white border border-[#15803D] hover:bg-[#F0FDF4] disabled:opacity-40 rounded inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <CheckCircle2 className="w-3.5 h-3.5" />
            Approve All Verified ({selectedPaper.verifiedCount})
          </button>
        </div>

        {/* Step 1: Generate */}
        <div className="p-4 bg-[#F8FAFC] border border-[#D5DCE4] rounded space-y-3">
          <div className="text-xs font-bold text-[#111827]">
            Step 1 — Generate Questions ({selectedPaper.generatedCount}/60 generated)
          </div>
          <div className="flex flex-wrap items-end gap-4 text-xs">
            <label className="space-y-1">
              <span className="block text-[#4B5563] font-medium">Section Target</span>
              <select
                value={sectionFilter}
                onChange={(e) => setSectionFilter(e.target.value as ExamSection | 'ALL')}
                className="px-3 py-2 bg-white border border-[#CBD5E1] rounded"
              >
                <option value="ALL">All Sections (Q1–Q60)</option>
                <option value="A">Section A (MCQ Q1–Q30)</option>
                <option value="B">Section B (MSQ Q31–Q40)</option>
                <option value="C">Section C (NAT Q41–Q60)</option>
              </select>
            </label>

            <label className="space-y-1">
              <span className="block text-[#4B5563] font-medium">Batch Size</span>
              <select
                value={batchLimit}
                onChange={(e) => setBatchLimit(Number(e.target.value))}
                className="px-3 py-2 bg-white border border-[#CBD5E1] rounded font-mono"
              >
                <option value={60}>All 60 slots (full paper)</option>
                <option value={20}>20 slots</option>
                <option value={10}>10 slots</option>
                <option value={5}>5 slots (quick test)</option>
              </select>
            </label>

            <label className="flex items-center gap-2 pb-2 cursor-pointer">
              <input
                type="checkbox"
                checked={runBlindPass}
                onChange={(e) => setRunBlindPass(e.target.checked)}
                className="accent-[#1D4ED8]"
              />
              <span>Verify inline while generating (slower)</span>
            </label>

            <label className="flex items-center gap-2 pb-2 cursor-pointer">
              <input
                type="checkbox"
                checked={overwriteExisting}
                onChange={(e) => setOverwriteExisting(e.target.checked)}
                className="accent-[#1D4ED8]"
              />
              <span>Overwrite existing slots</span>
            </label>

            <button
              type="button"
              disabled={Boolean(busyMessage) || isPaperJobRunning}
              onClick={handleStartBatch}
              className="ml-auto px-5 py-2 text-xs font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] disabled:bg-[#E5E7EB] disabled:text-[#64748B] rounded inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer disabled:cursor-not-allowed"
            >
              <Play className="w-3.5 h-3.5" />
              {busyMessage ||
                (isPaperJobRunning
                  ? 'Job Running…'
                  : batchLimit === 60 && !overwriteExisting
                  ? `Generate All Empty (${Math.max(0, 60 - selectedPaper.generatedCount)})`
                  : `Generate Batch (${batchLimit})`)}
            </button>
          </div>
        </div>

        {/* Step 2: Verify All at Once */}
        <div className="p-4 bg-[#F8FAFC] border border-[#D5DCE4] rounded flex flex-wrap items-end justify-between gap-4 text-xs">
          <div className="flex flex-wrap items-end gap-4">
            <div className="space-y-1">
              <div className="font-bold text-[#111827]">
                Step 2 — Verify All Questions at Once
              </div>
              <p className="text-[11px] text-[#4B5563]">
                Batched dual-pass verification: Pass-2 blind solve + <span className="font-mono">mathjs</span> + syllabus + dedup (10 questions per Gemini call — only 6 calls for all 60).
              </p>
            </div>
            <label className="space-y-1">
              <span className="block text-[#4B5563] font-medium">Scope</span>
              <select
                value={verifyScope}
                onChange={(e) => setVerifyScope(e.target.value as 'unverified' | 'flagged' | 'all')}
                className="px-3 py-2 bg-white border border-[#CBD5E1] rounded"
              >
                <option value="unverified">Unverified / Pending ({unverifiedCount})</option>
                <option value="flagged">Flagged / Rejected ({flaggedCount})</option>
                <option value="all">All Generated ({questions.length})</option>
              </select>
            </label>
          </div>

          <button
            type="button"
            disabled={verifyBusy || isPaperJobRunning || verifyTargetCount === 0}
            onClick={handleVerifyAll}
            className="px-5 py-2 text-xs font-semibold text-white bg-[#15803D] hover:bg-[#166534] disabled:bg-[#E5E7EB] disabled:text-[#64748B] rounded inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer disabled:cursor-not-allowed"
          >
            <ShieldCheck className="w-3.5 h-3.5" />
            {verifyBusy
              ? 'Queuing Verification…'
              : isPaperJobRunning
              ? 'Job Running…'
              : `Verify All at Once (${verifyTargetCount})`}
          </button>
        </div>

        {/* Single Quiet Inline Progress Monitor (no multiple popups) */}
        {paperJobs.length > 0 && (() => {
          const primaryJob = paperJobs[0];
          const olderJobs = paperJobs.slice(1);
          const renderJobCard = (job: BatchJob) => (
            <div key={job.id} className="p-3 bg-[#F8FAFC] border border-[#D5DCE4] rounded text-xs space-y-1.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="font-mono font-semibold text-[#111827]">
                  {job.jobKind === 'verify' ? 'VERIFY ALL' : 'GENERATE'} · {job.status.toUpperCase()}
                  {job.currentSlotLabel ? ` — ${job.currentSlotLabel}` : ''}
                </div>
                <div className="font-mono font-tabular text-[#4B5563]">
                  {job.completedCount}/{job.totalRequested}{' '}
                  {job.jobKind === 'verify' ? 'checked' : 'gen'} · {job.verifiedCount} verified · {job.rejectedCount} flagged
                </div>
              </div>
              <div className="h-1.5 w-full bg-[#E5E7EB] rounded overflow-hidden">
                <div
                  className={`h-full transition-all ${
                    job.status === 'failed'
                      ? 'bg-[#C2410C]'
                      : job.jobKind === 'verify'
                      ? 'bg-[#15803D]'
                      : 'bg-[#1D4ED8]'
                  }`}
                  style={{ width: `${Math.round((job.completedCount / Math.max(1, job.totalRequested)) * 100)}%` }}
                />
              </div>
              <div className="text-[11px] text-[#4B5563] font-mono max-h-20 overflow-y-auto">
                {job.logs.slice(-3).map((line, i) => (
                  <div key={i}>{line}</div>
                ))}
              </div>
            </div>
          );

          return (
            <div className="space-y-2 pt-1">
              {renderJobCard(primaryJob)}
              {olderJobs.length > 0 && (
                <div className="space-y-2">
                  <button
                    type="button"
                    onClick={() => setShowPastJobs((v) => !v)}
                    className="text-[11px] font-medium text-[#4B5563] hover:text-[#111827] underline cursor-pointer"
                  >
                    {showPastJobs ? 'Hide previous runs' : `Show ${olderJobs.length} previous run(s)`}
                  </button>
                  {showPastJobs && olderJobs.map(renderJobCard)}
                </div>
              )}
            </div>
          );
        })()}
      </section>

      {/* Question Bank Review Table */}
      <section className="bg-white border border-[#D5DCE4] rounded-md overflow-hidden">
        <div className="px-5 py-3 bg-[#E9EEF4] border-b border-[#D5DCE4] flex flex-wrap items-center justify-between gap-3">
          <span className="text-xs font-bold text-[#111827]">
            {selectedPaper.code} Question Bank ({filteredQuestions.length} of {questions.length} generated)
          </span>
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="px-2.5 py-1 bg-white border border-[#CBD5E1] rounded"
            >
              <option value="ALL">All Statuses</option>
              <option value="Generated">Generated</option>
              <option value="Pending verification">Pending verification</option>
              <option value="Verified">Verified</option>
              <option value="Rejected">Rejected</option>
              <option value="Approved for mock test">Approved for mock test</option>
            </select>
            <select
              value={topicFilter}
              onChange={(e) => setTopicFilter(e.target.value)}
              className="px-2.5 py-1 bg-white border border-[#CBD5E1] rounded"
            >
              <option value="ALL">All Topics</option>
              {ALL_SYLLABUS_TOPIC_IDS.map((tid) => (
                <option key={tid} value={tid}>{TOPIC_MAP[tid].shortLabel}</option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => void loadPaperQuestions(selectedPaperId)}
              className="p-1.5 bg-white border border-[#CBD5E1] rounded hover:bg-[#F8FAFC] cursor-pointer"
              title="Refresh table"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loadingQs ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>

        {filteredQuestions.length === 0 ? (
          <div className="p-10 text-center text-xs text-[#4B5563] space-y-2">
            <p className="font-semibold text-[#111827]">No questions generated for this view yet.</p>
            <p>Click <strong>Generate All Empty</strong> above to generate original IIT JAM 2027 questions via Gemini, then run <strong>Verify All at Once</strong>.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs font-tabular">
              <thead className="bg-[#F8FAFC] text-[#4B5563] border-b border-[#D5DCE4]">
                <tr>
                  <th className="text-left px-4 py-2.5 font-semibold">Slot</th>
                  <th className="text-left px-4 py-2.5 font-semibold">Type / Marks</th>
                  <th className="text-left px-4 py-2.5 font-semibold">Topic & Category</th>
                  <th className="text-left px-4 py-2.5 font-semibold">Diff</th>
                  <th className="text-right px-4 py-2.5 font-semibold">Max Sim</th>
                  <th className="text-left px-4 py-2.5 font-semibold">Status</th>
                  <th className="text-right px-4 py-2.5 font-semibold">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5E7EB]">
                {filteredQuestions.map((q) => (
                  <tr key={q.id} className="hover:bg-[#F8FAFC]">
                    <td className="px-4 py-2.5 font-mono font-bold text-[#111827]">Q{q.slotNumber}</td>
                    <td className="px-4 py-2.5 font-mono text-[#4B5563]">
                      Sec {q.section} · {q.type} · {q.marks}m
                    </td>
                    <td className="px-4 py-2.5">
                      <div className="font-medium text-[#111827]">{TOPIC_MAP[q.topic]?.shortLabel}</div>
                      <div className="text-[11px] text-[#64748B]">{q.category}</div>
                    </td>
                    <td className="px-4 py-2.5">
                      <select
                        value={q.difficulty}
                        disabled={actionBusyId === q.id}
                        aria-label={`Change difficulty for Q${q.slotNumber}`}
                        onChange={(e) =>
                          void handleUpdateQuestion(q.id, {
                            difficulty: e.target.value as DifficultyLevel,
                          })
                        }
                        className="px-2 py-1 text-[11px] font-mono bg-white border border-[#CBD5E1] rounded focus:outline-none focus:border-[#1D4ED8]"
                      >
                        {(['D1', 'D2', 'D3', 'D4', 'D5'] as DifficultyLevel[]).map((d) => (
                          <option key={d} value={d}>
                            {d}
                          </option>
                        ))}
                      </select>
                      {q.reviewerNotes && (
                        <div className="text-[10px] text-[#64748B] truncate max-w-[120px] mt-0.5" title={q.reviewerNotes}>
                          Note: {q.reviewerNotes}
                        </div>
                      )}
                    </td>
                    <td
                      className={`px-4 py-2.5 text-right font-mono font-semibold ${
                        q.verification?.similarity?.flaggedDuplicate ? 'text-[#C2410C]' : 'text-[#4B5563]'
                      }`}
                    >
                      {((q.verification?.similarity?.overallSimilarity || 0) * 100).toFixed(0)}%
                    </td>
                    <td className="px-4 py-2.5">
                      <span
                        className={`font-semibold ${
                          q.status === 'Approved for mock test'
                            ? 'text-[#15803D]'
                            : q.status === 'Verified'
                            ? 'text-[#1D4ED8]'
                            : q.status === 'Rejected'
                            ? 'text-[#C2410C]'
                            : 'text-[#4B5563]'
                        }`}
                      >
                        {q.status}
                      </span>
                    </td>
                    <td className="px-4 py-2.5 text-right space-x-1.5 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => setInspectQ(q)}
                        className="px-2.5 py-1 bg-white border border-[#CBD5E1] hover:border-[#1D4ED8] rounded text-[11px] font-medium cursor-pointer"
                      >
                        Inspect Audit
                      </button>
                      <button
                        type="button"
                        disabled={actionBusyId === q.id}
                        onClick={() => void handleUpdateQuestion(q.id, { status: 'Approved for mock test' })}
                        className="px-2.5 py-1 bg-[#15803D] hover:bg-[#166534] text-white rounded text-[11px] font-semibold cursor-pointer"
                      >
                        Approve
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Verification Audit Drawer */}
      {inspectQ && (
        <div className="fixed inset-0 z-50 bg-black/45 flex justify-end">
          <div className="w-full max-w-3xl bg-white h-full flex flex-col shadow-2xl overflow-hidden">
            <div className="px-5 py-3.5 bg-[#1D4ED8] text-white flex items-center justify-between gap-4 shrink-0">
              <div>
                <div className="text-sm font-bold">
                  {inspectQ.id} · Q{inspectQ.slotNumber} Verification Audit
                </div>
                <div className="text-[11px] text-blue-100">
                  {TOPIC_MAP[inspectQ.topic]?.label} · {inspectQ.category} · {inspectQ.type} ({inspectQ.marks}m)
                </div>
              </div>
              <button type="button" onClick={() => setInspectQ(null)} className="p-1 hover:bg-[#1E40AF] rounded cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-6 space-y-5 text-xs">
              {/* Stem & Options */}
              <div className="space-y-3">
                <div className="text-sm text-[#111827]">
                  <MathText text={inspectQ.stem} />
                </div>
                {inspectQ.options.length > 0 && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {inspectQ.options.map((opt) => (
                      <div key={opt.id} className="p-2.5 border border-[#D5DCE4] rounded bg-[#F8FAFC]">
                        <strong className="font-mono mr-1.5">({opt.id})</strong>
                        <MathText text={opt.text} />
                      </div>
                    ))}
                  </div>
                )}
                <div className="font-mono text-[#111827] bg-[#EFF6FF] border border-[#BFDBFE] px-3 py-2 rounded">
                  Generator Answer Key:{' '}
                  <strong>
                    {inspectQ.type === 'MCQ'
                      ? inspectQ.answerKey.mcq
                      : inspectQ.type === 'MSQ'
                      ? (inspectQ.answerKey.msq || []).join(', ')
                      : `${inspectQ.answerKey.natValue} [${inspectQ.answerKey.natMin}, ${inspectQ.answerKey.natMax}]`}
                  </strong>
                </div>
              </div>

              {/* Dual Solutions */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div className="p-3.5 border border-[#D5DCE4] rounded bg-[#F8FAFC] space-y-1">
                  <div className="font-bold text-[#1D4ED8]">Concise Solution (Post-Exam Student View)</div>
                  <MathText text={inspectQ.shortSolution} />
                </div>
                <div className="p-3.5 border border-[#D5DCE4] rounded bg-white space-y-1">
                  <div className="font-bold text-[#111827]">Internal Verification Solution (Detailed)</div>
                  <MathText text={inspectQ.verificationSolution} />
                </div>
              </div>

              {/* Automated Verification Report */}
              <div className="border border-[#D5DCE4] rounded overflow-hidden">
                <div className="px-4 py-2.5 bg-[#E9EEF4] border-b border-[#D5DCE4] font-bold text-[#111827] flex items-center justify-between">
                  <span>Multi-Stage Verification Summary</span>
                  <span className={inspectQ.verification.overallPassed ? 'text-[#15803D]' : 'text-[#C2410C]'}>
                    {inspectQ.verification.overallPassed ? 'ALL PASSED' : 'NEEDS REVIEW'}
                  </span>
                </div>
                <div className="p-4 space-y-3">
                  <div>
                    <strong>1. Syllabus & Format Gate:</strong>{' '}
                    {inspectQ.verification.syllabusValid && inspectQ.verification.formatValid ? (
                      <span className="text-[#15803D]">Passed official JAM 2027 MA check.</span>
                    ) : (
                      <span className="text-[#C2410C]">
                        {[...inspectQ.verification.syllabusIssues, ...inspectQ.verification.formatIssues].join('; ')}
                      </span>
                    )}
                  </div>

                  <div>
                    <strong>2. Duplicate Similarity Check:</strong>{' '}
                    <span className="font-mono">
                      {(inspectQ.verification.similarity.overallSimilarity * 100).toFixed(1)}%
                    </span>{' '}
                    vs <code>{inspectQ.verification.similarity.closestId}</code> ({inspectQ.verification.similarity.closestSource}) ·
                    Concept {(inspectQ.verification.similarity.conceptSimilarity * 100).toFixed(0)}% · Formula{' '}
                    {(inspectQ.verification.similarity.formulaSimilarity * 100).toFixed(0)}% · Struct{' '}
                    {(inspectQ.verification.similarity.structuralSimilarity * 100).toFixed(0)}% · Text{' '}
                    {(inspectQ.verification.similarity.textSimilarity * 100).toFixed(0)}%
                    {inspectQ.verification.similarity.flaggedDuplicate && (
                      <span className="ml-2 text-[#C2410C] font-semibold">DUPLICATE RISK</span>
                    )}
                  </div>

                  <div>
                    <strong>3. Programmatic mathjs Check:</strong>{' '}
                    {inspectQ.verification.programmatic.passed ? (
                      <span className="text-[#15803D]">Passed</span>
                    ) : (
                      <span className="text-[#C2410C]">{inspectQ.verification.programmatic.issues.join('; ')}</span>
                    )}
                    {inspectQ.verification.programmatic.notes.length > 0 && (
                      <ul className="list-disc pl-5 mt-1 text-[#4B5563]">
                        {inspectQ.verification.programmatic.notes.map((n, i) => <li key={i}>{n}</li>)}
                      </ul>
                    )}
                  </div>

                  <div className="pt-2 border-t border-[#E5E7EB]">
                    <strong>4. Pass-2 Independent Blind Solver:</strong>{' '}
                    {!inspectQ.verification.blindSolve ? (
                      <span className="text-[#64748B]">Not run yet. Click Re-run Verification below.</span>
                    ) : (
                      <div className="mt-1 space-y-1.5 text-[#111827]">
                        <div>
                          Independent Answer: <strong className="font-mono">{inspectQ.verification.blindSolve.independentAnswer}</strong> ·{' '}
                          Match:{' '}
                          <strong className={inspectQ.verification.blindSolve.matchesGenerator ? 'text-[#15803D]' : 'text-[#C2410C]'}>
                            {inspectQ.verification.blindSolve.matchesGenerator ? 'YES' : 'NO'}
                          </strong>{' '}
                          · Calibrated Diff: <strong className="font-mono">{inspectQ.verification.blindSolve.calibratedDifficulty}</strong>
                        </div>
                        {inspectQ.verification.blindSolve.issues.length > 0 && (
                          <div className="text-[#C2410C]">
                            Issues: {inspectQ.verification.blindSolve.issues.join(' | ')}
                          </div>
                        )}
                        <div className="p-2.5 bg-[#F8FAFC] border border-[#E5E7EB] rounded text-[#4B5563]">
                          <MathText text={inspectQ.verification.blindSolve.detailedProof} />
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* Suggest Difficulty Change & Regenerate */}
              <div className="p-4 border border-[#D5DCE4] rounded bg-[#F8FAFC] space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-bold text-[#111827]">
                    Suggest Difficulty Change (Current: <span className="font-mono">{inspectQ.difficulty}</span>)
                  </span>
                  <div className="flex items-center gap-1.5">
                    {(['D1', 'D2', 'D3', 'D4', 'D5'] as DifficultyLevel[]).map((d) => (
                      <button
                        key={d}
                        type="button"
                        onClick={() => setSuggestedDiff(d)}
                        className={`px-2.5 py-1 rounded font-mono text-xs border cursor-pointer ${
                          suggestedDiff === d
                            ? 'bg-[#1D4ED8] text-white border-[#1D4ED8]'
                            : 'bg-white text-[#111827] border-[#CBD5E1] hover:bg-[#E9EEF4]'
                        }`}
                      >
                        {d}
                      </button>
                    ))}
                  </div>
                </div>

                <input
                  type="text"
                  value={suggestionNote}
                  onChange={(e) => setSuggestionNote(e.target.value)}
                  placeholder="Optional guidance, e.g. 'Make this harder using a counterexample' or 'Simplify to a 2-step calculation'"
                  className="w-full px-3 py-2 text-xs bg-white border border-[#CBD5E1] rounded focus:outline-none focus:border-[#1D4ED8]"
                />

                <div className="flex flex-wrap items-center justify-between gap-3">
                  <label className="flex items-center gap-2 text-[11px] text-[#4B5563] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={verifyAfterRegen}
                      onChange={(e) => setVerifyAfterRegen(e.target.checked)}
                      className="accent-[#1D4ED8]"
                    />
                    <span>Verify immediately after regenerating</span>
                  </label>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={actionBusyId === inspectQ.id}
                      onClick={() =>
                        void handleUpdateQuestion(inspectQ.id, {
                          difficulty: suggestedDiff,
                          reviewerNotes: suggestionNote.trim() || undefined,
                        })
                      }
                      className="px-3 py-1.5 text-xs font-semibold bg-white border border-[#94A3B8] hover:bg-[#E9EEF4] rounded cursor-pointer"
                    >
                      Save Tag Only ({suggestedDiff})
                    </button>
                    <button
                      type="button"
                      disabled={actionBusyId === `regen-${inspectQ.slotNumber}`}
                      onClick={() =>
                        void handleRegenerateSlot(inspectQ.slotNumber, {
                          suggestedDifficulty: suggestedDiff,
                          note: suggestionNote.trim() || undefined,
                          verifyNow: verifyAfterRegen,
                        })
                      }
                      className="px-3.5 py-1.5 text-xs font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] disabled:opacity-50 rounded inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                      {actionBusyId === `regen-${inspectQ.slotNumber}`
                        ? 'Regenerating…'
                        : `Suggest ${suggestedDiff} & Regenerate`}
                    </button>
                  </div>
                </div>
              </div>
            </div>

            {/* Footer Actions */}
            <div className="px-5 py-3.5 bg-[#F8FAFC] border-t border-[#D5DCE4] flex flex-wrap items-center justify-between gap-2 shrink-0">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={actionBusyId === inspectQ.id}
                  onClick={() => void handleRerunBlindVerify(inspectQ.id)}
                  className="px-3 py-2 text-xs font-semibold bg-white border border-[#94A3B8] hover:bg-[#E9EEF4] rounded inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <ShieldCheck className="w-3.5 h-3.5" />
                  {actionBusyId === inspectQ.id ? 'Verifying…' : 'Verify This Question'}
                </button>
                <button
                  type="button"
                  disabled={actionBusyId === `regen-${inspectQ.slotNumber}`}
                  onClick={() =>
                    void handleRegenerateSlot(inspectQ.slotNumber, {
                      verifyNow: verifyAfterRegen,
                    })
                  }
                  className="px-3 py-2 text-xs font-semibold bg-white border border-[#1D4ED8] text-[#1D4ED8] hover:bg-[#EFF6FF] rounded inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  {actionBusyId === `regen-${inspectQ.slotNumber}` ? 'Regenerating…' : 'Regenerate Live'}
                </button>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => void handleUpdateQuestion(inspectQ.id, { status: 'Rejected' })}
                  className="px-3 py-2 text-xs font-semibold text-[#C2410C] bg-white border border-[#C2410C] hover:bg-[#FFF7ED] rounded inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <XCircle className="w-3.5 h-3.5" />
                  Reject
                </button>
                <button
                  type="button"
                  onClick={() => void handleUpdateQuestion(inspectQ.id, { status: 'Approved for mock test' })}
                  className="px-4 py-2 text-xs font-semibold text-white bg-[#15803D] hover:bg-[#166534] rounded inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Approve for Mock Test
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </main>
  );
};
