import { ArrowRight, CheckCircle2, FileText, Scale, Workflow } from 'lucide-react';

interface LandingAuthViewProps {
  onSignIn: () => void;
  signingIn: boolean;
  authError: string | null;
}

const HERO_IMAGE = '/src/assets/images/hero_recruitment_workspace_1797932287149.jpg';

export function LandingAuthView({ onSignIn, signingIn, authError }: LandingAuthViewProps) {
  return (
    <div className="min-h-screen bg-[#F8F9FB] text-slate-900 flex flex-col">
      {/* Clean 3-zone top bar */}
      <header className="w-full border-b border-slate-200 bg-white">
        <div className="max-w-6xl mx-auto px-6 h-16 flex items-center justify-between gap-8">
          <span className="font-display text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0">
            HireWise AI
          </span>
          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600">
            <a href="#pipeline" className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0">
              Workflow
            </a>
            <a href="#governance" className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0">
              Fairness
            </a>
            <a href="#evaluation" className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0">
              Evaluation
            </a>
          </nav>
          <button
            onClick={onSignIn}
            disabled={signingIn}
            className="px-4 py-2 text-sm font-medium text-white bg-[#1E3A8A] hover:bg-[#172554] disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {signingIn ? 'Signing in...' : 'Sign in'}
          </button>
        </div>
      </header>

      {/* Main split hero */}
      <main className="flex-1">
        <section className="max-w-6xl mx-auto px-6 py-12 lg:py-16">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-stretch">
            <div className="lg:col-span-6 flex flex-col justify-center">
              <p className="text-sm font-medium text-[#1E3A8A] mb-3">
                Candidate Screening &amp; Recruitment Workspace
              </p>
              <h1 className="font-display text-4xl lg:text-[46px] font-bold tracking-tight text-slate-900 leading-[1.12] mb-5">
                Consistent, explainable screening from resume to shortlist
              </h1>
              <p className="text-base text-slate-600 leading-relaxed max-w-xl mb-8">
                Upload PDF or DOCX resumes, extract structured qualifications, run multi-step AI matching agents against job rubrics, and audit every score before human shortlisting.
              </p>

              <div className="flex flex-wrap items-center gap-4">
                <button
                  onClick={onSignIn}
                  disabled={signingIn}
                  className="inline-flex items-center gap-2.5 px-5 py-2.5 text-sm font-medium text-white bg-[#1E3A8A] hover:bg-[#172554] disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {signingIn ? 'Connecting Google...' : 'Continue with Google'}
                  <ArrowRight className="w-4 h-4" />
                </button>
                <span className="text-xs text-slate-500">
                  Private recruiter workspace · Persisted securely per account
                </span>
              </div>

              {authError && (
                <p className="mt-4 text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-4 py-2.5">
                  {authError}
                </p>
              )}
            </div>

            <div className="lg:col-span-6 min-h-[300px] lg:min-h-[420px]">
              <div className="w-full h-full rounded-xl overflow-hidden border border-slate-200 bg-gradient-to-br from-slate-200 via-slate-100 to-slate-300 relative">
                <img
                  src={HERO_IMAGE}
                  alt="Minimalist recruitment workspace with neatly arranged candidate portfolios"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover object-center"
                />
              </div>
            </div>
          </div>
        </section>

        {/* Three structured capability columns */}
        <section id="pipeline" className="border-t border-slate-200 bg-white">
          <div className="max-w-6xl mx-auto px-6 py-14 grid grid-cols-1 md:grid-cols-3 gap-10">
            <div>
              <FileText className="w-5 h-5 text-[#1E3A8A] mb-3" />
              <h2 className="font-display text-base font-semibold text-slate-900 mb-2">
                01. Structured Resume Extraction
              </h2>
              <p className="text-sm text-slate-600 leading-relaxed">
                Parses multi-column PDF, DOCX, and plain-text resumes into normalized skills, roles, education, projects, and completeness diagnostics.
              </p>
            </div>
            <div id="governance">
              <Workflow className="w-5 h-5 text-[#1E3A8A] mb-3" />
              <h2 className="font-display text-base font-semibold text-slate-900 mb-2">
                02. Explainable Screening Agents
              </h2>
              <p className="text-sm text-slate-600 leading-relaxed">
                Chains requirement normalization, semantic rubric scoring, and a fairness audit step with direct resume evidence and interview probe questions.
              </p>
            </div>
            <div id="evaluation">
              <Scale className="w-5 h-5 text-[#1E3A8A] mb-3" />
              <h2 className="font-display text-base font-semibold text-slate-900 mb-2">
                03. Blind Review &amp; Evaluation
              </h2>
              <p className="text-sm text-slate-600 leading-relaxed">
                Masks identifying candidate attributes during evaluation, supports human override decisions, and benchmarks repeat-run scoring consistency.
              </p>
            </div>
          </div>
        </section>

        {/* Quiet proof line */}
        <section className="max-w-6xl mx-auto px-6 py-8 flex flex-wrap items-center justify-between gap-4 text-xs text-slate-500">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-slate-400" />
            <span>Every AI score requires human review prior to hiring action</span>
          </div>
          <span>HireWise AI · Recruitment Automation &amp; Screening System</span>
        </section>
      </main>
    </div>
  );
}
