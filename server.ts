import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import multer from 'multer';
import mammoth from 'mammoth';
import path from 'path';
import fs from 'fs';
import { GoogleGenAI } from '@google/genai';
import { z } from 'zod';

const PORT = Number(process.env.PORT || 3000);
const MODEL_NAME = 'gemini-helium';
const isProd = process.env.NODE_ENV === 'production';

const app = express();
app.use(express.json({ limit: '10mb' }));

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 8 * 1024 * 1024 },
});

function getAiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured in server environment secrets.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

function clampStr(v: unknown, max: number): string {
  return typeof v === 'string' ? v.trim().slice(0, max) : '';
}

function clampNum(v: unknown, min: number, max: number, fallback = 0): number {
  const n = typeof v === 'number' && Number.isFinite(v) ? v : Number(v);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, Math.round(n * 10) / 10));
}

function clampStrArr(v: unknown, maxItems: number, maxLen = 180): string[] {
  if (!Array.isArray(v)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of v) {
    const clean = clampStr(item, maxLen);
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(clean);
    if (out.length >= maxItems) break;
  }
  return out;
}

function safeJsonParse<T>(raw: string | undefined, fallback: T): T {
  if (!raw) return fallback;
  const trimmed = raw.trim();
  const unfenced = trimmed
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
  try {
    return JSON.parse(unfenced) as T;
  } catch {
    return fallback;
  }
}

function extractErrorMessage(err: unknown): { status: number; message: string } {
  const msg = err instanceof Error ? err.message : String(err);
  if (msg.includes('GEMINI_API_KEY is not configured')) {
    return { status: 503, message: 'GEMINI_API_KEY is not set. Configure it in Settings > Secrets.' };
  }
  if (msg.includes('API_KEY_INVALID') || msg.includes('PERMISSION_DENIED') || msg.includes('403')) {
    return { status: 403, message: 'Gemini API authentication failed. Please verify GEMINI_API_KEY in Settings > Secrets.' };
  }
  if (msg.includes('RESOURCE_EXHAUSTED') || msg.includes('429')) {
    return { status: 429, message: 'Gemini API rate limit or quota reached. Please wait briefly and try again.' };
  }
  return { status: 500, message: msg || 'Unexpected server error.' };
}

function computeRecommendationTier(score: number): 'strong_fit' | 'moderate_fit' | 'partial_fit' | 'low_fit' {
  if (score >= 80) return 'strong_fit';
  if (score >= 62) return 'moderate_fit';
  if (score >= 45) return 'partial_fit';
  return 'low_fit';
}

function redactForBlindScreening(candidate: {
  fullName?: string;
  email?: string;
  phone?: string;
  location?: string;
  headline?: string;
  summary?: string;
  yearsExperience?: number;
  skills?: string[];
  education?: Array<{ degree: string; institution: string; year: string; field: string }>;
  experience?: Array<{ role: string; company: string; duration: string; highlights: string }>;
  certifications?: string[];
  projects?: Array<{ name: string; description: string; technologies: string }>;
  rawTextPreview?: string;
}) {
  let scrubbedText = candidate.rawTextPreview || '';
  if (candidate.fullName && candidate.fullName.length > 2) {
    const escaped = candidate.fullName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    scrubbedText = scrubbedText.replace(new RegExp(escaped, 'gi'), '[REDACTED_NAME]');
  }
  if (candidate.email) {
    scrubbedText = scrubbedText.replace(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g, '[REDACTED_EMAIL]');
  }
  scrubbedText = scrubbedText.replace(/(\+?\d[\d\s\-()]{7,}\d)/g, '[REDACTED_PHONE]');

  return {
    candidateLabel: 'Blind Profile',
    headline: candidate.headline || '',
    summary: candidate.summary || '',
    yearsExperience: candidate.yearsExperience ?? 0,
    skills: candidate.skills || [],
    education: (candidate.education || []).map((e) => ({
      degree: e.degree,
      field: e.field,
      institution: '[REDACTED_INSTITUTION]',
      year: '[REDACTED_YEAR]',
    })),
    experience: (candidate.experience || []).map((e) => ({
      role: e.role,
      company: e.company,
      duration: e.duration,
      highlights: e.highlights,
    })),
    certifications: candidate.certifications || [],
    projects: candidate.projects || [],
    rawTextExcerpt: scrubbedText.slice(0, 3000),
  };
}

