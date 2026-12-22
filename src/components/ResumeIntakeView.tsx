import React, { useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  FileText,
  FileUp,
  Loader2,
  Play,
  Save,
} from 'lucide-react';
import type { Candidate, JobDescription, ParsedResumePayload } from '../types';

interface ResumeIntakeViewProps {
  jobs: JobDescription[];
  selectedJobId: string;
  onSelectJob: (jobId: string) => void;
  onSaveCandidate: (jobId: string, parsed: ParsedResumePayload) => Promise<Candidate>;
  onSaveAndScreen: (jobId: string, parsed: ParsedResumePayload) => Promise<void>;
  onGoToOverview: () => void;
}

export function ResumeIntakeView({
  jobs,
  selectedJobId,
  onSelectJob,
  onSaveCandidate,
  onSaveAndScreen,
  onGoToOverview,
}: ResumeIntakeViewProps) {
  const [mode, setMode] = useState<'upload' | 'paste'>('upload');
  const [file, setFile] = useState<File | null>(null);
  const [pastedText, setPastedText] = useState('');
  const [pastedFileName, setPastedFileName] = useState('candidate_resume.txt');
  const [dragActive, setDragActive] = useState(false);
  const [parsing, setParsing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [parsed, setParsed] = useState<ParsedResumePayload | null>(null);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const activeJobId = selectedJobId || jobs[0]?.id || '';

  const handleFileChange = (nextFile: File | null) => {
    setError(null);
    setSavedNotice(null);
    if (!nextFile) return;
    const allowed = ['.pdf', '.docx', '.txt'];
    const lower = nextFile.name.toLowerCase();
    if (!allowed.some((ext) => lower.endsWith(ext))) {
      setError('Unsupported file format. Upload a PDF, DOCX, or TXT resume.');
      return;
    }
    if (nextFile.size > 8 * 1024 * 1024) {
      setError('File size exceeds the 8 MB limit.');
      return;
    }
    setFile(nextFile);
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragActive(false);
    const dropped = e.dataTransfer.files?.[0] ?? null;
    handleFileChange(dropped);
  };

  const handleParse = async () => {
    setError(null);
    setSavedNotice(null);
    setParsed(null);

    if (mode === 'upload' && !file) {
      setError('Select a PDF, DOCX, or TXT resume file first.');
      return;
    }
    if (mode === 'paste' && pastedText.trim().length < 20) {
      setError('Paste at least 20 characters of resume text.');
      return;
    }

    setParsing(true);
    try {
      let resp: Response;
      if (mode === 'upload' && file) {
        const fd = new FormData();
        fd.append('file', file);
        resp = await fetch('/api/parse-resume', { method: 'POST', body: fd });
      } else {
        resp = await fetch('/api/parse-resume', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ text: pastedText, fileName: pastedFileName || 'pasted_resume.txt' }),
        });
      }
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || 'Resume extraction failed.');
      setParsed(data as ParsedResumePayload);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to parse resume.');
    } finally {
      setParsing(false);
    }
  };

  const handleSave = async (thenScreen: boolean) => {
    if (!parsed) return;
    if (!activeJobId) {
      setError('Create or select a target job description first.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      if (thenScreen) {
        await onSaveAndScreen(activeJobId, parsed);
      } else {
        const saved = await onSaveCandidate(activeJobId, parsed);
        setSavedNotice(`Saved ${saved.fullName} to candidate pool.`);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save candidate profile.');
    } finally {
      setSaving(false);
    }
  };

  if (jobs.length === 0) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-10 text-center">
        <FileUp className="w-8 h-8 text-slate-400 mx-auto mb-3" />
        <h3 className="font-display text-base font-semibold text-slate-900 mb-1">
          Add a job opening before uploading resumes
        </h3>
        <p className="text-sm text-slate-600 max-w-md mx-auto mb-6">
          Each candidate profile links to an open job description so the screening agent can score skills and experience accurately.
        </p>
        <button
          onClick={onGoToOverview}
          className="px-4 py-2 text-sm font-medium text-white bg-[#1E3A8A] hover:bg-[#172554] rounded-lg transition-colors cursor-pointer"
        >
          Go to Overview &amp; Jobs
        </button>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Left column: Upload & Paste Controls */}
      <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 space-y-5">
        <div>
          <h2 className="font-display text-base font-semibold text-slate-900">Resume Intake</h2>
          <p className="text-sm text-slate-600 mt-1">
            Extract structured candidate details from PDF, DOCX, or raw text resumes.
          </p>
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1.5">Target Job Opening</label>
          <select
            value={activeJobId}
            onChange={(e) => onSelectJob(e.target.value)}
            className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-[#1E3A8A]/25"
          >
            {jobs.map((job) => (
              <option key={job.id} value={job.id}>
                {job.title} ({job.department})
              </option>
            ))}
          </select>
        </div>

        {/* Mode toggle */}
        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg w-fit">
          <button
            onClick={() => {
              setMode('upload');
              setError(null);
            }}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
              mode === 'upload' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Upload File
          </button>
          <button
            onClick={() => {
              setMode('paste');
              setError(null);
            }}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
              mode === 'paste' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Paste Text
          </button>
        </div>

        {mode === 'upload' ? (
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragActive(true);
            }}
            onDragLeave={() => setDragActive(false)}
            onDrop={handleDrop}
            onClick={() => inputRef.current?.click()}
            className={`border border-dashed rounded-xl p-8 text-center transition-colors cursor-pointer ${
              dragActive
                ? 'border-[#1E3A8A] bg-blue-50/50'
                : 'border-slate-300 hover:border-slate-400 bg-slate-50/60'
            }`}
          >
            <input
              ref={inputRef}
              type="file"
              accept=".pdf,.docx,.txt"
              className="hidden"
              onChange={(e) => handleFileChange(e.target.files?.[0] ?? null)}
            />
            <FileUp className="w-6 h-6 text-slate-500 mx-auto mb-2.5" />
            {file ? (
              <div>
                <p className="text-sm font-medium text-slate-900">{file.name}</p>
                <p className="text-xs text-slate-500 mt-1 font-mono tabular-nums">
                  {(file.size / 1024).toFixed(1)} KB · Click to replace
                </p>
              </div>
            ) : (
              <div>
                <p className="text-sm font-medium text-slate-800">
                  Drop a PDF, DOCX, or TXT resume here
                </p>
                <p className="text-xs text-slate-500 mt-1">Or click to browse · Max 8 MB</p>
              </div>
            )}
          </div>
        ) : (
          <div className="space-y-3">
            <input
              value={pastedFileName}
              onChange={(e) => setPastedFileName(e.target.value)}
              placeholder="Source label (e.g. candidate_cv.txt)"
              className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
            />
            <textarea
              rows={9}
              value={pastedText}
              onChange={(e) => setPastedText(e.target.value)}
              placeholder="Paste raw resume text here including name, skills, work experience, and education..."
              className="w-full px-3 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1E3A8A]/25"
            />
          </div>
        )}

        <button
          onClick={handleParse}
          disabled={parsing}
          className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-[#1E3A8A] hover:bg-[#172554] disabled:opacity-60 rounded-lg transition-colors cursor-pointer"
        >
          {parsing ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" />
              Extracting candidate profile...
            </>
          ) : (
            <>
              <FileText className="w-4 h-4" />
              Parse &amp; extract profile
            </>
          )}
        </button>

        {error && (
          <div className="flex items-start gap-2 text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-3.5 py-2.5">
            <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {savedNotice && (
          <div className="flex items-start gap-2 text-sm text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg px-3.5 py-2.5">
            <CheckCircle2 className="w-4 h-4 mt-0.5 shrink-0" />
            <span>{savedNotice}</span>
          </div>
        )}
      </div>

      {/* Right column: Structured Extraction Preview */}
      <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6 min-h-[420px]">
        {parsing ? (
          <div className="space-y-4">
            <div className="h-6 w-1/2 bg-slate-100 rounded animate-pulse" />
            <div className="h-4 w-3/4 bg-slate-100 rounded animate-pulse" />
            <div className="h-20 w-full bg-slate-100 rounded animate-pulse" />
            <div className="h-32 w-full bg-slate-100 rounded animate-pulse" />
          </div>
        ) : !parsed ? (
          <div className="h-full min-h-[340px] flex flex-col items-center justify-center text-center px-6">
            <FileText className="w-8 h-8 text-slate-300 mb-3" />
            <h3 className="font-display text-base font-semibold text-slate-800 mb-1">
              Structured profile preview
            </h3>
            <p className="text-sm text-slate-500 max-w-sm">
              Extracted contact details, skills, work history, education, and parser diagnostics will appear here before saving.
            </p>
          </div>
        ) : (
          <div className="space-y-6">
            <div className="flex flex-wrap items-start justify-between gap-4 pb-5 border-b border-slate-200">
              <div>
                <h3 className="font-display text-xl font-semibold text-slate-900">
                  {parsed.fullName}
                </h3>
                <p className="text-sm text-slate-600 mt-0.5">{parsed.headline || 'Candidate Profile'}</p>
                <p className="text-xs text-slate-500 mt-2">
                  {[parsed.email, parsed.phone, parsed.location, `${parsed.yearsExperience} yrs experience`]
                    .filter(Boolean)
                    .join(' · ')}
                </p>
              </div>
              <div className="text-right">
                <p className="text-xs text-slate-500">Completeness</p>
                <p className="font-mono text-2xl font-semibold text-slate-900 tabular-nums">
                  {parsed.extractionCompleteness}%
                </p>
                <p className="text-xs text-slate-500 uppercase font-mono">{parsed.sourceFormat}</p>
              </div>
            </div>

            {parsed.summary && (
              <div>
                <h4 className="text-xs font-semibold text-slate-900 mb-1.5">Profile Summary</h4>
                <p className="text-sm text-slate-700 leading-relaxed">{parsed.summary}</p>
              </div>
            )}

            <div>
              <h4 className="text-xs font-semibold text-slate-900 mb-1.5">
                Extracted Skills ({parsed.skills.length})
              </h4>
              <p className="text-sm text-slate-700 leading-relaxed">
                {parsed.skills.length > 0 ? parsed.skills.join(' · ') : 'No skills detected'}
              </p>
            </div>

            {parsed.experience.length > 0 && (
              <div className="pt-4 border-t border-slate-100">
                <h4 className="text-xs font-semibold text-slate-900 mb-3">Work Experience</h4>
                <div className="space-y-4">
                  {parsed.experience.map((exp, idx) => (
                    <div key={`${exp.company}-${idx}`}>
                      <div className="flex flex-wrap items-baseline justify-between gap-2">
                        <p className="text-sm font-medium text-slate-900">
                          {exp.role} · <span className="text-slate-600 font-normal">{exp.company}</span>
                        </p>
                        <span className="text-xs font-mono text-slate-500 tabular-nums">{exp.duration}</span>
                      </div>
                      {exp.highlights && (
                        <p className="text-xs text-slate-600 mt-1 leading-relaxed">{exp.highlights}</p>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {parsed.education.length > 0 && (
              <div className="pt-4 border-t border-slate-100">
                <h4 className="text-xs font-semibold text-slate-900 mb-2">Education</h4>
                <div className="space-y-2">
                  {parsed.education.map((edu, idx) => (
                    <div key={`${edu.institution}-${idx}`} className="text-sm text-slate-700">
                      <span className="font-medium text-slate-900">{edu.degree}</span>
                      {edu.field ? ` in ${edu.field}` : ''}
                      {edu.institution ? ` · ${edu.institution}` : ''}
                      {edu.year ? <span className="font-mono text-xs text-slate-500 ml-2 tabular-nums">({edu.year})</span> : null}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {parsed.certifications.length > 0 && (
              <div className="pt-4 border-t border-slate-100">
                <h4 className="text-xs font-semibold text-slate-900 mb-1.5">Certifications</h4>
                <p className="text-sm text-slate-700">{parsed.certifications.join(' · ')}</p>
              </div>
            )}

            {parsed.extractionNotes && (
              <div className="pt-4 border-t border-slate-100">
                <h4 className="text-xs font-semibold text-slate-900 mb-1">Extraction Diagnostics</h4>
                <p className="text-xs text-slate-600 leading-relaxed">{parsed.extractionNotes}</p>
              </div>
            )}

            <div className="pt-4 border-t border-slate-200 flex flex-wrap items-center justify-end gap-3">
              <button
                onClick={() => handleSave(false)}
                disabled={saving}
                className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 disabled:opacity-60 rounded-lg transition-colors cursor-pointer"
              >
                <Save className="w-4 h-4" />
                Save profile
              </button>
              <button
                onClick={() => handleSave(true)}
                disabled={saving}
                className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-[#1E3A8A] hover:bg-[#172554] disabled:opacity-60 rounded-lg transition-colors cursor-pointer"
              >
                <Play className="w-4 h-4" />
                Save &amp; screen now
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
