import express from 'express';
import { apiRouter } from './routes/api.ts';
import { getDb } from './store.ts';

/**
 * Creates the Express application wired with AeroNexus security headers,
 * JSON body parsing, API routes, and error handling. Shared between the
 * standalone server (server.ts) and serverless deployments (Vercel).
 */
export function createApiApp() {
  getDb();

  const app = express();
  app.set('trust proxy', 1);

  // Basic security headers (avoid X-Frame-Options to remain compatible with preview iframe)
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  app.use(express.json({ limit: '1mb' }));

  // Mount AeroNexus API routes with no-store caching
  app.use(
    '/api',
    (_req, res, next) => {
      res.setHeader('Cache-Control', 'no-store');
      next();
    },
    apiRouter,
  );

  // Global safe API error handler
  app.use(
    '/api',
    (
      err: Error,
      _req: express.Request,
      res: express.Response,
      _next: express.NextFunction,
    ) => {
      console.error('[AeroNexus API Error]', err.message);
      res.status(500).json({ error: 'An unexpected server error occurred.' });
    },
  );

  return app;
}