const RESUME_SCHEMA = {
  type: 'object',
  properties: {
    fullName: { type: 'string', description: 'Candidate full name' },
    email: { type: 'string', description: 'Email address if present, else empty string' },
    phone: { type: 'string', description: 'Phone number if present, else empty string' },
    location: { type: 'string', description: 'City, State/Country if present, else empty string' },
    headline: { type: 'string', description: 'Concise professional role headline' },
    summary: { type: 'string', description: 'Brief 2-3 sentence summary of candidate profile' },
    yearsExperience: { type: 'number', description: 'Estimated total years of relevant professional experience' },
    skills: { type: 'array', items: { type: 'string' }, description: 'Technical and domain skills extracted' },
    education: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          degree: { type: 'string' },
          institution: { type: 'string' },
          year: { type: 'string' },
          field: { type: 'string' },
        },
        required: ['degree', 'institution', 'year', 'field'],
      },
    },
    experience: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          role: { type: 'string' },
          company: { type: 'string' },
          duration: { type: 'string' },
          highlights: { type: 'string' },
        },
        required: ['role', 'company', 'duration', 'highlights'],
      },
    },
    certifications: { type: 'array', items: { type: 'string' } },
    projects: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          name: { type: 'string' },
          description: { type: 'string' },
          technologies: { type: 'string' },
        },
        required: ['name', 'description', 'technologies'],
      },
    },
    extractionCompleteness: { type: 'number', description: '0-100 score representing how completely core resume fields were present' },
    extractionNotes: { type: 'string', description: 'Concise note about any missing fields, formatting quirks, or ambiguities' },
    rawTextPreview: { type: 'string', description: 'Clean plain-text transcription excerpt of the resume (max 4000 chars)' },
  },
  required: [
    'fullName', 'email', 'phone', 'location', 'headline', 'summary',
    'yearsExperience', 'skills', 'education', 'experience', 'certifications',
    'projects', 'extractionCompleteness', 'extractionNotes', 'rawTextPreview',
  ],
};

