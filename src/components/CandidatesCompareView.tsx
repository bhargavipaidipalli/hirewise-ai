import { useMemo, useState } from 'react';
import {
  EyeOff,
  Play,
  Search,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type {
  Candidate,
  CandidateStatus,
  JobDescription,
  RecruiterDecision,
  ScreeningResult,
} from '../types';
import {
  anonymizeLabel,
  formatRecommendationLabel,
  formatStatusLabel,
  formatTimestamp,
} from '../lib/sanitize';

interface CandidatesCompareViewProps {
  jobs: JobDescription[];
  candidates: Candidate[];
  screenings: ScreeningResult[];
  blindMode: boolean;
  initialJobFilter?: string;
  onToggleBlindMode: (next: boolean) => void;
  onUpdateDecision: (
    candidateId: string,
    status: CandidateStatus,
    decision: RecruiterDecision,
    notes: string,
  ) => Promise<void>;
  onDeleteCandidate: (candidateId: string) => Promise<void>;
  onScreenCandidate: (jobId: string, candidateId: string) => void;
  onGoToIntake: () => void;
}

const COMPARE_COLORS = ['#1E3A8A', '#0F766E', '#64748B'];

export function CandidatesCompareView({
  jobs,
  candidates,
  screenings,
  blindMode,
  initialJobFilter,
  onToggleBlindMode,
  onUpdateDecision,
  onDeleteCandidate,
  onScreenCandidate,
  onGoToIntake,
}: CandidatesCompareViewProps) {
  const [jobFilter, setJobFilter] = useState(initialJobFilter || 'all');
  const [statusFilter, setStatusFilter] = useState<'all' | CandidateStatus>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCompareIds, setSelectedCompareIds] = useState<string[]>([]);
  const [drawerCandidateId, setDrawerCandidateId] = useState<string | null>(null);
  const [draftStatus, setDraftStatus] = useState<CandidateStatus>('screened');
  const [draftDecision, setDraftDecision] = useState<RecruiterDecision>('pending');
  const [draftNotes, setDraftNotes] = useState('');
  const [savingDecision, setSavingDecision] = useState(false);

  const jobMap = useMemo(() => new Map(jobs.map((j) => [j.id, j])), [jobs]);
  const latestScreeningMap = useMemo(() => {
    const map = new Map<string, ScreeningResult>();
    for (const s of screenings) {
      if (!map.has(s.candidateId)) map.set(s.candidateId, s);
    }
    return map;
  }, [screenings]);

  const filteredCandidates = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return candidates
      .filter((c) => (jobFilter === 'all' ? true : c.jobId === jobFilter))
      .filter((c) => (statusFilter === 'all' ? true : c.status === statusFilter))
      .filter((c) => {
        if (!q) return true;
        const searchable = [
          blindMode ? '' : c.fullName,
          c.headline,
          c.skills.join(' '),
          jobMap.get(c.jobId)?.title || '',
        ]
          .join(' ')
          .toLowerCase();
        return searchable.includes(q);
      })
      .sort((a, b) => b.overallScore - a.overallScore);
  }, [candidates, jobFilter, statusFilter, searchQuery, blindMode, jobMap]);

  const compareCandidates = useMemo(
    () => selectedCompareIds.map((id) => candidates.find((c) => c.id === id)).filter(Boolean) as Candidate[],
    [selectedCompareIds, candidates],
  );

  const compareChartData = useMemo(() => {
    if (compareCandidates.length < 2) return [];
    const dimensions = [
      { key: 'overall', label: 'Overall' },
      { key: 'skills', label: 'Skills' },
      { key: 'experience', label: 'Experience' },
      { key: 'education', label: 'Education' },
      { key: 'domain', label: 'Domain' },
    ];
    return dimensions.map((dim) => {
      const row: Record<string, string | number> = { dimension: dim.label };
      compareCandidates.forEach((cand, idx) => {
        const scr = latestScreeningMap.get(cand.id);
        const label = blindMode ? anonymizeLabel(idx, cand.id) : cand.fullName.split(' ')[0];
        if (!scr) {
          row[label] = dim.key === 'overall' ? cand.overallScore : 0;
        } else {
          row[label] =
            dim.key === 'overall'
              ? scr.overallScore
              : dim.key === 'skills'
                ? scr.breakdown.skillsScore
                : dim.key === 'experience'
                  ? scr.breakdown.experienceScore
                  : dim.key === 'education'
                    ? scr.breakdown.educationScore
                    : scr.breakdown.domainFitScore;
        }
      });
      return row;
    });
  }, [compareCandidates, latestScreeningMap, blindMode]);

  const drawerCandidate = candidates.find((c) => c.id === drawerCandidateId) || null;
  const drawerScreening = drawerCandidate ? latestScreeningMap.get(drawerCandidate.id) || null : null;

  const openDrawer = (cand: Candidate) => {
    setDrawerCandidateId(cand.id);
    setDraftStatus(cand.status);
    setDraftDecision(cand.recruiterDecision);
    setDraftNotes(cand.recruiterNotes);
  };

  const toggleCompare = (id: string) => {
    setSelectedCompareIds((prev) => {
      if (prev.includes(id)) return prev.filter((x) => x !== id);
      if (prev.length >= 3) return [...prev.slice(1), id];
      return [...prev, id];
    });
  };

  const handleSaveDecision = async () => {
    if (!drawerCandidate) return;
    setSavingDecision(true);
    try {
      await onUpdateDecision(drawerCandidate.id, draftStatus, draftDecision, draftNotes);
      setDrawerCandidateId(null);
    } finally {
      setSavingDecision(false);
    }
  };

  if (candidates.length === 0) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-10 text-center">
        <Users className="w-8 h-8 text-slate-400 mx-auto mb-3" />
        <h3 className="font-display text-base font-semibold text-slate-900 mb-1">
          No candidate profiles yet
        </h3>
        <p className="text-sm text-slate-600 max-w-md mx-auto mb-6">
          Upload resumes in PDF or DOCX format to review qualifications, run AI screening, and compare candidates side-by-side.
        </p>
        <button
          onClick={onGoToIntake}
          className="px-4 py-2 text-sm font-medium text-white bg-[#1E3A8A] hover:bg-[#172554] rounded-lg transition-colors cursor-pointer"
        >
          Upload first resume
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Filter Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3 flex-1 min-w-[260px]">
          <div className="relative flex-1 max-w-xs">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search skills, role, or headline..."
              className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1E3A8A]/25"
            />
          </div>

          <select
            value={jobFilter}
            onChange={(e) => setJobFilter(e.target.value)}
            className="px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg"
          >
            <option value="all">All jobs</option>
            {jobs.map((j) => (
              <option key={j.id} value={j.id}>
                {j.title}
              </option>
            ))}
          </select>

          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg overflow-x-auto">
            {(['all', 'new', 'screened', 'shortlisted', 'interview', 'rejected'] as const).map((st) => (
              <button
                key={st}
                onClick={() => setStatusFilter(st)}
                className={`px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  statusFilter === st
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {st === 'all' ? 'All' : formatStatusLabel(st)}
              </button>
            ))}
          </div>
        </div>

        <button
          onClick={() => onToggleBlindMode(!blindMode)}
          className={`inline-flex items-center gap-2 px-3 py-2 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
            blindMode
              ? 'bg-slate-900 text-white border-slate-900'
              : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
          }`}
        >
          <EyeOff className="w-3.5 h-3.5" />
          {blindMode ? 'Blind Review Active' : 'Reveal Identities'}
        </button>
      </div>

      {/* Candidate Comparison Matrix (when 2–3 selected) */}
      {compareCandidates.length >= 2 && (
        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
          <div className="flex items-center justify-between gap-4">
            <div>
              <h3 className="font-display text-base font-semibold text-slate-900">
                Side-by-Side Candidate Comparison ({compareCandidates.length})
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Compare rubric breakdown, experience, and skill alignment across selected profiles.
              </p>
            </div>
            <button
              onClick={() => setSelectedCompareIds([])}
              className="text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
            >
              Clear selection
            </button>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <div className="lg:col-span-5 h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={compareChartData} margin={{ top: 8, right: 8, bottom: 0, left: -12 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                  <XAxis dataKey="dimension" tick={{ fontSize: 11, fill: '#475569' }} />
                  <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: '#64748B' }} />
                  <Tooltip
                    contentStyle={{
                      fontSize: '12px',
                      borderRadius: '8px',
                      border: '1px solid #E2E8F0',
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: '11px' }} />
                  {compareCandidates.map((cand, idx) => {
                    const label = blindMode ? anonymizeLabel(idx, cand.id) : cand.fullName.split(' ')[0];
                    return (
                      <Bar
                        key={cand.id}
                        dataKey={label}
                        fill={COMPARE_COLORS[idx % COMPARE_COLORS.length]}
                        radius={[3, 3, 0, 0]}
                      />
                    );
                  })}
                </BarChart>
              </ResponsiveContainer>
            </div>

            <div className="lg:col-span-7 overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500">
                    <th className="py-2 pr-3 font-medium">Attribute</th>
                    {compareCandidates.map((cand, idx) => (
                      <th key={cand.id} className="py-2 px-3 font-semibold text-slate-900">
                        {blindMode ? anonymizeLabel(idx, cand.id) : cand.fullName}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-slate-700">
                  <tr>
                    <td className="py-2.5 pr-3 text-slate-500">Fit Score</td>
                    {compareCandidates.map((c) => (
                      <td key={c.id} className="py-2.5 px-3 font-mono font-semibold text-slate-900 tabular-nums">
                        {c.overallScore > 0 ? `${c.overallScore}/100` : 'Unscreened'}
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td className="py-2.5 pr-3 text-slate-500">Experience</td>
                    {compareCandidates.map((c) => (
                      <td key={c.id} className="py-2.5 px-3 font-mono tabular-nums">
                        {c.yearsExperience} yrs
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td className="py-2.5 pr-3 text-slate-500">Matched Skills</td>
                    {compareCandidates.map((c) => {
                      const s = latestScreeningMap.get(c.id);
                      return (
                        <td key={c.id} className="py-2.5 px-3">
                          {s ? s.matchedSkills.slice(0, 5).join(', ') || '—' : c.skills.slice(0, 5).join(', ')}
                        </td>
                      );
                    })}
                  </tr>
                  <tr>
                    <td className="py-2.5 pr-3 text-slate-500">Key Gaps</td>
                    {compareCandidates.map((c) => {
                      const s = latestScreeningMap.get(c.id);
                      return (
                        <td key={c.id} className="py-2.5 px-3 text-slate-600">
                          {s ? s.missingSkills.slice(0, 4).join(', ') || 'None' : 'Run screening'}
                        </td>
                      );
                    })}
                  </tr>
                  <tr>
                    <td className="py-2.5 pr-3 text-slate-500">Decision</td>
                    {compareCandidates.map((c) => (
                      <td key={c.id} className="py-2.5 px-3 capitalize font-medium text-slate-900">
                        {formatStatusLabel(c.status)}
                      </td>
                    ))}
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* High-density Candidate Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
        <table className="w-full text-left border-collapse min-w-[820px]">
          <thead>
            <tr className="border-b border-slate-200 text-xs font-medium text-slate-500">
              <th className="py-3 pl-5 pr-2 w-10">
                <span className="sr-only">Compare</span>
              </th>
              <th className="py-3 px-3">Candidate</th>
              <th className="py-3 px-3">Job Opening</th>
              <th className="py-3 px-3 text-right">Experience</th>
              <th className="py-3 px-3 text-right">Match Score</th>
              <th className="py-3 px-3">Recommendation</th>
              <th className="py-3 px-3">Stage</th>
              <th className="py-3 px-5 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 text-sm">
            {filteredCandidates.map((cand, idx) => {
              const job = jobMap.get(cand.jobId);
              const isSelected = selectedCompareIds.includes(cand.id);
              const displayName = blindMode ? anonymizeLabel(idx, cand.id) : cand.fullName;
              return (
                <tr key={cand.id} className="hover:bg-slate-50/70 transition-colors">
                  <td className="py-3 pl-5 pr-2">
                    <input
                      type="checkbox"
                      aria-label={`Select ${displayName} for comparison`}
                      checked={isSelected}
                      onChange={() => toggleCompare(cand.id)}
                      className="w-4 h-4 rounded border-slate-300 accent-[#1E3A8A] cursor-pointer"
                    />
                  </td>
                  <td className="py-3 px-3">
                    <button
                      onClick={() => openDrawer(cand)}
                      className="text-left group cursor-pointer"
                    >
                      <div className="font-medium text-slate-900 group-hover:text-[#1E3A8A] transition-colors">
                        {displayName}
                      </div>
                      <div className="text-xs text-slate-500 mt-0.5 truncate max-w-[240px]">
                        {cand.headline || `${cand.skills.slice(0, 3).join(' · ')}`}
                      </div>
                    </button>
                  </td>
                  <td className="py-3 px-3 text-xs text-slate-600">{job?.title || 'Deleted job'}</td>
                  <td className="py-3 px-3 text-right font-mono text-xs text-slate-700 tabular-nums">
                    {cand.yearsExperience} yrs
                  </td>
                  <td className="py-3 px-3 text-right font-mono text-sm font-semibold text-slate-900 tabular-nums">
                    {cand.overallScore > 0 ? cand.overallScore : '—'}
                  </td>
                  <td className="py-3 px-3 text-xs text-slate-700">
                    {formatRecommendationLabel(cand.recommendationTier)}
                  </td>
                  <td className="py-3 px-3 text-xs font-medium text-slate-800">
                    {formatStatusLabel(cand.status)}
                  </td>
                  <td className="py-3 px-5 text-right whitespace-nowrap">
                    <div className="inline-flex items-center gap-1.5">
                      <button
                        onClick={() => onScreenCandidate(cand.jobId, cand.id)}
                        title="Run screening agent"
                        className="p-1.5 text-slate-600 hover:text-[#1E3A8A] hover:bg-slate-100 rounded-md transition-colors cursor-pointer"
                      >
                        <Play className="w-4 h-4" />
                      </button>
                      <button
                        onClick={() => openDrawer(cand)}
                        className="px-2.5 py-1 text-xs font-medium text-[#1E3A8A] hover:bg-blue-50 rounded-md transition-colors cursor-pointer"
                      >
                        Review
                      </button>
                      <button
                        onClick={() => onDeleteCandidate(cand.id)}
                        title="Delete candidate"
                        className="p-1.5 text-slate-400 hover:text-red-700 hover:bg-red-50 rounded-md transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {filteredCandidates.length === 0 && (
          <p className="text-center text-sm text-slate-500 py-8">
            No candidates match your current filters.
          </p>
        )}
      </div>
      <p className="text-xs text-slate-500">
        Select 2 or 3 checkboxes in the candidate table to open the side-by-side comparison matrix.
      </p>

      {/* Slide-over Candidate Review Drawer */}
      {drawerCandidate && (
        <div className="fixed inset-0 z-50 bg-slate-900/35 flex justify-end">
          <div className="bg-white border-l border-slate-200 w-full max-w-xl h-full flex flex-col">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
              <div>
                <h3 className="font-display text-base font-semibold text-slate-900">
                  {blindMode
                    ? anonymizeLabel(
                        candidates.findIndex((c) => c.id === drawerCandidate.id),
                        drawerCandidate.id,
                      )
                    : drawerCandidate.fullName}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  {jobMap.get(drawerCandidate.jobId)?.title} · {drawerCandidate.sourceFormat.toUpperCase()} ·{' '}
                  {formatTimestamp(drawerCandidate.createdAt)}
                </p>
              </div>
              <button
                onClick={() => setDrawerCandidateId(null)}
                className="p-1.5 text-slate-500 hover:text-slate-900 rounded-md cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-6 space-y-6">
              {!blindMode && (
                <div className="text-xs text-slate-600">
                  {[drawerCandidate.email, drawerCandidate.phone, drawerCandidate.location]
                    .filter(Boolean)
                    .join(' · ') || 'No contact details extracted'}
                </div>
              )}

              <div>
                <h4 className="text-xs font-semibold text-slate-900 mb-1.5">Summary</h4>
                <p className="text-sm text-slate-700 leading-relaxed">
                  {drawerCandidate.summary || drawerCandidate.headline || 'No summary extracted.'}
                </p>
              </div>

              <div>
                <h4 className="text-xs font-semibold text-slate-900 mb-1.5">Skills</h4>
                <p className="text-xs text-slate-700 leading-relaxed">
                  {drawerCandidate.skills.join(' · ') || 'None'}
                </p>
              </div>

              {drawerCandidate.experience.length > 0 && (
                <div className="pt-4 border-t border-slate-100">
                  <h4 className="text-xs font-semibold text-slate-900 mb-3">Experience</h4>
                  <div className="space-y-3">
                    {drawerCandidate.experience.map((exp, idx) => (
                      <div key={idx}>
                        <div className="flex justify-between gap-2 text-sm">
                          <span className="font-medium text-slate-900">
                            {exp.role} · <span className="font-normal text-slate-600">{exp.company}</span>
                          </span>
                          <span className="text-xs font-mono text-slate-500 tabular-nums shrink-0">
                            {exp.duration}
                          </span>
                        </div>
                        {exp.highlights && (
                          <p className="text-xs text-slate-600 mt-1 leading-relaxed">{exp.highlights}</p>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {drawerScreening && (
                <div className="pt-4 border-t border-slate-100 space-y-2">
                  <div className="flex items-baseline justify-between">
                    <h4 className="text-xs font-semibold text-slate-900">Latest AI Screening Insight</h4>
                    <span className="font-mono text-sm font-semibold text-slate-900 tabular-nums">
                      {drawerScreening.overallScore}/100 ({formatRecommendationLabel(drawerScreening.recommendation)})
                    </span>
                  </div>
                  <p className="text-xs text-slate-700 leading-relaxed">
                    {drawerScreening.executiveSummary}
                  </p>
                </div>
              )}

              {/* Human-in-the-loop Decision Panel */}
              <div className="pt-5 border-t border-slate-200 space-y-4">
                <h4 className="font-display text-sm font-semibold text-slate-900">
                  Recruiter Decision (Human-in-the-Loop)
                </h4>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs text-slate-600 mb-1">Pipeline Stage</label>
                    <select
                      value={draftStatus}
                      onChange={(e) => setDraftStatus(e.target.value as CandidateStatus)}
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                    >
                      <option value="new">New</option>
                      <option value="screened">Screened</option>
                      <option value="shortlisted">Shortlisted</option>
                      <option value="interview">Interview</option>
                      <option value="rejected">Rejected</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs text-slate-600 mb-1">Human Override Decision</label>
                    <select
                      value={draftDecision}
                      onChange={(e) => setDraftDecision(e.target.value as RecruiterDecision)}
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                    >
                      <option value="pending">Pending review</option>
                      <option value="shortlist">Shortlist</option>
                      <option value="hold">Hold</option>
                      <option value="reject">Reject</option>
                    </select>
                  </div>
                </div>
                <div>
                  <label className="block text-xs text-slate-600 mb-1">Review Notes</label>
                  <textarea
                    rows={3}
                    value={draftNotes}
                    onChange={(e) => setDraftNotes(e.target.value)}
                    placeholder="Document rationale for shortlisting, holding, or overriding the AI recommendation..."
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
              </div>
            </div>

            <div className="px-6 py-4 border-t border-slate-200 flex items-center justify-end gap-3">
              <button
                onClick={() => setDrawerCandidateId(null)}
                className="px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 rounded-lg cursor-pointer"
              >
                Cancel
              </button>
              <button
                onClick={handleSaveDecision}
                disabled={savingDecision}
                className="px-4 py-2 text-sm font-medium text-white bg-[#1E3A8A] hover:bg-[#172554] disabled:opacity-60 rounded-lg cursor-pointer"
              >
                {savingDecision ? 'Saving...' : 'Save decision'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
