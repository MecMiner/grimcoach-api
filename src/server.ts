import type { Server } from 'node:http';
import app from './app.js';
import { CONTRACT_VERSION } from './config/constants.js';
import { connectDatabase, disconnectDatabase } from './config/database.js';
import { env } from './config/env.js';

let server: Server | null = null;

async function startLocalServer(): Promise<void> {
  try {
    await connectDatabase();
    server = app.listen(env.PORT, () => {
      console.log(
        `🚀 GrimCoach API rodando em http://localhost:${env.PORT} [env: ${env.NODE_ENV} | db: ${env.MONGO_DB_NAME} | contrato: v${CONTRACT_VERSION}]`
      );
    });
  } catch (error) {
    console.error('❌ Falha ao iniciar o servidor local:', error);
    process.exit(1);
  }
}

async function shutdown(signal: string): Promise<void> {
  console.log(`\n🛑 Sinal ${signal} recebido. Encerrando GrimCoach API com segurança...`);
  try {
    if (server) {
      await new Promise<void>((resolve, reject) => {
        server!.close((err) => (err ? reject(err) : resolve()));
      });
    }
    await disconnectDatabase();
    console.log('✅ Servidor e conexão MongoDB encerrados.');
    process.exit(0);
  } catch (error) {
    console.error('❌ Erro ao encerrar servidor:', error);
    process.exit(1);
  }
}

process.on('SIGINT', () => {
  void shutdown('SIGINT');
});
process.on('SIGTERM', () => {
  void shutdown('SIGTERM');
});

void startLocalServer();