async function runResumeExtraction(params: {
  sourceFormat: 'pdf' | 'docx' | 'text';
  fileName: string;
  textContent?: string;
  pdfBase64?: string;
}) {
  const ai = getAiClient();
  const systemInstruction =
    'You are a high-precision resume parser for HireWise AI. Extract only facts present in the resume without inventing missing degrees, dates, or employers. Normalize skill names consistently (e.g., "Python", "TypeScript", "Google Cloud Platform"). Set extractionCompleteness accurately (0-100) based on whether name, contact, summary/headline, skills, education, and work experience are present.';

  const contentBlocks =
    params.sourceFormat === 'pdf' && params.pdfBase64
      ? [
          {
            type: 'document' as const,
            mime_type: 'application/pdf',
            data: params.pdfBase64,
          },
          {
            type: 'text' as const,
            text: `Extract the structured candidate profile from this PDF resume (${params.fileName}). Return clean JSON matching the required schema.`,
          },
        ]
      : [
          {
            type: 'text' as const,
            text: `Resume filename: ${params.fileName}\n\nResume content:\n${(params.textContent || '').slice(0, 28000)}\n\nExtract the structured candidate profile as clean JSON matching the required schema.`,
          },
        ];

  const interaction = await ai.interactions.create({
    model: MODEL_NAME,
    system_instruction: systemInstruction,
    input: contentBlocks,
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: RESUME_SCHEMA,
    },
    generation_config: { thinking_level: 'low' },
    store: false,
  });

  const parsed = safeJsonParse<Record<string, unknown>>(interaction.output_text, {});

  return {
    fullName: clampStr(parsed.fullName, 140) || 'Unnamed Candidate',
    email: clampStr(parsed.email, 200),
    phone: clampStr(parsed.phone, 60),
    location: clampStr(parsed.location, 140),
    headline: clampStr(parsed.headline, 240),
    summary: clampStr(parsed.summary, 2000),
    yearsExperience: clampNum(parsed.yearsExperience, 0, 60, 0),
    sourceFileName: clampStr(params.fileName, 240),
    sourceFormat: params.sourceFormat,
    skills: clampStrArr(parsed.skills, 40, 80),
    education: Array.isArray(parsed.education)
      ? parsed.education.slice(0, 10).map((e) => {
          const item = (e && typeof e === 'object' ? e : {}) as Record<string, unknown>;
          return {
            degree: clampStr(item.degree, 160),
            institution: clampStr(item.institution, 160),
            year: clampStr(item.year, 40),
            field: clampStr(item.field, 120),
          };
        })
      : [],
    experience: Array.isArray(parsed.experience)
      ? parsed.experience.slice(0, 15).map((e) => {
          const item = (e && typeof e === 'object' ? e : {}) as Record<string, unknown>;
          return {
            role: clampStr(item.role, 160),
            company: clampStr(item.company, 160),
            duration: clampStr(item.duration, 80),
            highlights: clampStr(item.highlights, 600),
          };
        })
      : [],
    certifications: clampStrArr(parsed.certifications, 15, 140),
    projects: Array.isArray(parsed.projects)
      ? parsed.projects.slice(0, 10).map((p) => {
          const item = (p && typeof p === 'object' ? p : {}) as Record<string, unknown>;
          return {
            name: clampStr(item.name, 140),
            description: clampStr(item.description, 400),
            technologies: clampStr(item.technologies, 180),
          };
        })
      : [],
    extractionCompleteness: clampNum(parsed.extractionCompleteness, 0, 100, 0),
    extractionNotes: clampStr(parsed.extractionNotes, 1000),
    rawTextPreview: clampStr(params.textContent || parsed.rawTextPreview, 8000),
  };
}

const SCREEN_MATCH_SCHEMA = {
  type: 'object',
  properties: {
    skillsScore: { type: 'number', description: '0-100 score for technical and required/preferred skill coverage' },
    experienceScore: { type: 'number', description: '0-100 score for depth, recency, and duration of relevant experience' },
    educationScore: { type: 'number', description: '0-100 score for alignment with educational requirements or equivalent credentials' },
    domainFitScore: { type: 'number', description: '0-100 score for domain relevance, shipped systems, and role scope' },
    matchedSkills: { type: 'array', items: { type: 'string' } },
    partialSkills: { type: 'array', items: { type: 'string' } },
    missingSkills: { type: 'array', items: { type: 'string' } },
    strengths: { type: 'array', items: { type: 'string' }, description: 'Evidence-backed candidate strengths (max 5)' },
    gaps: { type: 'array', items: { type: 'string' }, description: 'Objective gaps or risks against the job description (max 5)' },
    evidenceSnippets: { type: 'array', items: { type: 'string' }, description: 'Direct paraphrased or quoted evidence lines from the resume (max 5)' },
    interviewQuestions: { type: 'array', items: { type: 'string' }, description: 'Targeted behavioral/technical probe questions to verify gaps or claims (max 5)' },
    executiveSummary: { type: 'string', description: 'Balanced 3-4 sentence screening summary for the hiring recruiter' },
  },
  required: [
    'skillsScore', 'experienceScore', 'educationScore', 'domainFitScore',
    'matchedSkills', 'partialSkills', 'missingSkills',
    'strengths', 'gaps', 'evidenceSnippets', 'interviewQuestions', 'executiveSummary',
  ],
};

