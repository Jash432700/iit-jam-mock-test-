import React, { useState } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Legend,
} from 'recharts';
import type { DatasetSummary } from '../shared/types.ts';
import { TOPIC_MAP } from '../shared/syllabus.ts';

interface DatasetExplorerProps {
  dataset: DatasetSummary;
}

export const DatasetExplorer: React.FC<DatasetExplorerProps> = ({ dataset }) => {
  const [tab, setTab] = useState<'overview' | 'syllabus' | 'concepts' | 'similarity'>('overview');

  const topicChartData = dataset.topicIntelligence
    .filter((t) => t.totalHistoricalQuestions > 0)
    .map((t) => ({
      name: t.topicLabel.replace(' & Vector Calculus', ''),
      baseline: t.historicalMarksPct,
      recent3yr: t.recent3YrAvgMarksPct,
      priority: t.priorityScore,
    }));

  const yearlyDiffData = dataset.yearlyDifficulty.map((y) => ({
    year: y.year,
    avgDiff: y.avgDifficulty,
    perceived: y.avgPerceivedDifficulty,
    cutoff: y.officialCutoffPct,
  }));

  return (
    <main className="max-w-[1280px] mx-auto px-6 py-6 space-y-6">
      <section className="bg-white border border-[#D5DCE4] rounded-md overflow-hidden">
        <div className="px-5 py-3.5 bg-[#E9EEF4] border-b border-[#D5DCE4] flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-lg font-bold text-[#111827]">
              Historical Dataset & Pre-Extracted Features ({dataset.yearsCovered})
            </h1>
            <p className="text-xs text-[#4B5563] mt-0.5">
              Read-only view of your 7 uploaded files · Feature schema {dataset.featureMethodologyVersion} · No re-extraction performed
            </p>
          </div>
          <div className="inline-flex items-center gap-1 p-1 bg-white border border-[#CBD5E1] rounded">
            {(
              [
                { id: 'overview', label: 'Baseline Trends' },
                { id: 'syllabus', label: '2027 Syllabus Map' },
                { id: 'concepts', label: 'Concept Pairs' },
                { id: 'similarity', label: 'Similarity Pairs' },
              ] as const
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`px-3 py-1 text-xs font-medium rounded whitespace-nowrap shrink-0 cursor-pointer ${
                  tab === t.id ? 'bg-[#1D4ED8] text-white' : 'text-[#4B5563] hover:text-[#111827]'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-[#D5DCE4]">
          <div className="px-5 py-3.5">
            <div className="text-xs text-[#4B5563]">Historical Questions</div>
            <div className="text-2xl font-bold font-mono font-tabular text-[#111827] mt-0.5">
              {dataset.totalHistoricalQuestions}
            </div>
            <div className="text-[11px] text-[#64748B]">JSONL training archive</div>
          </div>
          <div className="px-5 py-3.5">
            <div className="text-xs text-[#4B5563]">Feature Vectors</div>
            <div className="text-2xl font-bold font-mono font-tabular text-[#111827] mt-0.5">
              {dataset.totalFeatureRows}
            </div>
            <div className="text-[11px] text-[#64748B]">{dataset.featureMethodologyVersion}</div>
          </div>
          <div className="px-5 py-3.5">
            <div className="text-xs text-[#4B5563]">Tracked Concepts</div>
            <div className="text-2xl font-bold font-mono font-tabular text-[#111827] mt-0.5">
              {dataset.totalConcepts}
            </div>
            <div className="text-[11px] text-[#64748B]">Evolution & co-occurrence</div>
          </div>
          <div className="px-5 py-3.5">
            <div className="text-xs text-[#4B5563]">Similarity Pairs</div>
            <div className="text-2xl font-bold font-mono font-tabular text-[#111827] mt-0.5">
              {dataset.totalSimilarityPairs}
            </div>
            <div className="text-[11px] text-[#64748B]">Reused for dedup scoring</div>
          </div>
        </div>
      </section>

      {tab === 'overview' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="bg-white border border-[#D5DCE4] rounded-md p-5 space-y-3">
              <h2 className="text-xs font-bold text-[#111827]">
                Historical Marks Share (%) vs. Recent 3-Year Average
              </h2>
              <div className="h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={topicChartData} margin={{ top: 8, right: 12, left: -12, bottom: 28 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
                    <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#4B5563' }} interval={0} angle={-18} textAnchor="end" />
                    <YAxis tick={{ fontSize: 11, fill: '#4B5563' }} />
                    <Tooltip />
                    <Legend wrapperStyle={{ fontSize: 11 }} />
                    <Bar dataKey="baseline" name="15-Yr Baseline %" fill="#1D4ED8" radius={[3, 3, 0, 0]} />
                    <Bar dataKey="recent3yr" name="Recent 3-Yr %" fill="#0284C7" radius={[3, 3, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="bg-white border border-[#D5DCE4] rounded-md p-5 space-y-3">
              <h2 className="text-xs font-bold text-[#111827]">
                Yearly Math vs. Perceived Difficulty (2012–2026)
              </h2>
              <div className="h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={yearlyDiffData} margin={{ top: 8, right: 12, left: -12, bottom: 8 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
                    <XAxis dataKey="year" tick={{ fontSize: 11, fill: '#4B5563' }} />
                    <YAxis domain={[2, 8]} tick={{ fontSize: 11, fill: '#4B5563' }} />
                    <Tooltip />
                    <Legend wrapperStyle={{ fontSize: 11 }} />
                    <Line type="monotone" dataKey="avgDiff" name="Math Difficulty" stroke="#1D4ED8" strokeWidth={2} dot={{ r: 3 }} />
                    <Line type="monotone" dataKey="perceived" name="Perceived Difficulty" stroke="#C2410C" strokeWidth={2} dot={{ r: 3 }} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          <section className="bg-white border border-[#D5DCE4] rounded-md overflow-hidden">
            <div className="px-5 py-3 bg-[#E9EEF4] border-b border-[#D5DCE4] text-xs font-bold text-[#111827]">
              Topic Preparation Intelligence (Raw Dataset Table)
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs font-tabular">
                <thead className="bg-[#F8FAFC] text-[#4B5563] border-b border-[#D5DCE4]">
                  <tr>
                    <th className="text-left px-4 py-2.5 font-semibold">Topic</th>
                    <th className="text-left px-4 py-2.5 font-semibold">Tier</th>
                    <th className="text-right px-4 py-2.5 font-semibold">Priority</th>
                    <th className="text-right px-4 py-2.5 font-semibold">Hist Qs</th>
                    <th className="text-right px-4 py-2.5 font-semibold">Hist Marks %</th>
                    <th className="text-right px-4 py-2.5 font-semibold">3-Yr Avg %</th>
                    <th className="text-right px-4 py-2.5 font-semibold">Avg Diff</th>
                    <th className="text-right px-4 py-2.5 font-semibold">Stability</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E5E7EB]">
                  {dataset.topicIntelligence.map((row) => (
                    <tr key={row.topicId} className="hover:bg-[#F8FAFC]">
                      <td className="px-4 py-2.5 font-semibold text-[#111827]">{row.topicLabel}</td>
                      <td className="px-4 py-2.5 text-[#4B5563]">{row.priorityTier}</td>
                      <td className="px-4 py-2.5 text-right font-mono">{row.priorityScore.toFixed(1)}</td>
                      <td className="px-4 py-2.5 text-right font-mono">{row.totalHistoricalQuestions}</td>
                      <td className="px-4 py-2.5 text-right font-mono">{row.historicalMarksPct.toFixed(2)}%</td>
                      <td className="px-4 py-2.5 text-right font-mono">{row.recent3YrAvgMarksPct.toFixed(2)}%</td>
                      <td className="px-4 py-2.5 text-right font-mono">{row.avgDifficulty.toFixed(2)}</td>
                      <td className="px-4 py-2.5 text-right font-mono">{row.frequencyStabilityIndex.toFixed(3)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}

      {tab === 'syllabus' && (
        <div className="space-y-4">
          <div className="bg-white border border-[#D5DCE4] rounded-md p-5 space-y-2">
            <h2 className="text-sm font-bold text-[#111827]">
              Official IIT JAM 2027 Mathematics (MA) Syllabus Enforcement
            </h2>
            <p className="text-xs text-[#4B5563]">
              Every generated question is mapped to one of the 6 core prescribed areas below (official reference: jam.iitkgp.ac.in/syllabus.html). Legacy out-of-syllabus records are excluded from generation:
            </p>
            <ul className="list-disc pl-5 text-xs text-[#111827] space-y-1 pt-1">
              {dataset.excludedNotes.map((n, i) => (
                <li key={i}>{n}</li>
              ))}
            </ul>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {dataset.syllabusTopics.map((topic) => (
              <article key={topic.id} className="bg-white border border-[#D5DCE4] rounded-md p-5 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-bold text-[#111827]">{topic.label}</h3>
                  <span className="text-xs font-mono font-semibold text-[#1D4ED8] font-tabular">
                    {dataset.baselineWeightsPct[topic.id].toFixed(1)}%
                  </span>
                </div>
                <p className="text-[11px] text-[#64748B]">{topic.officialSection}</p>
                <ul className="space-y-1 text-xs text-[#4B5563] list-disc pl-4">
                  {topic.subtopics.map((sub, i) => (
                    <li key={i}>{sub}</li>
                  ))}
                </ul>
              </article>
            ))}
          </div>
        </div>
      )}

      {tab === 'concepts' && (
        <section className="bg-white border border-[#D5DCE4] rounded-md overflow-hidden">
          <div className="px-5 py-3 bg-[#E9EEF4] border-b border-[#D5DCE4] flex items-center justify-between">
            <span className="text-xs font-bold text-[#111827]">
              Concept-Combination Engine Matrix ({dataset.conceptCombinations.length} active pairs)
            </span>
            <span className="text-[11px] text-[#4B5563]">
              Derived from historical top_related_concepts and syllabus structure
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs font-tabular">
              <thead className="bg-[#F8FAFC] text-[#4B5563] border-b border-[#D5DCE4]">
                <tr>
                  <th className="text-left px-4 py-2.5 font-semibold">Primary Concept</th>
                  <th className="text-left px-4 py-2.5 font-semibold">Combined Concept</th>
                  <th className="text-left px-4 py-2.5 font-semibold">Topics</th>
                  <th className="text-right px-4 py-2.5 font-semibold">Co-Occur</th>
                  <th className="text-left px-4 py-2.5 font-semibold">Pedagogical Rationale</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5E7EB]">
                {dataset.conceptCombinations.map((c) => (
                  <tr key={c.id} className="hover:bg-[#F8FAFC]">
                    <td className="px-4 py-2.5 font-semibold text-[#111827] capitalize">{c.primaryConcept}</td>
                    <td className="px-4 py-2.5 font-semibold text-[#1D4ED8] capitalize">{c.secondaryConcept}</td>
                    <td className="px-4 py-2.5 text-[#4B5563]">
                      {TOPIC_MAP[c.primaryTopic]?.shortLabel}
                      {c.isCrossTopic ? ` + ${TOPIC_MAP[c.secondaryTopic]?.shortLabel}` : ''}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono">{c.coOccurrenceCount}</td>
                    <td className="px-4 py-2.5 text-[#4B5563]">{c.rationale}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {tab === 'similarity' && (
        <section className="bg-white border border-[#D5DCE4] rounded-md overflow-hidden">
          <div className="px-5 py-3 bg-[#E9EEF4] border-b border-[#D5DCE4] flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-bold text-[#111827]">
              Historical Similarity Reference Pairs (Duplicate-Detection Baseline)
            </span>
            <span className="text-[11px] font-mono text-[#4B5563]">{dataset.similarityMethodology}</span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs font-tabular">
              <thead className="bg-[#F8FAFC] text-[#4B5563] border-b border-[#D5DCE4]">
                <tr>
                  <th className="text-left px-4 py-2.5 font-semibold">Pair ID</th>
                  <th className="text-left px-4 py-2.5 font-semibold">Questions</th>
                  <th className="text-left px-4 py-2.5 font-semibold">Shared Concepts</th>
                  <th className="text-right px-4 py-2.5 font-semibold">Concept</th>
                  <th className="text-right px-4 py-2.5 font-semibold">Formula</th>
                  <th className="text-right px-4 py-2.5 font-semibold">Struct</th>
                  <th className="text-right px-4 py-2.5 font-semibold">Text</th>
                  <th className="text-right px-4 py-2.5 font-semibold">Overall</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5E7EB]">
                {dataset.sampleSimilarityPairs.map((pair) => (
                  <tr key={pair.pairId} className="hover:bg-[#F8FAFC]">
                    <td className="px-4 py-2.5 font-mono text-[#4B5563]">{pair.pairId}</td>
                    <td className="px-4 py-2.5 font-mono text-[#111827]">{pair.questionIdA} / {pair.questionIdB}</td>
                    <td className="px-4 py-2.5 text-[#4B5563]">{pair.sharedConcepts}</td>
                    <td className="px-4 py-2.5 text-right font-mono">{pair.conceptSimilarity.toFixed(2)}</td>
                    <td className="px-4 py-2.5 text-right font-mono">{pair.formulaSimilarity.toFixed(2)}</td>
                    <td className="px-4 py-2.5 text-right font-mono">{pair.structuralSimilarity.toFixed(2)}</td>
                    <td className="px-4 py-2.5 text-right font-mono">{pair.textSimilarity.toFixed(2)}</td>
                    <td className="px-4 py-2.5 text-right font-mono font-semibold text-[#C2410C]">
                      {(pair.overallSimilarity * 100).toFixed(0)}%
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </main>
  );
};
