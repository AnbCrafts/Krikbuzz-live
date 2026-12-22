# Postman Testing Guide — Krikbuzz Live API

## 1. Start the backend
```powershell
Set-Location backend
npm run start:dev
```
Wait for: `Krikbuzz Live backend listening on http://localhost:3000/api`

## 2. Import the collection in Postman
1. Open Postman → **Import** → select [`Krikbuzz-Live.postman_collection.json`](./Krikbuzz-Live.postman_collection.json).
2. Click the collection → **Run** → **Run Krikbuzz Live API**.
   - Folder order is already set up so `Admin Login` saves `adminToken`, `Fan Signup` creates a fresh fan & saves `fanToken`, and `GET /api/matches/:id` computes an open over (`nextOpenOver`) for prediction tests.
   - All happy paths **and** validation/auth/RBAC/lock/moderation assertions run automatically.

## 3. Manual Checks Not in Collection Runner
- **Chat rate limit (`429`):** Send `Post Clean Chat Message` **6 times within 10 seconds** — the 6th call returns `429 Too Many Requests`.
- **WebSocket & reconnect replay (`/ws`):**
  1. In Postman click **New → WebSocket**.
  2. Connect to `ws://localhost:3000/ws?matchId=demo&since=0`.
  3. Watch live JSON messages with `"type": "ball"` and increasing `"seq"` (plus `"type": "commentary"` arriving asynchronously after each ball!).
  4. Disconnect, wait ~10 seconds (3–4 balls), then reconnect with `ws://localhost:3000/ws?matchId=demo&since=<last_seq>` — verify every missed ball replays in order with zero gaps or duplicates.

## 4. Environment / Base URL
To test against your deployed backend later, just change the collection variable `baseUrl` from `http://localhost:3000` to your deployed URL (no trailing slash).
