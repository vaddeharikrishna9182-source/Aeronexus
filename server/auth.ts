import crypto from 'crypto';
import type { Request, Response, NextFunction } from 'express';
import type { SafeUser, UserRecord, UserRole } from './types.ts';
import { addAuditLog } from './store.ts';

interface SessionEntry {
  token: string;
  userId: string;
  role: UserRole;
  email: string;
  name: string;
  createdAt: number;
  expiresAt: number;
}

const SESSION_TTL_MS = 12 * 60 * 60 * 1000; // 12 hours
const sessions = new Map<string, SessionEntry>();

// Signing secret stays strictly in memory if env var is unset
const EPHEMERAL_SECRET = crypto.randomBytes(32).toString('hex');

export function hashPassword(password: string): { hash: string; salt: string } {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return { hash, salt };
}

export function verifyPassword(password: string, salt: string, storedHash: string): boolean {
  try {
    const derived = crypto.scryptSync(password, salt, 64);
    const stored = Buffer.from(storedHash, 'hex');
    if (derived.length !== stored.length) return false;
    return crypto.timingSafeEqual(derived, stored);
  } catch {
    return false;
  }
}

export function toSafeUser(user: UserRecord): SafeUser {
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    role: user.role,
    createdAt: user.createdAt,
    lastLoginAt: user.lastLoginAt,
  };
}

export function createSession(user: UserRecord): string {
  const raw = crypto.randomBytes(32).toString('hex');
  const sig = crypto
    .createHmac('sha256', process.env.SESSION_SECRET || EPHEMERAL_SECRET)
    .update(raw)
    .digest('hex')
    .slice(0, 16);
  const token = `${raw}.${sig}`;
  const now = Date.now();
  sessions.set(token, {
    token,
    userId: user.id,
    role: user.role,
    email: user.email,
    name: user.name,
    createdAt: now,
    expiresAt: now + SESSION_TTL_MS,
  });
  return token;
}

export function deleteSession(token: string | undefined): void {
  if (!token) return;
  sessions.delete(token);
}

export function extractBearerToken(req: Request): string | undefined {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return undefined;
  return header.slice(7).trim();
}

export interface AuthenticatedRequest extends Request {
  authUser?: SessionEntry;
}

export function requireAuth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
): void {
  const token = extractBearerToken(req);
  if (!token) {
    res.status(401).json({ error: 'Authentication required. Please sign in.' });
    return;
  }
  const session = sessions.get(token);
  if (!session || session.expiresAt < Date.now()) {
    if (session) sessions.delete(token);
    res.status(401).json({ error: 'Session expired or invalid. Please sign in again.' });
    return;
  }
  req.authUser = session;
  next();
}

export function requireRole(...allowedRoles: UserRole[]) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction): void => {
    if (!req.authUser) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    if (!allowedRoles.includes(req.authUser.role)) {
      addAuditLog({
        actorId: req.authUser.userId,
        actorEmail: req.authUser.email,
        actorRole: req.authUser.role,
        action: 'UNAUTHORIZED_ACCESS_ATTEMPT',
        category: 'AUTH',
        resourceType: 'ENDPOINT',
        resourceId: req.originalUrl,
        details: `Role ${req.authUser.role} attempted action requiring ${allowedRoles.join(', ')}`,
        outcome: 'FAILURE',
      });
      res.status(403).json({
        error: `Insufficient permissions. Requires role: ${allowedRoles.join(' or ')}.`,
      });
      return;
    }
    next();
  };
}

export function maskEmail(email: string): string {
  const [local, domain] = email.split('@');
  if (!local || !domain) return '***';
  const visible = local.slice(0, Math.min(2, local.length));
  return `${visible}***@${domain}`;
}

export function maskPhone(phone: string): string {
  if (phone.length <= 4) return '****';
  return `${phone.slice(0, 3)}****${phone.slice(-3)}`;
}

// Lightweight per-IP sliding window rate limiter
const rateBuckets = new Map<string, { count: number; resetAt: number }>();

export function rateLimit(maxRequests: number, windowMs: number) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const key = `${req.ip || 'unknown'}:${req.baseUrl}${req.path}`;
    const now = Date.now();
    const current = rateBuckets.get(key);
    if (!current || current.resetAt <= now) {
      rateBuckets.set(key, { count: 1, resetAt: now + windowMs });
      next();
      return;
    }
    if (current.count >= maxRequests) {
      res.status(429).json({
        error: 'Too many requests. Please slow down and try again shortly.',
      });
      return;
    }
    current.count += 1;
    next();
  };
}
