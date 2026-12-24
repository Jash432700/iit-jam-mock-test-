import React, { useEffect, useState } from 'react';
import type {
  AppBootstrap,
  ExamAttempt,
  ExamQuestionClient,
  MockPaperSummary,
} from './shared/types.ts';
import { TopBar, type AppView } from './components/TopBar.tsx';
import { MockTestHub } from './components/MockTestHub.tsx';
import { InstructionsView } from './components/InstructionsView.tsx';
import { CBTExamView } from './components/CBTExamView.tsx';
import { AnalyticsView } from './components/AnalyticsView.tsx';
import { DatasetExplorer } from './components/DatasetExplorer.tsx';
import { AdminConsole } from './components/AdminConsole.tsx';
import { PrintablePaperView } from './components/PrintablePaperView.tsx';

export default function App() {
  const initialParams =
    typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : null;
  const initialPrintPaperId = initialParams?.get('print')?.trim() || '';
  const initialPrintSolutions = initialParams?.get('solutions') !== '0';

  const [bootstrap, setBootstrap] = useState<AppBootstrap | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [view, setView] = useState<AppView>(initialPrintPaperId ? 'print' : 'hub');
  const [selectedPaper, setSelectedPaper] = useState<MockPaperSummary | null>(null);
  const [adminPaperId, setAdminPaperId] = useState<string>('MOCK-01');
  const [printPaperId, setPrintPaperId] = useState<string>(initialPrintPaperId || 'MOCK-01');
  const [printReturnView, setPrintReturnView] = useState<AppView>('hub');

  // Active CBT exam state
  const [activeAttempt, setActiveAttempt] = useState<ExamAttempt | null>(null);
  const [activeQuestions, setActiveQuestions] = useState<ExamQuestionClient[]>([]);
  const [examStartBusy, setExamStartBusy] = useState(false);
  const [examStartError, setExamStartError] = useState<string | null>(null);

  // Analytics state
  const [selectedAttempt, setSelectedAttempt] = useState<ExamAttempt | null>(null);
  const [analyticsLoading, setAnalyticsLoading] = useState(false);

  const fetchBootstrap = async () => {
    try {
      const res = await fetch('/api/bootstrap');
      const data = await res.json();
      if (!res.ok) {
        setLoadError(data.error || 'Failed to load workspace data.');
        return;
      }
      setBootstrap(data as AppBootstrap);
      setLoadError(null);
    } catch {
      setLoadError('Unable to reach server API. Please ensure the server is running.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void fetchBootstrap();
  }, []);

  const loadSubmittedAttempt = async (attemptId: string) => {
    setAnalyticsLoading(true);
    try {
      const res = await fetch(`/api/attempts/${attemptId}`);
      const data = await res.json();
      if (res.ok && data.attempt) {
        setSelectedAttempt(data.attempt as ExamAttempt);
      }
    } finally {
      setAnalyticsLoading(false);
    }
  };

  const handleOpenInstructions = (paper: MockPaperSummary) => {
    setSelectedPaper(paper);
    setExamStartError(null);
    setView('instructions');
  };

  const handleStartExam = async (isPreview: boolean) => {
    if (!selectedPaper) return;
    setExamStartBusy(true);
    setExamStartError(null);
    try {
      const res = await fetch('/api/attempts/start', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ paperId: selectedPaper.id, isPreview }),
      });
      const data = await res.json();
      if (!res.ok) {
        setExamStartError(data.error || 'Could not start CBT examination.');
        return;
      }
      setActiveAttempt(data.attempt as ExamAttempt);
      setActiveQuestions(data.questions as ExamQuestionClient[]);
      setView('exam');
      void fetchBootstrap();
    } catch {
      setExamStartError('Network error starting CBT examination.');
    } finally {
      setExamStartBusy(false);
    }
  };

  const handleResumeAttempt = async (attemptId: string) => {
    try {
      const res = await fetch(`/api/attempts/${attemptId}`);
      const data = await res.json();
      if (res.ok && data.attempt && data.attempt.status === 'in_progress') {
        setActiveAttempt(data.attempt as ExamAttempt);
        setActiveQuestions(data.questions as ExamQuestionClient[]);
        setView('exam');
      } else {
        await fetchBootstrap();
      }
    } catch {
      await fetchBootstrap();
    }
  };

  const handleExamSubmitted = async (submittedAttempt: ExamAttempt) => {
    setActiveAttempt(null);
    setActiveQuestions([]);
    setSelectedAttempt(submittedAttempt);
    setView('analytics');
    await fetchBootstrap();
  };

  const handleNavigate = (nextView: AppView) => {
    setView(nextView);
    if (nextView === 'analytics' && !selectedAttempt && bootstrap) {
      const latestSubmitted = bootstrap.attempts.find((a) => a.status === 'submitted');
      if (latestSubmitted) void loadSubmittedAttempt(latestSubmitted.id);
    }
  };

  const handleOpenAdminForPaper = (paperId: string) => {
    setAdminPaperId(paperId);
    setView('admin');
  };

  const handleOpenPrintPaper = (paperId: string, returnTo: AppView) => {
    setPrintPaperId(paperId);
    setPrintReturnView(returnTo);
    setView('print');
  };

  const handleWorkspaceReset = async () => {
    setActiveAttempt(null);
    setActiveQuestions([]);
    setSelectedAttempt(null);
    setSelectedPaper(null);
    await fetchBootstrap();
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#F4F6F9] flex items-center justify-center p-6">
        <div className="bg-white border border-[#D5DCE4] rounded-md px-8 py-6 text-center space-y-2">
          <div className="text-base font-bold text-[#111827]">MathForge AI</div>
          <div className="text-xs text-[#4B5563]">
            Loading historical IIT JAM datasets and 10 mock exam blueprints…
          </div>
        </div>
      </div>
    );
  }

  if (loadError || !bootstrap) {
    return (
      <div className="min-h-screen bg-[#F4F6F9] flex items-center justify-center p-6">
        <div className="bg-white border border-[#FECACA] rounded-md px-8 py-6 text-center space-y-3 max-w-md">
          <div className="text-base font-bold text-[#991B1B]">Workspace Unavailable</div>
          <div className="text-xs text-[#4B5563]">{loadError || 'Bootstrap payload missing.'}</div>
          <button
            type="button"
            onClick={() => {
              setLoading(true);
              void fetchBootstrap();
            }}
            className="px-4 py-2 text-xs font-semibold text-white bg-[#1D4ED8] rounded cursor-pointer"
          >
            Retry
          </button>
        </div>
      </div>
    );
  }

  // Full-bleed distraction-free CBT view
  if (view === 'exam' && activeAttempt) {
    return (
      <CBTExamView
        initialAttempt={activeAttempt}
        questions={activeQuestions}
        onSubmitted={(att) => void handleExamSubmitted(att)}
        onExitToHub={() => {
          setView('hub');
          void fetchBootstrap();
        }}
      />
    );
  }

  // Dedicated print-ready booklet view (with answers & explanations below each question)
  if (view === 'print') {
    return (
      <PrintablePaperView
        paperId={printPaperId}
        initialIncludeSolutions={initialPrintSolutions}
        onBack={() => {
          if (typeof window !== 'undefined' && window.location.search.includes('print=')) {
            const url = new URL(window.location.href);
            url.searchParams.delete('print');
            url.searchParams.delete('solutions');
            window.history.replaceState({}, '', url.pathname + url.search);
          }
          setView(printReturnView);
        }}
      />
    );
  }

  return (
    <div className="min-h-screen bg-[#F4F6F9] flex flex-col">
      <div className="print:hidden">
        <TopBar
          activeView={view}
          onNavigate={handleNavigate}
          onPrimaryAction={() =>
            handleNavigate(view === 'admin' ? 'hub' : 'admin')
          }
          primaryLabel={view === 'admin' ? 'Open Exam Hub' : 'Open Admin'}
        />
      </div>

      <div className="flex-1">
        {view === 'hub' && (
          <MockTestHub
            bootstrap={bootstrap}
            onSelectPaperInstructions={handleOpenInstructions}
            onResumeAttempt={(id) => void handleResumeAttempt(id)}
            onOpenAdminForPaper={handleOpenAdminForPaper}
            onOpenAnalytics={() => handleNavigate('analytics')}
            onPrintPaper={(pid) => handleOpenPrintPaper(pid, 'hub')}
          />
        )}

        {view === 'instructions' && selectedPaper && (
          <InstructionsView
            paper={selectedPaper}
            starting={examStartBusy}
            error={examStartError}
            onBack={() => setView('hub')}
            onStartExam={(isPreview) => void handleStartExam(isPreview)}
          />
        )}

        {view === 'analytics' && (
          <AnalyticsView
            attemptsSummary={bootstrap.attempts}
            selectedAttempt={selectedAttempt}
            loading={analyticsLoading}
            onSelectAttempt={(id) => void loadSubmittedAttempt(id)}
            onGoToHub={() => setView('hub')}
          />
        )}

        {view === 'dataset' && <DatasetExplorer dataset={bootstrap.dataset} />}

        {view === 'admin' && (
          <AdminConsole
            bootstrap={bootstrap}
            initialPaperId={adminPaperId}
            onRefreshBootstrap={fetchBootstrap}
            onPreviewPaper={handleOpenInstructions}
            onPrintPaper={(pid) => handleOpenPrintPaper(pid, 'admin')}
            onWorkspaceReset={handleWorkspaceReset}
          />
        )}
      </div>

      <footer className="print:hidden bg-white border-t border-[#D5DCE4] px-6 py-3 text-[11px] text-[#64748B] flex flex-wrap items-center justify-between gap-2">
        <span>MathForge AI · IIT JAM 2027 Mathematics (MA) Practice & Verification Platform</span>
        <span>Official syllabus reference: jam.iitkgp.ac.in/syllabus.html</span>
      </footer>
    </div>
  );
}
