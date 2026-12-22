# GrimCoach API (`grimcoach-api`)

API Principal do ecossistema **GrimCoach** (Node.js + TypeScript + Express 5 + Mongoose 9 + Zod 4), alinhada à fonte única de verdade `CONTRATO_API_DADOS.md` (`v1.5.0`).

## Responsabilidades

- **Autenticação & Sessões:** `POST /api/auth/register`, `POST /api/auth/login`, `POST /api/auth/refresh` (com rotação de refresh token e detecção de reuso), `POST /api/auth/logout`, `GET /api/auth/me`, `PATCH /api/auth/me` — atendendo App Mobile (`android`, `ios`) e Portal Web (`web`) com papéis `parent | specialist | admin`.
- **Perfis & Vínculo `GRIM-XXXX`:** `GET /api/profiles`, `POST /api/profiles`, `POST /api/profiles/link`, `GET /api/profiles/:profileId`, `PATCH /api/profiles/:profileId`.
- **Manifest Versionado & Mídias 24/7 (MongoDB Atlas `grimcoach`):** `GET /api/content/manifest`, `GET /api/media/expressions` (leitura direta de `amostras_faciais` + `media_pack_metadata` populados pela API Python), `GET /api/media/assessment-videos`, `GET /api/media/tutorial-videos`, `GET /api/media/phase-covers`, `GET /api/media/overview` (especialista/admin).
- **Loja & Protocolo Clínico:** `GET /api/shop/catalog`, `POST /api/profiles/:profileId/purchase` (débito atômico + idempotência), `GET /api/assessments/protocol`.
- **Avaliações Clínicas, Telemetria & Ranking:** `POST /api/profiles/:profileId/assessments`, `GET /api/profiles/:profileId/assessments`, `POST /api/profiles/:profileId/sessions`, `GET /api/profiles/:profileId/sessions`, `GET /api/ranking/weekly`, `POST /api/ranking/weekly/score`.
- **Sincronização Offline-First Idempotente:** `POST /api/sync/batch` (suporta `ASSESSMENT_COMPLETED`, `PHASE_SESSION_COMPLETED`, `SHOP_PURCHASE`, `MISSION_CLAIMED`, `MASCOT_UPDATED`).
- **Webhook da API Python (`grimcoach-media-api`):** `POST /api/webhooks/media` (validação `X-Webhook-Secret` + invalidação imediata de cache de manifest/mídias).

## Execução Local (Porta `3333`)

1. Copie `.env.example` para `.env` e configure `MONGO_URI` (o banco padrão compartilhado é `MONGO_DB_NAME=grimcoach`).
2. Instale dependências (se necessário):
   ```bash
   npm install
   ```
3. Popule catálogo inicial e contas de desenvolvimento (`especialista@grimcoach.local` / `grimcoach-dev`, `responsavel@grimcoach.local` / `grimcoach-parent`, perfil `GRIM-4821`):
   ```bash
   npm run seed
   ```
4. Inicie o servidor local na porta `3333`:
   ```bash
   npm run dev
   ```
5. Valide tipos e testes automatizados:
   ```bash
   npm run typecheck
   npm test
   ```

## Deploy na Vercel & Segurança em Produção

- Entrypoint serverless configurado em `api/index.ts` com `vercel.json` (`buildCommand: "npm run typecheck"`, headers de segurança no Edge e rewrite para `/api/index`).
- Proteções ativas na aplicação:
  - Sanitização recursiva contra **NoSQL Injection** (`$`-keys + validação estrita Zod v4), **Prototype Pollution** (`__proto__`/`constructor`/`prototype`) e JSON nesting DoS.
  - Exigência de `Content-Type: application/json` em rotas de escrita (bloqueio a CSRF via formulário simples).
  - Rate limiting em duas camadas: L1 em memória + **L2 distribuído no MongoDB** (`rate_limit_buckets` com TTL) para `/api/auth/login`, `/api/auth/register`, `/api/auth/refresh`, `/api/profiles/link` e `/api/webhooks/media`.
  - Proteção contra enumeração de e-mail por tempo de resposta (`scrypt` constante) e rotação de `refreshToken` com detecção de reuso.
  - `Cache-Control: no-store` padrão em rotas autenticadas/privadas e `ETag` (`304`) apenas em pacotes públicos de mídia/manifest.
- Variáveis obrigatórias na Vercel (ver `.env.example`): `NODE_ENV=production`, `MONGO_URI`, `MONGO_DB_NAME=grimcoach`, `JWT_ACCESS_SECRET` (>= 32 chars), `JWT_REFRESH_SECRET` (>= 32 chars, distinta da anterior), `CORS_ALLOWED_ORIGINS` (sem `*`), `PUBLIC_MEDIA_BASE_URL` (HTTPS), `CDN_BASE_URL` (HTTPS), `INTERNAL_API_KEY` (igual à `MAIN_API_KEY` do `grimcoach-web`) e `WEBHOOK_SECRET` (igual à `NODE_WEBHOOK_SECRET` da `grimcoach-media-api`).
