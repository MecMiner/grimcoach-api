import 'dotenv/config';
import assert from 'node:assert/strict';
import type { Server } from 'node:http';
import test, { after, before } from 'node:test';
import mongoose from 'mongoose';

// Configura variáveis de ambiente ANTES de importar dinamicamente env/app (evita hoisting ESM)
const TEST_DB_NAME = `grimcoach_test_${Date.now()}`;
process.env.NODE_ENV = 'test';
process.env.MONGO_DB_NAME = TEST_DB_NAME;
process.env.WEBHOOK_SECRET = 'test-webhook-secret-12345';
process.env.INTERNAL_API_KEY = 'test-internal-api-key-12345';
process.env.PUBLIC_MEDIA_BASE_URL = 'https://cdn.grimcoach.com/static';

const { default: app } = await import('../src/app.js');
const { connectDatabase, disconnectDatabase } = await import('../src/config/database.js');
const {
  getSharedFaceSamplesCollection,
  getSharedPackMetadataCollection,
} = await import('../src/models/SharedMediaModels.js');

let server: Server | undefined;
let baseUrl = '';

async function requestJson(
  path: string,
  options: {
    method?: string;
    token?: string;
    headers?: Record<string, string>;
    body?: unknown;
  } = {}
) {
  const headers: Record<string, string> = {
    Accept: 'application/json',
    ...(options.headers ?? {}),
  };
  if (options.token) {
    headers.Authorization = `Bearer ${options.token}`;
  }
  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }

  const res = await fetch(`${baseUrl}${path}`, {
    method: options.method ?? 'GET',
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });

  const text = await res.text();
  const data = text ? JSON.parse(text) : null;
  return { status: res.status, headers: res.headers, data };
}

before(async () => {
  await connectDatabase();

  // Trava de segurança: nunca executar testes de integração fora de um banco grimcoach_test_*
  assert.ok(
    mongoose.connection.name.startsWith('grimcoach_test_'),
    `Banco inesperado nos testes: ${mongoose.connection.name}`
  );

  await getSharedPackMetadataCollection().insertOne({
    _id: 'expressionImages',
    packVersion: 3,
    updatedAt: new Date(),
  });

  await getSharedFaceSamplesCollection().insertMany([
    {
      captureId: 'face_test_alegria_01',
      id_face: 'face_test_alegria_01',
      emotionLabel: 'alegria',
      emocao_final: 'alegria',
      difficultyLevel: 'nivel1',
      nivel_final: 'apice',
      intensity: 'high',
      participantCode: 'VOL-TEST0001',
      participantAgeGroup: 'child',
      storageKey: 'faces/face_test_alegria_01.webp',
      thumbnailStorageKey: 'faces/thumbs/face_test_alegria_01_thumb.webp',
      sha256: 'a3f5c8d9e1000001',
      sizeBytes: 42180,
      version: 3,
      aprovado_para_app: true,
      desativada: false,
      reviewStatus: 'approved',
      updatedAt: new Date(),
    },
    {
      id_face: 'face_test_supresa_legacy',
      emocao_final: 'supresa',
      nivel_final: 'minima',
      url: 'http://localhost:8000/static/faces/face_test_supresa_legacy.png',
      aprovado_para_app: true,
      criado_em: new Date(),
    },
    {
      captureId: 'face_test_deprecated_01',
      id_face: 'face_test_deprecated_01',
      emotionLabel: 'medo',
      emocao_final: 'medo',
      nivel_final: 'sutil',
      aprovado_para_app: false,
      desativada: true,
      reviewStatus: 'rejected',
      updatedAt: new Date(),
    },
  ]);

  await new Promise<void>((resolve) => {
    server = app.listen(0, () => {
      const addr = server!.address();
      if (addr && typeof addr === 'object') {
        baseUrl = `http://127.0.0.1:${addr.port}`;
      }
      resolve();
    });
  });
});

after(async () => {
  if (server) {
    server.closeAllConnections?.();
    await new Promise<void>((resolve) => server!.close(() => resolve()));
  }
  if (mongoose.connection.db && mongoose.connection.name.startsWith('grimcoach_test_')) {
    await mongoose.connection.db.dropDatabase();
  }
  await disconnectDatabase();
});

