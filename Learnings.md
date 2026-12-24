# Krikbuzz Live — Interview Preparation & Learnings Log

**Purpose:** Step-by-step mastery guide covering every technical decision, data flow, static vs. dynamic value, WebSocket mechanism, AI guardrail, and likely interviewer cross-question in **Krikbuzz Live**.

> **Live Stack:**
> - Frontend: React 19 + Vite 8 + Tailwind v4 + PWA (`https://krikbuzz-live-liart-five.vercel.app`)
> - Backend: NestJS 12 (ESM, TS 6) + `@nestjs/platform-ws` (`https://krikbuzz-live-esxh.onrender.com`)
> - Database: Supabase PostgreSQL (`eu-west-1`) + Prisma 7 (`@prisma/adapter-pg`)
> - AI: Dual-channel Gemini (`match`: `gemini-3.5-flash-lite`, `chat`: `gemini-3.1-flash-lite`) + Groq failover (`qwen/qwen3.8-27b`) + deterministic fallback

---

## 1. Structured Learning Plan (Step-by-Step)

Work through these **7 modules in order** — each builds on the previous one. After each module, ask cross-questions and we'll append them to Section 8 (**Q&A Log**).

| Order | Module | What You'll Master | Key Files to Read |
| :---: | :--- | :--- | :--- |
| **1** | **Big Picture & Request Flow** | Full architecture, why 2 deployments (not 3), how Vercel ↔ Render ↔ Supabase ↔ LLMs talk | `backend/src/app.module.ts`, `backend/src/config/app.setup.ts`, `frontend/src/lib/config.ts` |
| **2** | **Static vs. Dynamic Data & Rendering** | What is hardcoded/seeded vs. DB-driven vs. computed client-side, how UI stays fast & consistent | `backend/prisma/schema.prisma`, `backend/prisma/seed.ts`, `backend/src/modules/simulator/services/match-catalog.ts`, `frontend/src/lib/cricket.ts` |
| **3** | **Auth, Roles & Security** | JWT flow, bcrypt hashing, why signup forces `fan`, server-side `JwtAuthGuard` + `RolesGuard`, CORS | `backend/src/modules/auth/services/auth.service.ts`, `backend/src/common/guards/*`, `frontend/src/context/AuthContext.tsx` |
| **4** | **WebSockets & Reconnect Replay *(TOP PRIORITY)*** | Native `/ws`, rooms, `seq` ordering, buffered replay (zero gaps / zero duplicates), heartbeat, exponential backoff, Redis pub/sub (G1) | `backend/src/modules/realtime/gateways/match.gateway.ts`, `backend/src/modules/realtime/services/realtime.service.ts`, `frontend/src/hooks/useMatchStream.ts` |
| **5** | **Ball Simulator & Predictions/Leaderboard** | How a ball is generated, legal-ball overs, strike rotation, looping forever, over locking, unique constraint, 10/3/0 scoring | `backend/src/modules/simulator/services/simulator.service.ts`, `backend/src/common/utils/cricket.util.ts`, `backend/src/common/utils/prediction.util.ts`, `backend/src/modules/predictions/services/predictions.service.ts` |
| **6** | **AI: Commentary, Grounded Q&A & Chat Moderation *(TOP PRIORITY)*** | Why NOT RAG, non-blocking commentary, `key_events` mode, dual-channel LLM + Groq failover, `429` cooldown, `/ask` `(matchId, lastSeq)` cache, `422` moderation | `backend/src/infrastructure/llm/llm.service.ts`, `backend/src/modules/ai/services/ai.service.ts`, `backend/src/modules/chat/services/chat.service.ts` |
| **7** | **Scale, Failure Modes & Bonus Features** | What breaks at 100k fans, PWA offline cache, Voice input, trade-offs, deployment choices | `backend/src/infrastructure/redis/redis.service.ts`, `frontend/vite.config.ts`, `frontend/src/lib/storage.ts`, `frontend/src/hooks/useVoiceInput.ts` |

---

## 2. Module 1 — End-to-End Flow

