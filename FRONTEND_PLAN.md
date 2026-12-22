# Krikbuzz Live — Frontend UI & Architecture Plan

**Stack:** React 19 + Vite 8 + TypeScript 6 + Tailwind CSS v4 (`@tailwindcss/vite`) + `react-router` + `lucide-react` + `zod` + `vite-plugin-pwa`  
**Target Deployment:** Vercel (must work in an Incognito window without manual intervention)  
**Workflow Rule:** One focused step at a time → verify (`npm run build` + `npm run lint`) → commit → push to `anb_office`.

---

## 1. Visual Direction & Responsive Layout

- **Design feel:** Modern, fast, mobile-first cricket match centre built to stay open throughout a live match.
- **Color accents:**
  - Brand / Live / Primary CTA: **Emerald** (`#10B981` / `#059669`)
  - Wicket alert: **Crimson** (`#EF4444` / `#DC2626`)
  - Boundary pills: **Blue / Indigo** for `4`, **Amber / Gold** for `6`
  - Extras (`Wd` / `Nb` / `B` / `Lb`): **Slate / Muted Amber**
  - Typography: **`tabular-nums`** (`font-variant-numeric: tabular-nums`) on all scores, overs, run rates, strike rates, and leaderboard points so live updates never cause horizontal jitter.
- **Mobile layout (`< 1024px`):**
  - Sticky compact **Scoreboard Header** (teams, score, overs, run rate, connection badge).
  - Scrollable active tab content.
  - Fixed **Bottom Navigation Bar** with 5 thumb-friendly tabs (`min-h-[44px]` tap targets): `Feed` · `Predict` · `Scorecard` · `Chat` · `Ask`.
- **Desktop layout (`≥ 1024px`):**
  - Top navbar + full-width **Hero Scoreboard** + **This Over** ball strip.
  - **2-column Match Centre:**
    - **Left column (~65%):** Tabbed view for `Ball-by-Ball` · `Scorecard` · `Predictions & Leaderboard` · `Summary`
    - **Right column (~35%, sticky):** Always-visible live sidebar switching between `Fan Chat` and `Ask the Match`

---

## 2. Routes / Pages (4 Routes)

| Route | Page | Purpose | Primary APIs |
| :--- | :--- | :--- | :--- |
| `/` | `MatchesPage` | Matches hub with `demo` featured at top (pulsing LIVE badge + "Open Match Centre" CTA) | `GET /api/matches` |
| `/matches/:id` | `MatchCentrePage` | Core live match experience (scoreboard, feed, scorecard, predictions, leaderboard, chat, ask, summary, admin bar) | `GET /api/matches/:id`, `WS /ws?matchId=<id>&since=<seq>` + module APIs |
| `/login` | `LoginPage` | Email/password login; redirects back to previous route (defaults to `/matches/demo`) | `POST /api/auth/login` |
| `/signup` | `SignupPage` | Fan registration (`name`, `email`, `password`), auto-login & redirect | `POST /api/auth/signup` |

> **Incognito-first viewing:** Viewing matches, live scoreboard, ball-by-ball feed, scorecard, leaderboard, and "Ask the Match" requires **no login**. Authentication is only prompted when submitting a prediction, posting in Fan Chat, or using Admin simulator controls.

---

## 3. Component Breakdown & API / WebSocket Mapping