test('GET /health reports healthy MongoDB connection and contract version', async () => {
  const res = await requestJson('/health');
  assert.equal(res.status, 200);
  assert.equal(res.data.status, 'ok');
  assert.equal(res.data.service, 'grimcoach-api');
  assert.equal(res.data.mongoConnected, true);
  assert.equal(res.data.mongoDbName, TEST_DB_NAME);
});

test('Auth lifecycle: register, privilege check, login, refresh rotation + reuse detection, me & logout', async () => {
  const blocked = await requestJson('/api/auth/register', {
    method: 'POST',
    body: {
      name: 'Tentativa Invasao',
      email: 'fake@grimcoach.test',
      password: 'password123',
      role: 'specialist',
    },
  });
  assert.equal(blocked.status, 403);

  const specReg = await requestJson('/api/auth/register', {
    method: 'POST',
    headers: { 'X-API-Key': 'test-internal-api-key-12345' },
    body: {
      name: 'Dra. Ana FACS',
      email: 'especialista@grimcoach.test',
      password: 'password123',
      role: 'specialist',
      institution: 'UFMS',
      deviceInfo: { platform: 'web', appVersion: '0.1.0', deviceId: 'web-01' },
    },
  });
  assert.equal(specReg.status, 201);
  assert.equal(specReg.data.guardian.role, 'specialist');
  assert.ok(specReg.data.accessToken);
  assert.ok(specReg.data.refreshToken);

  const login = await requestJson('/api/auth/login', {
    method: 'POST',
    body: {
      email: 'especialista@grimcoach.test',
      password: 'password123',
      deviceInfo: { platform: 'web', appVersion: '0.1.0', deviceId: 'web-01' },
    },
  });
  assert.equal(login.status, 200);
  assert.equal(login.data.guardian.email, 'especialista@grimcoach.test');

  const rt1 = login.data.refreshToken as string;

  const refreshed = await requestJson('/api/auth/refresh', {
    method: 'POST',
    body: { refreshToken: rt1 },
  });
  assert.equal(refreshed.status, 200);
  assert.notEqual(refreshed.data.refreshToken, rt1);

  const rt2 = refreshed.data.refreshToken as string;

  // Reuso do refresh token antigo revoga toda a família por segurança
  const reused = await requestJson('/api/auth/refresh', {
    method: 'POST',
    body: { refreshToken: rt1 },
  });
  assert.equal(reused.status, 401);

  const afterReuse = await requestJson('/api/auth/refresh', {
    method: 'POST',
    body: { refreshToken: rt2 },
  });
  assert.equal(afterReuse.status, 401);

  const me = await requestJson('/api/auth/me', { token: login.data.accessToken });
  assert.equal(me.status, 200);
  assert.equal(me.data.guardian.institution, 'UFMS');

  const patched = await requestJson('/api/auth/me', {
    method: 'PATCH',
    token: login.data.accessToken,
    body: { institution: 'UFMS • FACOM' },
  });
  assert.equal(patched.status, 200);
  assert.equal(patched.data.guardian.institution, 'UFMS • FACOM');
});

test('Content Manifest, shared expressions, media packs, shop catalog, protocol & ETag 304', async () => {
  const manifest = await requestJson('/api/content/manifest?currentVersion=1');
  assert.equal(manifest.status, 200);
  assert.equal(manifest.data.packs.expressionImages.version, 3);
  assert.equal(manifest.data.packs.expressionImages.totalFiles, 2);
  assert.ok(manifest.data.deprecatedAssetIds.includes('face_test_deprecated_01'));
  assert.equal(manifest.data.packs.phaseCovers.totalFiles, 10);

  const etag = manifest.headers.get('etag');
  assert.ok(etag);
  const notModified = await requestJson('/api/content/manifest', {
    headers: { 'If-None-Match': etag },
  });
  assert.equal(notModified.status, 304);

  const expr = await requestJson('/api/media/expressions');
  assert.equal(expr.status, 200);
  assert.equal(expr.data.packVersion, 3);
  assert.equal(expr.data.items.length, 2);

  const surpresaOnly = await requestJson('/api/media/expressions?emotion=supresa');
  assert.equal(surpresaOnly.status, 200);
  assert.equal(surpresaOnly.data.items.length, 1);
  assert.equal(surpresaOnly.data.items[0].emotion, 'surpresa');
  assert.equal(surpresaOnly.data.items[0].level, 'nivel4');
  assert.equal(surpresaOnly.data.items[0].intensity, 'minimal');

  const [videos, tutorials, covers, shop, protocol] = await Promise.all([
    requestJson('/api/media/assessment-videos'),
    requestJson('/api/media/tutorial-videos'),
    requestJson('/api/media/phase-covers'),
    requestJson('/api/shop/catalog'),
    requestJson('/api/assessments/protocol'),
  ]);

  assert.equal(videos.status, 200);
  assert.ok(videos.data.items.length >= 2);
  assert.equal(tutorials.status, 200);
  assert.equal(tutorials.data.items.length, 10);
  assert.equal(covers.status, 200);
  assert.equal(covers.data.items.length, 10);
  assert.equal(shop.status, 200);
  assert.ok(shop.data.items.length >= 60);
  assert.equal(protocol.status, 200);
  assert.equal(protocol.data.protocolVersion, 2);
});

