import type { INestApplication } from '@nestjs/common';
import { Test, type TestingModule } from '@nestjs/testing';
import type { AddressInfo } from 'node:net';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import WebSocket from 'ws';
import { AppModule } from './../src/app.module.js';
import { configureApp } from './../src/config/app.setup.js';

describe('Krikbuzz Live Contract (e2e)', () => {
  let app: INestApplication<App>;
  let baseUrl: string;
  let wsBaseUrl: string;

  let fanToken: string;
  let adminToken: string;

  const uniqueSuffix = Date.now();
  const fanEmail = `contract-fan-${uniqueSuffix}@example.com`;
  const fanPassword = 'Password123!';
  const adminEmail = process.env.SEED_ADMIN_EMAIL ?? 'admin@krikbuzz.live';
  const adminPassword =
    process.env.SEED_ADMIN_PASSWORD ?? 'ChangeMeAdmin123!';

  beforeAll(async () => {
    // Disable background simulator interval during deterministic contract test
    process.env.SIMULATOR_ENABLED = 'false';

    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    configureApp(app);
    await app.listen(0);

    const address = app.getHttpServer().address() as AddressInfo;
    baseUrl = `http://127.0.0.1:${address.port}`;
    wsBaseUrl = `ws://127.0.0.1:${address.port}`;
  }, 30_000);

  afterAll(async () => {
    if (app) {
      await app.close();
    }
  });

  it('GET /api/health returns { status: "ok" }', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/health')
      .expect(200);

    expect(res.body).toEqual({ status: 'ok' });
  });

  it('POST /api/auth/signup and POST /api/auth/login return JWT token and user', async () => {
    const signupRes = await request(app.getHttpServer())
      .post('/api/auth/signup')
      .send({
        email: fanEmail,
        password: fanPassword,
        name: 'Contract Fan',
      })
      .expect(201);

    expect(typeof signupRes.body.token).toBe('string');
    expect(signupRes.body.user).toMatchObject({
      email: fanEmail,
      name: 'Contract Fan',
      role: 'fan',
    });

    const loginRes = await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ email: fanEmail, password: fanPassword })
      .expect(200);

    expect(typeof loginRes.body.token).toBe('string');
    fanToken = loginRes.body.token as string;

    await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ email: fanEmail, password: 'WrongPassword!' })
      .expect(401);

    const adminLoginRes = await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ email: adminEmail, password: adminPassword })
      .expect(200);

    expect(adminLoginRes.body.user.role).toBe('admin');
    adminToken = adminLoginRes.body.token as string;
  });

  it('GET /api/matches includes demo match', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/matches')
      .expect(200);

    expect(Array.isArray(res.body.matches)).toBe(true);
    const demo = res.body.matches.find(
      (m: { id: string }) => m.id === 'demo',
    );
    expect(demo).toBeDefined();
  });

  it('POST /api/matches/demo/simulate enforces admin role', async () => {
    await request(app.getHttpServer())
      .post('/api/matches/demo/simulate')
      .send({ count: 1 })
      .expect(401);

    await request(app.getHttpServer())
      .post('/api/matches/demo/simulate')
      .set('Authorization', `Bearer ${fanToken}`)
      .send({ count: 1 })
      .expect(403);

    await request(app.getHttpServer())
      .post('/api/matches/demo/simulate')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ count: 1 })
      .expect(200);
  });

  it('GET /api/matches/demo/balls?since=<seq> returns balls strictly after seq in order', async () => {
    const allRes = await request(app.getHttpServer())
      .get('/api/matches/demo/balls?since=0')
      .expect(200);

    expect(Array.isArray(allRes.body.balls)).toBe(true);
    const balls = allRes.body.balls as Array<{ seq: number }>;
    expect(balls.length).toBeGreaterThan(0);

    for (let i = 1; i < balls.length; i++) {
      expect(balls[i].seq).toBeGreaterThan(balls[i - 1].seq);
    }

    const lastSeq = balls[balls.length - 1].seq;
    const afterLastRes = await request(app.getHttpServer())
      .get(`/api/matches/demo/balls?since=${lastSeq}`)
      .expect(200);
    expect(Array.isArray(afterLastRes.body.balls)).toBe(true);
    for (const b of afterLastRes.body.balls as Array<{ seq: number }>) {
      expect(b.seq).toBeGreaterThan(lastSeq);
    }
  });

  it('WS /ws?matchId=demo&since=<seq> replays missed balls and streams live balls within 1s', async () => {
    const beforeRes = await request(app.getHttpServer())
      .get('/api/matches/demo/balls?since=0')
      .expect(200);
    const existing = beforeRes.body.balls as Array<{ seq: number }>;
    const lastSeq = existing[existing.length - 1]?.seq ?? 0;

    // Simulate 2 balls while disconnected
    await request(app.getHttpServer())
      .post('/api/matches/demo/simulate')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ count: 2 })
      .expect(200);

    const receivedSeqs: number[] = [];

    await new Promise<void>((resolve, reject) => {
      const ws = new WebSocket(
        `${wsBaseUrl}/ws?matchId=demo&since=${lastSeq}`,
      );
      const timeout = setTimeout(() => {
        ws.close();
        reject(
          new Error(
            `Timed out waiting for WS replay + live ball. Received seqs: ${receivedSeqs.join(', ')}`,
          ),
        );
      }, 5000);

      let triggeredLive = false;

      ws.on('message', async (raw: WebSocket.RawData) => {
        const text = Array.isArray(raw)
          ? Buffer.concat(raw).toString('utf8')
          : raw instanceof ArrayBuffer
            ? Buffer.from(raw).toString('utf8')
            : raw.toString('utf8');
        const msg = JSON.parse(text) as { type: string; seq?: number };
        if (msg.type === 'ball' && typeof msg.seq === 'number') {
          receivedSeqs.push(msg.seq);

          if (receivedSeqs.length === 2 && !triggeredLive) {
            triggeredLive = true;
            await fetch(`${baseUrl}/api/matches/demo/simulate`, {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${adminToken}`,
              },
              body: JSON.stringify({ count: 1 }),
            });
          }

          if (receivedSeqs.length >= 3) {
            clearTimeout(timeout);
            ws.close();
            resolve();
          }
        }
      });

      ws.on('error', (err) => {
        clearTimeout(timeout);
        reject(err);
      });
    });

    expect(receivedSeqs[0]).toBe(lastSeq + 1);
    expect(receivedSeqs[1]).toBe(lastSeq + 2);
    expect(receivedSeqs[2]).toBeGreaterThanOrEqual(lastSeq + 3);
  }, 20_000);

  it('POST /api/matches/demo/predictions locks duplicates and GET leaderboard works', async () => {
    const matchRes = await request(app.getHttpServer())
      .get('/api/matches/demo')
      .expect(200);

    const currentInnings = matchRes.body.currentInnings as number;
    const oversPerInnings = matchRes.body.oversPerInnings as number;
    const currentOver = matchRes.body.scorecard.currentOver as number;

    let targetInnings = currentInnings;
    let targetOver = currentOver + 2;
    if (targetOver > oversPerInnings) {
      targetInnings = currentInnings === 1 ? 2 : 1;
      targetOver = oversPerInnings;
    }

    await request(app.getHttpServer())
      .post('/api/matches/demo/predictions')
      .set('Authorization', `Bearer ${fanToken}`)
      .send({ innings: targetInnings, over: targetOver, bucket: '6-10' })
      .expect(201);

    // Duplicate prediction for same (innings, over) must fail
    const dupRes = await request(app.getHttpServer())
      .post('/api/matches/demo/predictions')
      .set('Authorization', `Bearer ${fanToken}`)
      .send({ innings: targetInnings, over: targetOver, bucket: '0-5' });

    expect([400, 409]).toContain(dupRes.status);

    const lbRes = await request(app.getHttpServer())
      .get('/api/matches/demo/leaderboard')
      .expect(200);

    expect(Array.isArray(lbRes.body.leaderboard)).toBe(true);
  });

  it('POST /api/matches/demo/chat enforces AI moderation (422) and rate limit (429)', async () => {
    // Use a dedicated fan user so rate limit bucket starts at 0
    const chatSignup = await request(app.getHttpServer())
      .post('/api/auth/signup')
      .send({
        email: `chat-fan-${uniqueSuffix}@example.com`,
        password: fanPassword,
        name: 'Chat Fan',
      })
      .expect(201);
    const chatToken = chatSignup.body.token as string;

    // 5 allowed messages within 10s (send concurrently so 10s window cannot expire)
    const allowedResponses = await Promise.all(
      [1, 2, 3, 4, 5].map((i) =>
        request(app.getHttpServer())
          .post('/api/matches/demo/chat')
          .set('Authorization', `Bearer ${chatToken}`)
          .send({ text: `Go India! Message ${i}` }),
      ),
    );
    for (const res of allowedResponses) {
      expect(res.status).toBe(201);
    }

    // 6th message within 10s -> 429
    await request(app.getHttpServer())
      .post('/api/matches/demo/chat')
      .set('Authorization', `Bearer ${chatToken}`)
      .send({ text: 'Message 6 should be rate limited' })
      .expect(429);

    // Abusive message (with fanToken whose bucket is empty) -> 422
    await request(app.getHttpServer())
      .post('/api/matches/demo/chat')
      .set('Authorization', `Bearer ${fanToken}`)
      .send({ text: 'you are an asshole' })
      .expect(422);
  }, 20_000);

  it('POST /api/matches/demo/ask returns grounded answer', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/matches/demo/ask')
      .send({ question: 'Who is the top scorer?' })
      .expect(200);

    expect(typeof res.body.answer).toBe('string');
    expect(res.body.answer.length).toBeGreaterThan(0);
  }, 20_000);
});
