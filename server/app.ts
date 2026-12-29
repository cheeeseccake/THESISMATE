import express, { type Request, type Response, type NextFunction } from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import aiRoutes from './aiRoutes.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const GOOGLE_CERTS_URL =
  'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';

let cachedCerts: Record<string, string> | null = null;
let certsExpiresAtMs = 0;

function resolveFirebaseProjectId(): string {
  if (process.env.FIREBASE_PROJECT_ID) {
    return process.env.FIREBASE_PROJECT_ID;
  }
  if (process.env.VITE_FIREBASE_PROJECT_ID) {
    return process.env.VITE_FIREBASE_PROJECT_ID;
  }

  const candidates = [
    path.resolve(__dirname, '../firebase-applet-config.json'),
    path.resolve(process.cwd(), 'firebase-applet-config.json'),
  ];

  for (const configPath of candidates) {
    if (fs.existsSync(configPath)) {
      const parsed = JSON.parse(fs.readFileSync(configPath, 'utf8')) as { projectId?: string };
      if (parsed.projectId) {
        return parsed.projectId;
      }
    }
  }

  throw new Error('Firebase projectId is not configured. Ensure firebase-applet-config.json is present or FIREBASE_PROJECT_ID is set.');
}

async function getGooglePublicCerts(forceRefresh = false): Promise<Record<string, string>> {
  const now = Date.now();
  if (!forceRefresh && cachedCerts && now < certsExpiresAtMs) {
    return cachedCerts;
  }

  const res = await fetch(GOOGLE_CERTS_URL);
  if (!res.ok) {
    throw new Error(`Failed to fetch Firebase public signing certificates (${res.status}).`);
  }

  const certs = (await res.json()) as Record<string, string>;
  const cacheControl = res.headers.get('cache-control') || '';
  const maxAgeMatch = cacheControl.match(/max-age=(\d+)/i);
  const maxAgeSec = maxAgeMatch ? Number(maxAgeMatch[1]) : 3600;

  cachedCerts = certs;
  certsExpiresAtMs = now + Math.max(60, Math.min(maxAgeSec, 86400)) * 1000;
  return certs;
}

function decodeBase64UrlJson<T>(segment: string): T {
  const json = Buffer.from(segment, 'base64url').toString('utf8');
  return JSON.parse(json) as T;
}

// Verify Firebase ID token strictly per Google's official specification using Node built-in crypto
// (avoids firebase-admin -> jwks-rsa -> jose ESM require() crashes on Node 20 serverless runtimes)
async function verifyFirebaseIdToken(token: string, projectId: string): Promise<{ uid: string; email?: string }> {
  const parts = token.split('.');
  if (parts.length !== 3) {
    throw new Error('Malformed token.');
  }

  const [headerB64, payloadB64, signatureB64] = parts;
  if (!headerB64 || !payloadB64 || !signatureB64) {
    throw new Error('Malformed token segments.');
  }

  const header = decodeBase64UrlJson<{ alg?: string; kid?: string }>(headerB64);
  if (header.alg !== 'RS256' || typeof header.kid !== 'string' || !header.kid) {
    throw new Error('Invalid token algorithm or key id.');
  }

  let certs = await getGooglePublicCerts(false);
  let certPem = certs[header.kid];
  if (!certPem) {
    // Key rotation fallback: refresh once
    certs = await getGooglePublicCerts(true);
    certPem = certs[header.kid];
  }
  if (!certPem) {
    throw new Error('Signing certificate not found for token.');
  }

  const verifier = crypto.createVerify('RSA-SHA256');
  verifier.update(`${headerB64}.${payloadB64}`);
  verifier.end();
  const signature = Buffer.from(signatureB64, 'base64url');
  const isValidSig = verifier.verify(certPem, signature);
  if (!isValidSig) {
    throw new Error('Invalid token signature.');
  }

  const payload = decodeBase64UrlJson<{
    exp?: number;
    iat?: number;
    aud?: string;
    iss?: string;
    sub?: string;
    auth_time?: number;
    email?: string;
  }>(payloadB64);

  const nowSec = Math.floor(Date.now() / 1000);
  const expectedIssuer = `https://securetoken.google.com/${projectId}`;

  if (typeof payload.exp !== 'number' || payload.exp <= nowSec) {
    throw new Error('Token expired.');
  }
  if (typeof payload.iat !== 'number' || payload.iat > nowSec + 30) {
    throw new Error('Token issued in the future.');
  }
  if (payload.aud !== projectId) {
    throw new Error('Token audience mismatch.');
  }
  if (payload.iss !== expectedIssuer) {
    throw new Error('Token issuer mismatch.');
  }
  if (typeof payload.sub !== 'string' || !payload.sub || payload.sub.length > 128) {
    throw new Error('Invalid token subject.');
  }
  if (typeof payload.auth_time === 'number' && payload.auth_time > nowSec + 30) {
    throw new Error('Invalid auth_time.');
  }

  return { uid: payload.sub, email: payload.email };
}

// Require verified Firebase ID token on all protected /api/* routes
export async function requireAuth(req: Request, res: Response, next: NextFunction): Promise<void> {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required. Please sign in.' });
    return;
  }

  const token = header.slice('Bearer '.length).trim();
  if (!token) {
    res.status(401).json({ error: 'Missing authentication token.' });
    return;
  }

  let projectId: string;
  try {
    projectId = resolveFirebaseProjectId();
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Firebase projectId is not configured.';
    res.status(500).json({ error: message });
    return;
  }

  try {
    const decoded = await verifyFirebaseIdToken(token, projectId);
    (req as Request & { userUid?: string }).userUid = decoded.uid;
    next();
  } catch {
    res.status(401).json({ error: 'Session expired or invalid token. Please sign in again.' });
  }
}

export function createApiRouter(): express.Router {
  const api = express.Router();

  // Public health endpoint
  api.get('/health', (_req: Request, res: Response) => {
    res.json({ status: 'ok', service: 'thesismate-ai' });
  });

  // Protected AI & analyzer routes
  api.use('/', requireAuth, aiRoutes);

  return api;
}

export function apiErrorHandler(err: Error, _req: Request, res: Response, _next: NextFunction): void {
  res.status(500).json({ error: err.message || 'Internal server error.' });
}
