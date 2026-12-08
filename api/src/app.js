import cors from 'cors';
import express from 'express';
import { env } from './config/env.js';
import { requireAuth } from './middleware/auth.js';
import { HttpError, errorHandler, notFound } from './middleware/errors.js';
import productsRouter from './routes/products.js';
import reportsRouter from './routes/reports.js';
import salesRouter from './routes/sales.js';

const allowedOrigins = new Set(env.allowedOrigins);

const corsOptions = {
  origin(origin, callback) {
    // Sem cabeçalho Origin (curl, servidores, apps): o CORS não se aplica; quem protege é o token.
    if (!origin) return callback(null, true);
    if (allowedOrigins.has(origin)) return callback(null, true);
    return callback(new HttpError(403, 'origin_not_allowed', 'Origem não permitida pelo CORS.'));
  },
  methods: ['GET', 'POST', 'OPTIONS'],
  allowedHeaders: ['Authorization', 'Content-Type', 'Idempotency-Key'],
  maxAge: 600,
};

function securityHeaders(req, res, next) {
  res.set({
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'no-referrer',
    'Cache-Control': 'no-store',
  });
  next();
}

function requestLog(req, res, next) {
  const start = Date.now();
  res.on('finish', () => {
    // Só método e caminho: nunca registre cabeçalhos (Authorization) nem corpo.
    console.log(`${req.method} ${req.path} ${res.statusCode} ${Date.now() - start}ms`);
  });
  next();
}

export function createApp() {
  const app = express();
  app.disable('x-powered-by');

  app.use(requestLog);
  app.use(securityHeaders);
  app.use(cors(corsOptions)); // responde ao preflight (OPTIONS) antes da autenticação
  app.use(express.json({ limit: '50kb' }));

  app.get('/health', (req, res) => res.json({ status: 'ok' }));

  app.use('/products', requireAuth, productsRouter);
  app.use('/sales', requireAuth, salesRouter);
  app.use('/reports', requireAuth, reportsRouter);

  app.use(notFound);
  app.use(errorHandler);

  return app;
}