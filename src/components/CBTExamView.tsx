import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Calculator,
  FileText,
  Info,
  PanelRightClose,
  PanelRightOpen,
  Delete,
  X,
  Clock,
} from 'lucide-react';
import type {
  ExamAttempt,
  ExamQuestionClient,
  ExamSection,
  PaletteStatus,
  QuestionResponse,
} from '../shared/types.ts';
import { TOPIC_MAP } from '../shared/syllabus.ts';
import { MathText } from './MathText.tsx';
import { PaletteBadge } from './PaletteBadge.tsx';
import { ScientificCalculator } from './ScientificCalculator.tsx';

interface CBTExamViewProps {
  initialAttempt: ExamAttempt;
  questions: ExamQuestionClient[];
  onSubmitted: (attempt: ExamAttempt) => void;
  onExitToHub: () => void;
}

function formatHHMMSS(totalSec: number): string {
  const s = Math.max(0, Math.floor(totalSec));
  const hh = Math.floor(s / 3600);
  const mm = Math.floor((s % 3600) / 60);
  const ss = s % 60;
  return [hh, mm, ss].map((n) => String(n).padStart(2, '0')).join(':');
}

function hasAnswer(q: ExamQuestionClient, r: QuestionResponse | undefined): boolean {
  if (!r) return false;
  if (q.type === 'MCQ') return Boolean(r.mcq);
  if (q.type === 'MSQ') return Array.isArray(r.msq) && r.msq.length > 0;
  if (q.type === 'NAT') return typeof r.nat === 'string' && r.nat.trim() !== '';
  return false;
}

