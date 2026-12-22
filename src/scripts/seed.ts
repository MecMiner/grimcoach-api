import {
  DEFAULT_MASCOT_CONFIG,
  DEFAULT_UNLOCKED_ITEMS,
  getIsoWeekKey,
} from '../config/constants.js';
import { connectDatabase, disconnectDatabase } from '../config/database.js';
import { env } from '../config/env.js';
import {
  buildDefaultAssessmentProtocol,
  buildDefaultAssessmentVideos,
  buildDefaultPhaseCovers,
  buildDefaultShopItems,
  buildDefaultTutorialVideos,
} from '../data/defaultCatalog.js';
import { AssessmentProtocolModel } from '../models/AssessmentProtocol.js';
import { ChildProfileModel } from '../models/ChildProfile.js';
import { GuardianModel } from '../models/Guardian.js';
import { MediaAssetModel } from '../models/MediaAsset.js';
import { getSharedPackMetadataCollection } from '../models/SharedMediaModels.js';
import { ShopItemModel } from '../models/ShopItem.js';
import { WeeklyRankingModel } from '../models/WeeklyRanking.js';
import { hashPassword } from '../utils/crypto.js';

async function seedCatalogAndMedia(): Promise<void> {
  const shopItems = buildDefaultShopItems();
  for (const item of shopItems) {
    await ShopItemModel.updateOne(
      { id: item.id },
      { $setOnInsert: item },
      { upsert: true }
    );
  }

  const protocol = buildDefaultAssessmentProtocol();
  await AssessmentProtocolModel.updateOne(
    { protocolVersion: protocol.protocolVersion },
    { $setOnInsert: protocol },
    { upsert: true }
  );

  const mediaAssets = [
    ...buildDefaultAssessmentVideos(),
    ...buildDefaultTutorialVideos(),
    ...buildDefaultPhaseCovers(),
  ];
  for (const asset of mediaAssets) {
    await MediaAssetModel.updateOne(
      { id: asset.id },
      { $setOnInsert: asset },
      { upsert: true }
    );
  }

  const packMeta = getSharedPackMetadataCollection();
  const packDefaults: Array<{ _id: string; packVersion: number }> = [
    { _id: 'expressionImages', packVersion: 1 },
    { _id: 'assessmentVideos', packVersion: 2 },
    { _id: 'tutorialVideos', packVersion: 1 },
    { _id: 'phaseCovers', packVersion: 1 },
    { _id: 'shopCatalog', packVersion: 2 },
  ];

  for (const meta of packDefaults) {
    await packMeta.updateOne(
      { _id: meta._id },
      { $setOnInsert: { packVersion: meta.packVersion, updatedAt: new Date() } },
      { upsert: true }
    );
  }

  console.log(
    `✅ Catálogo verificado: ${shopItems.length} itens da loja, protocolo v${protocol.protocolVersion} e ${mediaAssets.length} mídias base.`
  );
}

async function seedDevAccounts(): Promise<void> {
  if (env.IS_PRODUCTION) {
    console.log('ℹ️  Ambiente de produção detectado — contas de demonstração ignoradas.');
    return;
  }

  const accounts = [
    {
      guardianId: 'guard_specialist_01',
      name: 'Dra. Ana Especialista FACS',
      email: 'especialista@grimcoach.local',
      password: 'grimcoach-dev',
      role: 'specialist' as const,
      institution: 'UFMS • Laboratório FACS',
    },
    {
      guardianId: 'guard_admin_01',
      name: 'Administrador GrimCoach',
      email: 'admin@grimcoach.local',
      password: 'grimcoach-admin',
      role: 'admin' as const,
      institution: 'GrimCoach',
    },
    {
      guardianId: 'guard_parent_01',
      name: 'Maria Silva',
      email: 'responsavel@grimcoach.local',
      password: 'grimcoach-parent',
      role: 'parent' as const,
      institution: 'UFMS',
    },
  ];

  for (const acc of accounts) {
    const existing = await GuardianModel.findOne({ email: acc.email }).lean();
    if (!existing) {
      const passwordHash = await hashPassword(acc.password);
      await GuardianModel.create({
        guardianId: acc.guardianId,
        name: acc.name,
        email: acc.email,
        passwordHash,
        role: acc.role,
        institution: acc.institution,
        active: true,
      });
      console.log(`✅ Conta dev criada: ${acc.email} [${acc.role}]`);
    } else {
      console.log(`ℹ️  Conta dev já existe: ${acc.email} [${existing.role}]`);
    }
  }

  const weekKey = getIsoWeekKey();
  const demoChild = await ChildProfileModel.findOne({ id: 'child_demo_001' }).lean();
  if (!demoChild) {
    await ChildProfileModel.create({
      schemaVersion: 1,
      id: 'child_demo_001',
      guardianId: 'guard_parent_01',
      linkedGuardianIds: ['guard_parent_01'],
      name: 'Lucas Silva',
      nickname: 'Luquinhas',
      birthDate: '12/05/2018',
      accessCode: 'GRIM-4821',
      avatarIcon: '🦁',
      stars: 145,
      score: 210,
      weeklyScore: 125,
      weekKey,
      playerLevel: 3,
      unlockedItemIds: [...DEFAULT_UNLOCKED_ITEMS, 'body_greenA'],
      currentConfig: { ...DEFAULT_MASCOT_CONFIG, bodyKey: 'greenA' },
      totalSessionsPlayed: 6,
      playedPhaseIds: [1, 2, 6, 7, 9],
      phaseStars: {
        '1_nivel1': 3,
        '2_nivel1': 2,
        '6_nivel1': 3,
        '7_nivel1': 3,
        '9_nivel1': 2,
      },
      claimedMissionIds: ['mission_first_game'],
      hasCustomizedMascot: true,
      lastSyncedAt: new Date(),
    });
    console.log('✅ Perfil de criança demo criado: child_demo_001 (GRIM-4821)');
  }

  await WeeklyRankingModel.updateOne(
    { weekKey, profileId: 'child_demo_001' },
    {
      $setOnInsert: {
        weekKey,
        profileId: 'child_demo_001',
        accessCode: 'GRIM-4821',
        name: 'Luquinhas',
        avatarIcon: '🦁',
        weeklyPoints: 125,
        totalScore: 210,
        playerLevel: 3,
      },
    },
    { upsert: true }
  );
}

async function runSeed(): Promise<void> {
  try {
    await connectDatabase();
    await seedCatalogAndMedia();
    await seedDevAccounts();
  } finally {
    await disconnectDatabase();
  }
}

runSeed()
  .then(() => {
    console.log('🌱 Seed concluído com sucesso.');
    process.exit(0);
  })
  .catch((err) => {
    console.error('❌ Erro ao executar seed:', err);
    process.exit(1);
  });