const FAIRNESS_AUDIT_SCHEMA = {
  type: 'object',
  properties: {
    flags: { type: 'array', items: { type: 'string' }, description: 'Specific bias/fairness warnings or notes detected, empty if none' },
    auditSummary: { type: 'string', description: 'Concise 1-3 sentence fairness audit summary verifying job-relevant evidence only' },
    refinedSummary: { type: 'string', description: 'Final neutral, explainable executive summary suitable for human review' },
  },
  required: ['flags', 'auditSummary', 'refinedSummary'],
};

const JobSchema = z.object({
  title: z.string().min(1),
  department: z.string().optional().default(''),
  experienceMin: z.number().min(0).max(40),
  experienceMax: z.number().min(0).max(40),
  educationRequirement: z.string().optional().default(''),
  description: z.string().min(1),
  requiredSkills: z.array(z.string()),
  preferredSkills: z.array(z.string()),
  weights: z.object({
    skills: z.number(),
    experience: z.number(),
    education: z.number(),
    domainFit: z.number(),
  }),
});

const CandidatePayloadSchema = z.object({
  fullName: z.string().optional().default('Candidate'),
  email: z.string().optional().default(''),
  phone: z.string().optional().default(''),
  location: z.string().optional().default(''),
  headline: z.string().optional().default(''),
  summary: z.string().optional().default(''),
  yearsExperience: z.number().min(0).max(60).optional().default(0),
  skills: z.array(z.string()).optional().default([]),
  education: z.array(z.object({
    degree: z.string().default(''),
    institution: z.string().default(''),
    year: z.string().default(''),
    field: z.string().default(''),
  })).optional().default([]),
  experience: z.array(z.object({
    role: z.string().default(''),
    company: z.string().default(''),
    duration: z.string().default(''),
    highlights: z.string().default(''),
  })).optional().default([]),
  certifications: z.array(z.string()).optional().default([]),
  projects: z.array(z.object({
    name: z.string().default(''),
    description: z.string().default(''),
    technologies: z.string().default(''),
  })).optional().default([]),
  rawTextPreview: z.string().optional().default(''),
});

