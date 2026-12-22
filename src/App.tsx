import { useCallback, useEffect, useState } from 'react';
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  Activity,
  Briefcase,
  FileUp,
  LogOut,
  Menu,
  Users,
  Workflow,
  X,
} from 'lucide-react';
import { auth, googleProvider } from './lib/firebase';
import {
  createCandidate,
  createJob,
  deleteCandidate,
  deleteJob,
  ensureUserProfile,
  fetchCandidates,
  fetchEvaluations,
  fetchJobs,
  fetchScreenings,
  saveEvaluationRun,
  saveScreeningResult,
  syncCandidateScore,
  updateCandidateDecision,
  updateJobDetails,
  updateJobStatus,
  updateUserPreferences,
} from './lib/firestoreService';
import {
  SAMPLE_CANDIDATES_FOR_JOB_0,
  SAMPLE_CANDIDATES_FOR_JOB_1,
  SAMPLE_JOBS,
} from './lib/sampleData';
import type {
  AppSection,
  Candidate,
  CandidateStatus,
  EvaluationRun,
  JobDescription,
  JobStatus,
  ParsedResumePayload,
  RecruiterDecision,
  RubricWeights,
  ScreeningResult,
  UserProfile,
} from './types';
import { ErrorBoundary } from './components/ErrorBoundary';
import { LandingAuthView } from './components/LandingAuthView';
import { OverviewJobsView } from './components/OverviewJobsView';
import { ResumeIntakeView } from './components/ResumeIntakeView';
import { ScreeningStudioView } from './components/ScreeningStudioView';
import { CandidatesCompareView } from './components/CandidatesCompareView';
import { EvaluationSystemView } from './components/EvaluationSystemView';

const NAV_ITEMS: Array<{ id: AppSection; label: string; icon: typeof Briefcase }> = [
  { id: 'overview', label: 'Overview & Jobs', icon: Briefcase },
  { id: 'intake', label: 'Resume Intake', icon: FileUp },
  { id: 'screening', label: 'Screening Studio', icon: Workflow },
  { id: 'candidates', label: 'Candidates', icon: Users },
  { id: 'evaluation', label: 'Evaluation & System', icon: Activity },
];

const SECTION_TITLES: Record<AppSection, string> = {
  overview: 'Overview & Jobs',
  intake: 'Resume Intake',
  screening: 'Screening Studio',
  candidates: 'Candidates & Compare',
  evaluation: 'Evaluation & System',
};

