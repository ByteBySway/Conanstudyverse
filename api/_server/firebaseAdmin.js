import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const FALLBACK_PROJECT_ID = 'august-xray-kk4jk';
const GOOGLE_CERTS_URL =
  'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';

let cachedProjectId = null;
let cachedCerts = null;
let cachedCertsExpiresAtMs = 0;

function getModuleDir() {
  try {
    return path.dirname(fileURLToPath(import.meta.url));
  } catch {
    return process.cwd();
  }
}

export function getFirebaseProjectId() {
  if (cachedProjectId) return cachedProjectId;

  const envProjectId = (
    process.env.FIREBASE_PROJECT_ID ||
    process.env.GOOGLE_CLOUD_PROJECT ||
    process.env.GCLOUD_PROJECT ||
    ''
  ).trim();
  if (envProjectId) {
    cachedProjectId = envProjectId;
    return cachedProjectId;
  }

  const candidatePaths = [
    path.resolve(process.cwd(), 'firebase-applet-config.json'),
    path.resolve(getModuleDir(), '..', '..', 'firebase-applet-config.json'),
    path.resolve(getModuleDir(), '..', 'firebase-applet-config.json'),
  ];

  for (const configPath of candidatePaths) {
    try {
      if (fs.existsSync(configPath)) {
        const raw = fs.readFileSync(configPath, 'utf8');
        const parsed = JSON.parse(raw);
        if (typeof parsed.projectId === 'string' && parsed.projectId.trim()) {
          cachedProjectId = parsed.projectId.trim();
          return cachedProjectId;
        }
      }
    } catch {
      // Fall through to next candidate or safe default
    }
  }

  cachedProjectId = FALLBACK_PROJECT_ID;
  return cachedProjectId;
}

function parseMaxAgeSeconds(cacheControlHeader) {
  if (!cacheControlHeader) return 3600;
  const match = /max-age=(\d+)/i.exec(cacheControlHeader);
  if (!match) return 3600;
  const secs = Number(match[1]);
  return Number.isFinite(secs) && secs > 60 ? secs : 3600;
}

async function fetchGooglePublicCerts(forceRefresh = false) {
  const now = Date.now();
  if (!forceRefresh && cachedCerts && now < cachedCertsExpiresAtMs) {
    return cachedCerts;
  }

  const res = await fetch(GOOGLE_CERTS_URL, {
    headers: { Accept: 'application/json' },
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) {
    if (cachedCerts) return cachedCerts;
    const err = new Error(`Failed to fetch Firebase public certificates (HTTP ${res.status}).`);
    err.code = 'auth/certs-fetch-failed';
    throw err;
  }

  const certs = await res.json();
  if (!certs || typeof certs !== 'object') {
    const err = new Error('Invalid Firebase public certificate payload.');
    err.code = 'auth/certs-invalid';
    throw err;
  }

  const maxAgeSec = parseMaxAgeSeconds(res.headers.get('cache-control'));
  cachedCerts = certs;
  cachedCertsExpiresAtMs = now + maxAgeSec * 1000;
  return cachedCerts;
}

function decodeBase64UrlJson(segment) {
  const raw = Buffer.from(segment, 'base64url').toString('utf8');
  return JSON.parse(raw);
}

/**
 * Cryptographically verifies a Firebase Auth ID Token (RS256 JWT) against
 * Google's official X.509 public certificates using Node's native node:crypto.
 * Avoids firebase-admin CJS/ESM (jwks-rsa/jose) ERR_REQUIRE_ESM crashes on Vercel Node 22.
 */
export async function verifyFirebaseIdToken(idToken) {
  if (typeof idToken !== 'string' || !idToken.trim()) {
    const err = new Error('Firebase ID token must be a non-empty string.');
    err.code = 'auth/argument-error';
    throw err;
  }

  const parts = idToken.trim().split('.');
  if (parts.length !== 3) {
    const err = new Error('Firebase ID token is malformed.');
    err.code = 'auth/invalid-id-token';
    throw err;
  }

  const [headerB64, payloadB64, signatureB64] = parts;
  let header;
  let payload;
  try {
    header = decodeBase64UrlJson(headerB64);
    payload = decodeBase64UrlJson(payloadB64);
  } catch {
    const err = new Error('Unable to decode Firebase ID token.');
    err.code = 'auth/invalid-id-token';
    throw err;
  }

  if (!header || header.alg !== 'RS256' || typeof header.kid !== 'string' || !header.kid) {
    const err = new Error('Firebase ID token has an invalid header.');
    err.code = 'auth/invalid-id-token';
    throw err;
  }

  const projectId = getFirebaseProjectId();
  const expectedIssuer = `https://securetoken.google.com/${projectId}`;
  const nowSec = Math.floor(Date.now() / 1000);

  if (typeof payload?.exp !== 'number' || payload.exp <= nowSec) {
    const err = new Error('Firebase ID token has expired.');
    err.code = 'auth/id-token-expired';
    throw err;
  }

  if (typeof payload.iat !== 'number' || payload.iat > nowSec + 300) {
    const err = new Error('Firebase ID token issued-at time is invalid.');
    err.code = 'auth/invalid-id-token';
    throw err;
  }

  if (typeof payload.auth_time === 'number' && payload.auth_time > nowSec + 300) {
    const err = new Error('Firebase ID token auth_time is invalid.');
    err.code = 'auth/invalid-id-token';
    throw err;
  }

  if (payload.aud !== projectId) {
    const err = new Error('Firebase ID token has incorrect audience.');
    err.code = 'auth/invalid-id-token';
    throw err;
  }

  if (payload.iss !== expectedIssuer) {
    const err = new Error('Firebase ID token has incorrect issuer.');
    err.code = 'auth/invalid-id-token';
    throw err;
  }

  if (typeof payload.sub !== 'string' || !payload.sub || payload.sub.length > 128) {
    const err = new Error('Firebase ID token has an invalid subject.');
    err.code = 'auth/invalid-id-token';
    throw err;
  }

  let certs = await fetchGooglePublicCerts(false);
  let certPem = certs[header.kid];
  if (!certPem) {
    certs = await fetchGooglePublicCerts(true);
    certPem = certs[header.kid];
  }

  if (typeof certPem !== 'string' || !certPem.includes('BEGIN CERTIFICATE')) {
    const err = new Error('No matching Google signing certificate found for Firebase ID token.');
    err.code = 'auth/invalid-id-token';
    throw err;
  }

  const signingInput = Buffer.from(`${headerB64}.${payloadB64}`, 'utf8');
  const signature = Buffer.from(signatureB64, 'base64url');
  const isValid = crypto.verify('RSA-SHA256', signingInput, certPem, signature);

  if (!isValid) {
    const err = new Error('Firebase ID token signature verification failed.');
    err.code = 'auth/invalid-id-token';
    throw err;
  }

  return {
    ...payload,
    uid: payload.sub,
    email: typeof payload.email === 'string' ? payload.email : undefined,
    email_verified: Boolean(payload.email_verified),
  };
}

const lightweightAuthAdapter = {
  verifyIdToken: verifyFirebaseIdToken,
};

export function getAdminAuth() {
  return lightweightAuthAdapter;
}
