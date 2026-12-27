# Krikbuzz Live — Architecture & Engineering Design

## 1. System Architecture Diagram

```mermaid
flowchart LR
    Client["Mobile-First React PWA\n(Vercel)"] -->|HTTPS REST + Bearer JWT| API["NestJS API\n(Auth, Matches, Predictions, Chat, Ask)"]
    Client <-->|Native WebSocket /ws?matchId=...&since=...| Hub["NestJS WS Gateway\n(@nestjs/platform-ws)"]

    Sim["Ball Simulator Loop\n(Every 3s for demo match)"] -->|Per-Match Mutex + Persist| DB[("PostgreSQL\n(Prisma ORM)")]
    API <--> DB
    Hub -->|Replay seq > since| DB

    Sim -->|EventEmitter2| Hub
    Sim -->|Async Non-Blocking| AI["LLM Service\n(Gemini + Groq Failover)"]
    API -->|Moderation & Grounded Q&A| AI

    Hub <-->|G1 Pub/Sub| Redis[("Redis\n(Pub/Sub + Rate Limit)")]
    API <-->|Sliding Window 5/10s| Redis
```

---

## 2. Data Model (PostgreSQL / Prisma)

Defined in [`backend/prisma/schema.prisma`](backend/prisma/schema.prisma):

| Table | Key Columns | Constraints & Indexes |
| :--- | :--- | :--- |
| **`users`** | `id`, `email`, `password_hash`, `name`, `role` (`fan` \| `admin`) | `UNIQUE(email)` |
| **`matches`** | `id` (e.g. `demo`), `title`, `team_a`, `team_b`, `status`, `overs_per_innings`, `current_innings`, `batting_team`, `bowling_team`, `target` | Primary key `id` |
| **`balls`** | `id`, `match_id`, `seq`, `innings`, `over`, `ball_in_over`, `batter`, `non_striker`, `bowler`, `runs_off_bat`, `extras`, `total_runs`, `extra_type`, `is_legal`, `is_wicket`, `commentary` | `UNIQUE(match_id, seq)`, `INDEX(match_id, innings, over)` |
| **`predictions`** | `id`, `user_id`, `match_id`, `innings`, `over`, `bucket` (`0-5` \| `6-10` \| `11+`), `points_awarded`, `scored_at` | `UNIQUE(user_id, match_id, innings, over)` — prevents double predictions |
| **`chat_messages`** | `id`, `match_id`, `user_id`, `text`, `created_at` | `INDEX(match_id, created_at)` |
| **`innings_summaries`** | `id`, `match_id`, `innings`, `highlights` (JSON), `summary_text` | `UNIQUE(match_id, innings)` |

---

## 3. Core Walkthrough Mechanisms

### A. How a Reconnecting Fan Gets Missed Balls Without Gaps or Duplicates
1. The React client (`useMatchStream`) tracks `lastSeq` in memory and in `localStorage`.
2. On reconnect, it opens `WS /ws?matchId=<id>&since=<lastSeq>`.
3. In `RealtimeService.registerClient`, the server:
   * Immediately registers the socket in the match room with `replaying = true` and a per-client `buffer = []`.
   * Any live balls emitted *while* the DB query is in flight are pushed into `buffer` instead of being sent out of order.
   * Queries `SELECT * FROM balls WHERE match_id = $1 AND seq > $2 ORDER BY seq ASC` and streams all missed balls in order, updating `lastSentSeq`.
   * Flushes `buffer` (dropping any message with `seq <= lastSentSeq` to prevent duplicates), sets `replaying = false`, and switches to direct live forwarding.

### B. How We Stop the AI from Inventing Stats
* **Ball Commentary:** `AiService` receives *only* the single `BallEventPayload` JSON (batter, bowler, runs, extras, wicket) and runs asynchronously after the WebSocket broadcast so it never blocks the `< 1s` score update.
* **Ask the Match:** `AiService.askMatch` first queries PostgreSQL and computes exact batting, bowling, extras, and recent-ball aggregations via `computeScorecard`. That structured JSON snapshot is injected as the *only* source of truth with a strict system prompt instructing the model to refuse any question that cannot be answered from the provided data. If the LLM is unavailable, a deterministic rule-based responder answers directly from the computed stats.

### C. What Breaks First at 100,000 Fans (and How to Scale)
1. **First Bottleneck — Single-Node WebSocket Fan-Out & Event Loop Saturation:**
   Holding 100k open TCP/WS sockets on one Node.js process hits OS file-descriptor limits and saturates the single-threaded event loop serializing JSON 100k times every 3 seconds.
   * **Mitigation:** Run multiple stateless WS gateway instances behind a load balancer using **Redis Pub/Sub** (already implemented in `RealtimeService` when `REDIS_URL` is set) and pre-serialize the outgoing JSON string once per room per ball.
2. **Second Bottleneck — Reconnect Storms ("Thundering Herd") on PostgreSQL:**
   If 100k mobile clients drop on a brief network blip and reconnect simultaneously with `?since=<seq>`, 100k concurrent `SELECT ... FROM balls WHERE seq > ...` queries will exhaust the Postgres connection pool.
   * **Mitigation:** Cache the last ~200 balls per match in **Redis** (or an in-memory ring buffer on each WS node) so 99%+ of reconnect replays are served from memory without touching Postgres, backed by PgBouncer and read replicas for deep history.

---

## 4. Key Trade-Offs

* **Native `ws` (`@nestjs/platform-ws`) vs. Socket.IO:** Chose native `ws` to satisfy the exact `/ws?matchId=<id>&since=<seq>` contract without Socket.IO handshake overhead, trading away Socket.IO's built-in rooms/ack sugar (implemented cleanly in `RealtimeService`).
* **Per-Match Async Mutex + `P2002` Retry vs. Distributed Lock:** `SimulatorService` serializes ball creation per `matchId` in-process and retries on `balls_match_id_seq_key` collisions. Simple and zero-dependency for a single simulator leader; if running multiple simulator workers in production, a Redis/Postgres advisory lock would elect a single simulator leader.
* **PostgreSQL + Prisma vs. MongoDB:** Relational `UNIQUE` constraints (`(match_id, seq)` and `(user_id, match_id, innings, over)`) enforce data integrity and double-prediction prevention at the database level.
