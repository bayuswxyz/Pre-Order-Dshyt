import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { IncomingMessage } from 'node:http';
import {
  buildSandboxSimulatePayload,
  buildTemanQrisCreatePayload,
  extractWebhookEventData,
  isSandboxApiKey,
  isTemanQrisPaidStatus,
  normalizeTemanQrisPaymentResponse,
  sanitizeTemanQrisBaseUrl,
  verifyTemanQrisWebhookSignature,
} from './temanqrisCore.ts';

export interface HandlerResult {
  status: number;
  body: Record<string, unknown>;
}

const confirmedOrderCache = new Map<string, number>();

function recordConfirmedInCache(orderId: string) {
  if (confirmedOrderCache.size > 500) {
    const oldestKey = confirmedOrderCache.keys().next().value;
    if (oldestKey) confirmedOrderCache.delete(oldestKey);
  }
  confirmedOrderCache.set(orderId, Date.now());
}

function readSupabaseServerEnv(): {
  url: string;
  anonKey: string;
  serviceRoleKey: string;
} {
  return {
    url: (process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL || '').trim(),
    anonKey: (process.env.VITE_SUPABASE_ANON_KEY || process.env.SUPABASE_ANON_KEY || '').trim(),
    serviceRoleKey: (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim(),
  };
}

function readTemanQrisServerEnv(): {
  apiKey: string;
  webhookSecret: string;
  baseUrl: string;
} {
  return {
    apiKey: (process.env.TEMANQRIS_API_KEY || '').trim(),
    webhookSecret: (process.env.TEMANQRIS_WEBHOOK_SECRET || '').trim(),
    baseUrl: sanitizeTemanQrisBaseUrl(process.env.TEMANQRIS_BASE_URL),
  };
}

function buildWebhookPublicUrl(req: IncomingMessage): string | undefined {
  const explicitAppUrl = (process.env.APP_URL || '').trim();
  if (explicitAppUrl) {
    try {
      const parsed = new URL(explicitAppUrl);
      if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
        return `${parsed.origin}/api/payments/temanqris/webhook`;
      }
    } catch {
      // fall through to request headers
    }
  }

  const forwardedHost = req.headers['x-forwarded-host'];
  const rawHost = Array.isArray(forwardedHost)
    ? forwardedHost[0]
    : forwardedHost || req.headers.host || '';
  const host = String(rawHost).split(',')[0].trim();
  if (!host || /localhost|127\.0\.0\.1/.test(host)) {
    return undefined;
  }
  const forwardedProto = req.headers['x-forwarded-proto'];
  const proto =
    (Array.isArray(forwardedProto) ? forwardedProto[0] : forwardedProto) || 'https';
  return `${proto === 'http' ? 'http' : 'https'}://${host}/api/payments/temanqris/webhook`;
}

function createServiceRoleClient(): SupabaseClient | null {
  const { url, serviceRoleKey } = readSupabaseServerEnv();
  if (!url || !serviceRoleKey) return null;
  return createClient(url, serviceRoleKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });
}

async function verifyAdminBearerRequest(req: IncomingMessage): Promise<
  | { ok: true; adminClient: SupabaseClient; email: string }
  | { ok: false; status: number; error: string }
> {
  const customTokenHeader = req.headers['x-supabase-token'];
  const customToken = Array.isArray(customTokenHeader)
    ? String(customTokenHeader[0] || '').trim()
    : String(customTokenHeader || '').trim();
  const authHeader = String(req.headers.authorization || '').trim();
  const match = /^Bearer\s+(.+)$/i.exec(authHeader);
  const accessToken = customToken || match?.[1]?.trim() || '';
  if (!accessToken) {
    return {
      ok: false,
      status: 401,
      error: 'Sesi admin tidak ditemukan. Silakan login kembali di /admin.',
    };
  }

  const { url, anonKey } = readSupabaseServerEnv();
  if (!url || !anonKey) {
    return {
      ok: false,
      status: 503,
      error: 'Konfigurasi Supabase belum tersedia di server.',
    };
  }

  const scopedClient = createClient(url, anonKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
    global: {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    },
  });

  const { data: userData, error: userErr } = await scopedClient.auth.getUser(accessToken);
  if (userErr || !userData.user) {
    return {
      ok: false,
      status: 401,
      error: 'Token sesi admin tidak valid atau sudah kedaluwarsa.',
    };
  }

  const { data: isAdmin, error: adminErr } = await scopedClient.rpc('is_admin_user');
  if (adminErr || isAdmin !== true) {
    return {
      ok: false,
      status: 403,
      error: 'Akun Anda tidak memiliki izin akses admin Kopi D’SHYT.',
    };
  }

  return {
    ok: true,
    adminClient: scopedClient,
    email: userData.user.email || '',
  };
}

