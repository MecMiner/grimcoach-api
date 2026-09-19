import express from 'express';
import cors from 'cors';
import { connectDatabase } from './config/database';

const app = express();

app.use(cors());
app.use(express.json());

// Middleware para garantir que o banco está conectado antes de atender a rota
app.use(async (_req, _res, next) => {
  try {
    await connectDatabase();
    next();
  } catch (error) {
    next(error);
  }
});

// Health check
app.get('/health', (_req, res) => {
  res.status(200).json({ status: 'ok', serverless: true, timestamp: new Date().toISOString() });
});

// Aqui depois plugaremos as rotas:
// app.use('/sessions', sessionRoutes);
// app.use('/users', userRoutes);

export default app;