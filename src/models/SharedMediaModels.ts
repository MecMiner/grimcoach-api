import mongoose from 'mongoose';

/**
 * Acesso somente-leitura (e metadados de versão) às coleções compartilhadas no MongoDB Atlas (`grimcoach`)
 * populadas 24/7 pela `grimcoach-media-api` (Python / Py-Feat):
 * - contribuicoes_faciais
 * - amostras_faciais
 * - media_pack_metadata
 *
 * Usar acesso nativo da conexão Mongoose evita recriar ou colidir índices gerenciados pelo PyMongo.
 */

export interface SharedFaceSampleDoc {
  _id?: unknown;
  id_face?: string;
  captureId?: string;
  session_id?: string;
  emocao_final?: string;
  emotionLabel?: string;
  nivel_final?: string;
  difficultyLevel?: string;
  intensity?: string;
  participantCode?: string;
  participantAgeGroup?: string;
  url?: string;
  thumbnailUrl?: string | null;
  storageKey?: string;
  thumbnailStorageKey?: string | null;
  mimeType?: string;
  sha256?: string;
  sizeBytes?: number;
  version?: number;
  aprovado_para_app?: boolean;
  desativada?: boolean;
  reviewStatus?: string;
  targetUsage?: string[];
  criado_em?: Date | string;
  createdAt?: Date | string;
  updatedAt?: Date | string;
}

export interface SharedPackMetadataDoc {
  _id: string;
  packVersion?: number;
  updatedAt?: Date;
}

export interface SharedContributionDoc {
  _id?: unknown;
  session_id?: string;
  status_processamento?: string;
  status_avaliacao?: string;
  selected_emotion?: string;
  total_faces_salvas?: number;
  criado_em?: Date | string;
  processado_em?: Date | string;
}

function getDb() {
  const db = mongoose.connection.db;
  if (!db) {
    throw new Error('Conexão ativa com MongoDB indisponível.');
  }
  return db;
}

export function getSharedFaceSamplesCollection() {
  return getDb().collection<SharedFaceSampleDoc>('amostras_faciais');
}

export function getSharedContributionsCollection() {
  return getDb().collection<SharedContributionDoc>('contribuicoes_faciais');
}

export function getSharedPackMetadataCollection() {
  return getDb().collection<SharedPackMetadataDoc>('media_pack_metadata');
}
