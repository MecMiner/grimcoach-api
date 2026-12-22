import assert from 'node:assert/strict';
import test from 'node:test';

process.env.NODE_ENV = 'test';
process.env.MONGO_URI = process.env.MONGO_URI || 'mongodb://localhost:27017/grimcoach_test';
process.env.PUBLIC_MEDIA_BASE_URL = 'https://cdn.grimcoach.com/static';

const constants = await import('../src/config/constants.js');
const { serializeFaceSampleToExpressionItem } = await import('../src/services/content.service.js');
const { normalizeRoundEmotions } = await import('../src/services/profile.service.js');
const { appCache } = await import('../src/utils/cache.js');
const cryptoUtils = await import('../src/utils/crypto.js');

test('normalizes canonical emotions including typo supresa -> surpresa and neutro', () => {
  assert.equal(constants.CANONICAL_EMOTIONS.length, 8);
  assert.ok(constants.CANONICAL_EMOTIONS.includes('neutro'));
  assert.equal(constants.normalizeEmotion('supresa'), 'surpresa');
  assert.equal(constants.normalizeEmotion('  SUPRESA  '), 'surpresa');
  assert.equal(constants.normalizeEmotion('happiness'), 'alegria');
  assert.equal(constants.normalizeEmotion('joy'), 'alegria');
  assert.equal(constants.normalizeEmotion('neutral'), 'neutro');
  assert.equal(constants.normalizeEmotion('contempt'), 'desprezo');
});

test('maps clinical difficulty levels and Py-Feat intensities accurately', () => {
  assert.equal(constants.normalizeDifficultyLevel('apice'), 'nivel1');
  assert.equal(constants.normalizeDifficultyLevel('moderada'), 'nivel2');
  assert.equal(constants.normalizeDifficultyLevel('sutil'), 'nivel3');
  assert.equal(constants.normalizeDifficultyLevel('minima'), 'nivel4');

  assert.equal(constants.difficultyToContractIntensity('nivel1'), 'high');
  assert.equal(constants.difficultyToContractIntensity('nivel2'), 'medium');
  assert.equal(constants.difficultyToContractIntensity('nivel3'), 'low');
  assert.equal(constants.difficultyToContractIntensity('nivel4'), 'minimal');
});

test('hashes and verifies passwords with scrypt + timing-safe compare', async () => {
  const hash = await cryptoUtils.hashPassword('SenhaForte123!');
  assert.ok(hash.startsWith('scrypt$'));
  assert.equal(await cryptoUtils.verifyPassword('SenhaForte123!', hash), true);
  assert.equal(await cryptoUtils.verifyPassword('SenhaErrada', hash), false);
});

test('signs, verifies, and rejects tampered or expired JWT access tokens', () => {
  const signed = cryptoUtils.signAccessToken({
    sub: 'guard_001',
    email: 'maria@exemplo.com',
    role: 'specialist',
    ttlSeconds: 3600,
  });

  const payload = cryptoUtils.verifyAccessToken(signed.token);
  assert.ok(payload);
  assert.equal(payload.sub, 'guard_001');
  assert.equal(payload.role, 'specialist');

  const tampered = `${signed.token}x`;
  assert.equal(cryptoUtils.verifyAccessToken(tampered), null);

  const expired = cryptoUtils.signAccessToken({
    sub: 'guard_001',
    email: 'maria@exemplo.com',
    role: 'parent',
    ttlSeconds: -10,
  });
  assert.equal(cryptoUtils.verifyAccessToken(expired.token), null);
});

test('generates GRIM-XXXX access codes, player levels, week keys, and weak ETags', () => {
  const code = cryptoUtils.generateAccessCode();
  assert.match(code, /^GRIM-[A-Z0-9]{4}$/);

  assert.equal(constants.calculatePlayerLevel(0), 1);
  assert.equal(constants.calculatePlayerLevel(99), 1);
  assert.equal(constants.calculatePlayerLevel(100), 2);
  assert.equal(constants.calculatePlayerLevel(950), 10);
  assert.equal(constants.calculatePlayerLevel(5000), 10);

  const weekKey = constants.getIsoWeekKey(new Date('2026-12-21T12:00:00.000Z'));
  assert.match(weekKey, /^\d{4}-W\d{2}$/);
  assert.equal(constants.formatWeekLabel('2026-W52'), 'Semana 52');

  const etag1 = cryptoUtils.computeWeakEtag({ a: 1 });
  const etag2 = cryptoUtils.computeWeakEtag({ a: 1 });
  const etag3 = cryptoUtils.computeWeakEtag({ a: 2 });
  assert.equal(etag1, etag2);
  assert.notEqual(etag1, etag3);
});