test('Full gameplay flow: profile link, assessment, sessions, purchase, ranking & offline batch sync', async () => {
  const parent1 = await requestJson('/api/auth/register', {
    method: 'POST',
    body: {
      name: 'Maria Mãe',
      email: 'maria@grimcoach.test',
      password: 'password123',
      deviceInfo: { platform: 'android', appVersion: '1.0.0', deviceId: 'android-01' },
    },
  });
  assert.equal(parent1.status, 201);
  const token1 = parent1.data.accessToken as string;

  const parent2 = await requestJson('/api/auth/register', {
    method: 'POST',
    body: {
      name: 'João Pai',
      email: 'joao@grimcoach.test',
      password: 'password123',
      deviceInfo: { platform: 'ios', appVersion: '1.0.0', deviceId: 'ios-01' },
    },
  });
  const token2 = parent2.data.accessToken as string;

  const created = await requestJson('/api/profiles', {
    method: 'POST',
    token: token1,
    body: { name: 'Lucas Silva', nickname: 'Luquinhas', birthDate: '12/05/2018', avatarIcon: '🦁' },
  });
  assert.equal(created.status, 201);
  const profileId = created.data.id as string;
  const accessCode = created.data.accessCode as string;
  assert.match(accessCode, /^GRIM-/);

  const forbidden = await requestJson(`/api/profiles/${profileId}`, { token: token2 });
  assert.equal(forbidden.status, 403);

  const linked = await requestJson('/api/profiles/link', {
    method: 'POST',
    token: token2,
    body: { accessCode },
  });
  assert.equal(linked.status, 200);
  assert.equal(linked.data.linked, true);

  const allowed = await requestJson(`/api/profiles/${profileId}`, { token: token2 });
  assert.equal(allowed.status, 200);

  const assessBody = {
    clientEventId: 'evt_assess_pre_test_001',
    profileId,
    protocolVersion: 2,
    mode: 'pre_test',
    startedAt: '2026-12-21T20:10:00.000Z',
    finishedAt: '2026-12-21T20:13:42.000Z',
    totalDurationSeconds: 222,
    recognitionHits: 6,
    recognitionTotal: 7,
    recognitionAccuracyPct: 86,
    avgRecognitionTimeMs: 2840,
    productionHits: 3,
    productionTotal: 4,
    productionAccuracyPct: 75,
    avgProductionTimeMs: 5120,
    overallAccuracyPct: 82,
    recognitionTrials: [
      {
        trialNumber: 1,
        taskType: 'identify',
        targetEmotion: 'supresa',
        selectedEmotion: 'supresa',
        options: ['surpresa', 'alegria'],
        isCorrect: true,
        reactionTimeMs: 2200,
      },
    ],
    productionTrials: [
      {
        trialNumber: 1,
        taskType: 'camera_imitate',
        targetEmotion: 'joy',
        success: true,
        skipped: false,
        reactionTimeMs: 3850,
        peakConfidence: 0.81,
      },
    ],
  };

  const assess1 = await requestJson(`/api/profiles/${profileId}/assessments`, {
    method: 'POST',
    token: token1,
    body: assessBody,
  });
  assert.equal(assess1.status, 201);
  assert.equal(assess1.data.duplicate, false);

  const assessDup = await requestJson(`/api/profiles/${profileId}/assessments`, {
    method: 'POST',
    token: token1,
    body: assessBody,
  });
  assert.equal(assessDup.status, 200);
  assert.equal(assessDup.data.duplicate, true);

  const sess1 = await requestJson(`/api/profiles/${profileId}/sessions`, {
    method: 'POST',
    token: token1,
    body: {
      clientEventId: 'evt_sess_001',
      profileId,
      phaseId: 9,
      phaseKey: 'ImitateExpression',
      level: 'nivel2',
      devicePlatform: 'android',
      startedAt: '2026-12-21T20:25:00.000Z',
      finishedAt: '2026-12-21T20:26:37.000Z',
      totalTimeSeconds: 97,
      totalHits: 5,
      totalErrors: 0,
      accuracyPercentage: 100,
      averageReactionTimeSeconds: 11.2,
      pointsEarned: 120,
      starsEarned: 40,
      starsRating: 3,
      rounds: [{ roundNumber: 1, targetEmotion: 'supresa', achievedConfidence: 0.78, success: true }],
    },
  });
  assert.equal(sess1.status, 201);
  assert.equal(sess1.data.serverProfileSnapshot.stars, 40);
  assert.equal(sess1.data.serverProfileSnapshot.score, 120);
  assert.equal(sess1.data.serverProfileSnapshot.playerLevel, 2);

  const purchase = await requestJson(`/api/profiles/${profileId}/purchase`, {
    method: 'POST',
    token: token1,
    body: {
      clientEventId: 'evt_buy_001',
      itemId: 'body_greenA',
      pricePaid: 20,
      purchasedAt: '2026-12-21T20:28:00.000Z',
    },
  });
  assert.equal(purchase.status, 201);
  assert.equal(purchase.data.serverProfileSnapshot.stars, 20);
  assert.ok(purchase.data.serverProfileSnapshot.unlockedItemIds.includes('body_greenA'));

  const rankSubmit = await requestJson('/api/ranking/weekly/score', {
    method: 'POST',
    body: {
      profileId,
      accessCode,
      nickname: 'Luquinhas',
      avatarIcon: '🦁',
      weeklyScore: 185,
      totalScore: 200,
      playerLevel: 3,
      weekKey: '2026-W52',
    },
  });
  assert.equal(rankSubmit.status, 200);
  assert.equal(rankSubmit.data.entry.weeklyPoints, 185);

  const rankList = await requestJson(`/api/ranking/weekly?weekKey=2026-W52&profileId=${profileId}`);
  assert.equal(rankList.status, 200);
  assert.equal(rankList.data.source, 'server');
  assert.equal(rankList.data.entries[0].profileId, profileId);
  assert.equal(rankList.data.entries[0].isCurrentUser, true);

  const batch = await requestJson('/api/sync/batch', {
    method: 'POST',
    token: token1,
    body: {
      deviceId: 'android-01',
      syncedAtClient: '2026-12-21T21:05:00.000Z',
      profileId,
      events: [
        {
          clientEventId: 'evt_sess_001',
          type: 'PHASE_SESSION_COMPLETED',
          occurredAt: '2026-12-21T20:26:37.000Z',
          payload: { phaseId: 9 },
        },
        {
          clientEventId: 'evt_mission_001',
          type: 'MISSION_CLAIMED',
          occurredAt: '2026-12-21T20:29:00.000Z',
          payload: { missionId: 'mission_pretest', rewardStars: 20 },
        },
        {
          clientEventId: 'evt_mascot_001',
          type: 'MASCOT_UPDATED',
          occurredAt: '2026-12-21T20:30:00.000Z',
          payload: { currentConfig: { bodyKey: 'greenA' } },
        },
        {
          clientEventId: 'evt_buy_fail_001',
          type: 'SHOP_PURCHASE',
          occurredAt: '2026-12-21T20:31:00.000Z',
          payload: { itemId: 'item_que_nao_existe' },
        },
      ],
    },
  });

  assert.equal(batch.status, 200);
  assert.deepEqual(batch.data.duplicateEventIds, ['evt_sess_001']);
  assert.deepEqual(batch.data.processedEventIds, ['evt_mission_001', 'evt_mascot_001']);
  assert.equal(batch.data.rejectedEvents.length, 1);
  assert.equal(batch.data.rejectedEvents[0].clientEventId, 'evt_buy_fail_001');
  assert.equal(batch.data.serverProfileSnapshot.stars, 40);
  assert.ok(batch.data.latestManifestVersion >= 1);
});

