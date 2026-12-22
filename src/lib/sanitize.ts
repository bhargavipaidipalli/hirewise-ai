import type {
  EducationItem,
  ExperienceItem,
  ProjectItem,
  RubricWeights,
} from '../types';

export const ID_PATTERN = /^[a-zA-Z0-9_\-]+$/;

export function clampString(value: unknown, maxLen: number): string {
  if (typeof value !== 'string') return '';
  return value.trim().slice(0, maxLen);
}

export function clampNumber(value: unknown, min: number, max: number, fallback = 0): number {
  const num = typeof value === 'number' && Number.isFinite(value) ? value : Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.min(max, Math.max(min, Math.round(num * 10) / 10));
}

export function clampStringList(value: unknown, maxItems: number, maxItemLen = 120): string[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of value) {
    const clean = clampString(item, maxItemLen);
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(clean);
    if (out.length >= maxItems) break;
  }
  return out;
}

export function normalizeWeights(weights: Partial<RubricWeights>): RubricWeights {
  const skills = Math.max(0, Math.round(Number(weights.skills ?? 40)));
  const experience = Math.max(0, Math.round(Number(weights.experience ?? 30)));
  const education = Math.max(0, Math.round(Number(weights.education ?? 15)));
  const domainFit = Math.max(0, Math.round(Number(weights.domainFit ?? 15)));
  const total = skills + experience + education + domainFit;
  if (total === 100) {
    return { skills, experience, education, domainFit };
  }
  if (total <= 0) {
    return { skills: 40, experience: 30, education: 15, domainFit: 15 };
  }
  const scaledSkills = Math.round((skills / total) * 100);
  const scaledExp = Math.round((experience / total) * 100);
  const scaledEdu = Math.round((education / total) * 100);
  const remainder = 100 - (scaledSkills + scaledExp + scaledEdu);
  return {
    skills: scaledSkills,
    experience: scaledExp,
    education: scaledEdu,
    domainFit: Math.max(0, remainder),
  };
}

export function sanitizeEducationList(value: unknown): EducationItem[] {
  if (!Array.isArray(value)) return [];
  return value.slice(0, 10).map((item) => {
    const obj = (item && typeof item === 'object' ? item : {}) as Record<string, unknown>;
    return {
      degree: clampString(obj.degree, 160),
      institution: clampString(obj.institution, 160),
      year: clampString(obj.year, 40),
      field: clampString(obj.field, 120),
    };
  });
}

export function sanitizeExperienceList(value: unknown): ExperienceItem[] {
  if (!Array.isArray(value)) return [];
  return value.slice(0, 15).map((item) => {
    const obj = (item && typeof item === 'object' ? item : {}) as Record<string, unknown>;
    return {
      role: clampString(obj.role, 160),
      company: clampString(obj.company, 160),
      duration: clampString(obj.duration, 80),
      highlights: clampString(obj.highlights, 600),
    };
  });
}

export function sanitizeProjectList(value: unknown): ProjectItem[] {
  if (!Array.isArray(value)) return [];
  return value.slice(0, 10).map((item) => {
    const obj = (item && typeof item === 'object' ? item : {}) as Record<string, unknown>;
    return {
      name: clampString(obj.name, 140),
      description: clampString(obj.description, 400),
      technologies: clampString(obj.technologies, 180),
    };
  });
}

export function generateSafeId(prefix = 'id'): string {
  const random = Math.random().toString(36).slice(2, 10);
  const stamp = Date.now().toString(36);
  return `${prefix}_${stamp}_${random}`;
}

export function formatRecommendationLabel(tier: string): string {
  switch (tier) {
    case 'strong_fit':
      return 'Strong Fit';
    case 'moderate_fit':
      return 'Moderate Fit';
    case 'partial_fit':
      return 'Partial Fit';
    case 'low_fit':
      return 'Low Fit';
    default:
      return 'Unscreened';
  }
}

export function formatStatusLabel(status: string): string {
  switch (status) {
    case 'new':
      return 'New';
    case 'screened':
      return 'Screened';
    case 'shortlisted':
      return 'Shortlisted';
    case 'interview':
      return 'Interview';
    case 'rejected':
      return 'Rejected';
    case 'open':
      return 'Open';
    case 'paused':
      return 'Paused';
    case 'closed':
      return 'Closed';
    default:
      return status;
  }
}

export function anonymizeLabel(index: number, candidateId: string): string {
  const suffix = candidateId.slice(-4).toUpperCase();
  return `Candidate #${String(index + 1).padStart(2, '0')} (${suffix})`;
}

export function formatTimestamp(value: unknown): string {
  if (!value) return 'Just now';
  if (typeof value === 'object' && value !== null && 'toDate' in value && typeof (value as { toDate: () => Date }).toDate === 'function') {
    return (value as { toDate: () => Date }).toDate().toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
  }
  if (typeof value === 'string' || typeof value === 'number') {
    const parsed = new Date(value);
    if (!Number.isNaN(parsed.getTime())) {
      return parsed.toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      });
    }
  }
  return 'Recent';
}
