# Krikbuzz Live — Office Tasks Log & Roadmap

**Repository:** `https://github.com/AnbCrafts/Krikbuzz-live.git`  
**Active Branch:** `anb_office`  
**Deadline:** Sunday, 27 Dec 2026, 11:59 PM IST (live link must stay up until 31 Jan)  
**Workflow Rule:** One focused step at a time → verify (`build` / `lint` / `test` / `test:e2e`) → commit → push to `anb_office`.

---

## 1. Completed Work (`anb_office`)

| Commit | Step | Summary |
| :--- | :--- | :--- |
| `21e6933` | Initial scaffold | NestJS 12 (ESM, TS 6, Vitest 4, `oxlint`) backend, React 19 + Vite 8 + TS 6 frontend, root `.gitignore`, `PROJECT_PLAN.md` |
| `1c8e83d` | Dependencies | Installed backend (`@nestjs/websockets`, `@nestjs/platform-ws`, `ws`, `@nestjs/config`, `@nestjs/event-emitter`, `@nestjs/jwt`, `@nestjs/throttler`, `bcryptjs`, `zod`, `@prisma/client@7`, `@prisma/adapter-pg@7`, `prisma@7`, `pg`, `ioredis`, `@google/genai`, `dotenv`, `tsx`, types) and frontend (`react-router`, `lucide-react`, `zod`, `tailwindcss`, `@tailwindcss/vite`, `vite-plugin-pwa`) |
| `8bfdbb7` | Folder structure | Scaffolded modular NestJS `backend/src/` architecture with 8 feature modules + `config/`, `common/`, `infrastructure/` |
| `902ae04` | Models / Tables | Prisma 7 schema (`User`, `Match`, `Ball`, `Prediction`, `ChatMessage`, `InningsSummary`), `prisma.config.ts`, `prisma/seed.ts`, `backend/.env.example`, global `DatabaseModule` / `PrismaService`, DB scripts in `package.json`, ignored `/src/generated` |
| `5e419b1` | Validations | Zod v4 `env.validation.ts` (`ConfigModule.forRoot` global) + validation schemas for `auth`, `matches`, `predictions`, `chat`, `ai`, and `simulator` |
| `fcb72e5` | Middlewares | `@Roles()`, `@CurrentUser()`, `JwtAuthGuard`, `RolesGuard`, `HttpExceptionFilter`, `LoggingInterceptor`, shared auth & event types (`APP_EVENTS`) |
| `feb1bc3` | Services / Utils | Pure cricket math (`cricket.util.ts` + tests), prediction bucket & scoring (`prediction.util.ts` + tests), global `RedisService` (optional pub/sub), global `LlmService` (`@google/genai`), `EventEmitterModule.forRoot()` |
| `4569681` | Gemini model fix | Updated default Gemini model to `gemini-3.5-flash-lite` (after `gemini-2.5-flash` returned `404` for new users) |
| `4c83a60` | App bootstrap & health | Shared `configureApp()` (`api` prefix, CORS, `StandardSchemaValidationPipe`, `HttpExceptionFilter`, `LoggingInterceptor`, `WsAdapter`, shutdown hooks), `GET /api/health`, unit + e2e tests |
| `be3c055` | Auth API | `POST /api/auth/signup`, `POST /api/auth/login`, `GET /api/auth/me`, global `JwtModule`, server-enforced `fan`/`admin` roles, bcrypt hashing, unit tests |
| `f2869ae` | Matches & Simulator | `GET /api/matches`, `GET /api/matches/:id`, `GET /api/matches/:id/balls?since=<seq>`, looping always-live `demo` ball simulator (3s interval), admin-only `POST /api/matches/:id/simulate` |
| `f0164e5` | Realtime WS Hub | Native WebSocket gateway at `/ws?matchId=<id>&since=<seq>` with buffered reconnect replay (zero gaps/duplicates), heartbeat ping/pong, optional Redis pub/sub (G1) |
| `c44bd58` | Predictions & Leaderboard | `POST /api/matches/:id/predictions`, `GET /api/matches/:id/predictions/me`, `GET /api/matches/:id/leaderboard`, over locking, unique constraint, automatic over-end scoring (10/3/0), unit tests |
| `27683ce` | Chat API | `GET /api/matches/:id/chat`, `POST /api/matches/:id/chat`, `5 msgs / 10s` rate limit (Redis + in-memory fallback → `HTTP 429`), deterministic + Gemini AI moderation (`HTTP 422`), unit tests |
| `6260a71` | AI API & Lint fix | Async non-blocking 1-line ball commentary, grounded `POST /api/matches/:id/ask`, G2 innings summary (`GET /api/matches/:id/summary`), unit tests; fixed `unbound-method` lint warning in `chat.service.spec.ts` |
| `edc9828` | Postman suite | Added `backend/postman/Krikbuzz-Live.postman_collection.json` (7 folders, 37 requests with happy-path + negative tests) and `backend/postman/README.md` |

