// src/server.ts
import app from './app';
import { env } from './config/env';
import { connectDatabase } from './config/database';

async function startLocalServer() {
  try {
    await connectDatabase();
    app.listen(env.PORT, () => {
      console.log(`🚀 GrimCoach Server rodando localmente na porta ${env.PORT} [${env.NODE_ENV}]`);
    });
  } catch (error) {
    console.error('Falha ao iniciar o servidor local:', error);
    process.exit(1);
  }
}

startLocalServer();