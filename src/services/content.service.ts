import {
  difficultyToContractIntensity,
  DIFFICULTY_TO_INTENSITY,
  normalizeDifficultyLevel,
  normalizeEmotion,
  type ContractIntensity,
  type DifficultyLevel,
} from '../config/constants.js';
import { env } from '../config/env.js';
import {
  buildDefaultAssessmentProtocol,
  buildDefaultAssessmentVideos,
  buildDefaultPhaseCovers,
  buildDefaultShopItems,
  buildDefaultTutorialVideos,
} from '../data/defaultCatalog.js';
import { AssessmentProtocolModel } from '../models/AssessmentProtocol.js';
import { MediaAssetModel, type IMediaAsset, type MediaPackType } from '../models/MediaAsset.js';
import {
  getSharedContributionsCollection,
  getSharedFaceSamplesCollection,
  getSharedPackMetadataCollection,
  type SharedFaceSampleDoc,
} from '../models/SharedMediaModels.js';
import { ShopItemModel } from '../models/ShopItem.js';
import { appCache } from '../utils/cache.js';

export const CONTENT_CACHE_PREFIX = 'content:';

export interface ExpressionMediaItem {
  id: string;
  emotion: string;
  level: DifficultyLevel;
  intensity: ContractIntensity;
  personId: string;
  ageGroup: string;
  url: string;
  thumbnailUrl: string;
  sha256: string;
  sizeBytes: number;
  version: number;
  cachePolicy: 'preload';
  active: boolean;
  updatedAt: string;
}