export const CBTExamView: React.FC<CBTExamViewProps> = ({
  initialAttempt,
  questions,
  onSubmitted,
  onExitToHub,
}) => {
  const ordered = useMemo(
    () => [...questions].sort((a, b) => a.slotNumber - b.slotNumber),
    [questions]
  );

  const [currentSlot, setCurrentSlot] = useState<number>(
    ordered.some((q) => q.slotNumber === initialAttempt.lastActiveSlot)
      ? initialAttempt.lastActiveSlot
      : ordered[0]?.slotNumber ?? 1
  );
  const [responses, setResponses] = useState<Record<number, QuestionResponse>>(
    initialAttempt.responses || {}
  );
  const [paletteStates, setPaletteStates] = useState<Record<number, PaletteStatus>>(() => {
    const base = { ...(initialAttempt.paletteStates || {}) };
    if (ordered[0] && !base[ordered[0].slotNumber]) {
      base[ordered[0].slotNumber] = 'not_answered';
    }
    return base;
  });
  const [timeSpent, setTimeSpent] = useState<Record<number, number>>(
    initialAttempt.timeSpentSeconds || {}
  );
  const [remainingSeconds, setRemainingSeconds] = useState<number>(
    initialAttempt.remainingSeconds
  );
  const [saveNote, setSaveNote] = useState<string>('Auto-save ready');
  const [paletteOpen, setPaletteOpen] = useState<boolean>(true);
  const [calcOpen, setCalcOpen] = useState<boolean>(false);
  const [paperDrawerOpen, setPaperDrawerOpen] = useState<boolean>(false);
  const [instructionsOpen, setInstructionsOpen] = useState<boolean>(false);
  const [submitModalOpen, setSubmitModalOpen] = useState<boolean>(false);
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const submittedRef = useRef(false);
  const latestRef = useRef({ responses, paletteStates, timeSpent, remainingSeconds, currentSlot });
  latestRef.current = { responses, paletteStates, timeSpent, remainingSeconds, currentSlot };

  const currentQuestion = ordered.find((q) => q.slotNumber === currentSlot) || ordered[0];
  const currentDraft = responses[currentSlot] || {};

  const sectionsPresent = useMemo(() => {
    const secs: ExamSection[] = ['A', 'B', 'C'];
    return secs.filter((s) => ordered.some((q) => q.section === s));
  }, [ordered]);

  const persistDraft = async (
    nextResp = latestRef.current.responses,
    nextPalette = latestRef.current.paletteStates,
    nextTime = latestRef.current.timeSpent,
    nextRem = latestRef.current.remainingSeconds,
    nextSlot = latestRef.current.currentSlot
  ) => {
    if (submittedRef.current) return;
    try {
      const res = await fetch(`/api/attempts/${initialAttempt.id}/autosave`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          responses: nextResp,
          paletteStates: nextPalette,
          timeSpentSeconds: nextTime,
          remainingSeconds: nextRem,
          lastActiveSlot: nextSlot,
        }),
      });
      if (res.ok) {
        const ts = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
        setSaveNote(`Saved ${ts}`);
      }
    } catch {
      setSaveNote('Offline — retrying');
    }
  };

  const handleFinalSubmit = async (autoSubmitted = false) => {
    if (submittedRef.current) return;
    submittedRef.current = true;
    setSubmitting(true);
    setSubmitError(null);
    try {
      const snap = latestRef.current;
      const res = await fetch(`/api/attempts/${initialAttempt.id}/submit`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          responses: snap.responses,
          paletteStates: snap.paletteStates,
          timeSpentSeconds: snap.timeSpent,
          remainingSeconds: snap.remainingSeconds,
          autoSubmitted,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        submittedRef.current = false;
        setSubmitError(data.error || 'Submission failed. Please retry.');
        setSubmitting(false);
        return;
      }
      onSubmitted(data.attempt as ExamAttempt);
    } catch {
      submittedRef.current = false;
      setSubmitError('Network error during submission. Please retry.');
      setSubmitting(false);
    }
  };

  // Drift-resistant 1-second timer & per-question dwell time tracker
  useEffect(() => {
    const id = window.setInterval(() => {
      if (submittedRef.current) return;
      setTimeSpent((prev) => ({
        ...prev,
        [latestRef.current.currentSlot]: (prev[latestRef.current.currentSlot] || 0) + 1,
      }));
      setRemainingSeconds((prev) => {
        const next = Math.max(0, prev - 1);
        if (next === 0 && !submittedRef.current) {
          void handleFinalSubmit(true);
        }
        return next;
      });
    }, 1000);
    return () => window.clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Periodic background auto-save every 15 seconds
  useEffect(() => {
    const id = window.setInterval(() => {
      void persistDraft();
    }, 15000);
    return () => window.clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const jumpToSlot = (targetSlot: number) => {
    if (!ordered.some((q) => q.slotNumber === targetSlot)) return;
    const nextPalette = { ...paletteStates };
    if (!nextPalette[targetSlot] || nextPalette[targetSlot] === 'not_visited') {
      nextPalette[targetSlot] = 'not_answered';
    }
    setPaletteStates(nextPalette);
    setCurrentSlot(targetSlot);
    void persistDraft(responses, nextPalette, timeSpent, remainingSeconds, targetSlot);
  };

  const handleSaveAndNext = () => {
    if (!currentQuestion) return;
    const answered = hasAnswer(currentQuestion, responses[currentSlot]);
    const nextPalette: Record<number, PaletteStatus> = {
      ...paletteStates,
      [currentSlot]: answered ? 'answered' : 'not_answered',
    };
    const idx = ordered.findIndex((q) => q.slotNumber === currentSlot);
    const nextQ = ordered[idx + 1] || ordered[0];
    if (nextQ && nextQ.slotNumber !== currentSlot && (!nextPalette[nextQ.slotNumber] || nextPalette[nextQ.slotNumber] === 'not_visited')) {
      nextPalette[nextQ.slotNumber] = 'not_answered';
    }
    setPaletteStates(nextPalette);
    setCurrentSlot(nextQ.slotNumber);
    void persistDraft(responses, nextPalette, timeSpent, remainingSeconds, nextQ.slotNumber);
  };

  const handleMarkForReviewAndNext = () => {
    if (!currentQuestion) return;
    const answered = hasAnswer(currentQuestion, responses[currentSlot]);
    const nextPalette: Record<number, PaletteStatus> = {
      ...paletteStates,
      [currentSlot]: answered ? 'answered_marked_for_review' : 'marked_for_review',
    };
    const idx = ordered.findIndex((q) => q.slotNumber === currentSlot);
    const nextQ = ordered[idx + 1] || ordered[0];
    if (nextQ && nextQ.slotNumber !== currentSlot && (!nextPalette[nextQ.slotNumber] || nextPalette[nextQ.slotNumber] === 'not_visited')) {
      nextPalette[nextQ.slotNumber] = 'not_answered';
    }
    setPaletteStates(nextPalette);
    setCurrentSlot(nextQ.slotNumber);
    void persistDraft(responses, nextPalette, timeSpent, remainingSeconds, nextQ.slotNumber);
  };

  const handlePrevious = () => {
    const idx = ordered.findIndex((q) => q.slotNumber === currentSlot);
    if (idx > 0) jumpToSlot(ordered[idx - 1].slotNumber);
  };

  const handleClearResponse = () => {
    const nextResp = { ...responses, [currentSlot]: {} };
    const nextPalette = { ...paletteStates, [currentSlot]: 'not_answered' as PaletteStatus };
    setResponses(nextResp);
    setPaletteStates(nextPalette);
    void persistDraft(nextResp, nextPalette, timeSpent, remainingSeconds, currentSlot);
  };

  const updateMcq = (optId: 'A' | 'B' | 'C' | 'D') => {
    setResponses((prev) => ({
      ...prev,
      [currentSlot]: { mcq: optId },
    }));
  };

  const toggleMsq = (optId: 'A' | 'B' | 'C' | 'D') => {
    setResponses((prev) => {
      const cur = new Set(prev[currentSlot]?.msq || []);
      if (cur.has(optId)) cur.delete(optId);
      else cur.add(optId);
      return {
        ...prev,
        [currentSlot]: { msq: Array.from(cur).sort() as Array<'A' | 'B' | 'C' | 'D'> },
      };
    });
  };

  const updateNat = (val: string) => {
    // Allow optional leading minus, digits, and single decimal point
    if (val !== '' && !/^-?\d*\.?\d*$/.test(val)) return;
    setResponses((prev) => ({
      ...prev,
      [currentSlot]: { nat: val },
    }));
  };

  const pressNatKey = (key: string) => {
    const cur = currentDraft.nat || '';
    if (key === 'CLEAR') {
      updateNat('');
    } else if (key === 'BACK') {
      updateNat(cur.slice(0, -1));
    } else if (key === '-') {
      updateNat(cur.startsWith('-') ? cur.slice(1) : `-${cur}`);
    } else if (key === '.') {
      if (!cur.includes('.')) updateNat(cur === '' || cur === '-' ? `${cur}0.` : `${cur}.`);
    } else {
      updateNat(`${cur}${key}`);
    }
  };

  const statusCounts = useMemo(() => {
    const counts = {
      answered: 0,
      not_answered: 0,
      not_visited: 0,
      marked_for_review: 0,
      answered_marked_for_review: 0,
    };
    for (const q of ordered) {
      const st = paletteStates[q.slotNumber] || 'not_visited';
      counts[st]++;
    }
    return counts;
  }, [ordered, paletteStates]);

  const urgentTime = remainingSeconds < 600;

  if (!currentQuestion) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F4F6F9] p-6">
        <div className="bg-white border border-[#D5DCE4] rounded-md p-6 text-center space-y-3">
          <p className="text-sm font-semibold text-[#111827]">No questions loaded for this examination.</p>
          <button
            type="button"
            onClick={onExitToHub}
            className="px-4 py-2 text-xs font-semibold bg-[#1D4ED8] text-white rounded cursor-pointer"
          >
            Return to Mock Test Hub
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="h-screen flex flex-col bg-[#F4F6F9] overflow-hidden">
      {/* Authentic Full-Bleed CBT Exam Header */}
      <header className="h-14 shrink-0 bg-[#1D4ED8] text-white px-4 flex items-center justify-between gap-4 border-b border-[#1E40AF]">
        <div className="min-w-0 flex items-center gap-3">
          <span className="font-bold text-sm tracking-tight whitespace-nowrap shrink-0">MathForge CBT</span>
          <span aria-hidden="true" className="text-blue-200 hidden sm:inline">|</span>
          <span className="text-xs sm:text-sm font-medium truncate">
            {initialAttempt.paperId}: {initialAttempt.paperTitle}
            {initialAttempt.isPreview ? ' (Preview)' : ''}
          </span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setCalcOpen((v) => !v)}
            className={`px-2.5 py-1.5 text-xs font-medium rounded inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              calcOpen ? 'bg-white text-[#1D4ED8]' : 'bg-[#1E40AF] hover:bg-blue-900 text-white'
            }`}
          >
            <Calculator className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Calculator</span>
          </button>
          <button
            type="button"
            onClick={() => setPaperDrawerOpen(true)}
            className="px-2.5 py-1.5 text-xs font-medium rounded bg-[#1E40AF] hover:bg-blue-900 text-white inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <FileText className="w-3.5 h-3.5" />
            <span className="hidden md:inline">Question Paper</span>
          </button>
          <button
            type="button"
            onClick={() => setInstructionsOpen(true)}
            className="px-2.5 py-1.5 text-xs font-medium rounded bg-[#1E40AF] hover:bg-blue-900 text-white inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Info className="w-3.5 h-3.5" />
            <span className="hidden md:inline">Instructions</span>
          </button>

          <div
            className={`ml-2 px-3 py-1 rounded font-mono font-semibold text-sm font-tabular inline-flex items-center gap-1.5 ${
              urgentTime ? 'bg-[#C2410C] text-white' : 'bg-white text-[#111827]'
            }`}
            aria-live="polite"
          >
            <Clock className="w-3.5 h-3.5" />
            {formatHHMMSS(remainingSeconds)}
          </div>
        </div>
      </header>

      {/* Main Split Workspace */}
      <div className="flex-1 flex min-h-0 overflow-hidden">
        {/* Left Question Area */}
        <section className="flex-1 flex flex-col min-w-0 bg-white border-r border-[#D5DCE4]">
          {/* Section Navigation Tabs */}
          <div className="px-4 bg-[#E9EEF4] border-b border-[#D5DCE4] flex items-center justify-between gap-4 shrink-0">
            <div className="flex items-center gap-1 py-1.5 overflow-x-auto">
              {sectionsPresent.map((sec) => {
                const secQs = ordered.filter((q) => q.section === sec);
                const firstSlot = secQs[0]?.slotNumber;
                const isActive = currentQuestion.section === sec;
                const secAnswered = secQs.filter((q) => {
                  const st = paletteStates[q.slotNumber];
                  return st === 'answered' || st === 'answered_marked_for_review';
                }).length;
                const label = sec === 'A' ? 'Section A (MCQ)' : sec === 'B' ? 'Section B (MSQ)' : 'Section C (NAT)';

                return (
                  <button
                    key={sec}
                    type="button"
                    onClick={() => firstSlot && jumpToSlot(firstSlot)}
                    className={`px-3 py-1.5 text-xs font-semibold rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      isActive
                        ? 'bg-[#1D4ED8] text-white'
                        : 'bg-white text-[#111827] border border-[#CBD5E1] hover:bg-[#F8FAFC]'
                    }`}
                  >
                    {label} ({secAnswered}/{secQs.length})
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-3 shrink-0">
              <span className="hidden lg:inline text-[11px] font-mono text-[#4B5563]">{saveNote}</span>
              <button
                type="button"
                onClick={() => setPaletteOpen((v) => !v)}
                aria-label={paletteOpen ? 'Collapse question palette' : 'Expand question palette'}
                className="p-1.5 bg-white border border-[#CBD5E1] rounded hover:bg-[#F8FAFC] text-[#111827] cursor-pointer"
              >
                {paletteOpen ? <PanelRightClose className="w-4 h-4" /> : <PanelRightOpen className="w-4 h-4" />}
              </button>
            </div>
          </div>

          {/* Question Metadata Strip */}
          <div className="px-6 py-2.5 border-b border-[#D5DCE4] bg-[#F8FAFC] flex flex-wrap items-center justify-between gap-3 text-xs shrink-0">
            <div className="flex items-center gap-2 font-semibold text-[#111827]">
              <span>Question No. {currentQuestion.slotNumber}</span>
              <span aria-hidden="true" className="text-[#94A3B8]">·</span>
              <span className="font-mono">{currentQuestion.type}</span>
              <span aria-hidden="true" className="text-[#94A3B8]">·</span>
              <span className="font-normal text-[#4B5563]">
                {TOPIC_MAP[currentQuestion.topic]?.label || currentQuestion.topic}
              </span>
            </div>
            <div className="flex items-center gap-3 font-mono font-tabular">
              <span className="text-[#15803D] font-semibold">+{currentQuestion.marks} mark{currentQuestion.marks > 1 ? 's' : ''}</span>
              <span aria-hidden="true" className="text-[#94A3B8]">·</span>
              <span className={currentQuestion.negativeMarks < 0 ? 'text-[#C2410C] font-semibold' : 'text-[#4B5563]'}>
                Negative: {currentQuestion.negativeMarks < 0 ? (currentQuestion.marks === 1 ? '−1/3' : '−2/3') : '0'}
              </span>
            </div>
          </div>

          {/* Scrollable Question Stem & Response Input */}
          <div className="flex-1 overflow-y-auto px-6 sm:px-8 py-6">
            <div className="max-w-3xl space-y-6">
              <div className="text-[15.5px] text-[#111827]">
                <MathText text={currentQuestion.stem} />
              </div>

              {/* MCQ Options */}
              {currentQuestion.type === 'MCQ' && (
                <div className="space-y-2.5" role="radiogroup" aria-label="MCQ Options">
                  <div className="text-xs text-[#4B5563] mb-1">Select one correct option:</div>
                  {currentQuestion.options.map((opt) => {
                    const selected = currentDraft.mcq === opt.id;
                    return (
                      <label
                        key={opt.id}
                        onClick={() => updateMcq(opt.id)}
                        className={`flex items-start gap-3 p-3.5 rounded border transition-colors cursor-pointer ${
                          selected
                            ? 'border-[#1D4ED8] bg-[#EFF6FF]'
                            : 'border-[#D5DCE4] bg-white hover:bg-[#F8FAFC]'
                        }`}
                      >
                        <input
                          type="radio"
                          name={`mcq-${currentSlot}`}
                          checked={selected}
                          onChange={() => updateMcq(opt.id)}
                          className="mt-1 w-4 h-4 accent-[#1D4ED8] shrink-0"
                        />
                        <span className="font-mono font-semibold text-sm text-[#111827] shrink-0">({opt.id})</span>
                        <span className="text-[15px] text-[#111827] flex-1">
                          <MathText text={opt.text} />
                        </span>
                      </label>
                    );
                  })}
                </div>
              )}

              {/* MSQ Options */}
              {currentQuestion.type === 'MSQ' && (
                <div className="space-y-2.5" role="group" aria-label="MSQ Options">
                  <div className="text-xs text-[#4B5563] mb-1">
                    Select ALL correct option(s). No negative marking, no partial marking.
                  </div>
                  {currentQuestion.options.map((opt) => {
                    const selected = (currentDraft.msq || []).includes(opt.id);
                    return (
                      <label
                        key={opt.id}
                        className={`flex items-start gap-3 p-3.5 rounded border transition-colors cursor-pointer ${
                          selected
                            ? 'border-[#1D4ED8] bg-[#EFF6FF]'
                            : 'border-[#D5DCE4] bg-white hover:bg-[#F8FAFC]'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={selected}
                          onChange={() => toggleMsq(opt.id)}
                          className="mt-1 w-4 h-4 accent-[#1D4ED8] shrink-0"
                        />
                        <span className="font-mono font-semibold text-sm text-[#111827] shrink-0">({opt.id})</span>
                        <span className="text-[15px] text-[#111827] flex-1">
                          <MathText text={opt.text} />
                        </span>
                      </label>
                    );
                  })}
                </div>
              )}

              {/* NAT Numerical Input + Virtual Numeric Keypad */}
              {currentQuestion.type === 'NAT' && (
                <div className="space-y-3 max-w-[280px]">
                  <div className="text-xs text-[#4B5563]">
                    Enter your numerical answer using the keypad below or your keyboard.
                  </div>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={currentDraft.nat || ''}
                    onChange={(e) => updateNat(e.target.value)}
                    placeholder="Enter numerical value"
                    aria-label="Numerical Answer"
                    className="w-full px-3.5 py-2.5 font-mono text-base font-semibold bg-white border border-[#94A3B8] rounded focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/40 focus:border-[#1D4ED8]"
                  />

                  <div className="p-2.5 bg-[#F4F6F9] border border-[#D5DCE4] rounded grid grid-cols-3 gap-1.5 font-mono text-sm">
                    <button type="button" onClick={() => pressNatKey('BACK')} className="col-span-3 py-2 bg-[#E9EEF4] hover:bg-[#DCE4EE] rounded text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer">
                      <Delete className="w-3.5 h-3.5" />
                      Backspace
                    </button>
                    {['7', '8', '9', '4', '5', '6', '1', '2', '3'].map((k) => (
                      <button
                        key={k}
                        type="button"
                        onClick={() => pressNatKey(k)}
                        className="py-2.5 bg-white border border-[#CBD5E1] hover:bg-[#EFF6FF] rounded font-semibold cursor-pointer"
                      >
                        {k}
                      </button>
                    ))}
                    <button type="button" onClick={() => pressNatKey('0')} className="py-2.5 bg-white border border-[#CBD5E1] hover:bg-[#EFF6FF] rounded font-semibold cursor-pointer">0</button>
                    <button type="button" onClick={() => pressNatKey('.')} className="py-2.5 bg-white border border-[#CBD5E1] hover:bg-[#EFF6FF] rounded font-semibold cursor-pointer">.</button>
                    <button type="button" onClick={() => pressNatKey('-')} className="py-2.5 bg-white border border-[#CBD5E1] hover:bg-[#EFF6FF] rounded font-semibold cursor-pointer">−</button>
                    <button type="button" onClick={() => pressNatKey('CLEAR')} className="col-span-3 py-2 bg-[#FEE2E2] hover:bg-[#FECACA] text-[#991B1B] rounded text-xs font-semibold cursor-pointer">
                      Clear All
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Bottom Action Bar */}
          <footer className="px-4 sm:px-6 py-3 bg-[#F8FAFC] border-t border-[#D5DCE4] flex flex-wrap items-center justify-between gap-2 shrink-0">
            <div className="flex items-center gap-2 flex-wrap">
              <button
                type="button"
                onClick={handleMarkForReviewAndNext}
                className="px-3.5 py-2 text-xs font-semibold text-[#111827] bg-white border border-[#94A3B8] hover:bg-[#F3E8FF] hover:border-[#6D28D9] rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Mark for Review & Next
              </button>
              <button
                type="button"
                onClick={handleClearResponse}
                className="px-3.5 py-2 text-xs font-semibold text-[#111827] bg-white border border-[#94A3B8] hover:bg-[#E9EEF4] rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Clear Response
              </button>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={ordered.findIndex((q) => q.slotNumber === currentSlot) === 0}
                onClick={handlePrevious}
                className="px-3.5 py-2 text-xs font-semibold text-[#111827] bg-white border border-[#94A3B8] hover:bg-[#E9EEF4] disabled:opacity-40 rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Previous
              </button>
              <button
                type="button"
                onClick={handleSaveAndNext}
                className="px-5 py-2 text-xs font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Save & Next
              </button>
            </div>
          </footer>
        </section>

        {/* Right Collapsible Question Palette */}
        {paletteOpen && (
          <aside className="w-[290px] shrink-0 bg-[#F4F6F9] flex flex-col overflow-hidden">
            {/* Candidate Block */}
            <div className="px-4 py-3 bg-white border-b border-[#D5DCE4] flex items-center justify-between gap-2 shrink-0">
              <div>
                <div className="text-xs font-bold text-[#111827]">Candidate Workspace</div>
                <div className="text-[11px] text-[#4B5563]">
                  Attempt {initialAttempt.id.slice(0, 12)}
                </div>
              </div>
              <button
                type="button"
                onClick={onExitToHub}
                className="text-[11px] text-[#4B5563] hover:text-[#111827] underline cursor-pointer"
              >
                Pause & Exit
              </button>
            </div>

            {/* 5-State Legend Counts */}
            <div className="px-4 py-3 bg-white border-b border-[#D5DCE4] grid grid-cols-2 gap-x-2 gap-y-2 text-[11px] text-[#4B5563] shrink-0">
              <div className="flex items-center gap-2">
                <PaletteBadge status="answered" label={statusCounts.answered} size="sm" />
                <span>Answered</span>
              </div>
              <div className="flex items-center gap-2">
                <PaletteBadge status="not_answered" label={statusCounts.not_answered} size="sm" />
                <span>Not Answered</span>
              </div>
              <div className="flex items-center gap-2">
                <PaletteBadge status="not_visited" label={statusCounts.not_visited} size="sm" />
                <span>Not Visited</span>
              </div>
              <div className="flex items-center gap-2">
                <PaletteBadge status="marked_for_review" label={statusCounts.marked_for_review} size="sm" />
                <span>Marked</span>
              </div>
              <div className="col-span-2 flex items-center gap-2">
                <PaletteBadge status="answered_marked_for_review" label={statusCounts.answered_marked_for_review} size="sm" />
                <span>Answered & Marked for Review</span>
              </div>
            </div>

            {/* Palette Grid Grouped by Section */}
            <div className="flex-1 overflow-y-auto px-4 py-3 space-y-4">
              {sectionsPresent.map((sec) => {
                const secQs = ordered.filter((q) => q.section === sec);
                const heading = sec === 'A' ? 'Section A — MCQ' : sec === 'B' ? 'Section B — MSQ' : 'Section C — NAT';
                return (
                  <div key={sec} className="space-y-2">
                    <div className="px-2.5 py-1.5 bg-[#E9EEF4] border border-[#D5DCE4] rounded text-[11px] font-bold text-[#111827]">
                      {heading}
                    </div>
                    <div className="grid grid-cols-5 gap-2 place-items-center py-1">
                      {secQs.map((q) => (
                        <PaletteBadge
                          key={q.slotNumber}
                          status={paletteStates[q.slotNumber] || 'not_visited'}
                          label={q.slotNumber}
                          active={currentSlot === q.slotNumber}
                          onClick={() => jumpToSlot(q.slotNumber)}
                          title={`Q${q.slotNumber} · ${q.type} · ${q.marks}m`}
                        />
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Submit Button Footer */}
            <div className="p-3 bg-white border-t border-[#D5DCE4] shrink-0">
              <button
                type="button"
                onClick={() => setSubmitModalOpen(true)}
                className="w-full py-2.5 text-xs font-semibold text-white bg-[#15803D] hover:bg-[#166534] rounded transition-colors cursor-pointer"
              >
                Submit Examination
              </button>
            </div>
          </aside>
        )}
      </div>

      {/* Floating Scientific Calculator */}
      <ScientificCalculator open={calcOpen} onClose={() => setCalcOpen(false)} />

      {/* Question Paper Overview Drawer */}
      {paperDrawerOpen && (
        <div className="fixed inset-0 z-50 bg-black/40 flex justify-end">
          <div className="w-full max-w-2xl bg-white h-full flex flex-col shadow-2xl">
            <div className="px-5 py-3 bg-[#1D4ED8] text-white flex items-center justify-between">
              <span className="text-sm font-bold">Full Question Paper View</span>
              <button type="button" onClick={() => setPaperDrawerOpen(false)} className="p-1 hover:bg-[#1E40AF] rounded cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-5 space-y-4">
              {ordered.map((q) => (
                <button
                  key={q.slotNumber}
                  type="button"
                  onClick={() => {
                    jumpToSlot(q.slotNumber);
                    setPaperDrawerOpen(false);
                  }}
                  className="w-full text-left p-3.5 border border-[#D5DCE4] hover:border-[#1D4ED8] rounded space-y-1.5 cursor-pointer"
                >
                  <div className="text-xs font-mono text-[#4B5563]">
                    <span className="font-bold text-[#111827]">Q{q.slotNumber}</span> · Section {q.section} · {q.type} · +{q.marks}m
                  </div>
                  <div className="text-sm text-[#111827] line-clamp-3">
                    <MathText text={q.stem} />
                  </div>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Quick Instructions Modal */}
      {instructionsOpen && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <div className="w-full max-w-lg bg-white border border-[#D5DCE4] rounded-md overflow-hidden shadow-xl">
            <div className="px-5 py-3 bg-[#E9EEF4] border-b border-[#D5DCE4] flex items-center justify-between">
              <span className="text-sm font-bold text-[#111827]">Marking Scheme Reference</span>
              <button type="button" onClick={() => setInstructionsOpen(false)} className="p-1 hover:bg-[#D5DCE4] rounded cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 text-xs text-[#111827] space-y-2.5 leading-relaxed">
              <p><strong>Section A (MCQ, Q1–30):</strong> Q1–10 carry 1 mark (−1/3 negative). Q11–30 carry 2 marks (−2/3 negative).</p>
              <p><strong>Section B (MSQ, Q31–40):</strong> 2 marks each. No negative marking. No partial marking—all correct options must be selected.</p>
              <p><strong>Section C (NAT, Q41–60):</strong> Q41–50 carry 1 mark. Q51–60 carry 2 marks. No negative marking.</p>
              <p>Answered & Marked for Review responses are evaluated alongside Answered responses.</p>
            </div>
          </div>
        </div>
      )}

      {/* Submit Confirmation Modal */}
      {submitModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="w-full max-w-xl bg-white border border-[#D5DCE4] rounded-md overflow-hidden shadow-2xl">
            <div className="px-5 py-3.5 bg-[#E9EEF4] border-b border-[#D5DCE4] flex items-center justify-between">
              <span className="text-sm font-bold text-[#111827]">Exam Summary — Confirm Submission</span>
              <button
                type="button"
                disabled={submitting}
                onClick={() => setSubmitModalOpen(false)}
                className="p-1 hover:bg-[#D5DCE4] rounded cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-4">
              <div className="overflow-x-auto border border-[#D5DCE4] rounded">
                <table className="w-full text-xs font-tabular">
                  <thead className="bg-[#F8FAFC] text-[#4B5563]">
                    <tr className="border-b border-[#D5DCE4]">
                      <th className="text-left px-3 py-2 font-semibold">Section</th>
                      <th className="text-right px-3 py-2 font-semibold">Total</th>
                      <th className="text-right px-3 py-2 font-semibold">Answered</th>
                      <th className="text-right px-3 py-2 font-semibold">Not Ans</th>
                      <th className="text-right px-3 py-2 font-semibold">Marked</th>
                      <th className="text-right px-3 py-2 font-semibold">Not Visited</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E5E7EB]">
                    {sectionsPresent.map((sec) => {
                      const secQs = ordered.filter((q) => q.section === sec);
                      const ans = secQs.filter((q) => ['answered', 'answered_marked_for_review'].includes(paletteStates[q.slotNumber])).length;
                      const na = secQs.filter((q) => paletteStates[q.slotNumber] === 'not_answered').length;
                      const mk = secQs.filter((q) => paletteStates[q.slotNumber] === 'marked_for_review').length;
                      const nv = secQs.filter((q) => !paletteStates[q.slotNumber] || paletteStates[q.slotNumber] === 'not_visited').length;
                      return (
                        <tr key={sec}>
                          <td className="px-3 py-2 font-semibold">Section {sec}</td>
                          <td className="px-3 py-2 text-right font-mono">{secQs.length}</td>
                          <td className="px-3 py-2 text-right font-mono text-[#15803D] font-semibold">{ans}</td>
                          <td className="px-3 py-2 text-right font-mono text-[#C2410C]">{na}</td>
                          <td className="px-3 py-2 text-right font-mono text-[#6D28D9]">{mk}</td>
                          <td className="px-3 py-2 text-right font-mono">{nv}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <p className="text-xs text-[#4B5563]">
                Are you sure you want to submit? After submission, your answers are locked and you will immediately unlock your detailed analytics and concise solutions.
              </p>

              {submitError && (
                <div className="p-2.5 bg-[#FEE2E2] border border-[#FECACA] text-[#991B1B] text-xs rounded">
                  {submitError}
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => setSubmitModalOpen(false)}
                  className="px-4 py-2 text-xs font-semibold text-[#111827] bg-white border border-[#94A3B8] hover:bg-[#E9EEF4] rounded cursor-pointer"
                >
                  Return to Exam
                </button>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => void handleFinalSubmit(false)}
                  className="px-5 py-2 text-xs font-semibold text-white bg-[#15803D] hover:bg-[#166534] rounded cursor-pointer"
                >
                  {submitting ? 'Submitting…' : 'Confirm & Submit'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
