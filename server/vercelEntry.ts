import express, { type Request, type Response } from 'express';
import firebaseConfig from '../firebase-applet-config.json';
import { createApiRouter, apiErrorHandler } from './app.ts';

// Ensure Firebase projectId is available in Vercel serverless bundles without relying on external JSON file copying
if (!process.env.FIREBASE_PROJECT_ID && firebaseConfig?.projectId) {
  process.env.FIREBASE_PROJECT_ID = firebaseConfig.projectId;
}

const app = express();

// If Vercel already parsed a JSON request body, avoid re-consuming the stream in express.json()
app.use((req, _res, next) => {
  const contentType = req.headers['content-type'] || '';
  if (
    contentType.includes('application/json') &&
    req.body &&
    typeof req.body === 'object' &&
    !Buffer.isBuffer(req.body)
  ) {
    (req as express.Request & { _body?: boolean })._body = true;
  }
  next();
});

app.use(express.json({ limit: '5mb' }));
app.use('/api', createApiRouter());
app.use(apiErrorHandler);

export default function handler(req: Request, res: Response): void {
  try {
    app(req, res);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unexpected serverless handler failure.';
    if (!res.headersSent) {
      res.status(500).json({ error: message });
    }
  }
}