function toJakartaDateKey(isoDate: string): string {
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) {
    return new Date().toISOString().slice(0, 10);
  }
  try {
    const formatted = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Jakarta',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(date);
    if (/^\d{4}-\d{2}-\d{2}$/.test(formatted)) return formatted;
  } catch {
    // ignore
  }
  return date.toISOString().slice(0, 10);
}

async function markOrderPaidInDatabase(
  orderCode: string,
  client: SupabaseClient | null
): Promise<boolean> {
  if (!client) return false;

  const { data: orderRow, error: findErr } = await client
    .from('orders')
    .select('id, created_at, kode_referensi, nama, total_numeric, metode_pembayaran, status_pembayaran, status_pesanan')
    .eq('kode_referensi', orderCode)
    .maybeSingle();

  if (findErr || !orderRow) {
    return false;
  }

  if (orderRow.status_pembayaran !== 'Lunas') {
    const { error: updErr } = await client
      .from('orders')
      .update({
        status_pembayaran: 'Lunas',
        metode_pembayaran: 'QR',
      })
      .eq('id', orderRow.id);

    if (updErr) {
      return false;
    }
  }

  if (orderRow.status_pesanan !== 'Dibatalkan') {
    await client.from('cashflow_entries').upsert(
      {
        id: `CF-ORD-${orderRow.id}`,
        entry_date: toJakartaDateKey(String(orderRow.created_at || new Date().toISOString())),
        type: 'Masuk',
        category: 'Penjualan Pre-Order',
        description: `Pembayaran ${orderRow.kode_referensi} · ${orderRow.nama} (QR)`,
        amount: Math.max(0, Number(orderRow.total_numeric) || 0),
        linked_order_id: orderRow.id,
      },
      { onConflict: 'linked_order_id' }
    );
  }

  recordConfirmedInCache(orderCode);
  return true;
}

function sanitizeOrderCode(raw: unknown): string {
  const val = typeof raw === 'string' ? raw.trim() : '';
  if (!val || val.length > 80 || !/^[A-Za-z0-9._-]+$/.test(val)) {
    return '';
  }
  return val;
}

export async function handleCreateTemanQrisPayment(
  req: IncomingMessage,
  body: Record<string, unknown>
): Promise<HandlerResult> {
  const auth = await verifyAdminBearerRequest(req);
  if (!auth.ok) {
    return { status: auth.status, body: { error: auth.error } };
  }

  const { apiKey, baseUrl } = readTemanQrisServerEnv();
  if (!apiKey) {
    return {
      status: 503,
      body: {
        configured: false,
        error:
          'TEMANQRIS_API_KEY belum diisi di environment server. Tambahkan TEMANQRIS_API_KEY di pengaturan Secrets / Environment Variables.',
      },
    };
  }

  const orderId = sanitizeOrderCode(body.orderId);
  if (!orderId) {
    return {
      status: 400,
      body: { error: 'Kode referensi pesanan tidak valid.' },
    };
  }

  const { data: orderRow, error: orderErr } = await auth.adminClient
    .from('orders')
    .select('id, kode_referensi, total_numeric, status_pembayaran')
    .eq('kode_referensi', orderId)
    .maybeSingle();

  if (orderErr || !orderRow) {
    return {
      status: 404,
      body: { error: `Pesanan ${orderId} tidak ditemukan di database.` },
    };
  }

  if (orderRow.status_pembayaran === 'Lunas') {
    return {
      status: 200,
      body: {
        alreadyPaid: true,
        payment: null,
      },
    };
  }

  const amount = Math.max(0, Math.round(Number(orderRow.total_numeric) || 0));
  if (amount <= 0) {
    return {
      status: 400,
      body: { error: 'Nominal pesanan harus lebih dari Rp 0.' },
    };
  }

  const webhookUrl = buildWebhookPublicUrl(req);
  const requestPayload = buildTemanQrisCreatePayload({
    orderId,
    amount,
    webhookUrl,
  });

  try {
    const response = await fetch(`${baseUrl}/api/payment-gateway/payments`, {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
        'User-Agent': 'KopiDSHYT-POS/1.0',
        'X-API-Key': apiKey,
        'Idempotency-Key': `kopidshyt-${orderId}-${amount}`,
      },
      body: JSON.stringify(requestPayload),
    });

    const responseText = await response.text();
    let parsed: Record<string, unknown> = {};
    try {
      parsed = JSON.parse(responseText) as Record<string, unknown>;
    } catch {
      const trimmed = responseText.trim();
      const isHtml = /<!doctype|<html/i.test(trimmed);
      parsed = {
        message: isHtml
          ? `Server TemanQRIS menolak permintaan dengan halaman HTML (HTTP ${response.status})`
          : trimmed,
      };
    }

    if (!response.ok) {
      const existingCheck = await fetchTemanQrisPaymentStatus(baseUrl, apiKey, orderId);
      if (existingCheck.paid) {
        await markOrderPaidInDatabase(
          orderId,
          createServiceRoleClient() ?? auth.adminClient
        );
        return {
          status: 200,
          body: {
            configured: true,
            alreadyPaid: true,
            payment: null,
          },
        };
      }

      const apiErr =
        typeof parsed.error === 'string' && parsed.error.trim()
          ? parsed.error.trim()
          : typeof parsed.message === 'string' && parsed.message.trim()
            ? parsed.message.trim()
            : `TemanQRIS merespons HTTP ${response.status}`;
      return {
        status: response.status >= 400 && response.status < 500 ? response.status : 502,
        body: { error: `Gagal membuat QR TemanQRIS: ${apiErr}` },
      };
    }

    if (isTemanQrisPaidStatus(parsed)) {
      await markOrderPaidInDatabase(
        orderId,
        createServiceRoleClient() ?? auth.adminClient
      );
      return {
        status: 200,
        body: {
          configured: true,
          alreadyPaid: true,
          payment: null,
        },
      };
    }

    const payment = normalizeTemanQrisPaymentResponse(parsed, {
      fallbackOrderId: orderId,
      fallbackAmount: amount,
      baseUrl,
      apiKey,
    });

    return {
      status: 200,
      body: {
        configured: true,
        alreadyPaid: false,
        payment,
      },
    };
  } catch (err) {
    return {
      status: 502,
      body: {
        error:
          err instanceof Error
            ? `Gagal menghubungi server TemanQRIS: ${err.message}`
            : 'Gagal menghubungi server TemanQRIS.',
      },
    };
  }
}

