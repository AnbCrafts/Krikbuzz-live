# Krikbuzz Live — Real-Time Cricket Match Centre with AI

A mobile-first, real-time cricket match centre built with **NestJS**, **TypeScript**, **React (Vite + Tailwind CSS)**, **Native WebSockets (`@nestjs/platform-ws`)**, **PostgreSQL (Prisma)**, **Redis**, and **Gemini / Groq LLMs**.

---

## 1. Setup & Local Development

### Prerequisites
* Node.js 22+
* PostgreSQL database (Supabase, Neon, or local Postgres)
* Optional: Redis (Upstash) for multi-instance WebSocket pub/sub & shared rate limiting
* Gemini and/or Groq API key for AI commentary, moderation, and Q&A

### Environment Files
Copy the example files and fill in your values:
* Backend: [`backend/.env.example`](backend/.env.example) → `backend/.env`
* Frontend: [`frontend/.env.example`](frontend/.env.example) → `frontend/.env`

### Backend Setup
```bash
cd backend
npm install
npx prisma generate
npm run db:push
npm run db:seed
npm run start:dev
```
The backend listens on `http://localhost:3000/api` with native WebSockets at `ws://localhost:3000/ws`.

### Frontend Setup
```bash
cd frontend
npm install
npm run dev
```
The frontend runs on `http://localhost:5173`.

### Running Tests
```bash
# Backend unit tests (8 suites, 25 tests)
cd backend && npm test

# Backend API & WebSocket contract E2E tests (2 suites, 11 tests)
cd backend && npm run test:e2e

# 50-client WebSocket fan-out (<1s) & reconnect replay test (with backend running)
cd backend && npm run test:ws-load

# Lint & Build checks
cd backend && npm run lint && npm run build
cd frontend && npm run lint && npm run build
```

---

## 2. Test Logins (Seeded Accounts)

| Role | Email | Password |
| :--- | :--- | :--- |
| **Admin** | `admin@krikbuzz.live` | `ChangeMeAdmin123!` |
| **Fan** | `fan@krikbuzz.live` | `ChangeMeFan123!` |

*(You can also register new `fan` accounts via `POST /api/auth/signup` or the UI Signup page.)*

---

## 3. Required Contract Endpoints

| Endpoint / Socket | Description |
| :--- | :--- |
| `GET /api/health` | Returns `{ "status": "ok" }` |
| `POST /api/auth/signup` | `{ email, password, name }` → `{ token, user }` |
| `POST /api/auth/login` | `{ email, password }` → `{ token, user }` |
| `GET /api/matches` | Lists live/seeded matches including `demo` |
| `GET /api/matches/:id/balls?since=<seq>` | Returns `{ balls: [...] }` strictly after `seq` |
| `WS /ws?matchId=<id>&since=<seq>` | Native WebSocket; replays missed balls then streams `"type": "ball"` |
| `POST /api/matches/:id/predictions` | `{ innings, over, bucket }` (`0-5`, `6-10`, `11+`) |
| `GET /api/matches/:id/leaderboard` | Live prediction leaderboard |
| `POST /api/matches/:id/chat` | `{ text }` (5 msgs / 10s rate limit, `422` AI moderation) |
| `POST /api/matches/:id/ask` | `{ question }` → `{ answer }` grounded in match DB stats |
| `POST /api/matches/:id/simulate` | Admin-only delivery simulator |

---

## 4. Feature Status

### Mandatory (M1–M7)
* **M1 Auth & Roles:** Done — JWT Bearer auth, `bcryptjs` password hashing, server-enforced `fan` and `admin` roles (`JwtAuthGuard`, `RolesGuard`).
* **M2 Live Feed & Scorecard:** Done — Monotonic `seq` per match, legal-ball overs (`4.2`), extras (`wide`, `no_ball`, `bye`, `leg_bye`), run rate, and an always-live looping `demo` match simulator (every 3s).
* **M3 Realtime & Reconnect Replay:** Done — Native WebSockets (`@nestjs/platform-ws`), `< 1s` fan-out verified across 50 concurrent clients (`avg=277ms`, `spread=4ms`), buffered reconnect replay with zero gaps/duplicates.
* **M4 Predictions & Leaderboard:** Done — Over-start locking, DB unique constraint `(userId, matchId, innings, over)`, automatic over-end scoring (`10` exact / `3` adjacent), live leaderboard.
* **M5 Fan Chat:** Done — Realtime WS chat per match, sliding-window rate limit (`5` msgs / `10s` → `429`), AI + regex moderation (`HTTP 422`).
* **M6 Grounded AI:** Done — Non-blocking async 1-line commentary per ball; "Ask the match" injects computed Postgres scorecard/batter/bowler stats as strict ground truth and refuses out-of-scope questions.
* **M7 Product Quality:** Done — Mobile-first responsive layout, bottom navigation, loading/empty/error states, keyboard navigation & ARIA labels.

### Good to Have (G1–G2)
* **G1 Redis Pub/Sub Hub:** Implemented in `RedisService` & `RealtimeService` (automatically activates when `REDIS_URL` is configured).
* **G2 AI Innings Summary:** Implemented — generates 3 highlights when an innings finishes (`GET /api/matches/:id/summary`).

### Bonus
* **PWA Offline Scorecard:** Configured via `vite-plugin-pwa` + `localStorage` scorecard caching.
* **Voice "Ask the Match":** Browser Web Speech API (`useVoiceInput` + `VoicePill`).
* **Wicket Notifications:** Browser notification toggle (`BellToggle`).

---

## 5. AI Usage Log

### Runtime AI (In-App)
* **Models:** Google Gemini (`gemini-3.5-flash-lite` / `gemini-3.1-flash-lite`) with automatic Groq failover (`llama-3.3-70b-versatile`) and deterministic fallbacks when quota/network fails.
* **Ball Commentary (`AiService`):** Triggered asynchronously via `EventEmitter2` after the ball is broadcast over WebSocket so LLM latency never blocks the `< 1s` score update. Receives only the single ball's structured JSON.
* **Chat Moderation (`ChatService`):** Screens incoming chat messages and rejects abusive content with `HTTP 422`.
* **Ask the Match (`AiService`):** Queries Postgres for exact batter, bowler, extras, and recent-ball stats and passes only that snapshot to the LLM with instructions to refuse any question not answerable from the match data.
* **Innings Summary (`AiService`):** Generates 3 concise highlights at the end of an innings.

### Development AI Assistance
* Used AI coding assistants for scaffolding NestJS/React boilerplate, writing unit/contract tests (`contract.e2e-spec.ts`, `ws-load.mjs`), debugging Supabase TLS/pooler configuration, and drafting documentation. All code, tests, and architecture decisions were reviewed and verified locally.
