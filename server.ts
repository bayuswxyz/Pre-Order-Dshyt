import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import {
  handleCheckTemanQrisStatus,
  handleCreateTemanQrisPayment,
  handleSandboxSimulateTemanQris,
  handleTemanQrisWebhook,
} from './server/temanqrisHandlers.ts';

const PORT = Number(process.env.PORT) || 3000;
const IS_PRODUCTION = process.env.NODE_ENV === 'production';

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);

  // Webhook MUST receive exact raw body bytes BEFORE express.json() for HMAC-SHA256 verification
  app.post(
    '/api/payments/temanqris/webhook',
    express.raw({ type: '*/*', limit: '256kb' }),
    async (req: Request, res: Response) => {
      const rawBuffer = Buffer.isBuffer(req.body)
        ? req.body
        : Buffer.from(typeof req.body === 'string' ? req.body : JSON.stringify(req.body ?? {}));
      const result = await handleTemanQrisWebhook(req, rawBuffer);
      res.status(result.status).json(result.body);
    }
  );

  app.use(express.json({ limit: '256kb' }));

  app.post('/api/payments/temanqris/create', async (req: Request, res: Response) => {
    const result = await handleCreateTemanQrisPayment(
      req,
      (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>
    );
    res.status(result.status).json(result.body);
  });

  app.get('/api/payments/temanqris/status', async (req: Request, res: Response) => {
    const result = await handleCheckTemanQrisStatus(req, req.query.orderId);
    res.status(result.status).json(result.body);
  });

  app.post('/api/payments/temanqris/sandbox-simulate', async (req: Request, res: Response) => {
    const result = await handleSandboxSimulateTemanQris(
      req,
      (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>
    );
    res.status(result.status).json(result.body);
  });

  if (!IS_PRODUCTION) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    const indexHtmlPath = path.join(distDir, 'index.html');
    app.use(express.static(distDir, { index: false }));
    app.get('/{*splat}', (_req: Request, res: Response) => {
      if (fs.existsSync(indexHtmlPath)) {
        res.sendFile(indexHtmlPath);
      } else {
        res.status(404).send('Build output not found.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Kopi D'SHYT server running on http://0.0.0.0:${PORT}`);
  });
}

void startServer();
