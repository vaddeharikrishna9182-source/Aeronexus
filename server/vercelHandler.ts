import dotenv from 'dotenv';
import type { IncomingMessage, ServerResponse } from 'http';
import { createApiApp } from './app.ts';

dotenv.config();

const app = createApiApp();

/**
 * Vercel Serverless Function handler for all /api/* requests.
 * Normalizes req.url if a platform rewrite strips the /api prefix.
 */
export default function handler(req: IncomingMessage, res: ServerResponse) {
  const url = req.url || '/';
  if (!url.startsWith('/api')) {
    req.url = url === '/' ? '/api' : `/api${url.startsWith('/') ? '' : '/'}${url}`;
  }
  return (app as unknown as (r: IncomingMessage, s: ServerResponse) => unknown)(req, res);
}