```mermaid
flowchart LR
  Sim["SimulatorService (3s demo / 5-6s others)"] --> DB["Supabase PostgreSQL (balls, matches)"]
  Sim --> Ev["EventEmitter2 (match.ball.recorded)"]
  Ev --> WS["RealtimeService (/ws Hub)"]
  Ev --> AI["AiService (Async Commentary)"]
  WS --> UI["React Frontend (Vercel)"]
  AI --> DB
  AI --> WS
  UI -->|"REST /api/*"| API["NestJS API (Render)"]
  API --> DB
  API --> LLM["LlmService (Gemini -> Groq -> Fallback)"]
```

**Why AI is NOT a separate server:** Calling Gemini/Groq is **I/O-bound HTTPS**, not CPU-bound inference. Node's non-blocking event loop uses ~0% CPU while awaiting an LLM response, so WebSockets keep broadcasting balls in milliseconds.

---

## 3. Module 2 — Static vs. Dynamic Values (How Data Is Handled & Rendered)

| Type | Examples | Where It Lives | How It Reaches the UI |
| :--- | :--- | :--- | :--- |
| **Static / Seeded Config** | Match IDs (`demo`, `mi-csk`, `rcb-kkr`, `eng-sa`), team names, venues, 20 overs, squad lineups | `match-catalog.ts` & `prisma/seed.ts` | Inserted once into `matches` via `upsert`; read via `GET /api/matches` |
| **Environment Config** | `PORT`, `CORS_ORIGIN`, `SIMULATOR_INTERVAL_MS`, `GEMINI_*_MODEL`, `AI_COMMENTARY_MODE`, `VITE_API_URL` | Render/Vercel env dashboards (locally gitignored `.env`) | Validated by Zod (`env.validation.ts`) at backend boot; baked at build time in Vite (`import.meta.env`) |
| **Dynamic Persisted Data** | Every delivery (`seq`, runs, extras, wickets, commentary), users, predictions, chat messages, innings summaries | Supabase PostgreSQL tables | Initial load via REST (`GET /api/matches/:id`, `/balls?since=0`, `/chat`), kept fresh via `/ws` |
| **Computed (Never Redundantly Stored!)** | `totalRuns`, `wickets`, `overs` (legal balls only), `runRate`, batter `SR`, bowler `Econ`, `topScorer`, `topBowler`, leaderboard rank | Pure functions: backend `cricket.util.ts` & frontend `lib/cricket.ts` | Always derived from stored balls so the score can **never drift** from the ball-by-ball feed |
| **Client-Side Cache / UI State** | JWT token, last `seq` (`lastSeqRef`), offline scorecard snapshot (last 120 balls), active tab, alert toggle | React state/refs + `localStorage` | Enables instant `<50ms` live updates, reconnect replay (`since=lastSeq`), and **PWA offline mode** |

**Why we don't store `totalRuns` as a column on `Match`:** Storing a cached counter creates sync bugs if a ball insert retries or fails. Computing from `balls` guarantees single-source-of-truth accuracy (at 100k fans, you'd add a Redis-cached snapshot updated atomically per ball).

---

## 4. Module 4 — WebSockets & Reconnect Replay (Deep Dive)

### How it works in our code
- Native WebSockets (`@nestjs/platform-ws` + `WsAdapter`) mounted at **`/ws?matchId=<id>&since=<seq>`** (outside the `/api` global prefix).
- Clients are grouped into in-memory rooms: `Map<matchId, Set<ClientState>>`.
- Every ball sent has `"type": "ball"` and a strictly increasing integer `"seq"` (unique per match via `@@unique([matchId, seq])`).

### The Reconnect Replay Algorithm (Zero Gaps, Zero Duplicates, Zero Reordering)
When a fan loses Wi-Fi at `seq = 40` and reconnects at `seq = 45`:
1. Client sends `/ws?matchId=demo&since=40`.
2. Server immediately registers the client with **`replaying = true`**, `lastSentSeq = 40`, and an empty **`buffer = []`**.
3. Server queries PostgreSQL: `WHERE matchId = 'demo' AND seq > 40 ORDER BY seq ASC`.
4. **While that DB query is running**, if ball `#46` arrives live:
   - Server sees `client.replaying === true`, so instead of sending `#46` out of order, it pushes `#46` into `client.buffer`.
5. Server sends `#41, #42, #43, #44, #45` from Postgres, updating `lastSentSeq` to `45`.
6. Server drains `client.buffer` sorted by `seq`, **dropping any ball with `seq <= lastSentSeq`** (eliminates duplicates if `#45` was both in DB and buffer!).
7. Server flips `replaying = false`. Normal live fan-out resumes.
8. On the **frontend**, `useMatchStream.ts` also keeps `lastSeqRef` and ignores any ball with `seq <= lastSeqRef.current` (double safety!).

