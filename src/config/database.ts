import mongoose from 'mongoose';
import { env } from './env';

interface MongooseCache {
  conn: typeof mongoose | null;
  promise: Promise<typeof mongoose> | null;
}

// Declaração no escopo global para persistir entre invocações da mesma instância serverless
declare global {
  var mongooseCache: MongooseCache | undefined;
}

let cached: MongooseCache = global.mongooseCache || { conn: null, promise: null };

if (!global.mongooseCache) {
  global.mongooseCache = cached;
}

export async function connectDatabase(): Promise<typeof mongoose> {
  if (cached.conn) {
    return cached.conn;
  }

  if (!cached.promise) {
    const opts = {
      bufferCommands: false, // Desativa buffer para falhar rápido se a conexão cair
      maxPoolSize: 10,       // Mantém o número de conexões por container baixo
    };

    cached.promise = mongoose.connect(env.MONGO_URI, opts).then((m) => {
      console.log('✅ Conectado ao MongoDB Atlas (instância reutilizável)');
      return m;
    });
  }

  try {
    cached.conn = await cached.promise;
  } catch (e) {
    cached.promise = null;
    throw e;
  }

  return cached.conn;
}