test('POST /api/webhooks/media validates X-Webhook-Secret and invalidates content cache', async () => {
  const unauth = await requestJson('/api/webhooks/media', {
    method: 'POST',
    headers: { 'X-Webhook-Secret': 'wrong-secret' },
    body: {
      event: 'CAPTURE_REVIEWED',
      occurredAt: '2026-12-21T21:10:00.000Z',
      data: { captureId: 'face_test_alegria_01', approved: true },
    },
  });
  assert.equal(unauth.status, 401);

  await requestJson('/api/content/manifest');

  const ok = await requestJson('/api/webhooks/media', {
    method: 'POST',
    headers: { 'X-Webhook-Secret': 'test-webhook-secret-12345' },
    body: {
      event: 'VIDEO_PROCESSED',
      occurredAt: '2026-12-21T21:11:00.000Z',
      data: {
        sessionId: 'sub_abc123',
        participantCode: 'VOL-TEST0001',
        emotionLabel: 'alegria',
        totalFaces: 6,
      },
    },
  });
  assert.equal(ok.status, 200);
  assert.equal(ok.data.received, true);
  assert.equal(ok.data.event, 'VIDEO_PROCESSED');
  assert.ok(ok.data.clearedCacheEntries >= 1);
});

test('Security hardening: headers, robots.txt, no-store, NoSQL injection, CSRF 415 & ranking auth', async () => {
  // Raiz minimalista e robots.txt
  const root = await requestJson('/');
  assert.equal(root.status, 200);
  assert.equal(root.data.service, 'grimcoach-api');
  assert.equal(root.data.contractVersion, '1.5.0');
  assert.equal(root.headers.get('x-content-type-options'), 'nosniff');
  assert.equal(root.headers.get('x-frame-options'), 'DENY');
  assert.equal(root.headers.get('x-robots-tag'), 'noindex, nofollow');
  assert.match(root.headers.get('content-security-policy') || '', /default-src 'none'/);

  const robotsRes = await fetch(`${baseUrl}/robots.txt`);
  assert.equal(robotsRes.status, 200);
  assert.match(await robotsRes.text(), /Disallow: \//);

  // Bloqueio de NoSQL Injection ($ne)
  const nosql = await requestJson('/api/auth/login', {
    method: 'POST',
    body: { email: { $ne: null }, password: '123' },
  });
  assert.equal(nosql.status, 400);
  assert.equal(nosql.data.code, 'UNSAFE_INPUT_KEY');
  assert.match(nosql.headers.get('cache-control') || '', /no-store/);

  // Bloqueio de Prototype Pollution (__proto__) via JSON bruto
  const protoRes = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: '{"email":"a@b.com","password":"123","__proto__":{"isAdmin":true}}',
  });
  const protoData = await protoRes.json();
  assert.equal(protoRes.status, 400);
  assert.equal(protoData.code, 'UNSAFE_INPUT_KEY');

  // Bloqueio de JSON excessivamente aninhado (DoS)
  let nested: Record<string, unknown> = { leaf: true };
  for (let i = 0; i < 15; i += 1) {
    nested = { child: nested };
  }
  const deep = await requestJson('/api/auth/login', {
    method: 'POST',
    body: nested,
  });
  assert.equal(deep.status, 400);
  assert.equal(deep.data.code, 'PAYLOAD_TOO_DEEP');

  // Bloqueio de CSRF por Content-Type não JSON (text/plain)
  const csrfRes = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain' },
    body: '{"email":"a@b.com","password":"123"}',
  });
  const csrfData = await csrfRes.json();
  assert.equal(csrfRes.status, 415);
  assert.equal(csrfData.code, 'UNSUPPORTED_MEDIA_TYPE');

  // Bloqueio de spam anônimo de profileId inexistente no ranking semanal
  const fakeRank = await requestJson('/api/ranking/weekly/score', {
    method: 'POST',
    body: {
      profileId: 'child_inexistente_spam',
      nickname: 'Spammer',
      weeklyScore: 99999,
      weekKey: '2026-W52',
    },
  });
  assert.equal(fakeRank.status, 401);
  assert.equal(fakeRank.data.code, 'RANKING_AUTH_REQUIRED');
});
