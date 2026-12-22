import React, { useMemo, useState } from 'react';
import {
  Briefcase,
  Database,
  FileUp,
  Pencil,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import type {
  Candidate,
  EmploymentType,
  JobDescription,
  JobStatus,
  RubricWeights,
} from '../types';
import { formatStatusLabel, normalizeWeights } from '../lib/sanitize';

interface OverviewJobsViewProps {
  jobs: JobDescription[];
  candidates: Candidate[];
  loading: boolean;
  seeding: boolean;
  defaultWeights: RubricWeights;
  onCreateJob: (input: Omit<JobDescription, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>) => Promise<void>;
  onUpdateJob: (
    jobId: string,
    input: Omit<JobDescription, 'id' | 'ownerId' | 'status' | 'createdAt' | 'updatedAt'>,
  ) => Promise<void>;
  onUpdateJobStatus: (jobId: string, status: JobStatus) => Promise<void>;
  onDeleteJob: (jobId: string) => Promise<void>;
  onSeedSampleData: () => Promise<void>;
  onNavigateToIntake: (jobId: string) => void;
  onNavigateToCandidates: (jobId: string) => void;
}

interface JobFormState {
  title: string;
  department: string;
  location: string;
  employmentType: EmploymentType;
  experienceMin: number;
  experienceMax: number;
  educationRequirement: string;
  description: string;
  requiredSkillsText: string;
  preferredSkillsText: string;
  weights: RubricWeights;
}

function emptyForm(defaultWeights: RubricWeights): JobFormState {
  return {
    title: '',
    department: 'Engineering',
    location: 'Remote',
    employmentType: 'Full-time',
    experienceMin: 2,
    experienceMax: 5,
    educationRequirement: "Bachelor's in Computer Science or equivalent experience",
    description: '',
    requiredSkillsText: '',
    preferredSkillsText: '',
    weights: { ...defaultWeights },
  };
}

export function OverviewJobsView({
  jobs,
  candidates,
  loading,
  seeding,
  defaultWeights,
  onCreateJob,
  onUpdateJob,
  onUpdateJobStatus,
  onDeleteJob,
  onSeedSampleData,
  onNavigateToIntake,
  onNavigateToCandidates,
}: OverviewJobsViewProps) {
  const [modalOpen, setModalOpen] = useState(false);
  const [editingJob, setEditingJob] = useState<JobDescription | null>(null);
  const [form, setForm] = useState<JobFormState>(() => emptyForm(defaultWeights));
  const [saving, setSaving] = useState(false);
  const [draftingRubric, setDraftingRubric] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<'all' | JobStatus>('all');

  const kpis = useMemo(() => {
    const openRoles = jobs.filter((j) => j.status === 'open').length;
    const totalCandidates = candidates.length;
    const screened = candidates.filter((c) => c.overallScore > 0 || c.status !== 'new').length;
    const shortlisted = candidates.filter(
      (c) => c.status === 'shortlisted' || c.status === 'interview' || c.recruiterDecision === 'shortlist',
    ).length;
    return { openRoles, totalCandidates, screened, shortlisted };
  }, [jobs, candidates]);

  const filteredJobs = useMemo(() => {
    if (statusFilter === 'all') return jobs;
    return jobs.filter((j) => j.status === statusFilter);
  }, [jobs, statusFilter]);

  const countsByJob = useMemo(() => {
    const map = new Map<string, { total: number; screened: number; avg: number }>();
    for (const c of candidates) {
      const prev = map.get(c.jobId) ?? { total: 0, screened: 0, avg: 0 };
      const nextTotal = prev.total + 1;
      const isScreened = c.overallScore > 0;
      const nextScreened = prev.screened + (isScreened ? 1 : 0);
      const nextAvg = isScreened
        ? Math.round((prev.avg * prev.screened + c.overallScore) / nextScreened)
        : prev.avg;
      map.set(c.jobId, { total: nextTotal, screened: nextScreened, avg: nextAvg });
    }
    return map;
  }, [candidates]);

  const openCreateModal = () => {
    setEditingJob(null);
    setForm(emptyForm(defaultWeights));
    setFormError(null);
    setModalOpen(true);
  };

  const openEditModal = (job: JobDescription) => {
    setEditingJob(job);
    setForm({
      title: job.title,
      department: job.department,
      location: job.location,
      employmentType: job.employmentType,
      experienceMin: job.experienceMin,
      experienceMax: job.experienceMax,
      educationRequirement: job.educationRequirement,
      description: job.description,
      requiredSkillsText: job.requiredSkills.join(', '),
      preferredSkillsText: job.preferredSkills.join(', '),
      weights: { ...job.weights },
    });
    setFormError(null);
    setModalOpen(true);
  };

  const handleDraftWithAi = async () => {
    if (!form.title.trim()) {
      setFormError('Enter a job title first to draft its rubric.');
      return;
    }
    setDraftingRubric(true);
    setFormError(null);
    try {
      const resp = await fetch('/api/generate-job-rubric', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title: form.title, notes: form.description }),
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || 'Could not draft rubric.');
      setForm((prev) => ({
        ...prev,
        department: data.department || prev.department,
        experienceMin: data.experienceMin ?? prev.experienceMin,
        experienceMax: data.experienceMax ?? prev.experienceMax,
        educationRequirement: data.educationRequirement || prev.educationRequirement,
        description: data.description || prev.description,
        requiredSkillsText: Array.isArray(data.requiredSkills) ? data.requiredSkills.join(', ') : prev.requiredSkillsText,
        preferredSkillsText: Array.isArray(data.preferredSkills) ? data.preferredSkills.join(', ') : prev.preferredSkillsText,
      }));
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to draft job rubric.');
    } finally {
      setDraftingRubric(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (form.title.trim().length < 2) {
      setFormError('Job title must be at least 2 characters.');
      return;
    }
    if (form.description.trim().length < 10) {
      setFormError('Add a concise job description (at least 10 characters).');
      return;
    }
    const requiredSkills = form.requiredSkillsText
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const preferredSkills = form.preferredSkillsText
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const weights = normalizeWeights(form.weights);

    setSaving(true);
    setFormError(null);
    try {
      if (editingJob) {
        await onUpdateJob(editingJob.id, {
          title: form.title.trim(),
          department: form.department.trim() || 'Engineering',
          location: form.location.trim() || 'Remote',
          employmentType: form.employmentType,
          experienceMin: form.experienceMin,
          experienceMax: Math.max(form.experienceMin, form.experienceMax),
          educationRequirement: form.educationRequirement.trim(),
          description: form.description.trim(),
          requiredSkills,
          preferredSkills,
          weights,
        });
      } else {
        await onCreateJob({
          title: form.title.trim(),
          department: form.department.trim() || 'Engineering',
          location: form.location.trim() || 'Remote',
          employmentType: form.employmentType,
          experienceMin: form.experienceMin,
          experienceMax: Math.max(form.experienceMin, form.experienceMax),
          educationRequirement: form.educationRequirement.trim(),
          description: form.description.trim(),
          requiredSkills,
          preferredSkills,
          weights,
          status: 'open',
        });
      }
      setModalOpen(false);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to save job description.');
    } finally {
      setSaving(false);
    }
  };

  const weightTotal =
    form.weights.skills + form.weights.experience + form.weights.education + form.weights.domainFit;

  return (
    <div className="space-y-8">
      {/* KPI Strip — clean horizontal hairline grid */}
      <div className="bg-white border border-slate-200 rounded-xl grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-slate-200">
        <div className="p-6">
          <p className="text-xs font-medium text-slate-500 mb-1">Open Roles</p>
          <p className="font-mono text-3xl font-semibold text-slate-900 tabular-nums">{kpis.openRoles}</p>
          <p className="text-xs text-slate-500 mt-1">{jobs.length} total job profiles</p>
        </div>
        <div className="p-6">
          <p className="text-xs font-medium text-slate-500 mb-1">Parsed Candidates</p>
          <p className="font-mono text-3xl font-semibold text-slate-900 tabular-nums">{kpis.totalCandidates}</p>
          <p className="text-xs text-slate-500 mt-1">PDF, DOCX, and text intake</p>
        </div>
        <div className="p-6">
          <p className="text-xs font-medium text-slate-500 mb-1">AI Screened</p>
          <p className="font-mono text-3xl font-semibold text-slate-900 tabular-nums">{kpis.screened}</p>
          <p className="text-xs text-slate-500 mt-1">Weighted rubric evaluations</p>
        </div>
        <div className="p-6">
          <p className="text-xs font-medium text-slate-500 mb-1">Shortlisted</p>
          <p className="font-mono text-3xl font-semibold text-[#1E3A8A] tabular-nums">{kpis.shortlisted}</p>
          <p className="text-xs text-slate-500 mt-1">Human-reviewed selections</p>
        </div>
      </div>

      {/* Section Header + Filters */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-lg font-semibold text-slate-900">Job Descriptions &amp; Rubrics</h2>
          <p className="text-sm text-slate-600 mt-0.5">
            Define skill requirements and evaluation weights used by the screening agent.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
            {(['all', 'open', 'paused', 'closed'] as const).map((st) => (
              <button
                key={st}
                onClick={() => setStatusFilter(st)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  statusFilter === st
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {st === 'all' ? 'All Roles' : formatStatusLabel(st)}
              </button>
            ))}
          </div>

          <button
            onClick={openCreateModal}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-[#1E3A8A] hover:bg-[#172554] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            New Job
          </button>
        </div>
      </div>

      {/* Jobs Table or Empty State */}
      {loading ? (
        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          {[1, 2, 3].map((row) => (
            <div key={row} className="h-12 bg-slate-100 rounded-lg animate-pulse" />
          ))}
        </div>
      ) : filteredJobs.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center">
          <Briefcase className="w-8 h-8 text-slate-400 mx-auto mb-3" />
          <h3 className="font-display text-base font-semibold text-slate-900 mb-1">
            {jobs.length === 0 ? 'No job descriptions yet' : 'No jobs match this filter'}
          </h3>
          <p className="text-sm text-slate-600 max-w-md mx-auto mb-6">
            {jobs.length === 0
              ? 'Create a job description to start parsing resumes, or load a starter sample set with two roles and four candidate profiles.'
              : 'Try switching back to All Roles or create a new opening.'}
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3">
            <button
              onClick={openCreateModal}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-[#1E3A8A] hover:bg-[#172554] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Create first job
            </button>
            {jobs.length === 0 && (
              <button
                onClick={onSeedSampleData}
                disabled={seeding}
                className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Database className="w-4 h-4" />
                {seeding ? 'Loading samples...' : 'Load sample workspace'}
              </button>
            )}
          </div>
        </div>
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[780px]">
            <thead>
              <tr className="border-b border-slate-200 text-xs font-medium text-slate-500">
                <th className="py-3 px-5">Role</th>
                <th className="py-3 px-4">Required Skills</th>
                <th className="py-3 px-4">Weights</th>
                <th className="py-3 px-4 text-right">Candidates</th>
                <th className="py-3 px-4 text-right">Avg Score</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {filteredJobs.map((job) => {
                const stats = countsByJob.get(job.id) ?? { total: 0, screened: 0, avg: 0 };
                return (
                  <tr key={job.id} className="hover:bg-slate-50/70 transition-colors">
                    <td className="py-3.5 px-5">
                      <div className="font-medium text-slate-900">{job.title}</div>
                      <div className="text-xs text-slate-500 mt-0.5">
                        {job.department} · {job.location} · {job.experienceMin}–{job.experienceMax} yrs
                      </div>
                    </td>
                    <td className="py-3.5 px-4 max-w-[230px]">
                      <p className="text-xs text-slate-600 truncate">
                        {job.requiredSkills.length > 0 ? job.requiredSkills.join(' · ') : 'None listed'}
                      </p>
                    </td>
                    <td className="py-3.5 px-4 font-mono text-xs text-slate-600 tabular-nums whitespace-nowrap">
                      {job.weights.skills}/{job.weights.experience}/{job.weights.education}/{job.weights.domainFit}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono text-slate-900 tabular-nums">
                      {stats.total}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono text-slate-900 tabular-nums">
                      {stats.screened > 0 ? `${stats.avg}` : '—'}
                    </td>
                    <td className="py-3.5 px-4">
                      <select
                        aria-label={`Status for ${job.title}`}
                        value={job.status}
                        disabled={job.status === 'closed'}
                        onChange={(e) => onUpdateJobStatus(job.id, e.target.value as JobStatus)}
                        className="text-xs font-medium text-slate-700 bg-transparent border border-slate-200 rounded-md px-2 py-1 focus:outline-none focus:ring-2 focus:ring-[#1E3A8A]/20 disabled:opacity-60 cursor-pointer"
                      >
                        <option value="open">Open</option>
                        <option value="paused">Paused</option>
                        <option value="closed">Closed</option>
                      </select>
                    </td>
                    <td className="py-3.5 px-5 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          onClick={() => onNavigateToIntake(job.id)}
                          title="Upload resume for this role"
                          className="p-1.5 text-slate-600 hover:text-[#1E3A8A] hover:bg-slate-100 rounded-md transition-colors cursor-pointer"
                        >
                          <FileUp className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => onNavigateToCandidates(job.id)}
                          className="px-2.5 py-1 text-xs font-medium text-[#1E3A8A] hover:bg-blue-50 rounded-md transition-colors cursor-pointer whitespace-nowrap"
                        >
                          View pool
                        </button>
                        {job.status !== 'closed' && (
                          <button
                            onClick={() => openEditModal(job)}
                            title="Edit job description"
                            className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-md transition-colors cursor-pointer"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                        )}
                        <button
                          onClick={() => onDeleteJob(job.id)}
                          title="Delete job"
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
        </div>
      )}

      {/* Create / Edit Job Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-2xl max-h-[90vh] flex flex-col">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
              <h3 className="font-display text-base font-semibold text-slate-900">
                {editingJob ? 'Edit Job Description' : 'New Job Description'}
              </h3>
              <button
                onClick={() => setModalOpen(false)}
                className="p-1.5 text-slate-500 hover:text-slate-900 rounded-md cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSave} className="flex-1 overflow-y-auto p-6 space-y-5">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="md:col-span-2">
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    Job Title
                  </label>
                  <input
                    required
                    value={form.title}
                    onChange={(e) => setForm((p) => ({ ...p, title: e.target.value }))}
                    placeholder="e.g. Applied AI Engineer"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1E3A8A]/25 focus:border-[#1E3A8A]"
                  />
                </div>
                <div className="flex items-end">
                  <button
                    type="button"
                    onClick={handleDraftWithAi}
                    disabled={draftingRubric}
                    className="w-full px-3 py-2 text-xs font-medium text-[#1E3A8A] border border-[#1E3A8A]/30 hover:bg-blue-50 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                  >
                    {draftingRubric ? 'Drafting rubric...' : 'Draft rubric with AI'}
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">Department</label>
                  <input
                    value={form.department}
                    onChange={(e) => setForm((p) => ({ ...p, department: e.target.value }))}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1E3A8A]/25"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">Location</label>
                  <input
                    value={form.location}
                    onChange={(e) => setForm((p) => ({ ...p, location: e.target.value }))}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1E3A8A]/25"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">Type</label>
                  <select
                    value={form.employmentType}
                    onChange={(e) => setForm((p) => ({ ...p, employmentType: e.target.value as EmploymentType }))}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-[#1E3A8A]/25"
                  >
                    <option value="Full-time">Full-time</option>
                    <option value="Part-time">Part-time</option>
                    <option value="Contract">Contract</option>
                    <option value="Internship">Internship</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">Min Years</label>
                  <input
                    type="number"
                    min={0}
                    max={40}
                    value={form.experienceMin}
                    onChange={(e) => setForm((p) => ({ ...p, experienceMin: Number(e.target.value) }))}
                    className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">Max Years</label>
                  <input
                    type="number"
                    min={0}
                    max={40}
                    value={form.experienceMax}
                    onChange={(e) => setForm((p) => ({ ...p, experienceMax: Number(e.target.value) }))}
                    className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-300 rounded-lg"
                  />
                </div>
                <div className="col-span-2 md:col-span-1">
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">Education</label>
                  <input
                    value={form.educationRequirement}
                    onChange={(e) => setForm((p) => ({ ...p, educationRequirement: e.target.value }))}
                    placeholder="B.S. CS or equivalent"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">Description</label>
                <textarea
                  required
                  rows={4}
                  value={form.description}
                  onChange={(e) => setForm((p) => ({ ...p, description: e.target.value }))}
                  placeholder="Outline core responsibilities, technical scope, and measurable role outcomes..."
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1E3A8A]/25"
                />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    Required Skills (comma-separated)
                  </label>
                  <input
                    value={form.requiredSkillsText}
                    onChange={(e) => setForm((p) => ({ ...p, requiredSkillsText: e.target.value }))}
                    placeholder="Python, SQL, REST APIs, GCP"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    Preferred Skills (comma-separated)
                  </label>
                  <input
                    value={form.preferredSkillsText}
                    onChange={(e) => setForm((p) => ({ ...p, preferredSkillsText: e.target.value }))}
                    placeholder="LangGraph, React, Docker"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
              </div>

              <div className="pt-2 border-t border-slate-200">
                <div className="flex items-center justify-between mb-3">
                  <span className="text-xs font-semibold text-slate-900">Screening Rubric Weights</span>
                  <span className="font-mono text-xs text-slate-500 tabular-nums">
                    Total: {weightTotal}% {weightTotal !== 100 ? '(auto-normalized on save)' : ''}
                  </span>
                </div>
                <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                  {(['skills', 'experience', 'education', 'domainFit'] as const).map((key) => (
                    <div key={key}>
                      <label className="block text-xs text-slate-600 mb-1 capitalize">
                        {key === 'domainFit' ? 'Domain Fit' : key}
                      </label>
                      <input
                        type="number"
                        min={0}
                        max={100}
                        value={form.weights[key]}
                        onChange={(e) =>
                          setForm((p) => ({
                            ...p,
                            weights: { ...p.weights, [key]: Math.max(0, Number(e.target.value)) },
                          }))
                        }
                        className="w-full px-3 py-1.5 text-sm font-mono tabular-nums border border-slate-300 rounded-lg"
                      />
                    </div>
                  ))}
                </div>
              </div>

              {formError && (
                <p className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
                  {formError}
                </p>
              )}

              <div className="flex items-center justify-end gap-3 pt-2 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 text-sm font-medium text-white bg-[#1E3A8A] hover:bg-[#172554] disabled:opacity-60 rounded-lg transition-colors cursor-pointer"
                >
                  {saving ? 'Saving...' : editingJob ? 'Save changes' : 'Create job'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
