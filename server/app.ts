import express, { type Request, type Response, type NextFunction } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import aiRoutes from './aiRoutes.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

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

// Lazily load and initialize Firebase Admin strictly for verifying client ID tokens (requires no IAM role)
async function getAdminAuth() {
  const [{ initializeApp, getApps, getApp }, { getAuth }] = await Promise.all([
    import('firebase-admin/app'),
    import('firebase-admin/auth'),
  ]);
  const adminApp = getApps().length
    ? getApp()
    : initializeApp({ projectId: resolveFirebaseProjectId() });
  return getAuth(adminApp);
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

  let adminAuth;
  try {
    adminAuth = await getAdminAuth();
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Firebase Admin initialization failed.';
    res.status(500).json({ error: message });
    return;
  }

  try {
    const decoded = await adminAuth.verifyIdToken(token);
    if (!decoded.uid) {
      res.status(401).json({ error: 'Invalid authentication token.' });
      return;
    }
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