function WorkspaceApp() {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [signingIn, setSigningIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [jobs, setJobs] = useState<JobDescription[]>([]);
  const [candidates, setCandidates] = useState<Candidate[]>([]);
  const [screenings, setScreenings] = useState<ScreeningResult[]>([]);
  const [evaluations, setEvaluations] = useState<EvaluationRun[]>([]);
  const [dataLoading, setDataLoading] = useState(false);
  const [seeding, setSeeding] = useState(false);

  const [activeSection, setActiveSection] = useState<AppSection>('overview');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [blindMode, setBlindMode] = useState(true);
  const [selectedJobId, setSelectedJobId] = useState('');
  const [screeningCandidateId, setScreeningCandidateId] = useState('');
  const [autoTriggerScreening, setAutoTriggerScreening] = useState(false);
  const [candidateJobFilter, setCandidateJobFilter] = useState<string>('all');

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (firebaseUser) => {
      setUser(firebaseUser);
      setAuthReady(true);
    });
    return unsubscribe;
  }, []);

  const loadWorkspaceData = useCallback(async (firebaseUser: User) => {
    setDataLoading(true);
    try {
      const [userProf, jobList, candList, scrList, evalList] = await Promise.all([
        ensureUserProfile(
          firebaseUser.uid,
          firebaseUser.displayName || 'Recruiter',
          firebaseUser.email || '',
        ),
        fetchJobs(firebaseUser.uid),
        fetchCandidates(firebaseUser.uid),
        fetchScreenings(firebaseUser.uid),
        fetchEvaluations(firebaseUser.uid),
      ]);
      setProfile(userProf);
      setBlindMode(userProf.blindScreeningDefault ?? true);
      setJobs(jobList);
      setCandidates(candList);
      setScreenings(scrList);
      setEvaluations(evalList);
      if (jobList[0]?.id) {
        setSelectedJobId((prev) => prev || jobList[0].id);
      }
    } finally {
      setDataLoading(false);
    }
  }, []);

  useEffect(() => {
    if (authReady && user) {
      void loadWorkspaceData(user);
    } else if (authReady && !user) {
      setProfile(null);
      setJobs([]);
      setCandidates([]);
      setScreenings([]);
      setEvaluations([]);
    }
  }, [authReady, user, loadWorkspaceData]);

  const handleSignIn = async () => {
    setSigningIn(true);
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Unable to complete sign-in.');
    } finally {
      setSigningIn(false);
    }
  };

  const handleSignOut = async () => {
    await signOut(auth);
  };

  const defaultWeights: RubricWeights = profile
    ? {
        skills: profile.defaultSkillsWeight,
        experience: profile.defaultExperienceWeight,
        education: profile.defaultEducationWeight,
        domainFit: profile.defaultDomainWeight,
      }
    : { skills: 40, experience: 30, education: 15, domainFit: 15 };

  const handleCreateJob = async (
    input: Omit<JobDescription, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>,
  ) => {
    if (!user) return;
    const created = await createJob(user.uid, input);
    setJobs((prev) => [created, ...prev]);
    setSelectedJobId(created.id);
  };

  const handleUpdateJob = async (
    jobId: string,
    input: Omit<JobDescription, 'id' | 'ownerId' | 'status' | 'createdAt' | 'updatedAt'>,
  ) => {
    await updateJobDetails(jobId, input);
    setJobs((prev) => prev.map((j) => (j.id === jobId ? { ...j, ...input } : j)));
  };

  const handleUpdateJobStatus = async (jobId: string, status: JobStatus) => {
    await updateJobStatus(jobId, status);
    setJobs((prev) => prev.map((j) => (j.id === jobId ? { ...j, status } : j)));
  };

  const handleDeleteJob = async (jobId: string) => {
    await deleteJob(jobId);
    setJobs((prev) => prev.filter((j) => j.id !== jobId));
  };

  const handleSeedSampleData = async () => {
    if (!user || seeding) return;
    setSeeding(true);
    try {
      const createdJobs: JobDescription[] = [];
      for (const sample of SAMPLE_JOBS) {
        createdJobs.push(await createJob(user.uid, sample));
      }
      const createdCandidates: Candidate[] = [];
      for (const c of SAMPLE_CANDIDATES_FOR_JOB_0) {
        createdCandidates.push(await createCandidate(user.uid, createdJobs[0].id, c));
      }
      for (const c of SAMPLE_CANDIDATES_FOR_JOB_1) {
        createdCandidates.push(await createCandidate(user.uid, createdJobs[1].id, c));
      }
      setJobs((prev) => [...createdJobs, ...prev]);
      setCandidates((prev) => [...createdCandidates, ...prev]);
      setSelectedJobId(createdJobs[0].id);
    } finally {
      setSeeding(false);
    }
  };

  const handleSaveCandidate = async (jobId: string, parsed: ParsedResumePayload) => {
    if (!user) throw new Error('Not authenticated');
    const saved = await createCandidate(user.uid, jobId, parsed);
    setCandidates((prev) => [saved, ...prev]);
    return saved;
  };

  const handleSaveAndScreen = async (jobId: string, parsed: ParsedResumePayload) => {
    const saved = await handleSaveCandidate(jobId, parsed);
    setSelectedJobId(jobId);
    setScreeningCandidateId(saved.id);
    setAutoTriggerScreening(true);
    setActiveSection('screening');
  };

  const handleSaveScreening = async (
    result: Omit<ScreeningResult, 'id' | 'ownerId' | 'createdAt'>,
    candidateCurrentStatus: CandidateStatus,
  ) => {
    if (!user) throw new Error('Not authenticated');
    const saved = await saveScreeningResult(user.uid, result);
    await syncCandidateScore(
      result.candidateId,
      result.overallScore,
      result.recommendation,
      candidateCurrentStatus,
    );
    setScreenings((prev) => [saved, ...prev]);
    setCandidates((prev) =>
      prev.map((c) =>
        c.id === result.candidateId
          ? {
              ...c,
              overallScore: result.overallScore,
              recommendationTier: result.recommendation,
              status: c.status === 'new' ? 'screened' : c.status,
            }
          : c,
      ),
    );
    return saved;
  };

  const handleUpdateDecision = async (
    candidateId: string,
    status: CandidateStatus,
    decision: RecruiterDecision,
    notes: string,
  ) => {
    await updateCandidateDecision(candidateId, status, decision, notes);
    setCandidates((prev) =>
      prev.map((c) =>
        c.id === candidateId
          ? { ...c, status, recruiterDecision: decision, recruiterNotes: notes }
          : c,
      ),
    );
  };

  const handleDeleteCandidate = async (candidateId: string) => {
    await deleteCandidate(candidateId);
    setCandidates((prev) => prev.filter((c) => c.id !== candidateId));
  };

  const handleSaveEvaluation = async (
    run: Omit<EvaluationRun, 'id' | 'ownerId' | 'createdAt'>,
  ) => {
    if (!user) throw new Error('Not authenticated');
    const saved = await saveEvaluationRun(user.uid, run);
    setEvaluations((prev) => [saved, ...prev]);
    return saved;
  };

  const handleSavePreferences = async (prefs: {
    displayName: string;
    blindScreeningDefault: boolean;
    weights: RubricWeights;
  }) => {
    if (!user) return;
    await updateUserPreferences(user.uid, {
      displayName: prefs.displayName,
      blindScreeningDefault: prefs.blindScreeningDefault,
      defaultSkillsWeight: prefs.weights.skills,
      defaultExperienceWeight: prefs.weights.experience,
      defaultEducationWeight: prefs.weights.education,
      defaultDomainWeight: prefs.weights.domainFit,
    });
    setBlindMode(prefs.blindScreeningDefault);
    setProfile((prev) =>
      prev
        ? {
            ...prev,
            displayName: prefs.displayName,
            blindScreeningDefault: prefs.blindScreeningDefault,
            defaultSkillsWeight: prefs.weights.skills,
            defaultExperienceWeight: prefs.weights.experience,
            defaultEducationWeight: prefs.weights.education,
            defaultDomainWeight: prefs.weights.domainFit,
          }
        : prev,
    );
  };

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#F8F9FB] flex items-center justify-center">
        <p className="text-sm text-slate-500">Loading HireWise AI...</p>
      </div>
    );
  }

  if (!user) {
    return (
      <LandingAuthView
        onSignIn={handleSignIn}
        signingIn={signingIn}
        authError={authError}
      />
    );
  }

  const navigate = (section: AppSection) => {
    setActiveSection(section);
    setMobileMenuOpen(false);
  };

  const sidebarContent = (
    <div className="flex flex-col h-full bg-white border-r border-slate-200 w-60">
      <div className="h-16 px-5 border-b border-slate-200 flex items-center justify-between">
        <span className="font-display text-base font-bold tracking-tight text-slate-900 whitespace-nowrap">
          HireWise AI
        </span>
        <button
          onClick={() => setMobileMenuOpen(false)}
          className="lg:hidden p-1 text-slate-500 hover:text-slate-900 cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <nav className="flex-1 p-3 space-y-1">
        {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
          const active = activeSection === id;
          return (
            <button
              key={id}
              onClick={() => navigate(id)}
              className={`w-full flex items-center gap-2.5 px-3 py-2 text-sm font-medium rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                active
                  ? 'bg-slate-100 text-slate-900'
                  : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
              }`}
            >
              <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-[#1E3A8A]' : 'text-slate-400'}`} />
              {label}
            </button>
          );
        })}
      </nav>

      <div className="p-4 border-t border-slate-200 space-y-3">
        <div className="min-w-0">
          <p className="text-xs font-medium text-slate-900 truncate">
            {profile?.displayName || user.displayName || 'Recruiter'}
          </p>
          <p className="text-xs text-slate-500 truncate">{user.email}</p>
        </div>
        <button
          onClick={handleSignOut}
          className="w-full flex items-center gap-2 px-3 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-md transition-colors cursor-pointer"
        >
          <LogOut className="w-3.5 h-3.5" />
          Sign out
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#F8F9FB] text-slate-900 flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block sticky top-0 h-screen shrink-0">
        {sidebarContent}
      </aside>

      {/* Mobile Sidebar Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden bg-slate-900/40 flex">
          {sidebarContent}
          <div className="flex-1" onClick={() => setMobileMenuOpen(false)} />
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="h-16 bg-white border-b border-slate-200 px-6 flex items-center justify-between gap-4 sticky top-0 z-30">
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-1.5 text-slate-600 hover:text-slate-900 rounded-md cursor-pointer"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="text-sm font-medium text-slate-500 truncate">
              Workspace <span className="mx-1.5 text-slate-300">/</span>{' '}
              <span className="text-slate-900">{SECTION_TITLES[activeSection]}</span>
            </div>
          </div>

          <button
            onClick={() => navigate('intake')}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-[#1E3A8A] hover:bg-[#172554] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <FileUp className="w-3.5 h-3.5" />
            Upload Resume
          </button>
        </header>

        <main className="flex-1 p-6 lg:p-8 max-w-[1360px] w-full mx-auto">
          {activeSection === 'overview' && (
            <OverviewJobsView
              jobs={jobs}
              candidates={candidates}
              loading={dataLoading}
              seeding={seeding}
              defaultWeights={defaultWeights}
              onCreateJob={handleCreateJob}
              onUpdateJob={handleUpdateJob}
              onUpdateJobStatus={handleUpdateJobStatus}
              onDeleteJob={handleDeleteJob}
              onSeedSampleData={handleSeedSampleData}
              onNavigateToIntake={(jobId) => {
                setSelectedJobId(jobId);
                navigate('intake');
              }}
              onNavigateToCandidates={(jobId) => {
                setCandidateJobFilter(jobId);
                navigate('candidates');
              }}
            />
          )}

          {activeSection === 'intake' && (
            <ResumeIntakeView
              jobs={jobs}
              selectedJobId={selectedJobId}
              onSelectJob={setSelectedJobId}
              onSaveCandidate={handleSaveCandidate}
              onSaveAndScreen={handleSaveAndScreen}
              onGoToOverview={() => navigate('overview')}
            />
          )}

          {activeSection === 'screening' && (
            <ScreeningStudioView
              jobs={jobs}
              candidates={candidates}
              screenings={screenings}
              blindMode={blindMode}
              initialJobId={selectedJobId}
              initialCandidateId={screeningCandidateId}
              autoTrigger={autoTriggerScreening}
              onAutoTriggerConsumed={() => setAutoTriggerScreening(false)}
              onToggleBlindMode={setBlindMode}
              onSaveScreening={handleSaveScreening}
              onGoToIntake={() => navigate('intake')}
            />
          )}

          {activeSection === 'candidates' && (
            <CandidatesCompareView
              jobs={jobs}
              candidates={candidates}
              screenings={screenings}
              blindMode={blindMode}
              initialJobFilter={candidateJobFilter}
              onToggleBlindMode={setBlindMode}
              onUpdateDecision={handleUpdateDecision}
              onDeleteCandidate={handleDeleteCandidate}
              onScreenCandidate={(jobId, candId) => {
                setSelectedJobId(jobId);
                setScreeningCandidateId(candId);
                setAutoTriggerScreening(false);
                navigate('screening');
              }}
              onGoToIntake={() => navigate('intake')}
            />
          )}

          {activeSection === 'evaluation' && (
            <EvaluationSystemView
              candidates={candidates}
              evaluations={evaluations}
              blindScreeningDefault={blindMode}
              defaultWeights={defaultWeights}
              displayName={profile?.displayName || user.displayName || 'Recruiter'}
              onSaveEvaluation={handleSaveEvaluation}
              onSavePreferences={handleSavePreferences}
            />
          )}
        </main>
      </div>
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <WorkspaceApp />
    </ErrorBoundary>
  );
}