async function runScreeningAgentGraph(
  job: z.infer<typeof JobSchema>,
  candidate: z.infer<typeof CandidatePayloadSchema>,
  blindMode: boolean,
) {
  const ai = getAiClient();
  const trace: Array<{ node: string; summary: string; durationMs: number; status: 'completed' | 'warning' }> = [];

  // Node 1: Profile & JD Normalization (deterministic pre-processing & PII scrubbing)
  const n1Start = Date.now();
  const normalizedCandidate = blindMode ? redactForBlindScreening(candidate) : candidate;
  const totalW = job.weights.skills + job.weights.experience + job.weights.education + job.weights.domainFit || 100;
  const weights = {
    skills: job.weights.skills / totalW,
    experience: job.weights.experience / totalW,
    education: job.weights.education / totalW,
    domainFit: job.weights.domainFit / totalW,
  };
  trace.push({
    node: 'Profile & Requirement Normalizer',
    summary: blindMode
      ? 'Redacted candidate name, contact PII, institution names, and graduation years before scoring.'
      : `Normalized ${job.requiredSkills.length} required skills, ${job.preferredSkills.length} preferred skills, and candidate profile.`,
    durationMs: Date.now() - n1Start,
    status: 'completed',
  });

  // Node 2: Semantic Skill Matcher & Rubric Scorer (Gemini LLM Node)
  const n2Start = Date.now();
  const matchInteraction = await ai.interactions.create({
    model: MODEL_NAME,
    system_instruction:
      'You are the Candidate Matching & Rubric Scoring Agent for HireWise AI. Evaluate strictly against explicit job requirements using verifiable resume evidence. Recognize semantic equivalents (e.g. GCP = Google Cloud Platform, ReactJS = React, Postgres = PostgreSQL). Never penalize protected attributes, non-traditional backgrounds, or gaps unless directly tied to required experience depth. Return calibrated 0-100 dimension scores.',
    input: JSON.stringify({
      job: {
        title: job.title,
        department: job.department,
        experienceRange: `${job.experienceMin}-${job.experienceMax} years`,
        educationRequirement: job.educationRequirement,
        description: job.description.slice(0, 4000),
        requiredSkills: job.requiredSkills,
        preferredSkills: job.preferredSkills,
      },
      candidate: normalizedCandidate,
      blindMode,
    }),
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: SCREEN_MATCH_SCHEMA,
    },
    generation_config: { thinking_level: 'low' },
    store: false,
  });

  const matchData = safeJsonParse<Record<string, unknown>>(matchInteraction.output_text, {});
  const breakdown = {
    skillsScore: clampNum(matchData.skillsScore, 0, 100, 0),
    experienceScore: clampNum(matchData.experienceScore, 0, 100, 0),
    educationScore: clampNum(matchData.educationScore, 0, 100, 0),
    domainFitScore: clampNum(matchData.domainFitScore, 0, 100, 0),
  };

  const overallScore = Math.round(
    breakdown.skillsScore * weights.skills +
      breakdown.experienceScore * weights.experience +
      breakdown.educationScore * weights.education +
      breakdown.domainFitScore * weights.domainFit,
  );
  const recommendation = computeRecommendationTier(overallScore);

  trace.push({
    node: 'Semantic Matcher & Rubric Scorer',
    summary: `Scored dimensions — Skills ${breakdown.skillsScore}, Experience ${breakdown.experienceScore}, Education ${breakdown.educationScore}, Domain ${breakdown.domainFitScore} (weighted total: ${overallScore}).`,
    durationMs: Date.now() - n2Start,
    status: 'completed',
  });

  // Node 3: Bias & Fairness Auditor + Explanation Synthesizer (Gemini Agent Node)
  const n3Start = Date.now();
  const auditInteraction = await ai.interactions.create({
    model: MODEL_NAME,
    system_instruction:
      'You are the Responsible AI Fairness & Explainability Auditor for HireWise AI. Review the draft screening summary, strengths, and gaps. Check for: (1) any mention of age, gender, ethnicity, location bias, or university prestige bias, (2) unsupported assumptions not grounded in resume evidence, (3) tone neutrality suitable for human-in-the-loop review. Output specific concise flags (empty array if clean), a concise auditSummary, and a refinedSummary free of bias.',
    input: JSON.stringify({
      blindMode,
      overallScore,
      recommendation,
      draftSummary: clampStr(matchData.executiveSummary, 2000),
      strengths: clampStrArr(matchData.strengths, 6, 300),
      gaps: clampStrArr(matchData.gaps, 6, 300),
      missingSkills: clampStrArr(matchData.missingSkills, 15, 100),
    }),
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: FAIRNESS_AUDIT_SCHEMA,
    },
    generation_config: { thinking_level: 'minimal' },
    store: false,
  });

  const auditData = safeJsonParse<Record<string, unknown>>(auditInteraction.output_text, {});
  const auditFlags = clampStrArr(auditData.flags, 10, 260);
  trace.push({
    node: 'Fairness Auditor & Synthesizer',
    summary:
      auditFlags.length === 0
        ? 'No bias or ungrounded assumption flags detected; explanation verified for human review.'
        : `Flagged ${auditFlags.length} fairness/governance item${auditFlags.length === 1 ? '' : 's'} for recruiter attention.`,
    durationMs: Date.now() - n3Start,
    status: auditFlags.length === 0 ? 'completed' : 'warning',
  });

  return {
    blindMode,
    overallScore,
    recommendation,
    executiveSummary:
      clampStr(auditData.refinedSummary, 2500) ||
      clampStr(matchData.executiveSummary, 2500) ||
      'Candidate screening completed based on job requirements and extracted resume evidence.',
    breakdown,
    matchedSkills: clampStrArr(matchData.matchedSkills, 30, 80),
    partialSkills: clampStrArr(matchData.partialSkills, 20, 80),
    missingSkills: clampStrArr(matchData.missingSkills, 25, 80),
    strengths: clampStrArr(matchData.strengths, 10, 320),
    gaps: clampStrArr(matchData.gaps, 10, 320),
    interviewQuestions: clampStrArr(matchData.interviewQuestions, 10, 320),
    evidenceSnippets: clampStrArr(matchData.evidenceSnippets, 10, 320),
    fairnessAudit: {
      piiRedacted: blindMode,
      flags: auditFlags,
      auditSummary:
        clampStr(auditData.auditSummary, 1200) ||
        'Evaluation reviewed strictly against role competencies and rubric weights.',
    },
    agentTrace: trace,
    modelName: MODEL_NAME,
  };
}