export async function handleCheckTemanQrisStatus(
  req: IncomingMessage,
  rawOrderId: unknown
): Promise<HandlerResult> {
  const auth = await verifyAdminBearerRequest(req);
  if (!auth.ok) {
    return { status: auth.status, body: { error: auth.error } };
  }

  const orderId = sanitizeOrderCode(rawOrderId);
  if (!orderId) {
    return { status: 400, body: { error: 'Kode referensi pesanan tidak valid.' } };
  }

  if (confirmedOrderCache.has(orderId)) {
    await markOrderPaidInDatabase(orderId, createServiceRoleClient() ?? auth.adminClient);
    return {
      status: 200,
      body: { paid: true, status: 'Lunas', orderId, source: 'webhook-cache' },
    };
  }

  const { data: orderRow } = await auth.adminClient
    .from('orders')
    .select('status_pembayaran')
    .eq('kode_referensi', orderId)
    .maybeSingle();

  if (orderRow?.status_pembayaran === 'Lunas') {
    return {
      status: 200,
      body: { paid: true, status: 'Lunas', orderId, source: 'database' },
    };
  }

  const { apiKey, baseUrl } = readTemanQrisServerEnv();
  if (!apiKey) {
    return {
      status: 200,
      body: { paid: false, status: 'Menunggu Pembayaran', orderId },
    };
  }

  const statusCheck = await fetchTemanQrisPaymentStatus(baseUrl, apiKey, orderId);
  if (statusCheck.paid) {
    await markOrderPaidInDatabase(
      orderId,
      createServiceRoleClient() ?? auth.adminClient
    );
  }

  return {
    status: 200,
    body: {
      paid: statusCheck.paid,
      status: statusCheck.paid ? 'Lunas' : 'Menunggu Pembayaran',
      orderId,
      source: 'temanqris-api',
    },
  };
}

async function fetchTemanQrisPaymentStatus(
  baseUrl: string,
  apiKey: string,
  orderId: string
): Promise<{ ok: boolean; paid: boolean }> {
  const encodedId = encodeURIComponent(orderId);
  const endpoints = isSandboxApiKey(apiKey)
    ? [
        `${baseUrl}/api/payment-gateway/payments/${encodedId}`,
        `${baseUrl}/api/payment-gateway/sandbox/payments/${encodedId}`,
      ]
    : [`${baseUrl}/api/payment-gateway/payments/${encodedId}`];

  for (const endpoint of endpoints) {
    try {
      const response = await fetch(endpoint, {
        method: 'GET',
        headers: {
          Accept: 'application/json',
          'User-Agent': 'KopiDSHYT-POS/1.0',
          'X-API-Key': apiKey,
        },
      });

      if (!response.ok) {
        continue;
      }

      const parsed = (await response.json().catch(() => null)) as unknown;
      return {
        ok: true,
        paid: isTemanQrisPaidStatus(parsed),
      };
    } catch {
      continue;
    }
  }

  return { ok: false, paid: false };
}

