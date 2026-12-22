# Krikbuzz Live — India AI Open (Round 2) Project Plan

**Repository:** `https://github.com/AnbCrafts/Krikbuzz-live.git`  
**Deadline:** Sunday, 27 Dec, 11:59 PM IST  
**Live Deployment Requirement:** Must work in an incognito window without manual intervention and stay up until 31 Jan.

---

## 1. Problem Statement & Official Requirements (India AI Open Round 2)

### Overview
India watches cricket on its phone. When a match is on, millions of fans open the same screen at the same second: the score must update in under a second for everyone, a fan who loses network must catch up without missing a ball, and the app should feel alive with commentary, predictions and chat. Build **Krikbuzz Live**: a real-time match centre that any fan would keep open through a match.

### Architecture Expected
* **Web client (mobile-first):** Live scoreboard, ball-by-ball feed, predictions, leaderboard, fan chat, and "Ask the match".
* **API & WebSocket Hub:** API (auth, matches, predictions, chat, ask) and a WebSocket hub that fans out every ball to every connected fan.
* **Ball Simulator:** Drives an always-live demo match with id `demo`, at least one ball every 3 seconds, looping forever.
* **Persistent Storage:** Users, balls, predictions, and chat.
* **LLM Integration:** Commentary, Q&A, and chat moderation (Gemini, Groq, OpenRouter, Bedrock, etc.).

### Required Contract (Automated Tests)
* `GET /api/health` → `{ "status": "ok" }`
* `POST /api/auth/signup` `{email, password, name}` → `{ "token": "...", "user": {...} }`
* `POST /api/auth/login` `{email, password}` → `{ "token": "...", "user": {...} }` (Bearer token auth)
* `GET /api/matches`
* `GET /api/matches/:id/balls?since=<seq>` → `{ "balls": [...] }` (every ball after `seq`)
* `WebSocket` at `/ws?matchId=<id>&since=<seq>` — every ball is a JSON message with `"type": "ball"` and an increasing integer `"seq"`
* `POST /api/matches/:id/predictions` `{innings, over, bucket}` with `bucket`: `"0-5"`, `"6-10"`, or `"11+"`
* `GET /api/matches/:id/leaderboard`
* `POST /api/matches/:id/chat` `{text}`
* `POST /api/matches/:id/ask` `{question}` → `{ "answer": "..." }`
* `POST /api/matches/:id/simulate` (admin only)

### Core Requirements
#### Mandatory
* **M1 Auth and roles:** Sign up and log in; roles `fan` and `admin` enforced on the server.
* **M2 Live feed:** Every delivery stored with a sequence number; scoreboard with runs, wickets, overs (legal balls only), and run rate, correct to the ball.
* **M3 Realtime:** WebSocket fan-out to every fan of a match within 1 second; a reconnecting client sends its last `seq` and gets every missed ball, in order, before live ones.
* **M4 Predictions:** Before each over, fans predict the runs bucket for the next over. Locked when the over starts, one prediction per fan per over, scored after the over (`10` for the right bucket, `3` for the adjacent bucket), live leaderboard.
* **M5 Fan chat:** Realtime chat per match, rate limit (`5` messages per `10` seconds), and AI moderation that blocks abuse (`HTTP 422`).
* **M6 AI:**
  * *(a)* One line of AI commentary for every ball, generated from the ball data only and never blocking the live feed.
  * *(b)* "Ask the match" answers questions like "who is the top scorer?" from stored data only, never inventing a number, and refusing what the data can't answer.
* **M7 Product quality:** Responsive mobile UI, loading, empty and error states, keyboard and screen-reader basics.

#### Good to Have
* **G1:** Scale the WebSocket hub across 2 instances with Redis pub/sub.
* **G2:** An AI innings summary with 3 highlights when an innings ends.

#### Bonus
* Push notifications for wickets.
* A PWA that works offline for the scorecard.
* Voice "Ask the match".

---

## 2. Evaluation Checklist & Walkthrough Questions

| Area | What Evaluators Look For | Points |
| :--- | :--- | :---: |
| Auth and roles | Secure auth, roles on the server | 10 |
| Live feed and data model | Sequenced balls, replay, correct scorecard | 12 |
| Realtime | 50 clients on live link, every ball to every client within 1s; reconnect replay | 20 |
| Predictions and leaderboard | Locking, scoring, no double predictions | 15 |
| Fan chat | Realtime, rate limit, AI moderation | 10 |
| AI features | Grounded commentary and answers, guardrails | 18 |
| Engineering | Contract tests, unit tests, docs, commits, UX | 15 |
| Bonus | Any bonus feature, working live | +30 |

**Walkthrough will ask about:**
1. How a reconnecting fan gets missed balls.
2. How you stop the AI from inventing stats.
3. What breaks first at 100,000 fans.

