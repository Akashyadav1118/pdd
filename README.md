# VoiceFlow AI — Smart Voice Assistant for Fast and Efficient Note-Taking

An enterprise-grade, AI-powered voice note-taking SaaS platform featuring live voice recording, OpenAI Whisper speech-to-text, GPT summarization & action-item extraction, semantic vector search, neural text-to-speech, reminders, WebSocket notifications, admin governance, 620 distinct Selenium & Appium E2E test cases, automated SAST/DAST/dependency security assessment, k6 100-VU baseline load testing, openpyxl Excel reporting, and GitHub Actions CI/CD.

---

## 1. Project Overview
VoiceFlow AI captures spoken ideas through a modern web/mobile interface, processes audio into clean structured notes, generates short/detailed summaries, extracts key points & action items, organizes content across folders & tags, enables hybrid semantic search, and alerts users via scheduled reminders and real-time notifications.

## 2. Features
- **Authentication & RBAC:** Registration, Login, Logout, Google OAuth 2.0, Email Verification, Password Reset, JWT Access Tokens, Refresh Token Rotation with reuse detection, Session Management, and Role-Based Access (`USER`, `PREMIUM`, `ADMIN`).
- **Voice Recording & Audio Pipeline:** Start/Pause/Resume/Stop capture, animated audio waveform, timer, playback, MP3/WAV/OGG/M4A upload, S3-compatible storage (with local fallback), and WebSocket status updates.
- **AI Note Processing:** Whisper STT, transcript cleanup & grammar correction, auto-title, short & detailed summaries, key point & action item extraction, auto-category & auto-tags, semantic embeddings, AI note recommendations, voice command recognition, and Text-to-Speech (OpenAI TTS + Web Speech fallback).
- **Note Management & Search:** CRUD, soft delete & restore, archive, pin, favorite, duplicate, export (Markdown/TXT/JSON), public/user sharing, folders, tags, and keyword/semantic/hybrid/natural-language search.
- **Dashboard, Reminders & Admin:** KPI cards, Recharts weekly/category analytics, one-time & recurring reminders with email/in-app alerts, Dark/Light themes, and Admin Console (users, AI usage, system health, subscriptions, moderation, audit logs).

## 3. Technology Stack
- **Frontend:** Next.js 15, React 19, TypeScript, Tailwind CSS, ShadCN-style UI, Framer Motion, TanStack Query, Zustand, Recharts, React Hook Form, Zod, Socket.IO Client.
- **Backend:** NestJS 10, Node.js, TypeScript, PostgreSQL, Prisma ORM, Redis (`ioredis`), Passport JWT & Google OAuth, Socket.IO WebSockets, Helmet, Throttler, Swagger/OpenAPI.
- **AI Integration:** OpenAI (`gpt-4o-mini`, `whisper-1`, `text-embedding-3-small`, `tts-1`) with deterministic local fallbacks when API keys are unconfigured.
- **Testing & Security:** Jest, Supertest, Selenium WebDriver, Appium (WebdriverIO + UiAutomator2/XCUITest), k6, Semgrep, Trivy, Gitleaks, OWASP Dependency Check, GitHub Dependency Review.
- **Reporting & Infra:** Python (`openpyxl`, `pandas`), Docker, Docker Compose, Nginx, GitHub Actions.

## 4. System Architecture
```
[Browser / Mobile Client]
          │
     [Nginx :80]
      ├── /         ──▶ Next.js 15 Frontend (:3000)
      ├── /api/*    ──▶ NestJS REST API (:4000) ──▶ PostgreSQL (Prisma) + Redis + S3/Local + OpenAI
      └── /socket.io ──▶ NestJS WebSocket Gateway (/ws)
```

## 5. Installation
```bash
git clone <repository-url>
cd pdd
cp .env.example .env
```