export async function handleSandboxSimulateTemanQris(
  req: IncomingMessage,
  body: Record<string, unknown>
): Promise<HandlerResult> {
  const auth = await verifyAdminBearerRequest(req);
  if (!auth.ok) {
    return { status: auth.status, body: { error: auth.error } };
  }

  const { apiKey, baseUrl } = readTemanQrisServerEnv();
  if (!apiKey) {
    return {
      status: 503,
      body: { error: 'TEMANQRIS_API_KEY belum diisi.' },
    };
  }

  if (!isSandboxApiKey(apiKey)) {
    return {
      status: 403,
      body: {
        error: 'Simulasi pembayaran hanya tersedia saat memakai API Key Sandbox (tq_test_...).',
      },
    };
  }

  const orderId = sanitizeOrderCode(body.orderId);
  if (!orderId) {
    return { status: 400, body: { error: 'Kode referensi pesanan tidak valid.' } };
  }

  try {
    const response = await fetch(
      `${baseUrl}/api/payment-gateway/sandbox/payments/${encodeURIComponent(orderId)}/simulate`,
      {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/json',
          'User-Agent': 'KopiDSHYT-POS/1.0',
          'X-API-Key': apiKey,
        },
        body: JSON.stringify(buildSandboxSimulatePayload('paid')),
      }
    );

    const parsed = (await response.json().catch(() => ({}))) as Record<string, unknown>;
    if (!response.ok) {
      const existingCheck = await fetchTemanQrisPaymentStatus(baseUrl, apiKey, orderId);
      if (existingCheck.paid) {
        await markOrderPaidInDatabase(
          orderId,
          createServiceRoleClient() ?? auth.adminClient
        );
        return {
          status: 200,
          body: { paid: true, orderId, simulated: true },
        };
      }

      const msg =
        typeof parsed.error === 'string'
          ? parsed.error
          : typeof parsed.message === 'string'
            ? parsed.message
            : `HTTP ${response.status}`;
      return {
        status: 502,
        body: { error: `Gagal simulasi sandbox TemanQRIS: ${msg}` },
      };
    }

    await markOrderPaidInDatabase(
      orderId,
      createServiceRoleClient() ?? auth.adminClient
    );

    return {
      status: 200,
      body: { paid: true, orderId, simulated: true },
    };
  } catch (err) {
    return {
      status: 502,
      body: {
        error:
          err instanceof Error
            ? `Gagal memanggil simulasi sandbox: ${err.message}`
            : 'Gagal memanggil simulasi sandbox.',
      },
    };
  }
}

export async function handleTemanQrisWebhook(
  req: IncomingMessage,
  rawBody: Buffer
): Promise<HandlerResult> {
  const { webhookSecret } = readTemanQrisServerEnv();
  if (!webhookSecret) {
    return {
      status: 503,
      body: { error: 'TEMANQRIS_WEBHOOK_SECRET belum dikonfigurasi di server.' },
    };
  }

  const signatureHeader = String(req.headers['x-temanqris-signature'] || '').trim();
  const isValid = verifyTemanQrisWebhookSignature(
    rawBody,
    signatureHeader,
    webhookSecret
  );

  if (!isValid) {
    return {
      status: 401,
      body: { error: 'Signature webhook TemanQRIS tidak valid.' },
    };
  }

  let parsedBody: unknown;
  try {
    parsedBody = JSON.parse(rawBody.toString('utf8'));
  } catch {
    return { status: 400, body: { error: 'Payload webhook bukan JSON valid.' } };
  }

  const eventData = extractWebhookEventData(parsedBody, req.headers);
  if (!eventData) {
    return { status: 400, body: { error: 'order_id tidak ditemukan di payload.' } };
  }

  if (isTemanQrisPaidStatus(parsedBody)) {
    recordConfirmedInCache(eventData.orderId);
    const serviceClient = createServiceRoleClient();
    if (serviceClient) {
      await markOrderPaidInDatabase(eventData.orderId, serviceClient);
    }
  }

  return {
    status: 200,
    body: {
      received: true,
      orderId: eventData.orderId,
      event: eventData.event,
    },
  };
}
