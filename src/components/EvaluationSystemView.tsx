import { useMemo, useState } from 'react';
import {
  Activity,
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Loader2,
  Play,
  Save,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type {
  Candidate,
  EvaluationRun,
  RubricWeights,
} from '../types';
import { formatTimestamp, normalizeWeights } from '../lib/sanitize';

interface EvaluationSystemViewProps {
  candidates: Candidate[];
  evaluations: EvaluationRun[];
  blindScreeningDefault: boolean;
  defaultWeights: RubricWeights;
  displayName: string;
  onSaveEvaluation: (run: Omit<EvaluationRun, 'id' | 'ownerId' | 'createdAt'>) => Promise<EvaluationRun>;
  onSavePreferences: (prefs: {
    displayName: string;
    blindScreeningDefault: boolean;
    weights: RubricWeights;
  }) => Promise<void>;
}

const ETHICS_IMAGE = '/src/assets/images/ethics_governance_visual_1797932286573.jpg';

const ARCHITECTURE_NODES = [
  {
    step: '01',
    title: 'Document Intake',
    detail: 'PDF, DOCX & text upload via Express + Multer',
  },
  {
    step: '02',
    title: 'Extraction Layer',
    detail: 'Mammoth text parser & Gemini PDF schema extraction',
  },
  {
    step: '03',
    title: 'Screening Agent Graph',
    detail: 'Normalize → Semantic Match → Fairness Auditor',
  },
  {
    step: '04',
    title: 'Firestore Persistence',
    detail: 'Owner-isolated profiles, jobs & audit snapshots',
  },
  {
    step: '05',
    title: 'Human Review UI',
    detail: 'Blind screening, comparison matrix & overrides',
  },
];

export function EvaluationSystemView({
  candidates,
  evaluations,
  blindScreeningDefault,
  defaultWeights,
  displayName,
  onSaveEvaluation,
  onSavePreferences,
}: EvaluationSystemViewProps) {
  const [tab, setTab] = useState<'benchmarks' | 'architecture' | 'governance'>('benchmarks');
  const [runningSuite, setRunningSuite] = useState(false);
  const [suiteError, setSuiteError] = useState<string | null>(null);
  const [latestHealth, setLatestHealth] = useState<{ status: string; latencyMs: number; model: string } | null>(null);
  const [activeRun, setActiveRun] = useState<EvaluationRun | null>(evaluations[0] || null);

  // Preferences form
  const [prefName, setPrefName] = useState(displayName);
  const [prefBlind, setPrefBlind] = useState(blindScreeningDefault);
  const [prefWeights, setPrefWeights] = useState<RubricWeights>({ ...defaultWeights });
  const [savingPrefs, setSavingPrefs] = useState(false);
  const [prefNotice, setPrefNotice] = useState<string | null>(null);

  const displayedRun = activeRun || evaluations[0] || null;

  const governanceStats = useMemo(() => {
    const reviewed = candidates.filter((c) => c.recruiterDecision !== 'pending');
    const overrides = reviewed.filter((c) => {
      const aiPositive = c.recommendationTier === 'strong_fit' || c.recommendationTier === 'moderate_fit';
      const humanNegative = c.recruiterDecision === 'reject';
      const aiNegative = c.recommendationTier === 'low_fit';
      const humanPositive = c.recruiterDecision === 'shortlist';
      return (aiPositive && humanNegative) || (aiNegative && humanPositive);
    });
    return {
      total: candidates.length,
      reviewed: reviewed.length,
      overrides: overrides.length,
    };
  }, [candidates]);

  const handleRunSuite = async () => {
    setRunningSuite(true);
    setSuiteError(null);
    try {
      const hStart = Date.now();
      const hResp = await fetch('/api/health');
      const hData = await hResp.json();
      setLatestHealth({
        status: hData.status || 'ok',
        latencyMs: Date.now() - hStart,
        model: hData.model || 'gemini-helium',
      });

      const resp = await fetch('/api/run-evaluation', { method: 'POST' });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || 'Evaluation benchmark failed.');

      const saved = await onSaveEvaluation({
        suiteName: data.suiteName,
        passCount: data.passCount,
        totalCount: data.totalCount,
        avgLatencyMs: data.avgLatencyMs,
        consistencyScore: data.consistencyScore,
        extractionAccuracy: data.extractionAccuracy,
        results: data.results,
      });
      setActiveRun(saved);
    } catch (err) {
      setSuiteError(err instanceof Error ? err.message : 'Unable to execute benchmark suite.');
    } finally {
      setRunningSuite(false);
    }
  };

  const handleSavePrefs = async () => {
    setSavingPrefs(true);
    setPrefNotice(null);
    try {
      const normalized = normalizeWeights(prefWeights);
      setPrefWeights(normalized);
      await onSavePreferences({
        displayName: prefName.trim() || 'Recruiter',
        blindScreeningDefault: prefBlind,
        weights: normalized,
      });
      setPrefNotice('Workspace preferences saved.');
    } finally {
      setSavingPrefs(false);
    }
  };

  const prefWeightSum =
    prefWeights.skills + prefWeights.experience + prefWeights.education + prefWeights.domainFit;

  return (
    <div className="space-y-6">
      {/* Sub-navigation Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
          <button
            onClick={() => setTab('benchmarks')}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
              tab === 'benchmarks' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Benchmark Suite
          </button>
          <button
            onClick={() => setTab('architecture')}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
              tab === 'architecture' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            System Architecture
          </button>
          <button
            onClick={() => setTab('governance')}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
              tab === 'governance' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Ethics &amp; Preferences
          </button>
        </div>

        {tab === 'benchmarks' && (
          <button
            onClick={handleRunSuite}
            disabled={runningSuite}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-[#1E3A8A] hover:bg-[#172554] disabled:opacity-60 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
          >
            {runningSuite ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                Running benchmarks...
              </>
            ) : (
              <>
                <Play className="w-4 h-4" />
                Run Live Benchmark
              </>
            )}
          </button>
        )}
      </div>

      {/* Benchmarks Tab */}
      {tab === 'benchmarks' && (
        <div className="space-y-6">
          {suiteError && (
            <div className="flex items-start gap-2 text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-4 py-3">
              <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
              <span>{suiteError}</span>
            </div>
          )}

          {displayedRun ? (
            <>
              <div className="bg-white border border-slate-200 rounded-xl grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-slate-200">
                <div className="p-5">
                  <p className="text-xs text-slate-500 mb-1">Tests Passed</p>
                  <p className="font-mono text-2xl font-semibold text-slate-900 tabular-nums">
                    {displayedRun.passCount}/{displayedRun.totalCount}
                  </p>
                </div>
                <div className="p-5">
                  <p className="text-xs text-slate-500 mb-1">Extraction Accuracy</p>
                  <p className="font-mono text-2xl font-semibold text-slate-900 tabular-nums">
                    {displayedRun.extractionAccuracy}%
                  </p>
                </div>
                <div className="p-5">
                  <p className="text-xs text-slate-500 mb-1">Consistency Index</p>
                  <p className="font-mono text-2xl font-semibold text-[#1E3A8A] tabular-nums">
                    {displayedRun.consistencyScore}%
                  </p>
                </div>
                <div className="p-5">
                  <p className="text-xs text-slate-500 mb-1">Average Latency</p>
                  <p className="font-mono text-2xl font-semibold text-slate-900 tabular-nums">
                    {(displayedRun.avgLatencyMs / 1000).toFixed(1)}s
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl divide-y divide-slate-100">
                  <div className="px-5 py-3.5 flex items-center justify-between">
                    <h3 className="font-display text-sm font-semibold text-slate-900">
                      {displayedRun.suiteName}
                    </h3>
                    <span className="text-xs text-slate-500 font-mono tabular-nums">
                      {formatTimestamp(displayedRun.createdAt)}
                      {latestHealth ? ` · API ${latestHealth.latencyMs}ms` : ''}
                    </span>
                  </div>
                  {displayedRun.results.map((r) => (
                    <div key={r.id} className="p-5 flex items-start gap-3">
                      {r.passed ? (
                        <CheckCircle2 className="w-4 h-4 text-emerald-600 mt-0.5 shrink-0" />
                      ) : (
                        <XCircle className="w-4 h-4 text-red-600 mt-0.5 shrink-0" />
                      )}
                      <div className="flex-1 min-w-0">
                        <div className="flex flex-wrap items-baseline justify-between gap-2">
                          <p className="text-sm font-medium text-slate-900">{r.name}</p>
                          <span className="font-mono text-xs text-slate-700 tabular-nums">
                            {r.metricLabel} · {(r.latencyMs / 1000).toFixed(1)}s
                          </span>
                        </div>
                        <p className="text-xs text-slate-600 mt-1 leading-relaxed">{r.details}</p>
                      </div>
                    </div>
                  ))}
                </div>

                <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5">
                  <h3 className="font-display text-sm font-semibold text-slate-900 mb-4">
                    Benchmark Scores
                  </h3>
                  <div className="h-56">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart
                        data={displayedRun.results.map((r) => ({
                          name: r.category,
                          score: r.score,
                        }))}
                        margin={{ top: 4, right: 8, bottom: 4, left: -14 }}
                      >
                        <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                        <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#475569' }} />
                        <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: '#64748B' }} />
                        <Tooltip
                          contentStyle={{
                            fontSize: '12px',
                            borderRadius: '8px',
                            border: '1px solid #E2E8F0',
                          }}
                        />
                        <Bar dataKey="score" fill="#1E3A8A" radius={[4, 4, 0, 0]} barSize={36} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>

                  {evaluations.length > 1 && (
                    <div className="pt-4 mt-4 border-t border-slate-100">
                      <h4 className="text-xs font-semibold text-slate-700 mb-2">Previous Runs</h4>
                      <div className="space-y-1.5">
                        {evaluations.slice(0, 4).map((ev) => (
                          <button
                            key={ev.id}
                            onClick={() => setActiveRun(ev)}
                            className={`w-full text-left px-2.5 py-1.5 rounded-md text-xs flex justify-between cursor-pointer ${
                              displayedRun.id === ev.id
                                ? 'bg-slate-100 text-slate-900 font-medium'
                                : 'text-slate-600 hover:bg-slate-50'
                            }`}
                          >
                            <span>{formatTimestamp(ev.createdAt)}</span>
                            <span className="font-mono tabular-nums">
                              {ev.passCount}/{ev.totalCount} · {ev.consistencyScore}%
                            </span>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </>
          ) : (
            <div className="bg-white border border-slate-200 rounded-xl p-10 text-center">
              <Activity className="w-8 h-8 text-slate-400 mx-auto mb-3" />
              <h3 className="font-display text-base font-semibold text-slate-900 mb-1">
                No benchmark runs saved yet
              </h3>
              <p className="text-sm text-slate-600 max-w-md mx-auto mb-6">
                Run the live benchmark suite to test structured resume parsing accuracy, blind candidate matching, repeat-run scoring consistency, and API latency.
              </p>
              <button
                onClick={handleRunSuite}
                disabled={runningSuite}
                className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-[#1E3A8A] hover:bg-[#172554] disabled:opacity-60 rounded-lg cursor-pointer"
              >
                <Play className="w-4 h-4" />
                Run first benchmark
              </button>
            </div>
          )}
        </div>
      )}

      {/* Architecture Blueprint Tab */}
      {tab === 'architecture' && (
        <div className="space-y-6">
          <div className="bg-white border border-slate-200 rounded-xl p-6">
            <h3 className="font-display text-base font-semibold text-slate-900 mb-1">
              End-to-End Screening Pipeline
            </h3>
            <p className="text-sm text-slate-600 mb-6">
              Data flows from uploaded PDF or DOCX documents through server-side extraction, chained AI evaluation nodes, and human-reviewed persistence.
            </p>
            <div className="grid grid-cols-1 md:grid-cols-5 gap-3 items-stretch">
              {ARCHITECTURE_NODES.map((node, idx) => (
                <div key={node.step} className="relative flex items-stretch gap-2">
                  <div className="flex-1 border border-slate-200 bg-slate-50/70 rounded-xl p-4 flex flex-col justify-between">
                    <span className="font-mono text-xs text-[#1E3A8A] font-semibold">{node.step}</span>
                    <div className="mt-3">
                      <h4 className="text-sm font-semibold text-slate-900">{node.title}</h4>
                      <p className="text-xs text-slate-600 mt-1 leading-relaxed">{node.detail}</p>
                    </div>
                  </div>
                  {idx < ARCHITECTURE_NODES.length - 1 && (
                    <ArrowRight className="hidden md:block w-4 h-4 text-slate-300 self-center shrink-0" />
                  )}
                </div>
              ))}
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-6">
            <h3 className="font-display text-base font-semibold text-slate-900 mb-4">
              System Curriculum Alignment
            </h3>
            <div className="divide-y divide-slate-100 text-sm">
              {[
                ['01. Architecture Design', 'Full-stack React + TypeScript + Express + Firestore blueprint connecting document intake, AI endpoints, and recruiter review.'],
                ['02. Resume Parsing & Extraction', 'Multipart PDF/DOCX/TXT ingestion using Mammoth and structured Gemini JSON schema extraction with completeness diagnostics.'],
                ['03. AI Screening Agent Graph', 'Chained Normalizer → Semantic Matcher & Rubric Scorer → Fairness Auditor workflow producing explainable insights and interview questions.'],
                ['04. Recruitment Management UI', 'Responsive dashboard with job rubric CRUD, searchable candidate grid, side-by-side comparison chart, and review drawer.'],
                ['05. Evaluation & Testing', 'Executable accuracy, blind-gate, repeat-run consistency, and latency benchmark suite persisted to Firestore.'],
              ].map(([title, desc]) => (
                <div key={title} className="py-3.5 grid grid-cols-1 md:grid-cols-12 gap-2">
                  <span className="md:col-span-4 font-medium text-slate-900">{title}</span>
                  <span className="md:col-span-8 text-slate-600 leading-relaxed">{desc}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Ethics & Preferences Tab */}
      {tab === 'governance' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6 space-y-5">
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-5 h-5 text-[#1E3A8A]" />
              <h3 className="font-display text-base font-semibold text-slate-900">
                Responsible AI &amp; Workspace Defaults
              </h3>
            </div>

            <div className="grid grid-cols-3 gap-4 py-4 border-y border-slate-100">
              <div>
                <p className="text-xs text-slate-500">Total Profiles</p>
                <p className="font-mono text-2xl font-semibold text-slate-900 tabular-nums">{governanceStats.total}</p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Human Reviewed</p>
                <p className="font-mono text-2xl font-semibold text-slate-900 tabular-nums">{governanceStats.reviewed}</p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Human Overrides</p>
                <p className="font-mono text-2xl font-semibold text-[#1E3A8A] tabular-nums">{governanceStats.overrides}</p>
              </div>
            </div>

            <div className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">Recruiter Display Name</label>
                <input
                  value={prefName}
                  onChange={(e) => setPrefName(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>

              <label className="flex items-start gap-3 cursor-pointer">
                <input
                  type="checkbox"
                  checked={prefBlind}
                  onChange={(e) => setPrefBlind(e.target.checked)}
                  className="mt-1 w-4 h-4 accent-[#1E3A8A]"
                />
                <div>
                  <span className="text-sm font-medium text-slate-900 block">
                    Enable Blind Screening by default
                  </span>
                  <span className="text-xs text-slate-500">
                    Automatically masks candidate names, email, phone, school names, and graduation years during AI screening and table review.
                  </span>
                </div>
              </label>

              <div>
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-semibold text-slate-900">Default Rubric Weights</span>
                  <span className="text-xs font-mono text-slate-500 tabular-nums">Sum: {prefWeightSum}%</span>
                </div>
                <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                  {(['skills', 'experience', 'education', 'domainFit'] as const).map((k) => (
                    <div key={k}>
                      <label className="block text-xs text-slate-600 mb-1 capitalize">
                        {k === 'domainFit' ? 'Domain Fit' : k}
                      </label>
                      <input
                        type="number"
                        min={0}
                        max={100}
                        value={prefWeights[k]}
                        onChange={(e) =>
                          setPrefWeights((p) => ({ ...p, [k]: Math.max(0, Number(e.target.value)) }))
                        }
                        className="w-full px-3 py-1.5 text-sm font-mono tabular-nums border border-slate-300 rounded-lg"
                      />
                    </div>
                  ))}
                </div>
              </div>

              <div className="flex items-center gap-3 pt-2">
                <button
                  onClick={handleSavePrefs}
                  disabled={savingPrefs}
                  className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-[#1E3A8A] hover:bg-[#172554] disabled:opacity-60 rounded-lg cursor-pointer"
                >
                  <Save className="w-4 h-4" />
                  {savingPrefs ? 'Saving...' : 'Save defaults'}
                </button>
                {prefNotice && <span className="text-xs text-emerald-700">{prefNotice}</span>}
              </div>
            </div>
          </div>

          <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="aspect-[4/3] bg-slate-100">
              <img
                src={ETHICS_IMAGE}
                alt="Balanced slate and aluminum blocks representing fair candidate evaluation"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </div>
            <div className="p-5 space-y-2">
              <h4 className="font-display text-sm font-semibold text-slate-900">
                Human-in-the-Loop Policy
              </h4>
              <p className="text-xs text-slate-600 leading-relaxed">
                AI screening scores support initial triage consistency and highlight verifiable evidence from applicant resumes. They do not automate final hiring or rejection decisions without recruiter review.
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