---

## 2. Backend Folder Structure (`backend/src/`)

```text
backend/
├── .env.example                 # Tracked template (no secrets)
├── .env                         # Local secrets ONLY (gitignored)
├── prisma.config.ts             # Prisma 7 CLI config
├── prisma/
│   ├── schema.prisma            # 6 PostgreSQL models + enums
│   └── seed.ts                  # Idempotent seed: match "demo", admin & fan users
├── postman/
│   ├── Krikbuzz-Live.postman_collection.json
│   └── README.md
└── src/
    ├── main.ts
    ├── app.module.ts
    ├── config/
    │   ├── app.setup.ts         # Shared bootstrap (CORS, prefix, pipes, WS adapter)
    │   └── env.validation.ts    # Zod env schema
    ├── common/
    │   ├── decorators/          # @Roles(), @CurrentUser()
    │   ├── filters/             # HttpExceptionFilter
    │   ├── guards/              # JwtAuthGuard, RolesGuard
    │   ├── interceptors/        # LoggingInterceptor
    │   ├── types/               # auth.types.ts, events.types.ts
    │   └── utils/               # cricket.util.ts (+ spec), prediction.util.ts (+ spec)
    ├── infrastructure/
    │   ├── database/            # DatabaseModule, PrismaService (@prisma/adapter-pg)
    │   ├── redis/               # RedisModule, RedisService (optional pub/sub + rate limit)
    │   └── llm/                 # LlmModule, LlmService (@google/genai)
    └── modules/
        ├── health/              # GET /api/health
        ├── auth/                # signup, login, me (controllers, services, validations)
        ├── matches/             # list, detail, balls?since=, ball.mapper.ts
        ├── simulator/           # Looping demo simulator + admin POST /simulate
        ├── realtime/            # /ws gateway + buffered reconnect replay service
        ├── predictions/         # create, me, leaderboard + over-end scoring listener
        ├── chat/                # list, post (5/10s rate limit + 422 AI moderation)
        └── ai/                  # async commentary, grounded /ask, G2 /summary
```

---

## 3. API Contract Status

| Endpoint / Channel | Auth | Status |
| :--- | :---: | :---: |
| `GET /api/health` | Public | Done |
| `POST /api/auth/signup` | Public | Done |
| `POST /api/auth/login` | Public | Done |
| `GET /api/auth/me` *(extra)* | Fan / Admin | Done |
| `GET /api/matches` | Public | Done |
| `GET /api/matches/:id` *(extra)* | Public | Done |
| `GET /api/matches/:id/balls?since=<seq>` | Public | Done |
| `WS /ws?matchId=<id>&since=<seq>` | Public | Done |
| `POST /api/matches/:id/predictions` | Fan / Admin | Done |
| `GET /api/matches/:id/predictions/me` *(extra)* | Fan / Admin | Done |
| `GET /api/matches/:id/leaderboard` | Public | Done |
| `GET /api/matches/:id/chat` *(extra)* | Public | Done |
| `POST /api/matches/:id/chat` (5/10s + `422` AI mod) | Fan / Admin | Done |
| `POST /api/matches/:id/ask` (grounded Q&A) | Public | Done |
| `GET /api/matches/:id/summary` *(G2 highlights)* | Public | Done |
| `POST /api/matches/:id/simulate` | Admin only | Done |

---

## 4. Services & Local Configuration (No Secrets Stored Here)

- **Database:** Supabase PostgreSQL (`eu-west-1`, IPv4 Session Pooler `aws-0-eu-west-1.pooler.supabase.com:5432`, `uselibpqcompat=true&sslmode=require`). Schema pushed via `npm run db:push` and seeded via `npm run db:seed` (`match="demo"`, `admin@krikbuzz.live`, `fan@krikbuzz.live`).
- **LLM:** Google Gemini via `@google/genai`, model `gemini-3.5-flash-lite` (connectivity verified with live `OK` reply).
- **Redis:** Optional (`REDIS_URL` currently unset locally; app runs cleanly with in-memory rate-limit fallback and single-instance WS broadcasting).
- **Security Reminder:** Rotate any API key / DB password pasted in chat before final submission; keep secrets exclusively inside gitignored `backend/.env` and deployment env dashboards.

---

## 5. Verification Snapshot

