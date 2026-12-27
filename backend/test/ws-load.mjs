import 'dotenv/config';
import WebSocket from 'ws';

const BASE_URL = (process.env.BASE_URL ?? 'http://localhost:3000').replace(
  /\/$/,
  '',
);
const WS_BASE_URL = BASE_URL.replace(/^http/, 'ws');
const ADMIN_EMAIL = process.env.SEED_ADMIN_EMAIL ?? 'admin@krikbuzz.live';
const ADMIN_PASSWORD =
  process.env.SEED_ADMIN_PASSWORD ?? 'ChangeMeAdmin123!';
const CLIENT_COUNT = Number(process.env.WS_CLIENTS ?? 50);

async function api(path, options = {}) {
  const res = await fetch(`${BASE_URL}${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...options.headers,
    },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(`${options.method ?? 'GET'} ${path} -> ${res.status}: ${JSON.stringify(data)}`);
  }
  return data;
}

function openClient(since) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(`${WS_BASE_URL}/ws?matchId=demo&since=${since}`);
    const received = [];
    const timeout = setTimeout(() => {
      reject(new Error('WS connection timed out'));
    }, 10_000);

    ws.on('open', () => {
      clearTimeout(timeout);
      resolve({ ws, received });
    });

    ws.on('message', (raw) => {
      try {
        let text = '';
        if (typeof raw === 'string') {
          text = raw;
        } else if (Buffer.isBuffer(raw)) {
          text = raw.toString('utf8');
        } else if (Array.isArray(raw)) {
          text = Buffer.concat(raw).toString('utf8');
        } else {
          text = Buffer.from(raw).toString('utf8');
        }
        const msg = JSON.parse(text);
        if (msg.type === 'ball' && typeof msg.seq === 'number') {
          received.push({ seq: msg.seq, at: Date.now() });
        }
      } catch {
        // ignore non-JSON
      }
    });

    ws.on('error', (err) => {
      clearTimeout(timeout);
      reject(err);
    });
  });
}

async function waitFor(predicate, timeoutMs, label) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    if (predicate()) return;
    await new Promise((r) => setTimeout(r, 25));
  }
  throw new Error(`Timed out after ${timeoutMs}ms waiting for: ${label}`);
}

async function main() {
  console.log(`Target: ${BASE_URL} | Clients: ${CLIENT_COUNT}`);

  const health = await api('/api/health');
  if (health.status !== 'ok') {
    throw new Error(`Unexpected /api/health response: ${JSON.stringify(health)}`);
  }

  const login = await api('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email: ADMIN_EMAIL, password: ADMIN_PASSWORD }),
  });
  const adminToken = login.token;

  const { balls } = await api('/api/matches/demo/balls?since=0');
  const startSeq = balls.length > 0 ? balls[balls.length - 1].seq : 0;
  console.log(`Current demo match seq: ${startSeq}`);

  console.log(`Connecting ${CLIENT_COUNT} concurrent WebSocket clients...`);
  const clients = await Promise.all(
    Array.from({ length: CLIENT_COUNT }, () => openClient(startSeq)),
  );
  console.log(`All ${CLIENT_COUNT} clients connected.`);

  // 1. Fan-out latency test (< 1000ms from ball emission to all 50 WS clients)
  const simOne = await api('/api/matches/demo/simulate', {
    method: 'POST',
    headers: { Authorization: `Bearer ${adminToken}` },
    body: JSON.stringify({ count: 1 }),
  });
  const emittedBall = simOne.balls[0];
  const expectedSeq = emittedBall.seq;
  const emittedAt = Date.parse(emittedBall.createdAt);

  await waitFor(
    () =>
      clients.every((c) => c.received.some((m) => m.seq === expectedSeq)),
    5000,
    `all ${CLIENT_COUNT} clients to receive seq ${expectedSeq}`,
  );

  const receiveTimes = clients.map(
    (c) => c.received.find((m) => m.seq === expectedSeq).at,
  );
  const spreadMs = Math.max(...receiveTimes) - Math.min(...receiveTimes);
  const serverToClientLatencies = receiveTimes.map((t) =>
    Math.max(0, t - emittedAt),
  );
  const maxLatency = Math.max(...serverToClientLatencies);
  const avgLatency = Math.round(
    serverToClientLatencies.reduce((a, b) => a + b, 0) /
      serverToClientLatencies.length,
  );
  console.log(
    `Fan-out seq ${expectedSeq}: avg=${avgLatency}ms, max=${maxLatency}ms, 50-client spread=${spreadMs}ms`,
  );
  if (spreadMs > 1000) {
    throw new Error(`50-client WS spread exceeded 1000ms (${spreadMs}ms)`);
  }

  // 2. Reconnect replay test (disconnect 10 clients, simulate 3 balls, reconnect)
  const replayCount = Math.min(10, clients.length);
  for (let i = 0; i < replayCount; i++) {
    clients[i].ws.close();
  }

  const simThree = await api('/api/matches/demo/simulate', {
    method: 'POST',
    headers: { Authorization: `Bearer ${adminToken}` },
    body: JSON.stringify({ count: 3 }),
  });

  const missedSeqs = simThree.balls.map((b) => b.seq);
  const reconnected = await Promise.all(
    Array.from({ length: replayCount }, () => openClient(expectedSeq)),
  );

  await waitFor(
    () =>
      reconnected.every((c) =>
        missedSeqs.every((s) => c.received.some((m) => m.seq === s)),
      ),
    5000,
    'reconnected clients to replay all 3 missed balls',
  );

  for (const c of reconnected) {
    const seqs = c.received.map((m) => m.seq);
    for (let i = 1; i < seqs.length; i++) {
      if (seqs[i] <= seqs[i - 1]) {
        throw new Error(`Replay order/duplicate error: ${seqs.join(',')}`);
      }
    }
    for (const s of missedSeqs) {
      if (!seqs.includes(s)) {
        throw new Error(
          `Missing replayed seq ${s}. Got: ${seqs.join(',')}`,
        );
      }
    }
  }
  console.log(
    `Reconnect replay verified on ${replayCount} clients: [${missedSeqs.join(', ')}] in exact order with 0 duplicates.`,
  );

  for (const c of clients) c.ws.close();
  for (const c of reconnected) c.ws.close();
  console.log('PASS: 50-client WS fan-out & reconnect replay succeeded.');
}

main().catch((err) => {
  console.error('FAIL:', err);
  process.exit(1);
});