| Component | What It Renders | Powered By (API / WS) | States Handled |
| :--- | :--- | :--- | :--- |
| `AppHeader` | Brand logo, match switcher, connection pill (`LIVE` / `Reconnecting` / `Offline`), user badge / Login link, Logout | `AuthContext` (`GET /api/auth/me` on boot), `useMatchStream` status | Guest, Fan, Admin, Reconnecting, Offline |
| `BottomNav` | Mobile bottom tab bar (`Feed`, `Predict`, `Scorecard`, `Chat`, `Ask`) | Local active tab state | Active highlight, unread dot on Chat (optional) |
| `ConnectionBadge` | Live green pulse, reconnecting amber spinner, offline slate pill + caught-up count toast | `useMatchStream`, `useOnlineStatus` | `connected`, `reconnecting`, `offline`, `replayed` |
| `ScoreboardHero` | Team names/codes, `runs/wickets`, `overs`, `RR`, `target` (innings 2), striker/non-striker & bowler, innings label | `GET /api/matches/:id` + live `WS type: "ball"` recalculation | Loading skeleton, Wicket flash, Innings break, Offline cached banner |
| `ThisOverStrip` | Horizontal chip strip of current over's balls (`0`, `1`, `2`, `4`, `6`, `W`, `Wd`, `Nb`) | Derived from live ball list for current innings & over | Empty ("New over starting"), Highlight latest ball |
| `BallFeed` | Reverse-chronological ball-by-ball feed (`seq`, `over.ball`, run/wicket badge, batter vs bowler, **async 1-line AI commentary**) | `GET /api/matches/:id/balls?since=0` + `WS type: "ball"` + `WS type: "commentary"` (merges by `seq`) | Empty ("Waiting for first ball…"), New ball entry animation, Commentary shimmer until received |
| `ScorecardPanel` | Full batting table (`R`, `B`, `4s`, `6s`, `SR`, out/not out) + bowling table (`O`, `R`, `W`, `Econ`) + Extras breakdown | Derived client-side via `lib/cricket.ts` (mirrors backend `cricket.util.ts`) | Loading, No balls yet |
| `PredictionPanel` | Selector for open over + 3 large tap buttons (`0-5`, `6-10`, `11+`), locked indicator once over starts, personal prediction history with `10` / `3` / `0` pts | `POST /api/matches/:id/predictions`, `GET /api/matches/:id/predictions/me`, `WS type: "over_completed"` (auto-refresh) | Guest CTA to login, Over locked (`409`), Duplicate (`409`), Pending vs Scored |
| `LeaderboardPanel` | Ranked fans (`rank`, `name`, `points`, exact hits `10`, adjacent hits `3`) | `GET /api/matches/:id/leaderboard` (refreshes on `over_completed` + manual refresh) | Loading, Empty ("No scored predictions yet"), Highlights logged-in fan |
| `FanChatPanel` | Realtime message stream, sender name, input box (`500` char counter), **friendly `429` cooldown countdown** & **`422` moderation alert** | `GET /api/matches/:id/chat`, `POST /api/matches/:id/chat`, `WS type: "chat"` | Guest read-only + login prompt, Empty, `429` rate limit, `422` blocked, Error |
| `AskMatchPanel` | Grounded Q&A thread, quick chips (*"Top scorer?"*, *"Current run rate?"*, *"Top bowler?"*, *"Weather tomorrow?"*), **Bonus: Voice mic button** | `POST /api/matches/:id/ask`, `useVoiceInput` (Web Speech API) | Loading indicator, Refusal styling, Error retry, Mic unsupported fallback |
| `InningsSummaryCard` | G2 AI innings summary + **3 factual highlights** when an innings finishes | `GET /api/matches/:id/summary`, `WS type: "innings_completed"` (triggers refetch) | Hidden/empty state until innings 1 finishes |
| `AdminSimulateBar` | Admin-only strip (`user.role === 'admin'`): `+1 Ball`, `FOUR`, `SIX`, `WIDE`, `WICKET` triggers | `POST /api/matches/:id/simulate` | Disabled while in-flight, Error toast |

---

## 4. Realtime, Reconnect Replay & Offline Caching

### `useMatchStream(matchId)`
1. Loads initial match detail (`GET /api/matches/:id`) + full current ball list (`GET /api/matches/:id/balls?since=0`) so the screen renders immediately even if WS takes a moment.
2. Stores the highest received `seq` in `lastSeqRef`.
3. Opens native `WebSocket` to `${WS_URL}/ws?matchId=<id>&since=<lastSeqRef.current>`.
4. Incoming event handling:
   - `type: "ball"` → ignore if `seq <= lastSeqRef.current` (strict dedup!), otherwise update `lastSeqRef`, append/sort ball, update scorecard immediately in `< 50ms`.
   - `type: "commentary"` → patch `commentary` text onto the matching ball by `seq`.
   - `type: "chat"` → append message (dedup by `id`).
   - `type: "over_completed"` → trigger refresh of `predictions/me` and `leaderboard`.
   - `type: "innings_completed"` → trigger refresh of `summary` and match detail (`target`, `currentInnings`).
5. On disconnect → reconnect with exponential backoff (`1s → 2s → 4s → max 10s`), passing the latest `since=<lastSeqRef.current>` so every missed ball replays in order before live ones.
6. Displays a transient toast on reconnect catch-up (e.g., *"Synced 4 missed balls"*).
7. Caches the latest match snapshot & balls in `localStorage` so if the user goes offline, the **PWA offline scorecard** still renders with an *"Offline — showing cached score"* banner.

---

## 5. Planned `frontend/src/` Folder Structure