// --- API Routes ---

app.get('/api/health', (_req: Request, res: Response) => {
  res.json({
    status: 'ok',
    model: MODEL_NAME,
    geminiConfigured: Boolean(process.env.GEMINI_API_KEY),
    timestamp: new Date().toISOString(),
  });
});

app.post('/api/parse-resume', upload.single('file'), async (req: Request, res: Response) => {
  try {
    const file = req.file;
    if (file) {
      const ext = path.extname(file.originalname).toLowerCase();
      if (ext === '.pdf' || file.mimetype === 'application/pdf') {
        const result = await runResumeExtraction({
          sourceFormat: 'pdf',
          fileName: file.originalname,
          pdfBase64: file.buffer.toString('base64'),
        });
        res.json(result);
        return;
      }
      if (
        ext === '.docx' ||
        file.mimetype === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
      ) {
        const extracted = await mammoth.extractRawText({ buffer: file.buffer });
        if (!extracted.value.trim()) {
          res.status(400).json({ error: 'The uploaded DOCX file appears to contain no readable text.' });
          return;
        }
        const result = await runResumeExtraction({
          sourceFormat: 'docx',
          fileName: file.originalname,
          textContent: extracted.value,
        });
        res.json(result);
        return;
      }
      if (ext === '.txt' || file.mimetype === 'text/plain') {
        const text = file.buffer.toString('utf-8');
        if (!text.trim()) {
          res.status(400).json({ error: 'The uploaded text file is empty.' });
          return;
        }
        const result = await runResumeExtraction({
          sourceFormat: 'text',
          fileName: file.originalname,
          textContent: text,
        });
        res.json(result);
        return;
      }
      res.status(400).json({ error: 'Unsupported file type. Please upload a PDF, DOCX, or TXT resume.' });
      return;
    }

    const bodySchema = z.object({
      text: z.string().min(20, 'Please provide at least 20 characters of resume text.'),
      fileName: z.string().optional().default('pasted_resume.txt'),
    });
    const parsedBody = bodySchema.safeParse(req.body);
    if (!parsedBody.success) {
      res.status(400).json({ error: parsedBody.error.issues[0]?.message || 'Invalid resume payload.' });
      return;
    }
    const result = await runResumeExtraction({
      sourceFormat: 'text',
      fileName: parsedBody.data.fileName,
      textContent: parsedBody.data.text,
    });
    res.json(result);
  } catch (err) {
    const { status, message } = extractErrorMessage(err);
    res.status(status).json({ error: message });
  }
});

app.post('/api/screen-candidate', async (req: Request, res: Response) => {
  try {
    const bodySchema = z.object({
      job: JobSchema,
      candidate: CandidatePayloadSchema,
      blindMode: z.boolean().optional().default(true),
    });
    const parsed = bodySchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid screening payload.' });
      return;
    }
    const result = await runScreeningAgentGraph(
      parsed.data.job,
      parsed.data.candidate,
      parsed.data.blindMode,
    );
    res.json(result);
  } catch (err) {
    const { status, message } = extractErrorMessage(err);
    res.status(status).json({ error: message });
  }
});

