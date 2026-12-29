import express from 'express';
import { createApiRouter, apiErrorHandler } from '../server/app.ts';

const app = express();

app.use(express.json({ limit: '5mb' }));
app.use('/api', createApiRouter());
app.use(apiErrorHandler);

export default app;
