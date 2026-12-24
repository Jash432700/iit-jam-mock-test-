import React, { useEffect, useRef, useState } from 'react';
import { ArrowLeft, Download, ExternalLink, Printer } from 'lucide-react';
import type { GeneratedQuestion, MockPaperSummary } from '../shared/types.ts';
import { TOPIC_MAP } from '../shared/syllabus.ts';
import { MathText } from './MathText.tsx';

interface PrintablePaperViewProps {
  paperId: string;
  initialIncludeSolutions?: boolean;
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

function collectDocumentStyles(): string {
  const origin = window.location.origin;
  const chunks: string[] = [];
  for (const sheet of Array.from(document.styleSheets)) {
    try {
      const rules = Array.from(sheet.cssRules || []);
      const text = rules
        .map((r) => r.cssText)
        .join('\n')
        // Make relative asset/font URLs resolve cleanly if opened locally
        .replace(/url\((['"]?)\/(?!\/)/g, `url($1${origin}/`);
      if (text) chunks.push(text);
    } catch {
      // Cross-origin stylesheets (e.g., Google Fonts) are linked directly in <head>
    }
  }
  return chunks.join('\n');
}

function escapeHtmlTitle(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export const PrintablePaperView: React.FC<PrintablePaperViewProps> = ({
  paperId,
  initialIncludeSolutions = true,
  onBack,
}) => {
  const [paper, setPaper] = useState<MockPaperSummary | null>(null);
  const [questions, setQuestions] = useState<GeneratedQuestion[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [includeSolutions, setIncludeSolutions] = useState(initialIncludeSolutions);
  const [printBlockedNotice, setPrintBlockedNotice] = useState(false);

  const articleRef = useRef<HTMLElement | null>(null);
  const isInIframe = typeof window !== 'undefined' && window.self !== window.top;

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

  const handleTriggerPrint = () => {
    setPrintBlockedNotice(false);
    let beforePrintFired = false;
    const onBeforePrint = () => {
      beforePrintFired = true;
    };
    window.addEventListener('beforeprint', onBeforePrint, { once: true });

    try {
      window.print();
    } catch {
      setPrintBlockedNotice(true);
    }

    window.setTimeout(() => {
      window.removeEventListener('beforeprint', onBeforePrint);
      if (!beforePrintFired && isInIframe) {
        setPrintBlockedNotice(true);
      }
    }, 350);
  };

  const handleDownloadPrintableHtml = () => {
    if (!articleRef.current || !paper) return;
    const title = `${paper.code}: ${paper.title} — MathForge AI`;
    const styles = collectDocumentStyles();
    const articleHtml = articleRef.current.outerHTML;

    const fullHtml = `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtmlTitle(title)}</title>
  <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=IBM+Plex+Mono:wght@400;500;600&family=Plus+Jakarta+Sans:wght@500;600;700&family=Public+Sans:wght@400;500;600&display=swap" />
  <link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/katex@0.19.1/dist/katex.min.css" crossorigin="anonymous" />
  <style>
${styles}
    body { background: #F4F6F9; margin: 0; padding: 0; }
    .export-toolbar {
      position: sticky; top: 0; z-index: 20; background: #fff;
      border-bottom: 1px solid #D5DCE4; padding: 12px 24px;
      display: flex; align-items: center; justify-content: space-between; gap: 12px;
      font-family: "Public Sans", system-ui, sans-serif;
    }
    .export-btn {
      background: #1D4ED8; color: #fff; border: 0; border-radius: 4px;
      padding: 8px 16px; font-size: 12px; font-weight: 600; cursor: pointer;
    }
    .export-btn:hover { background: #1E40AF; }
    .export-wrap { max-width: 900px; margin: 24px auto; padding: 0 24px; }
    @media print {
      .export-toolbar { display: none !important; }
      .export-wrap { max-width: none; margin: 0; padding: 0; }
      body { background: #fff !important; }
    }
  </style>
</head>
<body>
  <div class="export-toolbar">
    <div style="font-size:12px;color:#4B5563;">
      <strong style="color:#111827;">${escapeHtmlTitle(paper.code)}</strong> · ${escapeHtmlTitle(paper.title)}
    </div>
    <button type="button" class="export-btn" onclick="window.print()">Print / Save as PDF</button>
  </div>
  <main class="export-wrap">
    ${articleHtml}
  </main>
</body>
</html>`;

    const blob = new Blob([fullHtml], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${paper.code}-${includeSolutions ? 'with-solutions' : 'questions-only'}.html`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const newTabPrintHref = `?print=${encodeURIComponent(paperId)}&solutions=${includeSolutions ? '1' : '0'}`;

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

        <div className="flex flex-wrap items-center gap-3">
          <label className="inline-flex items-center gap-2 text-xs font-medium text-[#111827] cursor-pointer select-none mr-1">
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
            onClick={handleDownloadPrintableHtml}
            title="Download a self-contained printable HTML file to open and Save as PDF in any browser"
            className="px-3 py-2 text-xs font-semibold text-[#111827] bg-white border border-[#CBD5E1] hover:bg-[#F8FAFC] disabled:opacity-40 rounded inline-flex items-center gap-1.5 cursor-pointer disabled:cursor-not-allowed"
          >
            <Download className="w-3.5 h-3.5" />
            Download Booklet (.html)
          </button>

          {isInIframe && !loading && questions.length > 0 && (
            <a
              href={newTabPrintHref}
              target="_blank"
              rel="noopener noreferrer"
              title="Open outside the embedded preview frame so native Print / Save as PDF works directly"
              className="px-3 py-2 text-xs font-semibold text-[#1D4ED8] bg-white border border-[#1D4ED8] hover:bg-[#EFF6FF] rounded inline-flex items-center gap-1.5"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              Open in New Tab
            </a>
          )}

          <button
            type="button"
            disabled={loading || questions.length === 0}
            onClick={handleTriggerPrint}
            className="px-4 py-2 text-xs font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] disabled:bg-[#E5E7EB] disabled:text-[#64748B] rounded inline-flex items-center gap-1.5 cursor-pointer disabled:cursor-not-allowed"
          >
            <Printer className="w-3.5 h-3.5" />
            Print / Save as PDF
          </button>
        </div>
      </div>

      {printBlockedNotice && (
        <div className="print:hidden max-w-[900px] mx-auto px-6 pt-4">
          <div className="bg-[#FFFBEB] border border-[#FDE68A] text-[#92400E] rounded-md px-4 py-3 text-xs flex flex-wrap items-center justify-between gap-3">
            <span>
              Your browser blocked <code className="font-mono">window.print()</code> inside the embedded preview frame. Use{' '}
              <strong>Open in New Tab</strong> (then click Print / Save as PDF) or click{' '}
              <strong>Download Booklet (.html)</strong> to print or save as PDF locally.
            </span>
            <div className="flex items-center gap-2 shrink-0">
              <a
                href={newTabPrintHref}
                target="_blank"
                rel="noopener noreferrer"
                className="px-3 py-1.5 font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded inline-flex items-center gap-1"
              >
                <ExternalLink className="w-3 h-3" />
                Open in New Tab
              </a>
              <button
                type="button"
                onClick={handleDownloadPrintableHtml}
                className="px-3 py-1.5 font-semibold text-[#111827] bg-white border border-[#CBD5E1] hover:bg-[#F8FAFC] rounded inline-flex items-center gap-1 cursor-pointer"
              >
                <Download className="w-3 h-3" />
                Download Booklet
              </button>
            </div>
          </div>
        </div>
      )}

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
          <article
            ref={articleRef}
            className="bg-white border border-[#D5DCE4] print:border-0 rounded-md p-8 print:p-0 space-y-7 text-[#111827]"
          >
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
                            {Math.abs(q.negativeMarks) > 0
                              ? `, −${Math.abs(q.negativeMarks).toFixed(2)} neg`
                              : ', no negative'}]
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