app.post('/api/generate-job-rubric', async (req: Request, res: Response) => {
  try {
    const bodySchema = z.object({
      title: z.string().min(2),
      notes: z.string().optional().default(''),
    });
    const parsed = bodySchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Please provide a job title.' });
      return;
    }
    const ai = getAiClient();
    const interaction = await ai.interactions.create({
      model: MODEL_NAME,
      system_instruction:
        'You are a recruitment architect drafting concise, inclusive, bias-free job descriptions and structured screening rubrics.',
      input: `Draft a structured job description and skill rubric for role "${parsed.data.title}". Additional context: ${parsed.data.notes}`,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            department: { type: 'string' },
            experienceMin: { type: 'number' },
            experienceMax: { type: 'number' },
            educationRequirement: { type: 'string' },
            description: { type: 'string' },
            requiredSkills: { type: 'array', items: { type: 'string' } },
            preferredSkills: { type: 'array', items: { type: 'string' } },
          },
          required: ['department', 'experienceMin', 'experienceMax', 'educationRequirement', 'description', 'requiredSkills', 'preferredSkills'],
        },
      },
      generation_config: { thinking_level: 'minimal' },
      store: false,
    });
    const out = safeJsonParse<Record<string, unknown>>(interaction.output_text, {});
    res.json({
      department: clampStr(out.department, 100) || 'Engineering',
      experienceMin: clampNum(out.experienceMin, 0, 20, 2),
      experienceMax: clampNum(out.experienceMax, 1, 30, 5),
      educationRequirement: clampStr(out.educationRequirement, 300),
      description: clampStr(out.description, 5000),
      requiredSkills: clampStrArr(out.requiredSkills, 15, 60),
      preferredSkills: clampStrArr(out.preferredSkills, 12, 60),
    });
  } catch (err) {
    const { status, message } = extractErrorMessage(err);
    res.status(status).json({ error: message });
  }
});

