import type { Request, Response } from 'express';
import type { DifficultyLevel } from '../config/constants.js';
import { env } from '../config/env.js';
import * as contentService from '../services/content.service.js';
import { computeWeakEtag } from '../utils/crypto.js';

function sendCacheableJson(req: Request, res: Response, payload: unknown): void {
  const etag = computeWeakEtag(payload);
  res.setHeader('ETag', etag);
  res.setHeader(
    'Cache-Control',
    `public, max-age=${env.MANIFEST_CACHE_TTL_SECONDS}, stale-while-revalidate=${env.MANIFEST_CACHE_TTL_SECONDS * 2}`
  );

  if (req.header('if-none-match') === etag) {
    res.status(304).end();
    return;
  }

  res.status(200).json(payload);
}

export async function getManifestController(req: Request, res: Response): Promise<void> {
  const manifest = await contentService.getGlobalContentManifest();
  sendCacheableJson(req, res, manifest);
}

export async function getExpressionsController(req: Request, res: Response): Promise<void> {
  const query = (res.locals.validatedQuery ?? {}) as {
    emotion?: string;
    level?: DifficultyLevel;
    targetUsage?: 'game_phases' | 'assessment';
  };
  const pack = await contentService.getExpressionMediaPack(query);
  sendCacheableJson(req, res, pack);
}

export async function getAssessmentVideosController(req: Request, res: Response): Promise<void> {
  const pack = await contentService.getAssessmentVideosPack();
  sendCacheableJson(req, res, {
    packVersion: pack.packVersion,
    items: pack.items,
  });
}

export async function getTutorialVideosController(req: Request, res: Response): Promise<void> {
  const pack = await contentService.getTutorialVideosPack();
  sendCacheableJson(req, res, {
    packVersion: pack.packVersion,
    items: pack.items,
  });
}

export async function getPhaseCoversController(req: Request, res: Response): Promise<void> {
  const pack = await contentService.getPhaseCoversPack();
  sendCacheableJson(req, res, {
    packVersion: pack.packVersion,
    items: pack.items,
  });
}

export async function getShopCatalogController(req: Request, res: Response): Promise<void> {
  const catalog = await contentService.getShopCatalog();
  sendCacheableJson(req, res, catalog);
}

export async function getAssessmentProtocolController(req: Request, res: Response): Promise<void> {
  const protocol = await contentService.getActiveAssessmentProtocol();
  sendCacheableJson(req, res, protocol);
}

export async function getMediaOverviewController(_req: Request, res: Response): Promise<void> {
  const overview = await contentService.getSharedMediaOverview();
  res.status(200).json(overview);
}
