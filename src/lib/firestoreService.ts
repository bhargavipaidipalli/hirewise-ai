import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';
import {
  clampNumber,
  clampString,
  clampStringList,
  generateSafeId,
  normalizeWeights,
  sanitizeEducationList,
  sanitizeExperienceList,
  sanitizeProjectList,
} from './sanitize';
import type {
  Candidate,
  CandidateStatus,
  EvaluationRun,
  JobDescription,
  JobStatus,
  ParsedResumePayload,
  RecruiterDecision,
  RecommendationTier,
  ScreeningResult,
  UserProfile,
} from '../types';

// --- User Profile & Workspace Preferences ---
export async function ensureUserProfile(
  uid: string,
  displayName: string,
  email: string,
): Promise<UserProfile> {
  const path = `users/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'users', uid));
    if (snap.exists()) {
      return snap.data() as UserProfile;
    }
    const profile = {
      uid,
      displayName: clampString(displayName, 120) || 'Recruiter',
      email: clampString(email, 200),
      blindScreeningDefault: true,
      defaultSkillsWeight: 40,
      defaultExperienceWeight: 30,
      defaultEducationWeight: 15,
      defaultDomainWeight: 15,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    await setDoc(doc(db, 'users', uid), profile);
    return profile as unknown as UserProfile;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function updateUserPreferences(
  uid: string,
  updates: {
    displayName: string;
    blindScreeningDefault: boolean;
    defaultSkillsWeight: number;
    defaultExperienceWeight: number;
    defaultEducationWeight: number;
    defaultDomainWeight: number;
  },
): Promise<void> {
  const path = `users/${uid}`;
  const normalized = normalizeWeights({
    skills: updates.defaultSkillsWeight,
    experience: updates.defaultExperienceWeight,
    education: updates.defaultEducationWeight,
    domainFit: updates.defaultDomainWeight,
  });
  try {
    await updateDoc(doc(db, 'users', uid), {
      displayName: clampString(updates.displayName, 120) || 'Recruiter',
      blindScreeningDefault: Boolean(updates.blindScreeningDefault),
      defaultSkillsWeight: normalized.skills,
      defaultExperienceWeight: normalized.experience,
      defaultEducationWeight: normalized.education,
      defaultDomainWeight: normalized.domainFit,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

// --- Jobs ---
export async function fetchJobs(ownerId: string): Promise<JobDescription[]> {
  try {
    const q = query(
      collection(db, 'jobs'),
      where('ownerId', '==', ownerId),
      orderBy('createdAt', 'desc'),
      limit(50),
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ ...(d.data() as Omit<JobDescription, 'id'>), id: d.id }));
  } catch (error) {
    // Fallback without orderBy if composite index is still building
    try {
      const qFallback = query(
        collection(db, 'jobs'),
        where('ownerId', '==', ownerId),
        limit(50),
      );
      const snap = await getDocs(qFallback);
      return snap.docs.map((d) => ({ ...(d.data() as Omit<JobDescription, 'id'>), id: d.id }));
    } catch (innerErr) {
      handleFirestoreError(innerErr, OperationType.LIST, 'jobs');
    }
  }
}

export async function createJob(
  ownerId: string,
  input: Omit<JobDescription, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>,
): Promise<JobDescription> {
  const jobId = generateSafeId('job');
  const weights = normalizeWeights(input.weights);
  const expMin = clampNumber(input.experienceMin, 0, 40, 0);
  const expMax = Math.max(expMin, clampNumber(input.experienceMax, 0, 40, expMin + 2));
  const payload = {
    ownerId,
    title: clampString(input.title, 160),
    department: clampString(input.department, 100) || 'Engineering',
    location: clampString(input.location, 120) || 'Remote',
    employmentType: input.employmentType,
    experienceMin: expMin,
    experienceMax: expMax,
    educationRequirement: clampString(input.educationRequirement, 300),
    description: clampString(input.description, 8000),
    requiredSkills: clampStringList(input.requiredSkills, 25, 80),
    preferredSkills: clampStringList(input.preferredSkills, 25, 80),
    weights,
    status: input.status || 'open',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  try {
    await setDoc(doc(db, 'jobs', jobId), payload);
    return { ...payload, id: jobId, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `jobs/${jobId}`);
  }
}

export async function updateJobStatus(jobId: string, status: JobStatus): Promise<void> {
  try {
    await updateDoc(doc(db, 'jobs', jobId), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `jobs/${jobId}`);
  }
}

export async function updateJobDetails(
  jobId: string,
  input: Omit<JobDescription, 'id' | 'ownerId' | 'status' | 'createdAt' | 'updatedAt'>,
): Promise<void> {
  const weights = normalizeWeights(input.weights);
  const expMin = clampNumber(input.experienceMin, 0, 40, 0);
  const expMax = Math.max(expMin, clampNumber(input.experienceMax, 0, 40, expMin + 2));
  try {
    await updateDoc(doc(db, 'jobs', jobId), {
      title: clampString(input.title, 160),
      department: clampString(input.department, 100) || 'Engineering',
      location: clampString(input.location, 120) || 'Remote',
      employmentType: input.employmentType,
      experienceMin: expMin,
      experienceMax: expMax,
      educationRequirement: clampString(input.educationRequirement, 300),
      description: clampString(input.description, 8000),
      requiredSkills: clampStringList(input.requiredSkills, 25, 80),
      preferredSkills: clampStringList(input.preferredSkills, 25, 80),
      weights,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `jobs/${jobId}`);
  }
}

export async function deleteJob(jobId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'jobs', jobId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `jobs/${jobId}`);
  }
}

// --- Candidates ---
export async function fetchCandidates(ownerId: string): Promise<Candidate[]> {
  try {
    const q = query(
      collection(db, 'candidates'),
      where('ownerId', '==', ownerId),
      orderBy('createdAt', 'desc'),
      limit(100),
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ ...(d.data() as Omit<Candidate, 'id'>), id: d.id }));
  } catch {
    try {
      const qFallback = query(
        collection(db, 'candidates'),
        where('ownerId', '==', ownerId),
        limit(100),
      );
      const snap = await getDocs(qFallback);
      return snap.docs.map((d) => ({ ...(d.data() as Omit<Candidate, 'id'>), id: d.id }));
    } catch (innerErr) {
      handleFirestoreError(innerErr, OperationType.LIST, 'candidates');
    }
  }
}

export async function createCandidate(
  ownerId: string,
  jobId: string,
  parsed: ParsedResumePayload,
): Promise<Candidate> {
  const candidateId = generateSafeId('cand');
  const payload = {
    ownerId,
    jobId,
    fullName: clampString(parsed.fullName, 140) || 'Unnamed Candidate',
    email: clampString(parsed.email, 200),
    phone: clampString(parsed.phone, 60),
    location: clampString(parsed.location, 140),
    headline: clampString(parsed.headline, 240),
    summary: clampString(parsed.summary, 2000),
    yearsExperience: clampNumber(parsed.yearsExperience, 0, 60, 0),
    sourceFileName: clampString(parsed.sourceFileName, 240),
    sourceFormat: parsed.sourceFormat,
    skills: clampStringList(parsed.skills, 40, 80),
    education: sanitizeEducationList(parsed.education),
    experience: sanitizeExperienceList(parsed.experience),
    certifications: clampStringList(parsed.certifications, 15, 140),
    projects: sanitizeProjectList(parsed.projects),
    extractionNotes: clampString(parsed.extractionNotes, 1000),
    extractionCompleteness: clampNumber(parsed.extractionCompleteness, 0, 100, 0),
    rawTextPreview: clampString(parsed.rawTextPreview, 8000),
    status: 'new' as CandidateStatus,
    recruiterDecision: 'pending' as RecruiterDecision,
    recruiterNotes: '',
    overallScore: 0,
    recommendationTier: 'unscreened' as RecommendationTier,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  try {
    await setDoc(doc(db, 'candidates', candidateId), payload);
    return {
      ...payload,
      id: candidateId,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `candidates/${candidateId}`);
  }
}

export async function updateCandidateDecision(
  candidateId: string,
  status: CandidateStatus,
  recruiterDecision: RecruiterDecision,
  recruiterNotes: string,
): Promise<void> {
  try {
    await updateDoc(doc(db, 'candidates', candidateId), {
      status,
      recruiterDecision,
      recruiterNotes: clampString(recruiterNotes, 2000),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `candidates/${candidateId}`);
  }
}

export async function syncCandidateScore(
  candidateId: string,
  overallScore: number,
  recommendationTier: RecommendationTier,
  currentStatus: CandidateStatus,
): Promise<void> {
  const nextStatus: CandidateStatus = currentStatus === 'new' ? 'screened' : currentStatus;
  try {
    await updateDoc(doc(db, 'candidates', candidateId), {
      status: nextStatus,
      overallScore: clampNumber(overallScore, 0, 100, 0),
      recommendationTier,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `candidates/${candidateId}`);
  }
}

export async function deleteCandidate(candidateId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'candidates', candidateId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `candidates/${candidateId}`);
  }
}

// --- Screenings ---
export async function fetchScreenings(ownerId: string): Promise<ScreeningResult[]> {
  try {
    const q = query(
      collection(db, 'screenings'),
      where('ownerId', '==', ownerId),
      orderBy('createdAt', 'desc'),
      limit(100),
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ ...(d.data() as Omit<ScreeningResult, 'id'>), id: d.id }));
  } catch {
    try {
      const qFallback = query(
        collection(db, 'screenings'),
        where('ownerId', '==', ownerId),
        limit(100),
      );
      const snap = await getDocs(qFallback);
      return snap.docs.map((d) => ({ ...(d.data() as Omit<ScreeningResult, 'id'>), id: d.id }));
    } catch (innerErr) {
      handleFirestoreError(innerErr, OperationType.LIST, 'screenings');
    }
  }
}

export async function saveScreeningResult(
  ownerId: string,
  result: Omit<ScreeningResult, 'id' | 'ownerId' | 'createdAt'>,
): Promise<ScreeningResult> {
  const screeningId = generateSafeId('scr');
  const payload = {
    ownerId,
    jobId: result.jobId,
    candidateId: result.candidateId,
    blindMode: Boolean(result.blindMode),
    overallScore: clampNumber(result.overallScore, 0, 100, 0),
    recommendation: result.recommendation,
    executiveSummary: clampString(result.executiveSummary, 2500) || 'Screening summary generated.',
    breakdown: {
      skillsScore: clampNumber(result.breakdown.skillsScore, 0, 100, 0),
      experienceScore: clampNumber(result.breakdown.experienceScore, 0, 100, 0),
      educationScore: clampNumber(result.breakdown.educationScore, 0, 100, 0),
      domainFitScore: clampNumber(result.breakdown.domainFitScore, 0, 100, 0),
    },
    matchedSkills: clampStringList(result.matchedSkills, 30, 80),
    partialSkills: clampStringList(result.partialSkills, 20, 80),
    missingSkills: clampStringList(result.missingSkills, 25, 80),
    strengths: clampStringList(result.strengths, 10, 320),
    gaps: clampStringList(result.gaps, 10, 320),
    interviewQuestions: clampStringList(result.interviewQuestions, 10, 320),
    evidenceSnippets: clampStringList(result.evidenceSnippets, 10, 320),
    fairnessAudit: {
      piiRedacted: Boolean(result.fairnessAudit.piiRedacted),
      flags: clampStringList(result.fairnessAudit.flags, 10, 260),
      auditSummary: clampString(result.fairnessAudit.auditSummary, 1200),
    },
    agentTrace: (result.agentTrace || []).slice(0, 8).map((step) => ({
      node: clampString(step.node, 100),
      summary: clampString(step.summary, 400),
      durationMs: clampNumber(step.durationMs, 0, 300000, 0),
      status: step.status === 'warning' ? 'warning' : 'completed',
    })),
    modelName: clampString(result.modelName, 64) || 'gemini-helium',
    createdAt: serverTimestamp(),
  };
  try {
    await setDoc(doc(db, 'screenings', screeningId), payload);
    return {
      ...payload,
      id: screeningId,
      createdAt: new Date().toISOString(),
    } as ScreeningResult;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `screenings/${screeningId}`);
  }
}

export async function deleteScreening(screeningId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'screenings', screeningId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `screenings/${screeningId}`);
  }
}

// --- Evaluations ---
export async function fetchEvaluations(ownerId: string): Promise<EvaluationRun[]> {
  try {
    const q = query(
      collection(db, 'evaluations'),
      where('ownerId', '==', ownerId),
      orderBy('createdAt', 'desc'),
      limit(25),
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ ...(d.data() as Omit<EvaluationRun, 'id'>), id: d.id }));
  } catch {
    try {
      const qFallback = query(
        collection(db, 'evaluations'),
        where('ownerId', '==', ownerId),
        limit(25),
      );
      const snap = await getDocs(qFallback);
      return snap.docs.map((d) => ({ ...(d.data() as Omit<EvaluationRun, 'id'>), id: d.id }));
    } catch (innerErr) {
      handleFirestoreError(innerErr, OperationType.LIST, 'evaluations');
    }
  }
}

export async function saveEvaluationRun(
  ownerId: string,
  run: Omit<EvaluationRun, 'id' | 'ownerId' | 'createdAt'>,
): Promise<EvaluationRun> {
  const evaluationId = generateSafeId('eval');
  const payload = {
    ownerId,
    suiteName: clampString(run.suiteName, 120) || 'Benchmark Run',
    passCount: clampNumber(run.passCount, 0, 100, 0),
    totalCount: Math.max(1, clampNumber(run.totalCount, 1, 100, 1)),
    avgLatencyMs: clampNumber(run.avgLatencyMs, 0, 300000, 0),
    consistencyScore: clampNumber(run.consistencyScore, 0, 100, 0),
    extractionAccuracy: clampNumber(run.extractionAccuracy, 0, 100, 0),
    results: (run.results || []).slice(0, 10).map((r) => ({
      id: clampString(r.id, 60),
      name: clampString(r.name, 140),
      category: clampString(r.category, 60),
      passed: Boolean(r.passed),
      metricLabel: clampString(r.metricLabel, 60),
      score: clampNumber(r.score, 0, 100, 0),
      latencyMs: clampNumber(r.latencyMs, 0, 300000, 0),
      details: clampString(r.details, 400),
    })),
    createdAt: serverTimestamp(),
  };
  try {
    await setDoc(doc(db, 'evaluations', evaluationId), payload);
    return { ...payload, id: evaluationId, createdAt: new Date().toISOString() };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `evaluations/${evaluationId}`);
  }
}