**Submission Checklist:**
* Public repo created after 21 Dec, 12 AM, with commits across multiple days.
* No secrets in the repo or its history.
* Live link works in an incognito window and stays up until 31 Jan.
* `README.md`: setup, `.env.example`, test logins, feature status, AI usage log.
* `ARCHITECTURE.md`: diagram, data model, trade-offs.
* Required endpoints and names kept exact.

---

## 3. Selected Tech Stack

* **Frontend:** React + Vite + TypeScript + Tailwind CSS (mobile-first SPA + PWA via `vite-plugin-pwa`), deployed on **Vercel**.
* **Backend & WebSocket Hub:** NestJS + TypeScript + `@nestjs/platform-ws` (`WsAdapter` for native WebSockets at `/ws`), deployed on **Railway** / **Fly.io** / always-on **Render**.
* **Database:** PostgreSQL (Neon or Supabase) + Prisma ORM.
* **Cache / PubSub:** Redis (Upstash) for rate limiting and G1 multi-instance WS scaling.
* **LLM:** Gemini (`gemini-2.5-flash`) or Groq (`llama-3.1-8b-instant`).

---

## 4. Current Progress

- [x] Created & linked public GitHub repository (`AnbCrafts/Krikbuzz-live`)
- [x] Scaffolded `backend/` with NestJS (`@nestjs/cli`)
- [x] Scaffolded `frontend/` with React + Vite + TypeScript
- [x] Configured root `.gitignore` (protecting `.env` and `node_modules/`)
- [x] Documented requirements, tech stack, and 4-day plan in `PROJECT_PLAN.md`
- [ ] Install NestJS WS/Auth/Prisma packages & define PostgreSQL schema
- [ ] Implement Auth (`fan` / `admin`) & `/api/health`
- [ ] Implement `demo` match ball simulator & cricket scorecard math
- [ ] Implement `/ws` native WebSocket hub with reconnect replay
- [ ] Implement Predictions, Leaderboard, Chat (rate limit + AI moderation), and Ask the Match
- [ ] Build mobile-first React UI + Bonus features (PWA offline scorecard, Voice Ask)
- [ ] Write contract tests, unit tests, `README.md`, `ARCHITECTURE.md`, and deploy

---

## 5. 4-Day Execution Plan

### Day 1 — Foundation, Auth, DB & Simulator
* Set up PostgreSQL + Prisma schema (`User`, `Match`, `Ball`, `Prediction`, `ChatMessage`).
* Implement `GET /api/health`, `POST /api/auth/signup`, `POST /api/auth/login`, and JWT + role guards (`fan`, `admin`).
* Build the always-live `demo` ball simulator (≥ 1 ball every 3s, looping forever, accurate legal-ball overs & run rate) + admin `POST /api/matches/:id/simulate`.
* Commit & push Day 1 progress.

### Day 2 — WebSocket Hub, Reconnect Replay & Predictions
* Configure `@nestjs/platform-ws` (`WsAdapter`) at `/ws?matchId=<id>&since=<seq>`.
* Implement `GET /api/matches` and `GET /api/matches/:id/balls?since=<seq>`.
* Implement buffered reconnect replay (`seq > since` in order before live balls, zero gaps/duplicates) and verify with a 50-client load test script.
* Implement `POST /api/matches/:id/predictions` (over locking, unique constraint, automatic over-end scoring: 10 pts exact / 3 pts adjacent) and `GET /api/matches/:id/leaderboard`.
* Commit & push Day 2 progress.

### Day 3 — AI Features, Fan Chat & Mobile-First UI
* Integrate LLM for:
  * Non-blocking 1-line commentary per ball (generated asynchronously after WS broadcast).
  * `POST /api/matches/:id/chat` with 5 msgs / 10s rate limit + `HTTP 422` AI abuse moderation.
  * `POST /api/matches/:id/ask` grounded strictly in computed DB stats (refuses unanswerable questions).
* Build React + Tailwind mobile-first UI: Live Scoreboard, Ball-by-Ball Feed, Predictions, Leaderboard, Fan Chat, Ask the Match, loading/empty/error states, and accessibility basics.
* Commit & push Day 3 progress.

### Day 4 — Bonus Features, Tests, Docs & Deployment
* Add Bonus / Good-to-have features: PWA offline scorecard, Voice "Ask the match", and G2 AI innings summary (3 highlights).
* Add contract tests for all required endpoints + unit tests for cricket math and prediction scoring.
* Deploy Backend (Railway/Fly.io) and Frontend (Vercel); verify full flow in an Incognito window.
* Finalize `README.md` (with `.env.example`, test logins, AI usage log) and `ARCHITECTURE.md` (diagram, data model, 100k-fan scaling trade-offs).
* Final commit, push & submit.
