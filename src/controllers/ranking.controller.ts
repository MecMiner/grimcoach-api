import type { Request, Response } from 'express';
import * as rankingService from '../services/ranking.service.js';

export async function getWeeklyRankingController(_req: Request, res: Response): Promise<void> {
  const query = res.locals.validatedQuery as {
    weekKey?: string;
    profileId?: string;
    limit?: number;
  };
  const result = await rankingService.getWeeklyRanking(query);
  res.status(200).json(result);
}

export async function submitWeeklyScoreController(req: Request, res: Response): Promise<void> {
  const body = req.body as {
    profileId: string;
    accessCode?: string;
    nickname: string;
    avatarIcon?: string;
    weeklyScore: number;
    totalScore?: number;
    playerLevel?: number;
    weekKey?: string;
  };

  const result = await rankingService.upsertWeeklyRankingEntry({
    ...body,
    user: req.user,
  });

  res.status(200).json(result);
}
