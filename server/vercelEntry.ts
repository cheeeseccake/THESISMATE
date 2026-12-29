import express from 'express';
import { createApiRouter, apiErrorHandler } from './app.ts';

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

export default app;
