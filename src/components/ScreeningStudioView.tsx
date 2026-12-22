import { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  EyeOff,
  Loader2,
  Play,
  ShieldCheck,
  Workflow,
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
import type { Candidate, JobDescription, ScreeningResult } from '../types';
import {
  anonymizeLabel,
  formatRecommendationLabel,
  formatTimestamp,
} from '../lib/sanitize';

interface ScreeningStudioViewProps {
  jobs: JobDescription[];
  candidates: Candidate[];
  screenings: ScreeningResult[];
  blindMode: boolean;
  initialJobId?: string;
  initialCandidateId?: string;
  autoTrigger?: boolean;
  onAutoTriggerConsumed: () => void;
  onToggleBlindMode: (next: boolean) => void;
  onSaveScreening: (
    result: Omit<ScreeningResult, 'id' | 'ownerId' | 'createdAt'>,
    candidateCurrentStatus: Candidate['status'],
  ) => Promise<ScreeningResult>;
  onGoToIntake: () => void;
}

const AGENT_NODES = [
  'Profile & Requirement Normalizer',
  'Semantic Matcher & Rubric Scorer',
  'Fairness Auditor & Synthesizer',
];

export function ScreeningStudioView({
  jobs,
  candidates,
  screenings,
  blindMode,
  initialJobId,
  initialCandidateId,
  autoTrigger,
  onAutoTriggerConsumed,
  onToggleBlindMode,
  onSaveScreening,
  onGoToIntake,
}: ScreeningStudioViewProps) {
  const [selectedJobId, setSelectedJobId] = useState(initialJobId || jobs[0]?.id || '');
  const [selectedCandidateId, setSelectedCandidateId] = useState(initialCandidateId || '');
  const [running, setRunning] = useState(false);
  const [activeNodeIndex, setActiveNodeIndex] = useState(-1);
  const [error, setError] = useState<string | null>(null);
  const [activeResult, setActiveResult] = useState<ScreeningResult | null>(null);

  const jobCandidates = useMemo(
    () => candidates.filter((c) => c.jobId === selectedJobId),
    [candidates, selectedJobId],
  );

  useEffect(() => {
    if (initialJobId && initialJobId !== selectedJobId) {
      setSelectedJobId(initialJobId);
    }
  }, [initialJobId]);

  useEffect(() => {
    if (!selectedJobId && jobs[0]?.id) {
      setSelectedJobId(jobs[0].id);
    }
  }, [jobs, selectedJobId]);

  useEffect(() => {
    if (initialCandidateId && jobCandidates.some((c) => c.id === initialCandidateId)) {
      setSelectedCandidateId(initialCandidateId);
      return;
    }
    if (!jobCandidates.some((c) => c.id === selectedCandidateId)) {
      setSelectedCandidateId(jobCandidates[0]?.id || '');
    }
  }, [jobCandidates, initialCandidateId, selectedCandidateId]);

  const latestForCandidate = useMemo(
    () => screenings.find((s) => s.candidateId === selectedCandidateId && s.jobId === selectedJobId) || null,
    [screenings, selectedCandidateId, selectedJobId],
  );

  const displayedResult = activeResult && activeResult.candidateId === selectedCandidateId
    ? activeResult
    : latestForCandidate;

  const selectedJob = jobs.find((j) => j.id === selectedJobId) || null;
  const selectedCandidate = jobCandidates.find((c) => c.id === selectedCandidateId) || null;
  const candidateIndex = selectedCandidate
    ? jobCandidates.findIndex((c) => c.id === selectedCandidate.id)
    : 0;

  const handleRunAgent = async () => {
    if (!selectedJob || !selectedCandidate) {
      setError('Select both a job description and a candidate profile.');
      return;
    }
    setError(null);
    setRunning(true);
    setActiveNodeIndex(0);
    const timer1 = window.setTimeout(() => setActiveNodeIndex(1), 700);
    const timer2 = window.setTimeout(() => setActiveNodeIndex(2), 3400);

    try {
      const resp = await fetch('/api/screen-candidate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          job: {
            title: selectedJob.title,
            department: selectedJob.department,
            experienceMin: selectedJob.experienceMin,
            experienceMax: selectedJob.experienceMax,
            educationRequirement: selectedJob.educationRequirement,
            description: selectedJob.description,
            requiredSkills: selectedJob.requiredSkills,
            preferredSkills: selectedJob.preferredSkills,
            weights: selectedJob.weights,
          },
          candidate: {
            fullName: selectedCandidate.fullName,
            email: selectedCandidate.email,
            phone: selectedCandidate.phone,
            location: selectedCandidate.location,
            headline: selectedCandidate.headline,
            summary: selectedCandidate.summary,
            yearsExperience: selectedCandidate.yearsExperience,
            skills: selectedCandidate.skills,
            education: selectedCandidate.education,
            experience: selectedCandidate.experience,
            certifications: selectedCandidate.certifications,
            projects: selectedCandidate.projects,
            rawTextPreview: selectedCandidate.rawTextPreview,
          },
          blindMode,
        }),
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || 'Screening workflow failed.');

      const saved = await onSaveScreening(
        {
          jobId: selectedJob.id,
          candidateId: selectedCandidate.id,
          blindMode: data.blindMode,
          overallScore: data.overallScore,
          recommendation: data.recommendation,
          executiveSummary: data.executiveSummary,
          breakdown: data.breakdown,
          matchedSkills: data.matchedSkills,
          partialSkills: data.partialSkills,
          missingSkills: data.missingSkills,
          strengths: data.strengths,
          gaps: data.gaps,
          interviewQuestions: data.interviewQuestions,
          evidenceSnippets: data.evidenceSnippets,
          fairnessAudit: data.fairnessAudit,
          agentTrace: data.agentTrace,
          modelName: data.modelName,
        },
        selectedCandidate.status,
      );
      setActiveResult(saved);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to complete screening.');
    } finally {
      window.clearTimeout(timer1);
      window.clearTimeout(timer2);
      setRunning(false);
      setActiveNodeIndex(-1);
    }
  };

  useEffect(() => {
    if (autoTrigger && selectedJob && selectedCandidate && !running) {
      onAutoTriggerConsumed();
      void handleRunAgent();
    }
  }, [autoTrigger, selectedJob, selectedCandidate, running]);

  const chartData = displayedResult
    ? [
        { dimension: 'Skills', score: displayedResult.breakdown.skillsScore },
        { dimension: 'Experience', score: displayedResult.breakdown.experienceScore },
        { dimension: 'Education', score: displayedResult.breakdown.educationScore },
        { dimension: 'Domain Fit', score: displayedResult.breakdown.domainFitScore },
      ]
    : [];

  if (jobs.length === 0 || candidates.length === 0) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-10 text-center">
        <Workflow className="w-8 h-8 text-slate-400 mx-auto mb-3" />
        <h3 className="font-display text-base font-semibold text-slate-900 mb-1">
          Upload a candidate resume to run screening
        </h3>
        <p className="text-sm text-slate-600 max-w-md mx-auto mb-6">
          The screening agent evaluates a parsed candidate profile against your job requirements and rubric weights.
        </p>
        <button
          onClick={onGoToIntake}
          className="px-4 py-2 text-sm font-medium text-white bg-[#1E3A8A] hover:bg-[#172554] rounded-lg transition-colors cursor-pointer"
        >
          Go to Resume Intake
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Control Toolbar */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 grid grid-cols-1 lg:grid-cols-12 gap-4 items-end">
        <div className="lg:col-span-4">
          <label className="block text-xs font-medium text-slate-700 mb-1.5">Job Opening</label>
          <select
            value={selectedJobId}
            onChange={(e) => {
              setSelectedJobId(e.target.value);
              setActiveResult(null);
            }}
            className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
          >
            {jobs.map((j) => (
              <option key={j.id} value={j.id}>
                {j.title}
              </option>
            ))}
          </select>
        </div>

        <div className="lg:col-span-4">
          <label className="block text-xs font-medium text-slate-700 mb-1.5">Candidate Profile</label>
          <select
            value={selectedCandidateId}
            onChange={(e) => {
              setSelectedCandidateId(e.target.value);
              setActiveResult(null);
            }}
            className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
          >
            {jobCandidates.length === 0 ? (
              <option value="">No candidates for this job</option>
            ) : (
              jobCandidates.map((c, idx) => (
                <option key={c.id} value={c.id}>
                  {blindMode ? anonymizeLabel(idx, c.id) : c.fullName}
                  {c.overallScore > 0 ? ` — ${c.overallScore}/100` : ' (Unscreened)'}
                </option>
              ))
            )}
          </select>
        </div>

        <div className="lg:col-span-4 flex flex-wrap items-center justify-end gap-3">
          <button
            type="button"
            onClick={() => onToggleBlindMode(!blindMode)}
            className={`inline-flex items-center gap-2 px-3 py-2 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              blindMode
                ? 'bg-slate-900 text-white border-slate-900'
                : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
            }`}
          >
            <EyeOff className="w-3.5 h-3.5" />
            {blindMode ? 'Blind Mode On' : 'Blind Mode Off'}
          </button>

          <button
            onClick={handleRunAgent}
            disabled={running || !selectedCandidate}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-[#1E3A8A] hover:bg-[#172554] disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {running ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                Screening...
              </>
            ) : (
              <>
                <Play className="w-4 h-4" />
                Run Screening Agent
              </>
            )}
          </button>
        </div>
      </div>

      {error && (
        <div className="flex items-start gap-2 text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-4 py-3">
          <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Agent Workflow Trace Strip */}
      <div className="bg-white border border-slate-200 rounded-xl p-5">
        <div className="flex items-center justify-between mb-4">
          <h3 className="font-display text-sm font-semibold text-slate-900">
            Screening Agent Graph
          </h3>
          {displayedResult && (
            <span className="text-xs text-slate-500 font-mono tabular-nums">
              {formatTimestamp(displayedResult.createdAt)} · {displayedResult.modelName}
            </span>
          )}
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {AGENT_NODES.map((nodeName, idx) => {
            const traceStep = displayedResult?.agentTrace?.[idx];
            const isRunningStep = running && activeNodeIndex === idx;
            const isDoneStep = running ? activeNodeIndex > idx : Boolean(traceStep);
            const hasWarning = !running && traceStep?.status === 'warning';
            return (
              <div
                key={nodeName}
                className={`p-4 rounded-lg border transition-colors ${
                  isRunningStep
                    ? 'border-[#1E3A8A] bg-blue-50/40'
                    : hasWarning
                      ? 'border-amber-200 bg-amber-50/40'
                      : 'border-slate-200 bg-slate-50/50'
                }`}
              >
                <div className="flex items-center justify-between gap-2 mb-1.5">
                  <span className="text-xs font-semibold text-slate-900">
                    0{idx + 1}. {nodeName}
                  </span>
                  {isRunningStep ? (
                    <Loader2 className="w-3.5 h-3.5 text-[#1E3A8A] animate-spin shrink-0" />
                  ) : isDoneStep ? (
                    <CheckCircle2
                      className={`w-3.5 h-3.5 shrink-0 ${hasWarning ? 'text-amber-600' : 'text-emerald-600'}`}
                    />
                  ) : null}
                </div>
                <p className="text-xs text-slate-600 leading-relaxed">
                  {traceStep?.summary ||
                    (isRunningStep
                      ? 'Executing workflow node...'
                      : 'Waiting for screening run.')}
                </p>
                {traceStep && (
                  <p className="text-xs font-mono text-slate-400 mt-2 tabular-nums">
                    {traceStep.durationMs} ms
                  </p>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Results View */}
      {!displayedResult ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center">
          <p className="text-sm text-slate-600">
            Select a candidate and click <strong className="font-medium text-slate-900">Run Screening Agent</strong> to generate weighted fit scores, skill gap explanations, and interview probe questions.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Score & Breakdown */}
          <div className="lg:col-span-5 space-y-6">
            <div className="bg-white border border-slate-200 rounded-xl p-6">
              <div className="flex items-baseline justify-between gap-4 pb-4 border-b border-slate-100">
                <div>
                  <p className="text-xs font-medium text-slate-500">
                    {blindMode && selectedCandidate
                      ? anonymizeLabel(candidateIndex, selectedCandidate.id)
                      : selectedCandidate?.fullName}
                  </p>
                  <p className="text-base font-semibold text-slate-900 mt-0.5">
                    {formatRecommendationLabel(displayedResult.recommendation)}
                  </p>
                </div>
                <div className="text-right">
                  <span className="font-mono text-4xl font-semibold text-slate-900 tabular-nums">
                    {displayedResult.overallScore}
                  </span>
                  <span className="font-mono text-sm text-slate-400">/100</span>
                </div>
              </div>

              <div className="h-56 mt-5">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={chartData}
                    layout="vertical"
                    margin={{ top: 4, right: 20, bottom: 4, left: 10 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" horizontal={false} />
                    <XAxis type="number" domain={[0, 100]} tick={{ fontSize: 11, fill: '#64748B' }} />
                    <YAxis
                      type="category"
                      dataKey="dimension"
                      width={78}
                      tick={{ fontSize: 12, fill: '#334155' }}
                    />
                    <Tooltip
                      contentStyle={{
                        fontSize: '12px',
                        borderRadius: '8px',
                        border: '1px solid #E2E8F0',
                      }}
                    />
                    <Bar dataKey="score" fill="#1E3A8A" radius={[0, 4, 4, 0]} barSize={20} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
              {selectedJob && (
                <p className="text-xs text-slate-500 mt-2 font-mono tabular-nums">
                  Weights: Skills {selectedJob.weights.skills}% · Exp {selectedJob.weights.experience}% · Edu{' '}
                  {selectedJob.weights.education}% · Domain {selectedJob.weights.domainFit}%
                </p>
              )}
            </div>

            {/* Fairness & Responsible AI Audit */}
            <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-3">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-[#1E3A8A]" />
                <h4 className="font-display text-sm font-semibold text-slate-900">
                  Fairness &amp; Governance Audit
                </h4>
              </div>
              <p className="text-xs text-slate-500">
                PII Redaction: <span className="font-medium text-slate-800">{displayedResult.fairnessAudit.piiRedacted ? 'Enabled (blind evaluation)' : 'Disabled'}</span>
              </p>
              <p className="text-sm text-slate-700 leading-relaxed">
                {displayedResult.fairnessAudit.auditSummary}
              </p>
              {displayedResult.fairnessAudit.flags.length > 0 ? (
                <ul className="space-y-1.5 pt-2 border-t border-slate-100">
                  {displayedResult.fairnessAudit.flags.map((flag, i) => (
                    <li key={i} className="text-xs text-amber-800">
                      Warning: {flag}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-xs text-emerald-700 pt-2 border-t border-slate-100">
                  No bias or unsupported assumption warnings flagged.
                </p>
              )}
            </div>
          </div>

          {/* Explainable Narrative, Skills, Evidence, Interview Questions */}
          <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6 space-y-6">
            <div>
              <h4 className="font-display text-sm font-semibold text-slate-900 mb-2">
                Executive Screening Summary
              </h4>
              <p className="text-sm text-slate-700 leading-relaxed">
                {displayedResult.executiveSummary}
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-5 pt-4 border-t border-slate-100">
              <div>
                <h5 className="text-xs font-semibold text-emerald-800 mb-1.5">
                  Matched Skills ({displayedResult.matchedSkills.length})
                </h5>
                <p className="text-xs text-slate-700 leading-relaxed">
                  {displayedResult.matchedSkills.length > 0
                    ? displayedResult.matchedSkills.join(' · ')
                    : 'None detected'}
                </p>
              </div>
              <div>
                <h5 className="text-xs font-semibold text-amber-800 mb-1.5">
                  Partial / Adjacent ({displayedResult.partialSkills.length})
                </h5>
                <p className="text-xs text-slate-700 leading-relaxed">
                  {displayedResult.partialSkills.length > 0
                    ? displayedResult.partialSkills.join(' · ')
                    : 'None detected'}
                </p>
              </div>
              <div>
                <h5 className="text-xs font-semibold text-red-800 mb-1.5">
                  Missing Skills ({displayedResult.missingSkills.length})
                </h5>
                <p className="text-xs text-slate-700 leading-relaxed">
                  {displayedResult.missingSkills.length > 0
                    ? displayedResult.missingSkills.join(' · ')
                    : 'No required gaps'}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-4 border-t border-slate-100">
              <div>
                <h5 className="text-xs font-semibold text-slate-900 mb-2">Key Strengths</h5>
                <ul className="space-y-1.5 text-sm text-slate-700">
                  {displayedResult.strengths.map((item, i) => (
                    <li key={i} className="leading-relaxed">— {item}</li>
                  ))}
                </ul>
              </div>
              <div>
                <h5 className="text-xs font-semibold text-slate-900 mb-2">Identified Gaps</h5>
                <ul className="space-y-1.5 text-sm text-slate-700">
                  {displayedResult.gaps.map((item, i) => (
                    <li key={i} className="leading-relaxed">— {item}</li>
                  ))}
                </ul>
              </div>
            </div>

            {displayedResult.evidenceSnippets.length > 0 && (
              <div className="pt-4 border-t border-slate-100">
                <h5 className="text-xs font-semibold text-slate-900 mb-2">Resume Evidence Citations</h5>
                <ul className="space-y-2 text-xs text-slate-600">
                  {displayedResult.evidenceSnippets.map((snippet, i) => (
                    <li key={i} className="bg-slate-50 border border-slate-100 rounded-lg px-3 py-2 leading-relaxed">
                      “{snippet}”
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {displayedResult.interviewQuestions.length > 0 && (
              <div className="pt-4 border-t border-slate-100">
                <h5 className="text-xs font-semibold text-slate-900 mb-2">
                  Suggested Interview Probe Questions
                </h5>
                <ol className="space-y-2 text-sm text-slate-700 list-decimal list-inside">
                  {displayedResult.interviewQuestions.map((q, i) => (
                    <li key={i} className="leading-relaxed">{q}</li>
                  ))}
                </ol>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