### Extra reliability built in
- **30-second ping/pong heartbeat** terminates dead sockets (prevents memory leaks from dropped mobile connections).
- **Exponential backoff reconnect** on frontend: `1s → 2s → 4s → 8s → max 10s`.
- **Demo loop handling:** When `demo` resets after Innings 2 (`seq === 1` while client had `lastSeq > 1`), the frontend cleanly resets its ball array and refetches match metadata.
- **Horizontal scaling (G1):** When `REDIS_URL` is configured, `RealtimeService` publishes events to Redis channel `krikbuzz:realtime` with an `instanceId` UUID so every server instance broadcasts to its own sockets without double-sending.

### Likely Interview Cross-Questions (WebSockets)
1. **Why native WebSockets (`ws`) instead of Socket.IO or polling?**
   - Automated tests connect directly with standard `ws://.../ws`; native WS has lower frame/header overhead than Socket.IO and sub-second push instead of HTTP polling latency & load.
2. **What happens if a live ball arrives *during* the replay DB query?**
   - Answered by our `replaying` flag + `buffer` + `seq <= lastSentSeq` deduplication!
3. **Why not keep all missed balls only in RAM?**
   - If the server restarts or a second instance handles the reconnect, RAM is gone. PostgreSQL is the durable source of truth (at 100k scale, you'd add a bounded Redis ring buffer in front of Postgres).
4. **What if the client disconnects before replay finishes?**
   - Before every `sendRaw`, we check `socket.readyState === 1`; `handleDisconnect` removes the client from the room & map cleanly.
5. **How do you prevent duplicate balls on the frontend?**
   - Strictly monotonic check: `if (msg.seq <= lastSeqRef.current) return;` + array check by `seq`.

---

## 5. Module 6 — AI Commentary, Grounded Q&A & Chat Moderation

### A. Non-blocking Ball Commentary (M6a)
- **Order of execution:**
  1. `SimulatorService` writes ball to Postgres.
  2. Emits `APP_EVENTS.BALL_RECORDED`.
  3. **`RealtimeService`** pushes `{ type: "ball" }` immediately (`< 1s`!).
  4. **`AiService`** runs **asynchronously** afterward, generates 1-line commentary strictly from that ball's JSON fields, saves to `balls.commentary`, and emits `APP_EVENTS.BALL_COMMENTARY_UPDATED` → WS sends `{ type: "commentary", seq, commentary }`.
- Frontend merges `commentary` onto the matching ball card by `seq` (shows a subtle shimmer until it arrives).
- **Result:** Even if Gemini/Groq hangs or returns `429`, **live scores never wait for AI.**
- **Why `AI_COMMENTARY_MODE=key_events`:** Calls LLM only on wickets and sixes on `demo` (~80% fewer calls, protects free-tier `500 req/day` Gemini limit, reads better than repetitive AI dot-ball lines!). Routine balls use varied grounded templates.

### B. Dual-Channel LLM + Groq Failover Architecture
Inside `LlmService` (`backend/src/infrastructure/llm/llm.service.ts`):
- **`match` channel** (commentary + G2 innings summaries): `gemini-3.5-flash-lite`
- **`chat` channel** (Ask the Match + chat moderation): `gemini-3.1-flash-lite`
- **Isolated `60s` `429` cooldowns:** If `match` hits rate limit, **`chat` stays 100% unaffected.**
- **3-tier failover chain per request:**
  1. Primary: Gemini (`match` or `chat` model) with timeout
  2. Secondary: **Groq (`qwen/qwen3.8-27b`, ~121ms)** via native `fetch` + `AbortSignal.timeout` (strips `<think>` blocks if emitted)
  3. Tertiary: Deterministic grounded engine (zero hallucination, never crashes!)

### C. Grounded "Ask the Match" (M6b) — Why NOT RAG?
- **How it knows which match & innings:**
  - Match ID comes from the route param (`POST /api/matches/:id/ask`, e.g. `eng-sa` vs `demo`). DB query filters strictly by `where: { matchId }`.
  - Current innings comes from `match.currentInnings`; all balls are split into `facts.innings1` and `facts.innings2` (including `scorecard`, `overByOver`, `fallOfWickets`, `recentBalls`, and `completedInningsSummaries`).
- **Why NOT RAG (vector embeddings)?**
  - A full T20 match is only ~240–260 structured rows. Vector similarity search loses exact counts and risks hallucinated numbers. Direct SQL → deterministic TS computation → JSON context injection gives **exact** stats, zero stale-index lag, and lower latency.
- **How we stop the AI from inventing stats (4 layers):**
  1. **Math is done in TypeScript, never by the LLM** (`computeScorecard`, `computeOverSummaries`, `computeFallOfWickets`).
  2. **Low temperature (`0.1`)** + strict system prompt requiring refusal if data is absent (e.g., weather, win probability, future winner, player age).
  3. **Untrusted-input framing** against prompt injection (`QUESTION:` treated strictly as data).
  4. **Deterministic fallback** handles core stat questions accurately and still strictly refuses out-of-scope queries.
- **Caching:** In-memory `/ask` cache keyed by **`${matchId}:${lastSeq}:${normalizedQuestion}`** (`10 min` TTL, max `250` entries). Repeat questions on the same ball cost **0 LLM calls** and auto-invalidate the instant the next ball lands!

### D. Fan Chat Moderation & Rate Limit (M5)
- **Rate limit:** `5 messages / 10 seconds` per user (Redis atomic `INCR` + `PEXPIRE` when enabled; in-memory sliding window locally) → returns **`HTTP 429`**.
- **2-stage moderation:**
  1. Fast regex pre-filter catches obvious severe abuse/slurs instantly (0ms, 0 tokens).
  2. LLM `chat` channel replies strictly `ALLOW` or `BLOCK` (allows normal cricket banter!).
  3. Blocked messages throw **`HTTP 422 Unprocessable Entity`** — **never saved to DB and never broadcast.**

### Likely Interview Cross-Questions (AI)
1. **How do you prevent an LLM outage or slow response from slowing the live scoreboard?**
   - Decoupled event-driven flow (`BALL_RECORDED` broadcasts first; commentary updates later via `BALL_COMMENTARY_UPDATED`), `4s`–`8s` timeouts, Groq failover, deterministic fallback.
2. **Why did you split Gemini into two models + add Groq?**
   - Free-tier quotas (`500 req/day`) are per model; isolating `match` vs `chat` prevents background events from starving interactive users, and Groq provides sub-200ms failover on `429`/`503`.
3. **Why did your AI refuse *"what is the predicted win rate?"*?**
   - Because win probability is **not** in our stored data (only ball facts and per-over runs buckets `0-5`/`6-10`/`11+`). Refusing is mandatory under M6(b) to prevent hallucinated numbers.
4. **How do you handle prompt injection in `/ask`?**
   - System instructions explicitly treat `QUESTION` as untrusted text, forbid overriding grounding rules, and temperature is `0.1`. (Next production step: post-check numeric tokens in the output against the JSON facts!)
5. **What if 1,000 fans ask *"Who is the top scorer?"* at the same second?**
   - Keyed cache `(matchId, lastSeq, normalizedQuestion)` serves 999 requests from memory in ~2ms (in multi-instance prod, move that map to Redis).

---

## 6. The 3 Official Walkthrough Questions (Ready-Made Answers)

1. **How does a reconnecting fan get missed balls?**
   > The client tracks `lastSeq` and reconnects to `/ws?matchId=<id>&since=<lastSeq>`. The server sets `replaying = true`, buffers any live balls arriving during catch-up, replays `seq > since` ordered from Postgres, drains buffered balls with `seq > lastSentSeq` to prevent duplicates/out-of-order frames, then switches back to live delivery.
2. **How do you stop the AI from inventing stats?**
   > We never ask the LLM to count balls or guess. TypeScript computes exact scorecards, over-by-over totals, and fall of wickets from Postgres first; the LLM only phrases answers from that JSON at `temperature: 0.1` with strict refusal rules for missing facts (no RAG/vector drift).
3. **What breaks first at 100,000 fans?**
   > First: **single-instance WebSocket RAM/file descriptors** and **Postgres read pressure** (every reconnecting client hitting `balls` directly). Fix: horizontally scale WS gateway pods behind a load balancer using **Redis pub/sub** (already wired in `RedisService`), serve recent balls from a **Redis ring buffer / read cache** instead of Postgres, add **read replicas + PgBouncer**, move AI commentary to a **BullMQ worker queue**, and cache `/ask` answers in Redis.

---

## 7. Quick Interview Demo Checklist (3 Minutes)
1. Open `https://krikbuzz-live-liart-five.vercel.app` in **Incognito** → show live score updating `< 1s` without login.
2. Flip the **Scoreboard `FlipCard`** → show instant computed Top Scorer / Top Bowler.
3. Open **DevTools → Network → WS** → show `type: "ball"` with incrementing `seq`, then toggle Offline/Online to demonstrate **`since=<lastSeq>` reconnect replay**.
4. Open **Ask AI** → ask `"Who is the top scorer?"` (exact live stat) and `"What will the weather be tomorrow?"` (clean refusal).
5. Open **Fan Chat** → show `422` moderation blocking an abusive message and `429` rate limit on rapid spam.
6. Log in as **Admin** → tap `W` or `6` on `AdminSimulateBar` and show instant cross-tab WS update.

---

## 8. Ongoing Q&A & Cross-Questions Log

*(As we study each module together, every question and answer we work through will be added here!)*

- **Q1: Are we using any live cricket score API?**
  - **A:** No — the hackathon spec explicitly calls for an always-live `demo` ball simulator (≥ 1 ball / 3s, looping forever). We added 3 extra seeded matches (`mi-csk`, `rcb-kkr`, `eng-sa`) using the same simulator engine for multi-match UX.
- **Q2: Should AI, backend, and frontend be deployed separately?**
  - **A:** Only **2 deployments**: static frontend on Vercel, persistent Node backend (REST + WS + simulator + outbound LLM API calls) on Render EU (close to Supabase `eu-west-1`).
- **Q3: Does AI + WebSockets on one free server slow down responses?**
  - **A:** No — outbound LLM calls are async I/O on Node's event loop, and ball commentary is decoupled via `EventEmitter2` after WS broadcast. Real latency comes from DB region distance and free-tier LLM rate limits.
- **Q4: Why did Render log `Unique constraint failed: balls_match_id_seq_key` right after deploy?**
  - **A:** Local `npm run start:dev` and Render were both ticking against the same Supabase DB simultaneously, racing on the same `seq`. Stopping local dev resolved it immediately.
- **Q5: Why did Ask AI refuse *"what is the predicted win rate and winner?"*?**
  - **A:** Working exactly as required by **M6(b)** — we don't store win probability or match-winner predictions (only per-over run buckets `0-5`, `6-10`, `11+`), so refusing prevents hallucination.
- **Q6: What do the params in `wss://krikbuzz-live-esxh.onrender.com/ws?matchId=demo&since=40` mean?**
  - **A:** `wss://` is encrypted WebSocket Secure (required on HTTPS pages like Vercel). `/ws` is the native gateway path outside `/api`. `matchId=demo` picks which room (`rooms.get(matchId)`) to subscribe to (defaults to `demo`). `since=40` is the last ball sequence number (`seq`) the client already has — the server replays every ball with `seq > 40` in ascending order before delivering live balls (defaults to `0`).
- **Q7: What events are used in the WebSocket, what triggers them, and what happens on each?**
  - **A:** Backend `EventEmitter2` events (`APP_EVENTS`) map directly to WS JSON messages:
    1. `match.ball.recorded` → `type: "ball"` (triggered by `SimulatorService.recordNextBall()` after DB insert; broadcasts ball immediately & frontend updates scoreboard + `lastSeqRef`).
    2. `match.ball.commentary_updated` → `type: "commentary"` (triggered async by `AiService` after updating `balls.commentary`; frontend patches commentary text onto matching ball by `seq`).
    3. `match.chat.message_created` → `type: "chat"` (triggered by `ChatService.postMessage()` after rate limit + moderation + DB insert; frontend appends chat message deduped by `id`).
    4. `match.over.completed` → `type: "over_completed"` (triggered by `SimulatorService` on the 6th legal ball of an over; backend `PredictionsService` scores pending predictions 10/3/0 and frontend refreshes predictions & leaderboard).
    5. `match.innings.completed` → `type: "innings_completed"` (triggered by `SimulatorService` at max overs / 10 wickets / target chased; backend `AiService` generates G2 3-highlight summary and frontend refetches match + summary).
    6. WS-only `type: "error"` (sent if replay DB query fails on connect).
    - Lifecycle events: `handleConnection` / `handleDisconnect`, 30s `ping`/`pong` heartbeat on server; `onopen`, `onmessage`, `onerror`, `onclose` on browser.
- **Q8: How is exponential backoff implemented in `useMatchStream.ts`?**
  - **A:** On `ws.onclose` / connection failure, `reconnectAttempts += 1` and `delay = Math.min(10_000, 1000 * 2 ** (reconnectAttempts - 1))` → retries at `1s, 2s, 4s, 8s`, then caps at `10s`. Resets `reconnectAttempts = 0` inside `ws.onopen`. *(Production bonus point: add random **jitter** at 100k scale to prevent a **thundering herd** on server restart.)*
- **Q9: WebSocket vs. Socket.IO — what's the difference and why did we choose native WebSocket?**
  - **A:** Native WebSocket (RFC 6455, `ws` + `@nestjs/platform-ws`) is the lightweight browser standard with minimal frame overhead and works with *any* standard WS client (including Postman & automated test runners). Socket.IO is an abstraction on top with HTTP polling fallback, custom framing, and built-in rooms/retries — it is **incompatible** with plain `new WebSocket()` clients. We chose native WS because the contract explicitly requires `/ws?matchId=&since=`, lower overhead, and full control over our buffered `seq` replay (~40 lines for rooms + heartbeat + backoff).
- **Q10: Is `since=0` the default, and does `since` go from `0` to `120` in a 20-over match?**
  - **A:** Yes, `since=0` is the default when omitted/invalid. **Important catch:** `seq` does **not** stop at `120` — `120` is only the *legal* balls in 1 innings (`20 × 6`). `seq` increments on **every** delivery (including wides and no-balls) across **both innings**, so a full T20 typically reaches `~240–270+` (and resets to `1` only when the match loops back to Innings 1). Also, the URL doesn't keep changing per ball — the browser fetches history once via REST, opens `/ws?matchId=demo&since=<currentMaxSeq>`, and only passes a new `since=<lastSeq>` when reconnecting after a drop.
- **Q11: What is the role of caching, what caches did we implement, and what problems do they solve?**
  - **A:** We have 4 targeted caches:
    1. **`/ask` in-memory cache** (`ai.service.ts`, key: `${matchId}:${lastSeq}:${normalizedQuestion}`, 10m TTL, max 250 entries) — prevents duplicate LLM calls when multiple fans ask the same question on the same ball; auto-invalidates on the next ball.
    2. **`localStorage` offline snapshot** (`lib/storage.ts`, match + last 120 balls + `lastSeq`) — keeps the scorecard readable offline (PWA bonus).
    3. **Workbox Service Worker `NetworkFirst` cache** (`vite.config.ts`, precached shell + `/api/matches` with `4s` timeout, 24h expiry) — fast repeat loads & graceful flaky-network fallback.
    4. **`lastSeqRef` cursor** — avoids re-fetching the entire ball history on reconnect and deduplicates frames.
- **Q12: How are we handling slow networks?**
  - **A:** Small delta WS messages (~300B/ball instead of polling full scorecards), delta-only reconnect replay (`since=lastSeq`), Workbox `4s` timeout + `localStorage` offline cache, LLM timeouts (`4s` commentary / `8s` Ask) with Groq failover (~120ms) & deterministic fallback, exponential backoff (`1s → 10s`), and non-blocking commentary shimmer.
- **Q13: How are we handling high traffic (now vs. 100k+ fans)?**
  - **A:** *Already built:* 1-to-many fan-out (1 ball insert + 1 commentary call serves all fans), staggered simulator intervals, Vercel edge CDN for static frontend, Supabase Session Pooler (PgBouncer), chat rate limit (`5/10s`), `/ask` cache + dual-LLM failover + `key_events` mode, and Redis pub/sub (`G1`) wired in `RedisService`. *At 100k+ fans:* enable Redis pub/sub across multiple WS instances, add a Redis ring buffer for recent balls (stop reconnecting clients from hammering Postgres), move `/ask` cache to Redis, add jitter to reconnect backoff, add Postgres read replicas, and queue AI jobs with BullMQ.
