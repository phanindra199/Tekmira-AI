# Tekmira AI 🚀

> **Beyond Claims. Driven by Evidence.**  
> *A Production-Grade Campus Placement Readiness & Evidence Verification Platform*  
> **Release Target:** `v1.0.0` Production Capstone Release  
> **Repository:** [https://github.com/phanindra199/Tekmira-AI.git](https://github.com/phanindra199/Tekmira-AI.git)  

---

## Student and recruiter workspaces

The home page opens either workspace. Both accept a text PDF or pasted resume, pick up public GitHub repository links from the resume, and compare the claims with source evidence and an optional job description.

| Workspace | What it shows |
| --- | --- |
| `/student` | Resume issue checks, placement readiness, required and preferred job skills, source citations, a learning journey, and repository viva |
| `/recruiter` | Candidate resume checks, job match, and source citations for each supported skill or concept |

The workspaces run without a Gemini key or a database connection in development. Account, saved application, and legacy dashboard features have their own setup requirements.

### What changed

| Feature | Before | Workspace behavior |
| --- | --- | --- |
| Resume | PDF text extraction and optional Gemini claim extraction | Readability and placeholder checks, pasted text, GitHub URLs from PDF text and clickable annotations |
| GitHub | Language statistics, dependencies, commits and test indicators | Scans public source and links findings to a file and line at the inspected commit |
| React | Framework-level signal | Identifies features such as state, effects, refs, controlled inputs, routing, props, and list keys when matching code is found |
| Job scoring | Existing triangulation score | Displays document readability, resume keyword match, skill evidence, job evidence, and a workspace Placement Readiness Index (PRI) |
| Recruiter | General dashboard and analytics | Candidate-by-candidate evidence review with no automatic selection |
| Viva | Typed answers based on a report or a preset question bank | Choose concepts found in a submitted public repository, speak or type, and get scored topic coverage and practice steps |
| Learning journey | Remediation in the existing analysis report | Prioritized role gaps, résumé claims that need evidence, and concept exercises |

Workspace PRI uses **65% job evidence + 35% resume skill evidence**. It appears when all three inputs produce enough data to calculate those components. Required skills count twice as much as preferred ones. The workspace shows scan coverage and any GitHub errors. The existing dashboard retains its scoring formula.

### API configuration

- **GitHub REST API** supplies public repository metadata, the default-branch commit, and file tree. The app reads public source from GitHub's raw file host. A public repo works without signing in. Set an optional server-side `GITHUB_TOKEN` to raise the [GitHub REST request limit](https://docs.github.com/en/rest/using-the-rest-api/rate-limits-for-the-rest-api). The workspace scans up to three repos and samples up to 48 eligible source files per repo.
- **NVIDIA NIM** is optional for viva coaching. Sign in to [NVIDIA Build](https://build.nvidia.com/explore/discover), choose a model with a hosted chat endpoint, and set `NVIDIA_API_KEY` and `NVIDIA_MODEL` in `server/.env`. Use the exact model ID from the model’s API example. With Docker Compose, set these in the root `.env` instead. The student can opt in per practice answer. The rubric still runs if the provider is unavailable.
- **Voice** uses the browser's speech recognition engine. Use a browser that supports microphone transcription on localhost or HTTPS. In other browsers, students can type the answer.

For a local check, run `npm run setup:dependencies` and `npm run dev`, then open `http://localhost:5173/student` or `http://localhost:5173/recruiter`. If Vite cannot enumerate network interfaces in a restricted environment, run the backend with `npm run dev:server` and the frontend with `npm --prefix client run dev -- --host 127.0.0.1`.

Run `npm --prefix server run test:placement` to verify PDF hyperlink extraction, source citations, scoring, and the viva API.

## 📖 Table of Contents

- [Overview & The Problem Solved](#-overview--the-problem-solved)
- [System Architecture & 3-Way Triangulation](#-system-architecture--3-way-triangulation)
- [Key Features](#-key-features)
- [Technology Stack](#-technology-stack)
- [Project Directory Structure](#-project-directory-structure)
- [Getting Started](#-getting-started)
  - [Prerequisites](#prerequisites)
  - [Local Development Setup](#local-development-setup)
  - [Docker Containerized Stack](#docker-containerized-stack)
- [Automated Verification & Testing (80/80 Passing)](#-automated-verification--testing)
- [Security Architecture & Threat Modeling](#-security-architecture--threat-modeling)
- [Documentation Index](#-documentation-index)
- [License](#-license)

---

## 🎯 Overview & The Problem Solved

College campus recruitment faces a systemic crisis: **resume inflation, keyword packing, and unverified skill claims**. Students routinely copy framework buzzwords into resumes without hands-on coding competence, while recruiters spend thousands of engineering hours conducting redundant technical screens on candidates with superficial knowledge.

**Tekmira AI** solves this by triangulating three independent data vectors into an objective, explainable **Placement Readiness Index ($PRI$)**:
1. **Self-Reported Claims:** Mined directly from uploaded PDF resumes using binary stream extraction and semantic entity parsing.
2. **Empirical Code Proof:** Mined from the candidate's public GitHub repositories (language byte distributions, dependencies, commit histories, and AST patterns).
3. **Target Job Requirements:** Extracted from target job descriptions (JDs) and university benchmark competency maps.

---

## 🏛️ System Architecture & 3-Way Triangulation

```text
+-----------------------+     +------------------------+     +-----------------------+
|  Candidate PDF Resume |     | GitHub Repository Code |     | Target Job Descriptor |
| (Claims & Credentials)|     | (Commits & AST Proof)  |     | (Benchmark Comp Map)  |
+-----------+-----------+     +-----------+------------+     +-----------+-----------+
            |                             |                              |
            v                             v                              v
    [ Stream Parser ]             [ Evidence Miner ]             [ Role Analyzer ]
    (Magic Bytes & SHA)           (Languages & Deps)             (Required Skills)
            \                             |                             /
             \                            |                            /
              +------------------->[ MATCHING ENGINE ]<---------------+
                                   (Triangulation Matrix)
                                          |
                      +-------------------+-------------------+
                      |                                       |
                      v                                       v
         [ Placement Readiness Index ]            [ Grounded Viva Voce Prep ]
         - Formula Clamped [0, 100]               - File Citation Questions
         - 4-Tier Competency Breakdown            - 3-Way Rubric Scoring
         - High/Med/Low Remediation               - Real-Time Practice UI
```

### The Placement Readiness Index ($PRI$) Formula

$$PRI = \max\left(0, \min\left(100, \left( 0.40 \cdot S_{\text{match}} + 0.35 \cdot S_{\text{proof}} + 0.15 \cdot S_{\text{rigor}} + 0.10 \cdot S_{\text{quality}} \right) - P_{\text{inflation}} \right)\right)$$

- **Deterministic Mathematical Floor:** If verified code proof count is zero ($|\text{Verified}| = 0$), $PRI$ strictly equals $0$, neutralizing prompt injection and keyword stuffing.

---

## ✨ Key Features

- **Binary PDF Ingestion:** Rejects spoofed files via magic byte inspection (`%PDF-`), calculates SHA-256 cryptographic content digests, and extracts text streams without temporary disk storage.
- **Deep GitHub Evidence Mining:** Analyzes language byte ratios, authentic commit velocity, package manifest dependencies, and automated test suite existence.
- **Triangulation Matrix:** Categorizes every competency into `VERIFIED`, `INFLATED_CLAIM`, `UNCLAIMED_STRENGTH`, or `MISSING_CRITICAL`.
- **AI Technical Viva Voce:** Generates grounded interview questions with code citations, evaluates student answers using an objective rubric, and provides targeted remediation plans.
- **MongoDB Aggregation Analytics:** `$facet`, `$unwind`, and `$bucket` pipelines providing real-time cohort skill distribution, deficit reporting, and longitudinal candidate PRI growth trajectories.
- **Hardened Security & Rate Limiting:** Sliding-window rate limiter (HTTP 429), strict CORS origin whitelisting, role-based access control (RBAC), and sanitization of password hashes.
- **Docker Multi-Stage Deployability:** Nginx-powered Alpine SPA client, non-root Node 22 backend container, PostgreSQL 16, and MongoDB 7 orchestrated with health checks.

---

## 💻 Technology Stack

| Layer | Technologies | Purpose |
| :--- | :--- | :--- |
| **Frontend** | React 18, Vite 6, Tailwind CSS 3, React Router v6, Axios, Lucide Icons | Responsive SPA, controlled forms, sub-second HMR |
| **Backend** | Node.js 22 (LTS), Express 4 (ES Modules), Zod, Multer, pdf-parse | High-throughput REST API engine & validation |
| **Relational DB** | PostgreSQL 16, Prisma ORM | Relational users, candidate profiles, and RBAC |
| **Document DB** | MongoDB 7, Mongoose ODM | Evidence snapshots, triangulation matrices, viva sessions |
| **AI / NLP** | Google Gemini AI (`@google/genai`) | Structured output extraction & grounded viva generation |
| **Security** | JWT (HS256), Bcrypt (10 rounds), Sliding Rate Limiter | Authentication, password digest, DoS prevention |
| **DevOps** | Docker, Docker Compose, Nginx Alpine, Multi-Stage Builds | Multi-container production deployment |

---

## 📁 Project Directory Structure

```text
Tekmira-AI/
├── client/                     # React 18 + Vite Frontend Application
│   ├── src/
│   │   ├── components/         # Reusable UI shells, Navbar, Sidebar, Badge
│   │   ├── pages/              # 8 Application Views (Dashboard, Viva, Reports)
│   │   ├── services/           # Axios API client & error mapping
│   │   └── utils/              # Client-side form validators & sanitizers
│   ├── nginx.conf              # Production Nginx SPA & reverse proxy config
│   ├── Dockerfile              # Multi-stage production build (Node -> Nginx)
│   └── vite.config.js          # Vendor chunk splitting & build optimization
├── server/                     # Node.js + Express REST API Engine
│   ├── prisma/                 # Prisma ORM schema & migrations
│   ├── src/
│   │   ├── config/             # Environment, Prisma, & MongoDB connectors
│   │   ├── controllers/        # REST controllers (Auth, Analysis, Viva, Analytics)
│   │   ├── middleware/         # Auth JWT, Zod validate, Rate limiter, Error
│   │   ├── models/             # Mongoose schemas (Reports, Viva, Snapshots)
│   │   ├── prompts/            # Standardized anti-injection prompt templates
│   │   ├── routes/             # Versioned REST endpoints (/api/v1/...)
│   │   ├── services/           # Gemini, GitHub, Matching, PDF, Aggregation
│   │   ├── test/               # 8 Automated Unit, API, & Security Test Suites
│   │   │   ├── unit/           # Unit tests (Skills, PRI, Schemas)
│   │   │   └── integration/    # HTTP integration tests
│   │   └── validations/        # Zod input schemas & structured outputs
│   ├── Dockerfile              # Multi-stage Node 22 Alpine non-root runner
│   └── package.json            # Scripts & dependencies
├── docs/                       # Comprehensive Architecture & Capstone Notes
│   ├── PRD.md                  # Product Requirements Document
│   ├── HLD.md                  # High-Level Architecture Design
│   ├── LLD.md                  # Low-Level Component Design
│   ├── CONCEPT_EVIDENCE.md     # 21-Day Syllabus Assessor Traceability Map
│   ├── Tekmira_AI_Master_Notes.html        # Week 1 Master Notes
│   └── Tekmira_AI_Week_2_Master_Notes.html # Week 2 Master Notes
├── docker-compose.yml          # Multi-container stack (Postgres, Mongo, API, Client)
└── .env.docker.example         # Container stack environment variables
```

---

## 🚀 Getting Started

### Prerequisites

- **Node.js:** v20.x or v22.x LTS
- **npm:** v10.x+
- **Git**
- **PostgreSQL:** running locally for account, job, and application data
- **MongoDB:** optional for local development; document-backed features use the configured MongoDB connection when available

### Local Development Setup

1. **Clone the Repository:**
   ```bash
   git clone https://github.com/phanindra199/Tekmira-AI.git
   cd Tekmira-AI
   ```

2. **Install dependencies from the project root:**
   ```bash
   npm run setup:dependencies
   ```

3. **Configure local environment files:**
   ```powershell
   if (-not (Test-Path server/.env)) { Copy-Item server/.env.example server/.env }
   if (-not (Test-Path client/.env)) { Copy-Item client/.env.example client/.env }
   ```
   Update `DATABASE_URL` and `JWT_SECRET` in `server/.env` for your local setup. Add `GEMINI_API_KEY` there to enable live Gemini features. Never put server secrets in `client/.env` or commit either `.env` file.

4. **Start PostgreSQL**, then from the project root run:
   ```bash
   npm run db:setup
   ```
   This generates Prisma Client, applies the checked-in database migration, and inserts or updates the benchmark job roles. It does not create a demo login.

5. **Run the app from the project root:**
   ```bash
   npm run dev
   ```
   Vite prints the frontend URL (normally `http://localhost:5173`); the Express API health check is `http://localhost:5000/api/health`.

### What is Docker?

Docker runs each part of the application in an isolated container. A `Dockerfile` is the build recipe for one container; `docker-compose.yml` starts the client, API, PostgreSQL, and MongoDB together. Docker is optional if you install and run PostgreSQL locally. Use the Docker setup below only after installing Docker Desktop and starting it.

### Docker Containerized Stack

Deploy the entire production stack (PostgreSQL, MongoDB, Backend API, Nginx Client) with a single command:

```bash
# 1. Copy environment template and replace the placeholder passwords/secrets
cp .env.docker.example .env
# Generate strong hex values with Node.js:
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"

# 2. Launch multi-container stack in background
docker compose up -d --build

# 3. View live container logs
docker compose logs -f

# 4. Access Application:
# - Frontend SPA: http://localhost:3000
# - Backend API:  http://localhost:5000/api/health
```

---

## 🧪 Automated Verification & Testing

The workspace-specific integration suite runs under `npm run test:placement` in `server`. The table below describes the original suite.

Tekmira AI includes **80 comprehensive automated tests** across 8 specialized suites covering business logic, schema parsing, HTTP APIs, container configurations, aggregation pipelines, and adversarial prompt injection defenses:

| Test Suite File | Domain Tested | Tests | Pass Rate | Status |
| :--- | :--- | :---: | :---: | :---: |
| `testSkillNormalizationUnit.js` | Frontend/Backend skill aliasing & edge cases | 13 | 13/13 | ✅ 100% |
| `testPlacementReadinessIndexUnit.js` | PRI mathematical clamping & tier bounds | 8 | 8/8 | ✅ 100% |
| `testStructuredSchemaParsingUnit.js` | Zod schema parsing & rubric evaluation bounds | 7 | 7/7 | ✅ 100% |
| `testSupertestApi.js` | Full HTTP REST request/response integration | 19 | 19/19 | ✅ 100% |
| `testDockerConfig.js` | Dockerfile stages, non-root user, compose | 7 | 7/7 | ✅ 100% |
| `testAggregationAnalytics.js` | MongoDB aggregation pipelines & schema indexes | 10 | 10/10 | ✅ 100% |
| `testProductionReadiness.js` | CORS whitelisting, chunk splitting, signals | 8 | 8/8 | ✅ 100% |
| `testSecurityAuditAndPromptInjection.js` | Rate limiting (429), anti-injection, RBAC | 8 | 8/8 | ✅ 100% |
| **TOTAL VERIFIED TEST SUITE** | **Full System Verification** | **80** | **80/80** | **✅ 100%** |

### Running the Test Suites

```bash
# Run unit tests
npm --prefix server run test:unit

# Run HTTP API integration tests
npm --prefix server run test:api

# Run Docker configuration verification
npm --prefix server run test:docker

# Run MongoDB aggregation analytics tests
npm --prefix server run test:aggregation

# Run production readiness tests
npm --prefix server run test:production

# Run security audit & prompt injection tests
npm --prefix server run test:security
```

---

## 🔒 Security Architecture & Threat Modeling

- **Zero Secret Leakage:** Authentication controllers strictly execute `AuthService.sanitizeUser()`, ensuring `passwordHash` digests are never leaked in HTTP payloads.
- **Brute-Force Defense:** Sliding-window rate limiting throttles requests on sensitive authentication endpoints, issuing HTTP 429 with `Retry-After` headers.
- **Magic-Byte Binary Protection:** Resumes are inspected at the raw byte level for `%PDF-` signatures before execution, preventing executable file upload vulnerabilities.
- **Adversarial Prompt Defense:** All candidate-supplied strings are isolated inside triple-quote boundary blocks (`"""`) accompanied by explicit system instructions directing the model to ignore scoring override commands.
- **Deterministic Math Invariant:** A candidate with zero empirical code evidence is mathematically floored to a PRI of $0$, completely eliminating hallucinated pass ratings.

---

## 📚 Documentation Index

- [PRD — Product Requirements Document](file:///docs/PRD.md)
- [HLD — High-Level Architecture Design](file:///docs/HLD.md)
- [LLD — Low-Level Component Design](file:///docs/LLD.md)
- [CONCEPT_EVIDENCE.md — Academic Assessor Traceability Map](file:///docs/CONCEPT_EVIDENCE.md)
- [Week 1 Master Architecture Notes (HTML)](file:///docs/Tekmira_AI_Master_Notes.html)
- [Week 2 Master Architecture Notes (HTML)](file:///docs/Tekmira_AI_Week_2_Master_Notes.html)
- [Viva Voce Technical Defense Guide](file:///docs/VIVA_PREP.md)

---

## 📄 License

This project is licensed under the MIT License — see the [LICENSE](LICENSE) file for details.
