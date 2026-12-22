import type { EmploymentType, JobStatus, ParsedResumePayload } from '../types';

export interface SampleJobSeed {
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
  weights: { skills: number; experience: number; education: number; domainFit: number };
  status: JobStatus;
}

export const SAMPLE_JOBS: SampleJobSeed[] = [
  {
    title: 'Applied AI Engineer',
    department: 'AI Platform',
    location: 'San Francisco, CA (Hybrid)',
    employmentType: 'Full-time',
    experienceMin: 3,
    experienceMax: 6,
    educationRequirement: "Bachelor's or Master's in Computer Science, Data Science, or equivalent practical experience",
    description:
      'Design, evaluate, and deploy LLM-powered automation pipelines on Google Cloud Platform. You will build structured extraction APIs, design multi-step agent graphs for explainable decision workflows, establish evaluation benchmarks for consistency and fairness, and collaborate closely with product engineers to ship responsive TypeScript interfaces.',
    requiredSkills: ['Python', 'Google Cloud Platform', 'LangChain', 'Prompt Engineering', 'REST APIs', 'SQL'],
    preferredSkills: ['LangGraph', 'Vertex AI', 'TypeScript', 'React', 'Docker'],
    weights: { skills: 40, experience: 30, education: 15, domainFit: 15 },
    status: 'open',
  },
  {
    title: 'Full-Stack Recruitment Systems Engineer',
    department: 'Product Engineering',
    location: 'Remote (US / EU)',
    employmentType: 'Full-time',
    experienceMin: 2,
    experienceMax: 5,
    educationRequirement: "Bachelor's in Computer Science or equivalent industry experience",
    description:
      'Build and maintain responsive web workflows for document intake, structured candidate management, rubric scoring visualizations, and side-by-side profile comparison. Own API integrations, database schema modeling, and automated UI reliability tests.',
    requiredSkills: ['TypeScript', 'React', 'Node.js', 'Tailwind CSS', 'Firestore', 'REST APIs'],
    preferredSkills: ['Vite', 'Python', 'Accessibility', 'Data Visualization', 'Express'],
    weights: { skills: 40, experience: 25, education: 10, domainFit: 25 },
    status: 'open',
  },
];

