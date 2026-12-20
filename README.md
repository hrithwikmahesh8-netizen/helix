# Helix — AI-Based Smart Placement & Recruitment Portal

Final-year CSE project (Farhana Shaji, Pranav Reji, Anandha Krishnan, Hrithwik M · Guide: Benazir).
One platform for students, HR/companies, the placement cell and admins: resume parsing, ATS scoring,
job matching, applicant ranking, aptitude tests, drives/job fairs and reports.

## The five AI agents (`src/lib/agents/`)

| # | Agent | File | What it does |
|---|-------|------|--------------|
| 1 | Resume Parsing | `parsing-agent.ts` | Sections, contact, education, experience, projects from PDF/DOCX/TXT (rule-based NLP) |
| 2 | Skill Extraction | `skill-agent.ts` + `ontology.ts` | ~100-skill ontology, aliases, confidence from evidence, inferred skills |
| 3 | ATS Analysis | `ats-agent.ts` + `../ats.ts` | 6 weighted signals, parser checks, tips ranked by estimated points gained |
| 4 | Job Matching | `matching-agent.ts` | Skill coverage + related-skill credit + ontology-expanded TF-IDF cosine, reasons, eligibility |
| 5 | Candidate Ranking | `ranking-agent.ts` | Skills 45 % · semantic 20 % · ATS 25 % · CGPA 10 %, flags, explanation per rank |

Plus `gap-agent.ts` (skill-gap uplift) and `orchestrator.ts` (runs the pipeline and records per-agent timings).

**Honest scope:** these are classical NLP techniques (rules, TF-IDF, cosine similarity) running in the browser.
No LLM is called and no resume leaves the device. `EmbeddingProvider` in `matching-agent.ts` is the swap point
for a real sentence-transformer service (S-BERT/MiniLM) once a backend exists.

## Run

```bash
npm install
npm run dev        # http://localhost:3000 (or the port Vite prints)
npm test           # 52 tests: agents, scoring, API client, backup, two-tab behaviour, cross-role flows, every page
npm run lint && npx tsc --noEmit
npm run build      # Nitro, preset cloudflare-module
```

## Backend foundation

The real API lives in `apps/api` (TypeScript, Express + MySQL). It is separate from the demo store.

```bash
cd apps/api
npm install
cp .env.example .env
npm run db:init
npm run db:seed
npm run dev        # http://127.0.0.1:4000
```

The API uses cookie sessions (httpOnly) and a CSRF token. The frontend client is in `src/lib/api-client.ts`.
Use `src/lib/data-mode.ts` or `VITE_DATA_MODE=api` when a screen starts using the API. The screens still use demo mode by default.
API tests: `DB_NAME_TEST=helix_api_test NODE_ENV=test npm test` inside `apps/api` (81 tests).
See `apps/api/README.md` for details.

## Publish

* **Lovable:** push to the connected branch and press *Publish* (this project was created there).
* **Cloudflare Workers/Pages:** `npm run build` then `npx wrangler deploy` (config is generated at `.output/server/wrangler.json`).
* Other hosts: set a Nitro preset in the build (e.g. `NITRO_PRESET=vercel` or `node-server`) and rebuild.

## Data & accounts (read before going live)

The frontend runs in demo mode by default (browser store). Set `VITE_DATA_MODE=api` to use the real API for the wired screens (auth, students, jobs, applications, resumes, drives/fairs, announcements, notifications, admin). State then comes from MySQL via `apps/api`.

Run in API mode (Windows):
1. Install MySQL 8 and create a dedicated user (see `apps/api/.env.example`).
2. `copy apps\api\.env.example apps\api\.env` and set DB_USER/DB_PASSWORD.
3. From the project root: `npm run api:db:init && npm run api:db:seed && npm run api:dev`.
4. In a second window create `.env.local` containing `VITE_DATA_MODE=api`, then `npm run dev`.
5. The frontend origin must be listed in `CLIENT_ORIGIN`. Log in with a seeded account (password from `SEED_DEMO_PASSWORD`).

`src/lib/local-backup.ts` provides local data export and import. It keeps account credentials out of the backup.

* Register/login use salted PBKDF2 hashes kept in the same browser — this is a prototype, **not secure authentication**.
* Role pages are guarded client-side; real RBAC must be enforced by the API.
* "Sample data" workspaces use fictional records with dates relative to today.
* Aggregate charts of monthly platform growth are sample numbers; event/user/applicant figures are live.

Swap-in plan: replace the actions in `src/lib/store.ts` with calls to a Node.js/Express + MySQL API (routes are noted in comments,
e.g. `POST /api/applications`, `PATCH /api/candidates/:id`) and keep the agents either client-side or behind `/api/agents/*`.

## Features by role

* **Student:** overview, resume lab (upload + 5-agent pipeline + tips + skill gaps), ATS resume builder (print to PDF), job discovery with explainable match & eligibility, applications, aptitude tests, drives & fairs.
* **HR:** post vacancies, AI-ranked applicants with explanations, shortlist/reject/offer, schedule interviews, aptitude tests + results, CSV export, email shortlist (opens mail app).
* **Placement cell:** create drives/job fairs, share details, attendance, reports + CSV, announcements.
* **Admin:** users and roles, company approvals, permission matrix, analytics, audit log.

## Known limits

Scanned/image-only PDFs are OCR'd when possible (results may vary on low-quality scans). Email sending uses Resend when RESEND_API_KEY is set. Neural semantic matching needs a model service. The frontend screens still use the demo store until they are wired to the API.
