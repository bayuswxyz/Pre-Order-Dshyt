import type { IncomingMessage, ServerResponse } from 'node:http';
import {
  handleCheckTemanQrisStatus,
  handleCreateTemanQrisPayment,
  handleSandboxSimulateTemanQris,
  handleTemanQrisWebhook,
} from '../../../server/temanqrisHandlers.ts';

type VercelLikeReq = IncomingMessage & {
  query?: Record<string, string | string[] | undefined>;
  body?: unknown;
};

function readRawBody(req: IncomingMessage): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    req.on('data', (chunk: Buffer | string) => {
      chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
    });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

function sendJson(res: ServerResponse, status: number, payload: Record<string, unknown>) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify(payload));
}

export const config = {
  api: {
    bodyParser: false,
  },
};

export default async function handler(req: VercelLikeReq, res: ServerResponse) {
  const actionParam = req.query?.action;
  const action = Array.isArray(actionParam)
    ? actionParam[0]
    : actionParam || new URL(req.url || '/', 'http://localhost').pathname.split('/').pop() || '';

  const rawBuf = Buffer.isBuffer(req.body)
    ? req.body
    : typeof req.body === 'string'
      ? Buffer.from(req.body)
      : req.body && typeof req.body === 'object'
        ? Buffer.from(JSON.stringify(req.body))
        : await readRawBody(req);

  if (action === 'webhook' && req.method === 'POST') {
    const result = await handleTemanQrisWebhook(req, rawBuf);
    sendJson(res, result.status, result.body);
    return;
  }

  if (action === 'create' && req.method === 'POST') {
    let parsed: Record<string, unknown> = {};
    try {
      parsed = rawBuf.length > 0 ? (JSON.parse(rawBuf.toString('utf8')) as Record<string, unknown>) : {};
    } catch {
      sendJson(res, 400, { error: 'Body JSON tidak valid.' });
      return;
    }
    const result = await handleCreateTemanQrisPayment(req, parsed);
    sendJson(res, result.status, result.body);
    return;
  }

  if (action === 'status' && req.method === 'GET') {
    const reqUrl = new URL(req.url || '/', 'http://localhost');
    const orderId = req.query?.orderId ?? reqUrl.searchParams.get('orderId');
    const result = await handleCheckTemanQrisStatus(req, orderId);
    sendJson(res, result.status, result.body);
    return;
  }

  if (action === 'sandbox-simulate' && req.method === 'POST') {
    let parsed: Record<string, unknown> = {};
    try {
      parsed = rawBuf.length > 0 ? (JSON.parse(rawBuf.toString('utf8')) as Record<string, unknown>) : {};
    } catch {
      sendJson(res, 400, { error: 'Body JSON tidak valid.' });
      return;
    }
    const result = await handleSandboxSimulateTemanQris(req, parsed);
    sendJson(res, result.status, result.body);
    return;
  }

  sendJson(res, 404, { error: 'Endpoint TemanQRIS tidak ditemukan.' });
}
