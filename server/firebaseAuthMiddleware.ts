import type { NextFunction, Request, Response } from 'express';
import { getApp, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth, type DecodedIdToken } from 'firebase-admin/auth';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const AUTHORIZED_ADMIN_EMAIL = 'mallickhimanshusekhar1@gmail.com';

function resolveProjectId(): string {
  try {
    const configPath = path.resolve(__dirname, '..', 'firebase-applet-config.json');
    const raw = fs.readFileSync(configPath, 'utf8');
    const parsed = JSON.parse(raw) as { projectId?: string };
    if (parsed.projectId) return parsed.projectId;
  } catch {
    // Fallback below
  }
  return process.env.GOOGLE_CLOUD_PROJECT || 'august-xray-kk4jk';
}

const adminApp =
  getApps().length > 0
    ? getApp()
    : initializeApp({
        projectId: resolveProjectId(),
      });

const adminAuth = getAuth(adminApp);

export interface AuthenticatedUser {
  uid: string;
  email: string;
  emailVerified: boolean;
  name: string;
  authTimeMs: number;
  isAdmin: boolean;
}

export interface AuthedRequest extends Request {
  authUser?: AuthenticatedUser;
  rawBody?: Buffer;
}

export type SessionCheckFn = (uid: string) => {
  sessionsValidAfterMs: number;
  moderationStatus: 'active' | 'warned' | 'suspended' | 'banned';
  moderationReason?: string;
} | null;

let sessionChecker: SessionCheckFn | null = null;

export function registerSessionChecker(fn: SessionCheckFn): void {
  sessionChecker = fn;
}

export function extractBearerToken(req: Request): string | null {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    return null;
  }
  const token = header.slice('Bearer '.length).trim();
  return token.length > 20 ? token : null;
}

export async function verifyBearerIdToken(token: string): Promise<AuthenticatedUser> {
  // Starter Tier requirement: call verifyIdToken(token) WITHOUT checkRevoked=true.
  const decoded: DecodedIdToken = await adminAuth.verifyIdToken(token);
  const email = (decoded.email || '').trim().toLowerCase();
  const emailVerified = Boolean(decoded.email_verified);
  const authTimeSec = typeof decoded.auth_time === 'number' ? decoded.auth_time : 0;
  const authTimeMs = authTimeSec > 0 ? authTimeSec * 1000 : 0;

  return {
    uid: decoded.uid,
    email,
    emailVerified,
    name: typeof decoded.name === 'string' ? decoded.name : '',
    authTimeMs,
    isAdmin: emailVerified && email === AUTHORIZED_ADMIN_EMAIL.toLowerCase(),
  };
}

export async function optionalAuthMiddleware(
  req: AuthedRequest,
  _res: Response,
  next: NextFunction,
): Promise<void> {
  const token = extractBearerToken(req);
  if (!token) {
    next();
    return;
  }
  try {
    const authUser = await verifyBearerIdToken(token);
    if (sessionChecker) {
      const state = sessionChecker(authUser.uid);
      if (state && state.sessionsValidAfterMs > 0 && authUser.authTimeMs > 0) {
        if (authUser.authTimeMs < state.sessionsValidAfterMs) {
          next();
          return;
        }
      }
    }
    req.authUser = authUser;
  } catch {
    // Ignore invalid optional token
  }
  next();
}

export async function requireAuthMiddleware(
  req: AuthedRequest,
  res: Response,
  next: NextFunction,
): Promise<void> {
  const token = extractBearerToken(req);
  if (!token) {
    res.status(401).json({ ok: false, error: 'Authentication required. Please sign in.' });
    return;
  }

  try {
    const authUser = await verifyBearerIdToken(token);
    if (sessionChecker) {
      const state = sessionChecker(authUser.uid);
      if (state) {
        if (
          state.sessionsValidAfterMs > 0 &&
          authUser.authTimeMs > 0 &&
          authUser.authTimeMs < state.sessionsValidAfterMs
        ) {
          res.status(401).json({
            ok: false,
            code: 'SESSION_REVOKED',
            error: 'Session logged out from all devices. Please sign in again.',
          });
          return;
        }
        if (state.moderationStatus === 'banned') {
          res.status(403).json({
            ok: false,
            code: 'ACCOUNT_BANNED',
            error: `Account permanently restricted${state.moderationReason ? `: ${state.moderationReason}` : '.'}`,
          });
          return;
        }
      }
    }
    req.authUser = authUser;
    next();
  } catch {
    res.status(401).json({ ok: false, error: 'Invalid or expired authentication token.' });
  }
}

export function requireActiveAccountMiddleware(
  req: AuthedRequest,
  res: Response,
  next: NextFunction,
): void {
  const user = req.authUser;
  if (!user) {
    res.status(401).json({ ok: false, error: 'Authentication required.' });
    return;
  }
  if (sessionChecker) {
    const state = sessionChecker(user.uid);
    if (state && (state.moderationStatus === 'suspended' || state.moderationStatus === 'banned')) {
      res.status(403).json({
        ok: false,
        code: state.moderationStatus === 'suspended' ? 'ACCOUNT_SUSPENDED' : 'ACCOUNT_BANNED',
        error: `Your Study Circle account is ${state.moderationStatus}${state.moderationReason ? ` (${state.moderationReason})` : ''}. Submit an appeal if needed.`,
      });
      return;
    }
  }
  next();
}

export function requireVerifiedEmailMiddleware(
  req: AuthedRequest,
  res: Response,
  next: NextFunction,
): void {
  const user = req.authUser;
  if (!user) {
    res.status(401).json({ ok: false, error: 'Authentication required.' });
    return;
  }
  if (!user.emailVerified) {
    res.status(403).json({
      ok: false,
      code: 'EMAIL_VERIFICATION_REQUIRED',
      error: 'Please verify your email address before performing financial, creator, or quiz actions.',
    });
    return;
  }
  next();
}

export function requireAdminMiddleware(
  req: AuthedRequest,
  res: Response,
  next: NextFunction,
): void {
  const user = req.authUser;
  if (!user) {
    res.status(401).json({ ok: false, error: 'Authentication required.' });
    return;
  }
  if (!user.isAdmin) {
    res.status(403).json({
      ok: false,
      error: 'Access denied. Verified StudyVerse Admin privileges required.',
    });
    return;
  }
  next();
}

// Strict sliding-window limiter for sensitive endpoints (payments, payouts, uploads, quizzes)
const sensitiveBuckets = new Map<string, number[]>();

export function createStrictRateLimiter(bucketName: string, maxRequests: number, windowMs: number) {
  return (req: AuthedRequest, res: Response, next: NextFunction): void => {
    const actor = req.authUser?.uid || req.ip || req.socket.remoteAddress || 'anon';
    const key = `${bucketName}:${actor.slice(0, 64)}`;
    const now = Date.now();
    const hits = (sensitiveBuckets.get(key) || []).filter((ts) => now - ts < windowMs);
    if (hits.length >= maxRequests) {
      res.setHeader('Retry-After', String(Math.ceil(windowMs / 1000)));
      res.status(429).json({
        ok: false,
        error: `Rate limit exceeded for ${bucketName}. Please wait a moment and try again.`,
      });
      return;
    }
    hits.push(now);
    sensitiveBuckets.set(key, hits);
    if (sensitiveBuckets.size > 2000) {
      for (const [k, list] of sensitiveBuckets.entries()) {
        if (list.every((ts) => now - ts >= windowMs)) {
          sensitiveBuckets.delete(k);
        }
      }
    }
    next();
  };
}
