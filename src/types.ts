export type EmploymentType = 'Full-time' | 'Part-time' | 'Contract' | 'Internship';
export type JobStatus = 'open' | 'paused' | 'closed';
export type CandidateStatus = 'new' | 'screened' | 'shortlisted' | 'interview' | 'rejected';
export type RecruiterDecision = 'pending' | 'shortlist' | 'hold' | 'reject';
export type RecommendationTier = 'unscreened' | 'strong_fit' | 'moderate_fit' | 'partial_fit' | 'low_fit';
export type ScreeningRecommendation = 'strong_fit' | 'moderate_fit' | 'partial_fit' | 'low_fit';
export type SourceFormat = 'pdf' | 'docx' | 'text';

export interface RubricWeights {
  skills: number;
  experience: number;
  education: number;
  domainFit: number;
}

export interface UserProfile {
  uid: string;
  displayName: string;
  email: string;
  blindScreeningDefault: boolean;
  defaultSkillsWeight: number;
  defaultExperienceWeight: number;
  defaultEducationWeight: number;
  defaultDomainWeight: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface JobDescription {
  id: string;
  ownerId: string;
  title: string;
  department: string;
  location: string;
  employmentType: EmploymentType;
  experienceMin: number;
  experienceMax: number;
  educationRequirement: string;
  description: string;
  requiredSkills: string[];
  preferredSkills: string[];
  weights: RubricWeights;
  status: JobStatus;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface EducationItem {
  degree: string;
  institution: string;
  year: string;
  field: string;
}

export interface ExperienceItem {
  role: string;
  company: string;
  duration: string;
  highlights: string;
}

export interface ProjectItem {
  name: string;
  description: string;
  technologies: string;
}

export interface Candidate {
  id: string;
  ownerId: string;
  jobId: string;
  fullName: string;
  email: string;
  phone: string;
  location: string;
  headline: string;
  summary: string;
  yearsExperience: number;
  sourceFileName: string;
  sourceFormat: SourceFormat;
  skills: string[];
  education: EducationItem[];
  experience: ExperienceItem[];
  certifications: string[];
  projects: ProjectItem[];
  extractionNotes: string;
  extractionCompleteness: number;
  rawTextPreview: string;
  status: CandidateStatus;
  recruiterDecision: RecruiterDecision;
  recruiterNotes: string;
  overallScore: number;
  recommendationTier: RecommendationTier;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ScoreBreakdown {
  skillsScore: number;
  experienceScore: number;
  educationScore: number;
  domainFitScore: number;
}

export interface FairnessAudit {
  piiRedacted: boolean;
  flags: string[];
  auditSummary: string;
}

export interface AgentTraceStep {
  node: string;
  summary: string;
  durationMs: number;
  status: 'completed' | 'warning';
}

export interface ScreeningResult {
  id: string;
  ownerId: string;
  jobId: string;
  candidateId: string;
  blindMode: boolean;
  overallScore: number;
  recommendation: ScreeningRecommendation;
  executiveSummary: string;
  breakdown: ScoreBreakdown;
  matchedSkills: string[];
  partialSkills: string[];
  missingSkills: string[];
  strengths: string[];
  gaps: string[];
  interviewQuestions: string[];
  evidenceSnippets: string[];
  fairnessAudit: FairnessAudit;
  agentTrace: AgentTraceStep[];
  modelName: string;
  createdAt?: unknown;
}

export interface EvalCaseResult {
  id: string;
  name: string;
  category: string;
  passed: boolean;
  metricLabel: string;
  score: number;
  latencyMs: number;
  details: string;
}

export interface EvaluationRun {
  id: string;
  ownerId: string;
  suiteName: string;
  passCount: number;
  totalCount: number;
  avgLatencyMs: number;
  consistencyScore: number;
  extractionAccuracy: number;
  results: EvalCaseResult[];
  createdAt?: unknown;
}

export interface ParsedResumePayload {
  fullName: string;
  email: string;
  phone: string;
  location: string;
  headline: string;
  summary: string;
  yearsExperience: number;
  sourceFileName: string;
  sourceFormat: SourceFormat;
  skills: string[];
  education: EducationItem[];
  experience: ExperienceItem[];
  certifications: string[];
  projects: ProjectItem[];
  extractionNotes: string;
  extractionCompleteness: number;
  rawTextPreview: string;
}

export type AppSection =
  | 'overview'
  | 'intake'
  | 'screening'
  | 'candidates'
  | 'evaluation';