## 6. Environment Setup
Edit `.env` with your PostgreSQL, Redis, JWT secrets, OpenAI API key, S3 credentials, and SMTP settings. See `.env.example` for all supported variables.

## 7. Database Setup
```bash
cd backend
npm install
npx prisma generate
npx prisma migrate deploy
npx ts-node prisma/seed.ts
```
Default seeded accounts (override via env):
- Standard User: `demo@voiceflow.ai` / `DemoUser@123!`
- Premium User: `premium@voiceflow.ai` / `DemoUser@123!`
- Admin User: `admin@voiceflow.ai` / `AdminUser@123!`

## 8. Backend Setup
```bash
cd backend
npm run build
npm test          # Jest unit tests
npm run test:e2e  # Supertest API tests
npm run start:dev
```
Swagger API documentation is available in non-production mode at `http://localhost:4000/api/docs`.

## 9. Frontend Setup
```bash
cd frontend
npm install
npm run typecheck
npm run build
npm run dev
```

## 10. AI API Configuration
Set `OPENAI_API_KEY` in `.env` to enable live OpenAI Whisper transcription, GPT-4o-mini note structuring, `text-embedding-3-small` semantic vectors, and `tts-1` audio synthesis. When unset, the backend uses clean local NLP/embedding/Web-Speech fallbacks so local testing remains non-blocking.

## 11. Running the Application
- **Frontend:** `http://localhost:3000`
- **Backend API:** `http://localhost:4000/api`
- **Health Check:** `http://localhost:4000/api/health`

## 12. Running Selenium Tests (310 Cases: `SEL-001` – `SEL-310`)
```bash
cd selenium-tests
npm install
HEADLESS=true TEST_BASE_URL=http://localhost:3000 TEST_API_URL=http://localhost:4000/api npm test
```
Outputs `selenium-tests/reports/selenium-test-report.xlsx`.

## 13. Running Appium Tests (310 Cases: `APP-001` – `APP-310`)
Ensure Appium Server (`port 4723`) and an Android Emulator (`Pixel_7_API_34`) are running:
```bash
cd appium-tests
npm install
TEST_BASE_URL=http://10.0.2.2:3000 npm test
```
For iOS Simulator (macOS only): `npm run test:ios`.
Outputs `appium-tests/reports/appium-test-report.xlsx`.

## 14. Running Security Tests
```bash
python3 "Vulnerability Test Results/scripts/detect-stack.py"
python3 "Vulnerability Test Results/scripts/endpoint-discovery.py"
python3 "Vulnerability Test Results/scripts/generate-security-report.py"
python3 "Vulnerability Test Results/scripts/generate-security-excel.py"
```
Outputs `Vulnerability Test Results/findings.xlsx`, `endpoint-inventory.xlsx`, `security-review.md`, `executive-summary.md`, and `dependency-report.md`.

## 15. Running Load Tests (k6 — 100 VUs for 1 Minute)
```bash
cd load-tests
TEST_API_URL=http://localhost:4000/api k6 run scripts/baseline-test.js --summary-export=reports/k6-summary.json
python3 ../shared/excel-utils/generate_load_report.py --input reports/k6-summary.json --output reports/load-test-report.xlsx
```

## 16. Excel Report Generation
All Excel workbooks use `openpyxl` utilities in `shared/excel-utils/` (with bold headers, freeze panes, auto-column widths, filters, conditional formatting, severity/status colors, and summary charts):
1. `selenium-tests/reports/selenium-test-report.xlsx`
2. `appium-tests/reports/appium-test-report.xlsx`
3. `Vulnerability Test Results/findings.xlsx`
4. `Vulnerability Test Results/endpoint-inventory.xlsx`
5. `load-tests/reports/load-test-report.xlsx`