- `prisma generate && nest build`: **Passing**
- `oxlint --type-aware src/ test/`: **0 warnings, 0 errors** (61 files)
- `vitest run`: **8 test files passed (22 tests)**
- `vitest run --config ./vitest.config.e2e.ts`: **1 file passed (2 tests)**
- **Live Server Boot:** Verified `Connected to PostgreSQL`, `Demo ball simulator started for match="demo" every 3000ms`, listening on `http://localhost:3000/api`
- **Postman:** Imported collection ready (remember to switch Postman environment dropdown to **No Environment** so `CMS Local Dev` doesn't override `{{baseUrl}}`).

---

## 6. Architecture Decision: AI & RAG

- **Why NOT RAG (vector DB):** A T20 match has only ~240–260 structured deliveries. Vector similarity search loses exact counts and risks hallucinated stats. Instead, **deterministic DB grounding** (`computeScorecard()` JSON → Gemini `temperature: 0.1` + strict refusal prompt) gives exact answers, lower latency, and zero index lag.
- **Planned AI Hardening Upgrades** *(identified, not yet implemented)*:
  - [ ] Add `overByOver` summary and `fallOfWickets` timeline to `askMatch()` (currently only totals + last 12 balls are sent).
  - [ ] Switch Gemini summary & moderation calls to native JSON mode (`responseMimeType: 'application/json'`) instead of regex fence stripping.
  - [ ] Add explicit timeout (5s–8s) in `LlmService` + per-IP/user rate limit on `POST /api/matches/:id/ask`.
  - [ ] Harden prompt-injection guardrails around user questions.

---

## 7. Remaining Roadmap

### Phase A — Backend Hardening & Verification
- [ ] Run full Postman Collection Runner against live backend (verify all 37 checks pass) + manual `429` chat rate limit & `/ws` reconnect replay tests.
- [ ] Implement the 4 AI hardening upgrades listed in Section 6 (with unit tests).
- [ ] Add automated **50-client WebSocket load & reconnect replay script** (verifies `< 1s` delivery, zero gaps/duplicates).
- [ ] Add contract/e2e test suite covering core API flows.
- [ ] *(Optional G1)* Configure Upstash Redis URL for multi-instance WS pub/sub & shared rate limiting.

### Phase B — Frontend (`frontend/` — React 19 + Vite 8 + Tailwind v4)
- [ ] Configure Tailwind CSS v4 (`@tailwindcss/vite`), theme/design tokens, and API/WS client utilities.
- [ ] Auth flow (Login / Signup / Logout, Bearer token persistence, role display).
- [ ] Matches list & live match centre shell (mobile-first responsive layout, loading/empty/error states, accessibility basics).
- [ ] Live Scoreboard (runs, wickets, overs, run rate, target, batter/bowler stats, live connection badge).
- [ ] Ball-by-Ball feed with async AI commentary + WS reconnect replay indicator (`since=lastSeq`).
- [ ] Predictions widget (bucket selector `0-5` / `6-10` / `11+`, locked state, personal history) & Live Leaderboard.
- [ ] Live Fan Chat panel (realtime messages, friendly `429` cooldown & `422` moderation feedback).
- [ ] "Ask the Match" Q&A panel (+ G2 Innings Summary highlights card).
- [ ] Admin simulator controls (visible only when logged in as `admin`).

### Phase C — Bonus Features (+30 pts)
- [ ] PWA offline scorecard (`vite-plugin-pwa` manifest, service worker, cached last scorecard).
- [ ] Voice "Ask the match" (Web Speech API input → `/api/matches/:id/ask`).
- [ ] Push notifications for wickets (optional).

### Phase D — Docs, Deployment & Final Submission
- [ ] Finalize root `README.md` (setup, `.env.example`, test logins, feature status, AI usage log).
- [ ] Write `ARCHITECTURE.md` (diagram, data model, reconnect replay explanation, grounding guardrails, 100k-fan scaling trade-offs).
- [ ] Deploy backend (Railway / Fly.io / always-on Render) and frontend (Vercel) with production env vars.
- [ ] Rotate any secrets pasted during dev (Gemini key, Supabase DB password, strong `JWT_SECRET`).
- [ ] Verify live URL end-to-end in an **Incognito window** (no manual intervention).
- [ ] Merge `anb_office` → `main` & submit before **Sunday, 27 Dec, 11:59 PM IST**.

---

## 8. Quick PowerShell Commands

```powershell
# Start backend (watch mode + loads backend/.env)
Set-Location backend; npm run start:dev

# Run backend checks
Set-Location backend; npm run build; npm run lint; npm test; npm run test:e2e

# Push Prisma schema & seed (when schema changes)
Set-Location backend; npm run db:push; npm run db:seed

# Start frontend dev server
Set-Location frontend; npm run dev
```