```text
frontend/
├── .env.example                  # VITE_API_URL, optional VITE_WS_URL
├── vite.config.ts                # React + @tailwindcss/vite + vite-plugin-pwa
└── src/
    ├── main.tsx
    ├── App.tsx                   # BrowserRouter + AuthProvider + ToastProvider
    ├── index.css                 # Tailwind v4 @import + theme tokens + tabular-nums
    ├── lib/
    │   ├── config.ts             # Derives API_URL and WS_URL cleanly from env
    │   ├── api.ts                # Typed fetch wrapper + ApiError (preserves HTTP status)
    │   ├── cricket.ts            # Pure client scorecard calculator (mirrors backend)
    │   ├── storage.ts            # Token + offline scorecard cache helpers
    │   └── types.ts              # Shared API & WS message types
    ├── context/
    │   └── AuthContext.tsx       # JWT persistence, GET /api/auth/me, login/signup/logout
    ├── hooks/
    │   ├── useMatchStream.ts     # Native WS hub + reconnect replay + offline cache
    │   ├── useOnlineStatus.ts    # Browser online/offline state
    │   └── useVoiceInput.ts      # Bonus: Web Speech API microphone input
    ├── components/
    │   ├── layout/               # AppHeader, BottomNav, ConnectionBadge
    │   ├── match/                # ScoreboardHero, ThisOverStrip, BallFeed, ScorecardPanel, InningsSummaryCard
    │   ├── predictions/          # PredictionPanel, LeaderboardPanel
    │   ├── chat/                 # FanChatPanel
    │   ├── ai/                   # AskMatchPanel
    │   ├── admin/                # AdminSimulateBar
    │   └── ui/                   # Button, Card, Badge, Skeleton, EmptyState, Toast
    └── pages/
        ├── MatchesPage.tsx       # /
        ├── MatchCentrePage.tsx   # /matches/:id
        ├── LoginPage.tsx         # /login
        └── SignupPage.tsx        # /signup
```

---

## 6. Environment Variables (`frontend/.env.example`)

```env
VITE_API_URL=http://localhost:3000/api
# Optional — auto-derived from VITE_API_URL if omitted (http->ws, https->wss, /api -> /ws)
VITE_WS_URL=ws://localhost:3000/ws
```

---

## 7. Accessibility & Product Quality Checklist (M7)

- Semantic HTML (`<header>`, `<main>`, `<nav>`, `<button>`, `<label htmlFor>`).
- Accessible tabs (`role="tablist"`, `role="tab"`, `aria-selected`, keyboard navigation).
- `aria-live="polite"` score/wicket announcer for screen readers.
- Color contrast `≥ 4.5:1`, visible focus rings (`focus-visible:ring-2`).
- Minimum `44px × 44px` tap targets on mobile buttons and bottom nav items.
- Dedicated **loading skeletons**, **empty states**, and **retryable error states** for every section.
- Respects `prefers-reduced-motion` on pulse/flash animations.

---

## 8. Step-by-Step Build Plan (Each Step → Verify → Push to `anb_office`)

1. **Step 1 — Frontend Foundation:** Configure Tailwind v4 (`vite.config.ts`, `index.css`, `index.html`), `frontend/.env.example`, `lib/` (`config`, `types`, `api`, `storage`, `cricket`), and `AuthContext`.
2. **Step 2 — UI Primitives, Layout & Auth Pages:** `components/ui/*`, `AppHeader`, `BottomNav`, `ConnectionBadge`, `MatchesPage`, `LoginPage`, `SignupPage`.
3. **Step 3 — Live Match Core:** `useMatchStream` (WS + reconnect replay + offline cache), `ScoreboardHero`, `ThisOverStrip`, `BallFeed`, `ScorecardPanel`, `MatchCentrePage` shell.
4. **Step 4 — Engagement Features:** `PredictionPanel`, `LeaderboardPanel`, `FanChatPanel` (with `429` cooldown & `422` moderation alert UX).
5. **Step 5 — AI & Admin Features:** `AskMatchPanel` (+ Bonus Voice input via `useVoiceInput`), `InningsSummaryCard`, `AdminSimulateBar`.
6. **Step 6 — PWA Bonus & Final Polish:** `vite-plugin-pwa` manifest/service worker for offline scorecard, accessibility audit, mobile responsive pass, and final build check.

---

## 9. Design Decisions to Confirm Before Starting Step 1

- **Theme:** Dark stadium theme *(default)* vs. Light Cricbuzz-style vs. Dark default + light/dark toggle.
- **Root route `/`:** Matches hub (`MatchesPage`) with `demo` pinned vs. redirect directly to `/matches/demo`.
- **Bonus scope:** PWA offline scorecard + Voice "Ask the match" (skip browser Web Push for now unless time remains).