## 17. GitHub Actions Setup
Two workflows are configured in `.github/workflows/`:
- `testing-pipeline.yml`: Runs Selenium, Appium (Android Emulator), Security Assessment, k6 Load Tests (100 VUs / 1m), consolidates reports into `test-reports/`, creates `test-reports/all-test-reports.zip`, and publishes `$GITHUB_STEP_SUMMARY`.
- `security-review.yml`: Multi-framework SAST, Semgrep, Trivy, Gitleaks, Dependency Review, OWASP Dependency Check, safe DAST (when `vars.DAST_TARGET_URL` is configured), and fails only on confirmed `Critical` findings.

## 18. Downloading Test Artifacts
1. Open your GitHub repository.
2. Navigate to **Actions** → select the **Smart Voice Assistant CI/CD Testing Pipeline** workflow run.
3. Scroll to **Artifacts** and download **`smart-voice-assistant-test-reports`** (retained for 30 days).
4. Inside the archive, find individual `.xlsx` files, markdown summaries, logs, failure screenshots, and `all-test-reports.zip`.

## 19. Docker Deployment
```bash
docker compose up --build -d
```
Services started: `postgres`, `redis`, `backend`, `frontend`, and `nginx` (reverse proxy on port `80`).

## 20. Production Deployment (AWS / GCP / Azure)
- **AWS:** Deploy containers to Amazon ECS Fargate / EKS behind ALB, RDS PostgreSQL, ElastiCache Redis, Amazon S3 for audio storage, and Secrets Manager for JWT/OpenAI keys.
- **GCP:** Deploy to Cloud Run or GKE, Cloud SQL (PostgreSQL), Memorystore (Redis), and Cloud Storage (S3-interoperable HMAC keys).
- **Azure:** Deploy to Azure Container Apps / AKS, Azure Database for PostgreSQL, Azure Cache for Redis, and Blob Storage (via S3 gateway or Azure SDK).

## 21. Troubleshooting
- **PowerShell script policy on Windows:** Use `npm.cmd` and `npx.cmd` instead of `npm` / `npx` if `.ps1` execution is disabled.
- **Database connection refused:** Ensure PostgreSQL is running and `DATABASE_URL` in `.env` matches credentials.
- **OpenAI errors:** Verify `OPENAI_API_KEY`; leave placeholder empty/default to use local NLP fallback in dev.

## 22. API Documentation
Core endpoints (prefixed with `/api`, full OpenAPI schema at `/api/docs` in dev):
- `POST /api/auth/register`, `POST /api/auth/login`, `POST /api/auth/refresh`, `POST /api/auth/logout`, `GET /api/auth/google`, `GET /api/auth/me`
- `GET /api/users/profile`, `PATCH /api/users/profile`, `GET /api/users/dashboard`
- `GET/POST /api/notes`, `GET/PATCH/DELETE /api/notes/:id`, `POST /api/notes/:id/restore`, `POST /api/notes/:id/duplicate`, `GET /api/notes/:id/export`, `POST /api/notes/:id/share`, `GET /api/notes/shared/:shareToken`
- `GET/POST /api/folders`, `PATCH/DELETE /api/folders/:id`
- `GET/POST /api/tags`, `PATCH/DELETE /api/tags/:id`
- `POST /api/voice/upload`, `GET /api/voice/files`, `POST /api/voice/files/:id/transcribe`, `GET /api/voice/files/:id/stream`
- `POST /api/ai/analyze`, `POST /api/ai/summarize`, `POST /api/ai/notes/:noteId/process`, `GET /api/ai/notes/:noteId/recommendations`, `POST /api/ai/tts`, `POST /api/ai/voice-command`
- `GET /api/search`
- `GET/POST /api/reminders`, `PATCH/DELETE /api/reminders/:id`
- `GET /api/notifications`, `PATCH /api/notifications/:id/read`, `POST /api/notifications/read-all`
- `GET /api/admin/overview`, `GET /api/admin/users`, `PATCH /api/admin/users/:id`, `GET /api/admin/subscriptions`, `GET /api/admin/moderation/notes`, `GET /api/admin/logs`
