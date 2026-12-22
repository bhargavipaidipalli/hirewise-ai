# HireWise AI — Intelligent Candidate Screening & Recruitment Automation System

HireWise AI is a full-stack candidate screening and recruitment automation web application. It enables recruiters to manage job descriptions and weighted rubrics, upload PDF/DOCX/TXT resumes for structured extraction, run explainable multi-step AI screening workflows with optional blind evaluation, compare shortlisted candidates side-by-side, and benchmark system accuracy and consistency.

## Live Application

- **Live Frontend URL**: https://ais-pre-w7fwzzbruzdqvwiul4juy3-1002518818738.asia-east1.run.app

> **Note**: When testing from a fresh account, sign in with Google and click **Load sample workspace** on the Overview screen to populate starter job descriptions and candidate profiles.

## Key Features

1. **Recruitment Requirements & Job Rubrics (`Overview & Jobs`)**
   - Create, edit, pause, close, and delete job descriptions with required skills, preferred skills, experience range, education requirements, and custom rubric weights (`Skills`, `Experience`, `Education`, `Domain Fit`).
   - Built-in **Draft rubric with AI** assistant to generate structured, inclusive job criteria from a role title.
   - Live pipeline KPIs for open roles, parsed candidates, AI-screened profiles, and shortlisted candidates.

2. **Resume Parsing & Extraction (`Resume Intake`)**
   - Drag-and-drop upload for **PDF**, **DOCX**, and **TXT** resumes (up to 8 MB) plus a raw text paste mode.
   - Server-side extraction using `mammoth` (for DOCX) and structured JSON schema extraction via the Google Gemini Interactions API (including native PDF document analysis).
   - Live preview of normalized contact details, summary, skills, work experience, education, certifications, completeness score, and parser diagnostics before saving to Firestore.

3. **Explainable Screening Agent Workflow (`Screening Studio`)**
   - Executes a 3-node chained screening workflow with per-node latency traces:
     1. **Profile & Requirement Normalizer** (with optional PII redaction for Blind Screening Mode)
     2. **Semantic Matcher & Rubric Scorer** (weighted 0–100 dimension scores, matched/partial/missing skills, resume evidence citations, and targeted interview probe questions)
     3. **Fairness Auditor & Synthesizer** (checks for potential bias or unsupported assumptions before finalizing the recommendation summary)
   - Interactive score breakdown chart and persisted audit trail of every screening run.

4. **Candidate Management & Side-by-Side Comparison (`Candidates`)**
   - Searchable, sortable, filterable candidate table with blind identity masking toggle.
   - Select 2–3 candidates to launch the side-by-side comparison matrix and multi-series Recharts bar visualization.
   - Slide-over review drawer with human-in-the-loop override controls (`Shortlist`, `Hold`, `Reject`, `Interview`) and recruiter notes.

5. **Evaluation, Architecture & Governance (`Evaluation & System`)**
   - Live executable benchmark suite validating structured parsing accuracy, blind candidate matching, repeat-run scoring consistency, and API latency.
   - Visual end-to-end system architecture diagram mapped to the 5 curriculum objectives.
   - Workspace defaults for blind screening, default rubric weights, and real human-override tracking metrics.

## Tech Stack

- **Frontend**: React 19, TypeScript, Vite, Tailwind CSS v4, Recharts, Lucide React
- **Backend**: Node.js, Express, `tsx`, Multer, Mammoth, Zod
- **AI Layer**: Google Gemini (`@google/genai` Interactions API with `gemini-helium`, server-side only)
- **Persistence & Auth**: Firebase Firestore & Firebase Authentication (Google Sign-In) with owner-isolated security rules (`firestore.rules`)

## Architecture Overview

```text
PDF / DOCX / TXT Upload
        │
        ▼
Express API (/api/parse-resume)
  ├── DOCX → Mammoth raw text extraction
  └── PDF / Text → Gemini Interactions API (JSON Schema extraction)
        │
        ▼
Firestore (/candidates/{candidateId})
        │
        ▼
Express API (/api/screen-candidate)
  ├── Node 1: Profile & Requirement Normalizer (optional PII redaction)
  ├── Node 2: Semantic Matcher & Rubric Scorer
  └── Node 3: Fairness Auditor & Explanation Synthesizer
        │
        ▼
Firestore (/screenings/{screeningId}) ──► Recruiter Review & Human Override
```

## API Endpoints

| Method | Endpoint | Description |
| ------ | -------- | ----------- |
| `GET` | `/api/health` | Service status, active model, and API key configuration check |
| `POST` | `/api/parse-resume` | Multipart PDF/DOCX/TXT upload or raw text JSON resume parser |
| `POST` | `/api/screen-candidate` | Runs the 3-node screening workflow and fairness audit |
| `POST` | `/api/generate-job-rubric` | Drafts structured job description, skills, and criteria from a title |
| `POST` | `/api/run-evaluation` | Runs live parsing accuracy, blind-gate, and consistency benchmarks |

## Environment Variables

Configure these variables in your environment (see `.env.example`):

```env
GEMINI_API_KEY="MY_GEMINI_API_KEY"
APP_URL="MY_APP_URL"
```

## Local Development

```bash
npm install
npm run dev
```

The server starts on `http://localhost:3000` with Express API routes and Vite middleware mounted.

## Build & Lint

```bash
npm run lint    # TypeScript type-check (tsc --noEmit)
npm run build   # Production Vite build into dist/
```

## Security & Governance

- All Gemini API calls run exclusively on the server (`server.ts`); no API keys are exposed to the browser.
- Firestore security rules (`firestore.rules`) enforce email-verified, owner-isolated access across `users`, `jobs`, `candidates`, `screenings`, and `evaluations` collections with strict schema validation and payload bounds.
- Screening snapshots and evaluation runs are append-only (`allow update: if false;`) to preserve audit integrity.
- **Human-in-the-Loop Policy**: AI recommendations assist initial screening triage only; final shortlisting and hiring decisions remain under explicit recruiter control.