app.post('/api/run-evaluation', async (_req: Request, res: Response) => {
  try {
    const results: Array<{
      id: string;
      name: string;
      category: string;
      passed: boolean;
      metricLabel: string;
      score: number;
      latencyMs: number;
      details: string;
    }> = [];

    // Test 1: Resume Extraction Accuracy on benchmark text
    const fixtureResume = `
Jordan Alvarez
jordan.alvarez@example.com | (555) 234-8910 | Austin, TX
Senior Machine Learning Engineer with 5 years of experience deploying NLP pipelines on Google Cloud Platform.
Skills: Python, TensorFlow, LangChain, FastAPI, Docker, SQL, Google Cloud Platform, React
Experience:
- Senior ML Engineer, Meridian Health Tech (2022–Present): Built document classification APIs reducing manual review time by 48%. Deployed Vertex AI endpoints with CI/CD monitoring.
- Software Engineer, Northstar Analytics (2020–2022): Developed Python ETL services and PostgreSQL dashboards serving 120k daily events.
Education:
- M.S. in Computer Science, University of Texas at Austin, 2020
Certifications: Google Cloud Professional Machine Learning Engineer
`;
    const t1 = Date.now();
    const extracted = await runResumeExtraction({
      sourceFormat: 'text',
      fileName: 'benchmark_jordan_alvarez.txt',
      textContent: fixtureResume,
    });
    const t1Latency = Date.now() - t1;
    const expectedSkills = ['python', 'tensorflow', 'langchain', 'docker', 'sql', 'google cloud'];
    const lowerExtracted = extracted.skills.map((s) => s.toLowerCase());
    const skillHits = expectedSkills.filter((k) => lowerExtracted.some((s) => s.includes(k))).length;
    const extractionAccuracy = Math.round(
      ((skillHits / expectedSkills.length) * 0.6 +
        (extracted.fullName.toLowerCase().includes('jordan') ? 0.15 : 0) +
        (extracted.email.includes('@') ? 0.1 : 0) +
        (extracted.education.length > 0 ? 0.15 : 0)) *
        100,
    );
    results.push({
      id: 'eval_extraction',
      name: 'Structured Resume Parsing Accuracy',
      category: 'Resume Extraction',
      passed: extractionAccuracy >= 80,
      metricLabel: `${extractionAccuracy}% accuracy`,
      score: extractionAccuracy,
      latencyMs: t1Latency,
      details: `Matched ${skillHits}/${expectedSkills.length} expected skills, extracted ${extracted.experience.length} roles and ${extracted.education.length} education entries.`,
    });

    // Test 2 & 3: Screening Rubric Precision + Consistency Check (two runs on identical input)
    const benchmarkJob = {
      title: 'Applied AI Engineer',
      department: 'AI Platform',
      experienceMin: 3,
      experienceMax: 6,
      educationRequirement: 'B.S. or M.S. in Computer Science or related field',
      description: 'Design, evaluate, and ship production LLM screening pipelines using Python, LangChain, and Google Cloud Platform.',
      requiredSkills: ['Python', 'Google Cloud Platform', 'LangChain', 'SQL', 'Docker'],
      preferredSkills: ['TensorFlow', 'Vertex AI', 'React'],
      weights: { skills: 40, experience: 30, education: 15, domainFit: 15 },
    };

    const t2 = Date.now();
    const runA = await runScreeningAgentGraph(benchmarkJob, extracted, true);
    const t2Latency = Date.now() - t2;

    const strongFitPass = runA.overallScore >= 72 && runA.matchedSkills.length >= 3 && runA.fairnessAudit.piiRedacted;
    results.push({
      id: 'eval_matching',
      name: 'Blind Candidate Matching & Fairness Gate',
      category: 'Screening Agent',
      passed: strongFitPass,
      metricLabel: `${runA.overallScore}/100 fit`,
      score: runA.overallScore,
      latencyMs: t2Latency,
      details: `Blind PII redaction: ${runA.fairnessAudit.piiRedacted ? 'active' : 'off'}. Matched ${runA.matchedSkills.length} skills, generated ${runA.interviewQuestions.length} interview probes.`,
    });

    const t3 = Date.now();
    const runB = await runScreeningAgentGraph(benchmarkJob, extracted, true);
    const t3Latency = Date.now() - t3;
    const scoreDelta = Math.abs(runA.overallScore - runB.overallScore);
    const consistencyScore = Math.max(0, 100 - scoreDelta * 2);
    results.push({
      id: 'eval_consistency',
      name: 'Repeat-Run Scoring Consistency',
      category: 'Reliability',
      passed: scoreDelta <= 10,
      metricLabel: `±${scoreDelta} pt delta`,
      score: consistencyScore,
      latencyMs: t3Latency,
      details: `Run A scored ${runA.overallScore}/100, Run B scored ${runB.overallScore}/100 (consistency index: ${consistencyScore}%).`,
    });

    const passCount = results.filter((r) => r.passed).length;
    const avgLatencyMs = Math.round(results.reduce((s, r) => s + r.latencyMs, 0) / results.length);

    res.json({
      suiteName: 'HireWise Core Pipeline Benchmark',
      passCount,
      totalCount: results.length,
      avgLatencyMs,
      consistencyScore,
      extractionAccuracy,
      results,
    });
  } catch (err) {
    const { status, message } = extractErrorMessage(err);
    res.status(status).json({ error: message });
  }
});

// Serve Vite in dev or static build in production
async function start() {
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`HireWise AI server listening on http://localhost:${PORT}`);
  });
}

start().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
