export const CONTRACT_VERSION = '1.5.0';

export const CANONICAL_EMOTIONS = [
  'alegria',
  'tristeza',
  'raiva',
  'surpresa',
  'medo',
  'nojo',
  'desprezo',
  'neutro',
] as const;

export type CanonicalEmotion = (typeof CANONICAL_EMOTIONS)[number];

export const EMOTION_ALIASES: Record<string, CanonicalEmotion> = {
  supresa: 'surpresa',
  felicidade: 'alegria',
  happiness: 'alegria',
  happy: 'alegria',
  joy: 'alegria',
  sadness: 'tristeza',
  sad: 'tristeza',
  anger: 'raiva',
  angry: 'raiva',
  surprise: 'surpresa',
  surprised: 'surpresa',
  fear: 'medo',
  disgust: 'nojo',
  contempt: 'desprezo',
  neutral: 'neutro',
  alegria: 'alegria',
  tristeza: 'tristeza',
  raiva: 'raiva',
  surpresa: 'surpresa',
  medo: 'medo',
  nojo: 'nojo',
  desprezo: 'desprezo',
  neutro: 'neutro',
};

export const DIFFICULTY_LEVELS = ['nivel1', 'nivel2', 'nivel3', 'nivel4'] as const;
export type DifficultyLevel = (typeof DIFFICULTY_LEVELS)[number];

export const CONTRACT_INTENSITIES = ['high', 'medium', 'low', 'minimal'] as const;
export type ContractIntensity = (typeof CONTRACT_INTENSITIES)[number];

export const PYFEAT_INTENSITY_LABELS = ['apice', 'moderada', 'sutil', 'minima'] as const;
export type PyFeatIntensityLabel = (typeof PYFEAT_INTENSITY_LABELS)[number];

// Mapeamento oficial clínico GrimCoach (Seção 4.2 do CONTRATO_API_DADOS.md):
// nivel1 = mais fácil (ápice / high) ... nivel4 = mais difícil (mínima / minimal)
export const INTENSITY_TO_DIFFICULTY: Record<PyFeatIntensityLabel, DifficultyLevel> = {
  apice: 'nivel1',
  moderada: 'nivel2',
  sutil: 'nivel3',
  minima: 'nivel4',
};

export const DIFFICULTY_TO_INTENSITY: Record<DifficultyLevel, PyFeatIntensityLabel> = {
  nivel1: 'apice',
  nivel2: 'moderada',
  nivel3: 'sutil',
  nivel4: 'minima',
};

export const INTENSITY_TO_CONTRACT_LABEL: Record<PyFeatIntensityLabel, ContractIntensity> = {
  apice: 'high',
  moderada: 'medium',
  sutil: 'low',
  minima: 'minimal',
};

export const DIFFICULTY_TO_CONTRACT_INTENSITY: Record<DifficultyLevel, ContractIntensity> = {
  nivel1: 'high',
  nivel2: 'medium',
  nivel3: 'low',
  nivel4: 'minimal',
};

export const EMOTION_TO_FACS: Record<CanonicalEmotion, string> = {
  alegria: 'joy',
  tristeza: 'sadness',
  raiva: 'anger',
  surpresa: 'surprise',
  medo: 'fear',
  nojo: 'disgust',
  desprezo: 'contempt',
  neutro: 'neutral',
};

export const AUTH_ROLES = ['parent', 'specialist', 'admin'] as const;
export type AuthRole = (typeof AUTH_ROLES)[number];

export const DEVICE_PLATFORMS = ['android', 'ios', 'web'] as const;
export type DevicePlatform = (typeof DEVICE_PLATFORMS)[number];

export const PHASE_KEYS: Record<number, string> = {
  1: 'CompareExpressions',
  2: 'SelectExpression',
  3: 'ConnectExpressions',
  4: 'FindImpostor',
  5: 'MemoryGame',
  6: 'BlinkMechanic',
  7: 'SmileMechanic',
  8: 'SimonSaysMechanic',
  9: 'ImitateExpression',
  10: 'FinalAssessment',
};

export const DEFAULT_UNLOCKED_ITEMS = [
  'body_blueA',
  'arm_blueA',
  'leg_blueA',
  'eye_cuteLight',
  'mouth_closedHappy',
  'detail_blueAntennaLarge',
] as const;

export const DEFAULT_MASCOT_CONFIG = {
  bodyKey: 'blueA',
  eyeKey: 'cuteLight',
  mouthKey: 'closedHappy',
  armKey: 'blueA',
  legKey: 'blueA',
  detailKey: 'blueAntennaLarge',
} as const;

export const POINTS_PER_LEVEL = 100;
export const MAX_PLAYER_LEVEL = 10;

export const MISSION_REWARDS: Record<string, number> = {
  mission_pretest: 20,
  mission_first_game: 15,
  mission_customize_mascot: 15,
  mission_camera_phase: 25,
  mission_play_3_sessions: 25,
  mission_3_phases: 30,
  mission_100_points: 30,
  mission_250_points: 50,
};

export function normalizeEmotion(raw: string | undefined | null): string {
  const cleaned = (raw ?? '').trim().toLowerCase();
  if (!cleaned) return '';
  return EMOTION_ALIASES[cleaned] ?? cleaned;
}

export function isCanonicalEmotion(value: string): value is CanonicalEmotion {
  return (CANONICAL_EMOTIONS as readonly string[]).includes(value);
}

export function normalizeDifficultyLevel(raw: string | undefined | null): DifficultyLevel {
  const cleaned = (raw ?? '').trim().toLowerCase();
  if ((DIFFICULTY_LEVELS as readonly string[]).includes(cleaned)) {
    return cleaned as DifficultyLevel;
  }
  if (cleaned in INTENSITY_TO_DIFFICULTY) {
    return INTENSITY_TO_DIFFICULTY[cleaned as PyFeatIntensityLabel];
  }
  return 'nivel2';
}

export function difficultyToContractIntensity(level: DifficultyLevel): ContractIntensity {
  return DIFFICULTY_TO_CONTRACT_INTENSITY[level] ?? 'medium';
}

export function calculatePlayerLevel(totalScore: number): number {
  const safeScore = Math.max(0, Number.isFinite(totalScore) ? totalScore : 0);
  return Math.min(MAX_PLAYER_LEVEL, Math.floor(safeScore / POINTS_PER_LEVEL) + 1);
}

export function getIsoWeekKey(date = new Date()): string {
  const target = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  const dayNum = target.getUTCDay() || 7;
  target.setUTCDate(target.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(target.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((target.getTime() - yearStart.getTime()) / 86_400_000 + 1) / 7);
  return `${target.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`;
}

export function formatWeekLabel(weekKey: string): string {
  const weekNumber = weekKey.split('-W')[1];
  return weekNumber ? `Semana ${Number.parseInt(weekNumber, 10) || weekNumber}` : weekKey;
}