export const SAMPLE_CANDIDATES_FOR_JOB_0: ParsedResumePayload[] = [
  {
    fullName: 'Elena Rostova',
    email: 'elena.rostova@example.com',
    phone: '+1 (415) 555-0142',
    location: 'San Francisco, CA',
    headline: 'Senior Applied AI & NLP Engineer',
    summary:
      'Applied ML engineer with 5 years shipping document intelligence and multi-agent screening workflows on Google Cloud Platform and Vertex AI.',
    yearsExperience: 5,
    sourceFileName: 'elena_rostova_resume.pdf',
    sourceFormat: 'pdf',
    skills: [
      'Python',
      'Google Cloud Platform',
      'Vertex AI',
      'LangChain',
      'LangGraph',
      'Prompt Engineering',
      'FastAPI',
      'SQL',
      'Docker',
      'TypeScript',
    ],
    education: [
      {
        degree: 'M.S. in Machine Learning',
        institution: 'Carnegie Mellon University',
        year: '2021',
        field: 'Artificial Intelligence',
      },
    ],
    experience: [
      {
        role: 'Applied AI Engineer',
        company: 'ClearPath Document Systems',
        duration: '2023 – Present',
        highlights:
          'Architected a LangGraph evaluation pipeline parsing 45k PDFs/month with 94% field extraction accuracy on Vertex AI.',
      },
      {
        role: 'Machine Learning Engineer',
        company: 'Kestrel Analytics',
        duration: '2021 – 2023',
        highlights:
          'Built Python NLP classifiers, REST APIs, and BigQuery SQL evaluation dashboards monitoring scoring drift and fairness metrics.',
      },
    ],
    certifications: ['Google Cloud Professional Machine Learning Engineer'],
    projects: [
      {
        name: 'FairRank Evaluator',
        description: 'Open-source rubric consistency benchmark measuring variance across repeated LLM evaluations.',
        technologies: 'Python, LangChain, PyTest',
      },
    ],
    extractionNotes: 'All core resume sections extracted cleanly with high structural clarity.',
    extractionCompleteness: 96,
    rawTextPreview:
      'Elena Rostova — Senior Applied AI & NLP Engineer. 5 years building document intelligence pipelines using Python, LangChain, LangGraph, Vertex AI, and Google Cloud Platform.',
  },
  {
    fullName: 'Marcus Chen',
    email: 'marcus.chen@example.com',
    phone: '+1 (206) 555-0198',
    location: 'Seattle, WA',
    headline: 'Backend Software Engineer · Cloud Data Pipelines',
    summary:
      'Backend engineer with 4 years of Python and SQL experience scaling high-throughput data ingestion services on cloud infrastructure.',
    yearsExperience: 4,
    sourceFileName: 'marcus_chen_cv.docx',
    sourceFormat: 'docx',
    skills: ['Python', 'SQL', 'PostgreSQL', 'REST APIs', 'Docker', 'AWS', 'Redis', 'CI/CD', 'TypeScript'],
    education: [
      {
        degree: 'B.S. in Computer Engineering',
        institution: 'University of Washington',
        year: '2022',
        field: 'Computer Engineering',
      },
    ],
    experience: [
      {
        role: 'Software Engineer II',
        company: 'HarborGrid Cloud',
        duration: '2022 – Present',
        highlights:
          'Designed asynchronous document ingestion APIs processing 180k daily jobs with automated schema validation and observability.',
      },
    ],
    certifications: ['AWS Certified Developer – Associate'],
    projects: [
      {
        name: 'DocSplit CLI',
        description: 'Command-line PDF/DOCX text normalization utility supporting batch ingestion.',
        technologies: 'Python, Docker, SQL',
      },
    ],
    extractionNotes: 'No formal LangChain/Vertex AI production experience listed; strong Python/API foundation.',
    extractionCompleteness: 88,
    rawTextPreview:
      'Marcus Chen — Backend Software Engineer. 4 years scaling Python REST APIs, SQL pipelines, Docker services, and document normalization tools.',
  },
  {
    fullName: 'Priya Nair',
    email: 'priya.nair@example.com',
    phone: '+1 (512) 555-0174',
    location: 'Austin, TX',
    headline: 'Data Scientist & Generative AI Prototype Builder',
    summary:
      'Data scientist transitioning from business analytics into applied generative AI, with hands-on prompt engineering, LangChain RAG prototypes, and React demos.',
    yearsExperience: 3,
    sourceFileName: 'priya_nair_profile.pdf',
    sourceFormat: 'pdf',
    skills: ['Python', 'Prompt Engineering', 'LangChain', 'SQL', 'React', 'Google Cloud Platform', 'Scikit-Learn'],
    education: [
      {
        degree: 'B.S. in Data Science',
        institution: 'University of Texas at Austin',
        year: '2023',
        field: 'Data Science',
      },
    ],
    experience: [
      {
        role: 'Associate Data Scientist',
        company: 'RedRiver Retail Analytics',
        duration: '2023 – Present',
        highlights:
          'Built internal LLM assistant prototypes using LangChain and Prompt Engineering, plus SQL KPI dashboards for hiring operations.',
      },
      {
        role: 'Analytics Intern',
        company: 'CivicMetrics Lab',
        duration: '2022 – 2023',
        highlights: 'Audited classification models for subgroup parity and documented fairness review checklists.',
      },
    ],
    certifications: ['DeepLearning.AI Generative AI with LLMs'],
    projects: [
      {
        name: 'ResumeMatcher Studio',
        description: 'Weekend prototype comparing job descriptions against applicant skills with React UI.',
        technologies: 'Python, LangChain, React',
      },
    ],
    extractionNotes: 'Strong alignment on GenAI/NLP and ethics awareness; fewer production cloud deployment years.',
    extractionCompleteness: 92,
    rawTextPreview:
      'Priya Nair — Data Scientist & Generative AI Builder. 3 years applying Python, Prompt Engineering, LangChain, SQL, and fairness auditing.',
  },
];

export const SAMPLE_CANDIDATES_FOR_JOB_1: ParsedResumePayload[] = [
  {
    fullName: 'Daniel Okafor',
    email: 'daniel.okafor@example.com',
    phone: '+1 (646) 555-0123',
    location: 'New York, NY',
    headline: 'Full-Stack TypeScript & React Engineer',
    summary:
      'Product-minded engineer with 4 years building high-density React, TypeScript, Tailwind CSS, and Node.js applications with accessible UI patterns.',
    yearsExperience: 4,
    sourceFileName: 'daniel_okafor_resume.pdf',
    sourceFormat: 'pdf',
    skills: ['TypeScript', 'React', 'Node.js', 'Tailwind CSS', 'Vite', 'Express', 'REST APIs', 'Firestore', 'Accessibility'],
    education: [
      {
        degree: 'B.S. in Software Engineering',
        institution: 'Rochester Institute of Technology',
        year: '2022',
        field: 'Software Engineering',
      },
    ],
    experience: [
      {
        role: 'Full-Stack Engineer',
        company: 'TalentCanvas',
        duration: '2022 – Present',
        highlights:
          'Owned candidate comparison tables, rubric visualization dashboards, and REST upload workflows serving 1,200 weekly recruiters.',
      },
    ],
    certifications: [],
    projects: [
      {
        name: 'A11yGrid',
        description: 'Keyboard-navigable React data grid component with WCAG AA contrast defaults.',
        technologies: 'TypeScript, React, Tailwind CSS',
      },
    ],
    extractionNotes: 'Direct recruitment domain experience and complete core stack match.',
    extractionCompleteness: 94,
    rawTextPreview:
      'Daniel Okafor — Full-Stack TypeScript & React Engineer. Built recruiter dashboards, comparison matrices, and document upload APIs with Node.js and Firestore.',
  },
];