test('serializes both legacy PT-BR and canonical Atlas amostras_faciais documents', () => {
  const legacyItem = serializeFaceSampleToExpressionItem({
    id_face: 'face_legacy_01',
    emocao_final: 'supresa',
    nivel_final: 'apice',
    url: 'http://localhost:8000/static/faces/face_legacy_01.png',
    aprovado_para_app: true,
    criado_em: new Date('2026-12-20T10:00:00.000Z'),
  });

  assert.equal(legacyItem.id, 'face_legacy_01');
  assert.equal(legacyItem.emotion, 'surpresa');
  assert.equal(legacyItem.level, 'nivel1');
  assert.equal(legacyItem.intensity, 'high');
  assert.equal(legacyItem.url, 'https://cdn.grimcoach.com/static/faces/face_legacy_01.png');
  assert.equal(legacyItem.thumbnailUrl, legacyItem.url);

  const canonicalItem = serializeFaceSampleToExpressionItem({
    captureId: 'face_webp_02',
    emotionLabel: 'neutro',
    difficultyLevel: 'nivel4',
    intensity: 'minimal',
    participantCode: 'VOL-1234ABCD',
    participantAgeGroup: 'child',
    storageKey: 'faces/face_webp_02.webp',
    thumbnailStorageKey: 'faces/thumbs/face_webp_02_thumb.webp',
    sha256: 'abc123',
    sizeBytes: 42180,
    version: 3,
    aprovado_para_app: true,
    desativada: false,
    updatedAt: '2026-12-21T18:00:00.000Z',
  });

  assert.equal(canonicalItem.id, 'face_webp_02');
  assert.equal(canonicalItem.emotion, 'neutro');
  assert.equal(canonicalItem.level, 'nivel4');
  assert.equal(canonicalItem.intensity, 'minimal');
  assert.equal(canonicalItem.personId, 'VOL-1234ABCD');
  assert.equal(canonicalItem.url, 'https://cdn.grimcoach.com/static/faces/face_webp_02.webp');
  assert.equal(
    canonicalItem.thumbnailUrl,
    'https://cdn.grimcoach.com/static/faces/thumbs/face_webp_02_thumb.webp'
  );
  assert.equal(canonicalItem.sizeBytes, 42180);
  assert.equal(canonicalItem.version, 3);
});

test('normalizes emotions inside Phase 1-9 round telemetry', () => {
  const normalized = normalizeRoundEmotions({
    round: 1,
    targetEmotion: 'supresa',
    optionsDisplayed: ['supresa', 'alegria', 'neutral'],
    pairsMade: [{ leftEmotion: 'supresa', rightEmotion: 'happiness', isCorrect: false }],
  });

  assert.equal(normalized.targetEmotion, 'surpresa');
  assert.deepEqual(normalized.optionsDisplayed, ['surpresa', 'alegria', 'neutro']);
  assert.deepEqual(normalized.pairsMade, [
    { leftEmotion: 'surpresa', rightEmotion: 'alegria', isCorrect: false },
  ]);
});

test('invalidates TTL cache entries by prefix', () => {
  appCache.clear();
  appCache.set('content:manifest', { manifestVersion: 1 }, 60);
  appCache.set('content:expressions:all', { packVersion: 1 }, 60);
  appCache.set('other:key', { ok: true }, 60);

  const removed = appCache.invalidatePrefix('content:');
  assert.equal(removed, 2);
  assert.equal(appCache.get('content:manifest'), undefined);
  assert.deepEqual(appCache.get('other:key'), { ok: true });
});