export function buildMediaPublicUrl(storageKeyOrUrl: string | null | undefined): string {
  const raw = (storageKeyOrUrl ?? '').trim();
  if (!raw) return '';
  if (/^https?:\/\//i.test(raw)) return raw;

  const cleanKey = raw.replace(/^\/+/, '');
  const base = env.PUBLIC_MEDIA_BASE_URL;
  if (!base) {
    return `/static/${cleanKey.replace(/^static\//, '')}`;
  }

  if (cleanKey.startsWith('static/') && base.endsWith('/static')) {
    return `${base}/${cleanKey.slice('static/'.length)}`;
  }

  return `${base}/${cleanKey}`;
}

function toIsoDate(value: Date | string | undefined): string {
  if (!value) return new Date().toISOString();
  const parsed = value instanceof Date ? value : new Date(value);
  return Number.isNaN(parsed.getTime()) ? new Date().toISOString() : parsed.toISOString();
}

export function serializeFaceSampleToExpressionItem(doc: SharedFaceSampleDoc): ExpressionMediaItem {
  const id = String(doc.captureId || doc.id_face || doc._id || '');
  const emotion = normalizeEmotion(doc.emotionLabel || doc.emocao_final || 'alegria');
  const level = normalizeDifficultyLevel(doc.difficultyLevel || doc.nivel_final || 'moderada');
  const intensity = (
    doc.intensity && ['high', 'medium', 'low', 'minimal'].includes(doc.intensity.toLowerCase())
      ? doc.intensity.toLowerCase()
      : difficultyToContractIntensity(level)
  ) as ContractIntensity;

  const storageKey =
    doc.storageKey ||
    (doc.url && doc.url.includes('/static/') ? doc.url.split('/static/')[1] : undefined);

  const url = storageKey ? buildMediaPublicUrl(storageKey) : buildMediaPublicUrl(doc.url);
  const thumbnailUrl = doc.thumbnailStorageKey
    ? buildMediaPublicUrl(doc.thumbnailStorageKey)
    : doc.thumbnailUrl
      ? buildMediaPublicUrl(doc.thumbnailUrl)
      : url;

  return {
    id,
    emotion,
    level,
    intensity,
    personId: String(doc.participantCode || 'VOL-LEGACY'),
    ageGroup: String(doc.participantAgeGroup || 'unknown'),
    url,
    thumbnailUrl,
    sha256: String(doc.sha256 || ''),
    sizeBytes: Number(doc.sizeBytes || 0),
    version: Number(doc.version || 1),
    cachePolicy: 'preload',
    active: !Boolean(doc.desativada),
    updatedAt: toIsoDate(doc.updatedAt ?? doc.criado_em ?? doc.createdAt),
  };
}

async function getPackVersionFromMeta(packId: string, defaultVersion = 1): Promise<number> {
  try {
    const col = getSharedPackMetadataCollection();
    const doc = await col.findOne({ _id: packId });
    return doc?.packVersion && Number.isFinite(doc.packVersion) ? Number(doc.packVersion) : defaultVersion;
  } catch {
    return defaultVersion;
  }
}

export async function getExpressionMediaPack(filters?: {
  emotion?: string;
  level?: DifficultyLevel;
  targetUsage?: 'game_phases' | 'assessment';
}) {
  const cacheKey = `${CONTENT_CACHE_PREFIX}expressions:${filters?.emotion ?? 'all'}:${filters?.level ?? 'all'}:${filters?.targetUsage ?? 'all'}`;
  const cached = appCache.get<{
    packVersion: number;
    totalFiles: number;
    totalSizeBytes: number;
    items: ExpressionMediaItem[];
  }>(cacheKey);
  if (cached) return cached;

  const query: Record<string, unknown> = {
    aprovado_para_app: true,
    desativada: { $ne: true },
  };

  if (filters?.emotion) {
    const normalized = normalizeEmotion(filters.emotion);
    const emotionOr: Record<string, unknown>[] = [
      { emotionLabel: normalized },
      { emocao_final: normalized },
    ];
    if (normalized === 'surpresa') {
      emotionOr.push({ emocao_final: 'supresa' });
    }
    query.$and = [...((query.$and as unknown[]) ?? []), { $or: emotionOr }];
  }

  if (filters?.level) {
    const intensityPt = DIFFICULTY_TO_INTENSITY[filters.level];
    query.$and = [
      ...((query.$and as unknown[]) ?? []),
      {
        $or: [
          { difficultyLevel: filters.level },
          { nivel_final: intensityPt },
        ],
      },
    ];
  }

  if (filters?.targetUsage) {
    query.$and = [
      ...((query.$and as unknown[]) ?? []),
      {
        $or: [
          { targetUsage: filters.targetUsage },
          { targetUsage: { $exists: false } },
        ],
      },
    ];
  }

  const samplesCol = getSharedFaceSamplesCollection();
  const [packVersion, docs] = await Promise.all([
    getPackVersionFromMeta('expressionImages', 1),
    samplesCol.find(query).sort({ updatedAt: -1, criado_em: -1 }).toArray(),
  ]);

  const items = docs.map(serializeFaceSampleToExpressionItem);
  const totalSizeBytes = items.reduce((acc, item) => acc + (item.sizeBytes || 0), 0);

  const payload = {
    packVersion,
    totalFiles: items.length,
    totalSizeBytes,
    items,
  };

  appCache.set(cacheKey, payload, env.MANIFEST_CACHE_TTL_SECONDS);
  return payload;
}

async function getMediaAssetsByPack(packType: MediaPackType) {
  const cacheKey = `${CONTENT_CACHE_PREFIX}pack:${packType}`;
  const cached = appCache.get<{
    packVersion: number;
    totalFiles: number;
    totalSizeBytes: number;
    items: Record<string, unknown>[];
  }>(cacheKey);
  if (cached) return cached;

  const [dbAssets, metaVersion] = await Promise.all([
    MediaAssetModel.find({ packType, active: true, deprecated: { $ne: true } })
      .sort({ sortOrder: 1, id: 1 })
      .lean(),
    getPackVersionFromMeta(packType, 0),
  ]);

  const sourceList: Array<Partial<IMediaAsset>> =
    dbAssets.length > 0
      ? (dbAssets as Array<Partial<IMediaAsset>>)
      : packType === 'assessmentVideos'
        ? buildDefaultAssessmentVideos()
        : packType === 'tutorialVideos'
          ? buildDefaultTutorialVideos()
          : buildDefaultPhaseCovers();

  const maxItemVersion = sourceList.reduce((max, item) => Math.max(max, item.version ?? 1), 1);
  const packVersion = Math.max(metaVersion, maxItemVersion);
  const totalSizeBytes = sourceList.reduce((acc, item) => acc + (item.sizeBytes ?? 0), 0);

  const items = sourceList.map((item) => {
    if (packType === 'assessmentVideos') {
      return {
        id: item.id,
        title: item.title,
        protocolRole: item.protocolRole ?? 'both',
        taskType: item.taskType ?? 'video_identify',
        targetEmotion: item.targetEmotion ? normalizeEmotion(item.targetEmotion) : undefined,
        facsTarget: item.facsTarget,
        ...(item.facsThreshold !== undefined ? { facsThreshold: item.facsThreshold } : {}),
        ...(item.requiredHoldMs !== undefined ? { requiredHoldMs: item.requiredHoldMs } : {}),
        videoUrl: item.videoUrl,
        posterUrl: item.posterUrl,
        durationSeconds: item.durationSeconds ?? 5,
        loop: item.loop ?? true,
        muted: item.muted ?? true,
        resolution: item.resolution ?? '720p',
        codec: item.codec ?? 'h264',
        sha256: item.sha256 ?? '',
        sizeBytes: item.sizeBytes ?? 0,
        version: item.version ?? 1,
        cachePolicy: item.cachePolicy ?? 'preload',
        promptText: item.promptText,
        ...(item.options && item.options.length > 0 ? { options: item.options } : {}),
        ...(item.expectedAnswer ? { expectedAnswer: item.expectedAnswer } : {}),
        active: item.active ?? true,
      };
    }

    if (packType === 'tutorialVideos') {
      return {
        id: item.id,
        phaseId: item.phaseId,
        phaseKey: item.phaseKey,
        title: item.title,
        videoUrl: item.videoUrl,
        thumbnailUrl: item.thumbnailUrl,
        durationSeconds: item.durationSeconds ?? 18,
        sha256: item.sha256 ?? '',
        sizeBytes: item.sizeBytes ?? 0,
        version: item.version ?? 1,
        cachePolicy: item.cachePolicy ?? 'on_demand',
        active: item.active ?? true,
      };
    }

    return {
      id: item.id,
      phaseId: item.phaseId,
      phaseKey: item.phaseKey,
      title: item.title,
      imageUrl: item.imageUrl,
      thumbnailUrl: item.thumbnailUrl,
      sha256: item.sha256 ?? '',
      sizeBytes: item.sizeBytes ?? 0,
      version: item.version ?? 1,
      cachePolicy: item.cachePolicy ?? 'preload',
      active: item.active ?? true,
    };
  });

  const payload = {
    packVersion,
    totalFiles: items.length,
    totalSizeBytes,
    items,
  };

  appCache.set(cacheKey, payload, env.MANIFEST_CACHE_TTL_SECONDS);
  return payload;
}

export function getAssessmentVideosPack() {
  return getMediaAssetsByPack('assessmentVideos');
}

export function getTutorialVideosPack() {
  return getMediaAssetsByPack('tutorialVideos');
}

export function getPhaseCoversPack() {
  return getMediaAssetsByPack('phaseCovers');
}

export async function getShopCatalog() {
  const cacheKey = `${CONTENT_CACHE_PREFIX}shopCatalog`;
  const cached = appCache.get<{ catalogVersion: number; items: Record<string, unknown>[] }>(cacheKey);
  if (cached) return cached;

  const [dbItems, catalogVersion] = await Promise.all([
    ShopItemModel.find({ active: true }).sort({ sortOrder: 1, id: 1 }).lean(),
    getPackVersionFromMeta('shopCatalog', 2),
  ]);

  const source = dbItems.length > 0 ? dbItems : buildDefaultShopItems();
  const items = source.map((item) => ({
    id: item.id,
    name: item.name,
    category: item.category,
    partKey: item.partKey,
    price: item.price,
    levelRequired: item.levelRequired,
    description: item.description,
    imageUrl: item.imageUrl || `${env.CDN_BASE_URL}/mascot/${item.id}.png`,
    active: item.active ?? true,
  }));

  const payload = { catalogVersion, items };
  appCache.set(cacheKey, payload, env.MANIFEST_CACHE_TTL_SECONDS);
  return payload;
}

export async function getActiveAssessmentProtocol() {
  const cacheKey = `${CONTENT_CACHE_PREFIX}assessmentProtocol`;
  const cached = appCache.get<Record<string, unknown>>(cacheKey);
  if (cached) return cached;

  const dbProtocol = await AssessmentProtocolModel.findOne({ active: true })
    .sort({ protocolVersion: -1 })
    .lean();

  const source = dbProtocol ?? buildDefaultAssessmentProtocol();
  const payload = {
    protocolVersion: source.protocolVersion,
    name: source.name,
    phase10UnlockRules: {
      minPoints: source.phase10UnlockRules?.minPoints ?? 500,
      minDaysAfterPreTest: source.phase10UnlockRules?.minDaysAfterPreTest ?? 14,
      minSessionsPlayed: source.phase10UnlockRules?.minSessionsPlayed ?? 10,
    },
    steps: source.steps ?? [],
  };

  appCache.set(cacheKey, payload, env.MANIFEST_CACHE_TTL_SECONDS);
  return payload;
}

export async function getGlobalContentManifest() {
  const cacheKey = `${CONTENT_CACHE_PREFIX}manifest`;
  const cached = appCache.get<Record<string, unknown>>(cacheKey);
  if (cached) return cached;

  const [
    expressions,
    assessmentVideos,
    tutorialVideos,
    phaseCovers,
    shopCatalog,
    protocol,
    deprecatedSamples,
    deprecatedAssets,
  ] = await Promise.all([
    getExpressionMediaPack(),
    getAssessmentVideosPack(),
    getTutorialVideosPack(),
    getPhaseCoversPack(),
    getShopCatalog(),
    getActiveAssessmentProtocol(),
    getSharedFaceSamplesCollection()
      .find(
        { $or: [{ desativada: true }, { reviewStatus: 'rejected' }] },
        { projection: { captureId: 1, id_face: 1 } }
      )
      .limit(500)
      .toArray(),
    MediaAssetModel.find({ $or: [{ deprecated: true }, { active: false }] })
      .select('id')
      .limit(500)
      .lean(),
  ]);

  const protocolVersion = Number(protocol.protocolVersion ?? 2);
  const manifestVersion =
    expressions.packVersion +
    assessmentVideos.packVersion +
    tutorialVideos.packVersion +
    phaseCovers.packVersion +
    shopCatalog.catalogVersion +
    protocolVersion;

  const deprecatedSet = new Set<string>();
  for (const s of deprecatedSamples) {
    const id = String(s.captureId || s.id_face || '');
    if (id) deprecatedSet.add(id);
  }
  for (const a of deprecatedAssets) {
    if (a.id) deprecatedSet.add(a.id);
  }

  const manifest = {
    manifestVersion,
    generatedAt: new Date().toISOString(),
    minSupportedAppVersion: env.MIN_SUPPORTED_APP_VERSION,
    cdnBaseUrl: env.CDN_BASE_URL,
    packs: {
      expressionImages: {
        version: expressions.packVersion,
        endpoint: `/api/media/expressions?version=${expressions.packVersion}`,
        totalFiles: expressions.totalFiles,
        totalSizeBytes: expressions.totalSizeBytes,
      },
      assessmentVideos: {
        version: assessmentVideos.packVersion,
        endpoint: `/api/media/assessment-videos?version=${assessmentVideos.packVersion}`,
        totalFiles: assessmentVideos.totalFiles,
        totalSizeBytes: assessmentVideos.totalSizeBytes,
      },
      tutorialVideos: {
        version: tutorialVideos.packVersion,
        endpoint: `/api/media/tutorial-videos?version=${tutorialVideos.packVersion}`,
        totalFiles: tutorialVideos.totalFiles,
        totalSizeBytes: tutorialVideos.totalSizeBytes,
      },
      phaseCovers: {
        version: phaseCovers.packVersion,
        endpoint: `/api/media/phase-covers?version=${phaseCovers.packVersion}`,
        totalFiles: phaseCovers.totalFiles,
        totalSizeBytes: phaseCovers.totalSizeBytes,
      },
      shopCatalog: {
        version: shopCatalog.catalogVersion,
        endpoint: `/api/shop/catalog?version=${shopCatalog.catalogVersion}`,
      },
      assessmentProtocol: {
        version: protocolVersion,
        endpoint: `/api/assessments/protocol?version=${protocolVersion}`,
      },
    },
    deprecatedAssetIds: Array.from(deprecatedSet),
  };

  appCache.set(cacheKey, manifest, env.MANIFEST_CACHE_TTL_SECONDS);
  return manifest;
}

export async function getLatestManifestVersion(): Promise<number> {
  const manifest = (await getGlobalContentManifest()) as { manifestVersion: number };
  return manifest.manifestVersion;
}

export async function getSharedMediaOverview() {
  const [samplesCol, contribCol, packVersion] = [
    getSharedFaceSamplesCollection(),
    getSharedContributionsCollection(),
    await getPackVersionFromMeta('expressionImages', 1),
  ];

  const [totalSamples, approvedSamples, pendingContributions, totalContributions] =
    await Promise.all([
      samplesCol.countDocuments({}),
      samplesCol.countDocuments({ aprovado_para_app: true, desativada: { $ne: true } }),
      contribCol.countDocuments({ status_processamento: { $in: ['na_fila', 'processando'] } }),
      contribCol.countDocuments({}),
    ]);

  return {
    expressionPackVersion: packVersion,
    totalSamples,
    approvedSamples,
    totalContributions,
    pendingContributions,
  };
}

export function invalidateContentCache(): number {
  return appCache.invalidatePrefix(CONTENT_CACHE_PREFIX);
}
