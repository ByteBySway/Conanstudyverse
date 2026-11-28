import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { getApp, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';

const FALLBACK_PROJECT_ID = 'august-xray-kk4jk';

let cachedProjectId = null;
let cachedAuth = null;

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

export function getAdminApp() {
  if (getApps().length > 0) {
    return getApp();
  }
  return initializeApp({ projectId: getFirebaseProjectId() });
}

export function getAdminAuth() {
  if (cachedAuth) return cachedAuth;
  cachedAuth = getAuth(getAdminApp());
  return cachedAuth;
}
