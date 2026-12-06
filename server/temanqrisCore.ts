import { createHmac, timingSafeEqual } from 'node:crypto';

export const DEFAULT_TEMANQRIS_BASE_URL = 'https://temanqris.com';

export interface TemanQrisPaymentData {
  orderId: string;
  paymentAttemptId: string;
  linkCode: string;
  paymentUrl: string;
  qrImage: string;
  amount: number;
  totalAmount: number;
  expiresAt: string | null;
  mode: 'live' | 'sandbox';
}

export interface TemanQrisWebhookPayload {
  event: string;
  idempotencyKey: string;
  orderId: string;
  status: string;
  amount: number;
  totalAmount: number;
  mode: 'live' | 'sandbox';
  confirmedAt: string | null;
}

export function isSandboxApiKey(apiKey: string): boolean {
  return apiKey.trim().startsWith('tq_test_');
}

export function sanitizeTemanQrisBaseUrl(raw?: string): string {
  const candidate = (raw || '').trim() || DEFAULT_TEMANQRIS_BASE_URL;
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return DEFAULT_TEMANQRIS_BASE_URL;
    }
    return parsed.origin;
  } catch {
    return DEFAULT_TEMANQRIS_BASE_URL;
  }
}

export function sanitizeSafeMediaOrWebUrl(
  rawUrl: unknown,
  baseUrl: string = DEFAULT_TEMANQRIS_BASE_URL,
  allowDataImage: boolean = false
): string {
  if (typeof rawUrl !== 'string') return '';
  const trimmed = rawUrl.trim();
  if (!trimmed) return '';

  if (allowDataImage && /^data:image\/(png|jpeg|jpg|webp|svg\+xml);base64,/i.test(trimmed)) {
    return trimmed;
  }

  if (trimmed.startsWith('/')) {
    return `${sanitizeTemanQrisBaseUrl(baseUrl)}${trimmed}`;
  }

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
  } catch {
    return '';
  }

  return '';
}

export function buildTemanQrisCreatePayload(input: {
  orderId: string;
  amount: number;
  webhookUrl?: string;
}): {
  order_id: string;
  amount: number;
  webhook_url?: string;
} {
  const orderId = input.orderId.trim();
  if (!orderId) {
    throw new Error('Kode referensi pesanan (order_id) tidak boleh kosong.');
  }

  const amount = Math.round(Number(input.amount));
  if (!Number.isFinite(amount) || amount <= 0) {
    throw new Error('Nominal tagihan harus lebih besar dari Rp 0.');
  }

  const payload: { order_id: string; amount: number; webhook_url?: string } = {
    order_id: orderId,
    amount,
  };

  if (input.webhookUrl) {
    const safeWebhook = sanitizeSafeMediaOrWebUrl(input.webhookUrl, DEFAULT_TEMANQRIS_BASE_URL, false);
    if (safeWebhook) {
      payload.webhook_url = safeWebhook;
    }
  }

  return payload;
}

export function normalizeTemanQrisPaymentResponse(
  raw: unknown,
  options: {
    fallbackOrderId: string;
    fallbackAmount: number;
    baseUrl?: string;
    apiKey?: string;
  }
): TemanQrisPaymentData {
  const obj = (typeof raw === 'object' && raw !== null ? raw : {}) as Record<string, unknown>;
  const linkObj = (
    typeof obj.payment_link === 'object' && obj.payment_link !== null
      ? obj.payment_link
      : typeof obj.data === 'object' && obj.data !== null
        ? obj.data
        : obj
  ) as Record<string, unknown>;

  const baseUrl = sanitizeTemanQrisBaseUrl(options.baseUrl);
  const qrImage = sanitizeSafeMediaOrWebUrl(
    linkObj.qr_image ?? linkObj.qrImage ?? obj.qr_image,
    baseUrl,
    true
  );
  const paymentUrl = sanitizeSafeMediaOrWebUrl(
    linkObj.url ?? linkObj.payment_url ?? obj.url,
    baseUrl,
    false
  );

  const amount = Math.max(
    0,
    Math.round(Number(linkObj.amount ?? obj.amount ?? options.fallbackAmount) || options.fallbackAmount)
  );
  const totalAmount = Math.max(
    amount,
    Math.round(Number(linkObj.totalAmount ?? linkObj.total_amount ?? amount) || amount)
  );

  const rawMode = String(obj.mode ?? linkObj.mode ?? '').toLowerCase();
  const mode: 'live' | 'sandbox' =
    rawMode === 'sandbox' || (options.apiKey ? isSandboxApiKey(options.apiKey) : false)
      ? 'sandbox'
      : 'live';

  return {
    orderId: String(linkObj.orderId ?? linkObj.order_id ?? options.fallbackOrderId),
    paymentAttemptId: String(obj.payment_attempt_id ?? linkObj.id ?? ''),
    linkCode: String(linkObj.linkCode ?? linkObj.link_code ?? ''),
    paymentUrl,
    qrImage,
    amount,
    totalAmount,
    expiresAt:
      typeof linkObj.expiresAt === 'string'
        ? linkObj.expiresAt
        : typeof linkObj.expires_at === 'string'
          ? linkObj.expires_at
          : null,
    mode,
  };
}

export function buildSandboxSimulatePayload(
  result: 'paid' | 'expired' | 'late_paid' = 'paid'
): { result: 'paid' | 'expired' | 'late_paid' } {
  return { result };
}

export function isTemanQrisPaidStatus(raw: unknown): boolean {
  if (!raw || typeof raw !== 'object') return false;
  const obj = raw as Record<string, unknown>;

  const event = String(obj.event ?? '').toLowerCase().trim();
  if (event === 'payment.confirmed' || event === 'payment.paid' || event === 'payment.completed') {
    return true;
  }

  const dataObj =
    typeof obj.data === 'object' && obj.data !== null
      ? (obj.data as Record<string, unknown>)
      : null;

  const candidates: Array<Record<string, unknown>> = [obj];
  for (const nested of [
    dataObj,
    obj.payment,
    obj.payment_link,
    obj.payment_attempt,
    dataObj?.payment,
    dataObj?.payment_link,
    dataObj?.payment_attempt,
  ]) {
    if (nested && typeof nested === 'object') {
      candidates.push(nested as Record<string, unknown>);
    }
  }

  const paidStatuses = new Set(['COMPLETED', 'CONFIRMED', 'PAID', 'SETTLED', 'SUCCESS']);
  for (const candidate of candidates) {
    if (
      candidate.paid === true ||
      candidate.is_paid === true ||
      candidate.confirmed === true
    ) {
      return true;
    }

    for (const key of ['status', 'payment_status', 'state', 'result'] as const) {
      const value = String(candidate[key] ?? '').toUpperCase().trim();
      if (value && paidStatuses.has(value)) {
        return true;
      }
    }
  }

  return false;
}

export function verifyTemanQrisWebhookSignature(
  rawBody: Buffer | string,
  signatureHeader: string | undefined | null,
  webhookSecret: string | undefined | null
): boolean {
  const secret = (webhookSecret || '').trim();
  const header = (signatureHeader || '').trim();
  if (!secret || !header) return false;

  const computedHex = createHmac('sha256', secret).update(rawBody).digest('hex');
  const expected = `sha256=${computedHex}`;

  const actualBuf = Buffer.from(header, 'utf8');
  const expectedBuf = Buffer.from(expected, 'utf8');
  if (actualBuf.length !== expectedBuf.length) {
    return false;
  }

  return timingSafeEqual(actualBuf, expectedBuf);
}

export function extractWebhookEventData(
  raw: unknown,
  headers?: Record<string, string | string[] | undefined>
): TemanQrisWebhookPayload | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const data = (
    typeof obj.data === 'object' && obj.data !== null ? obj.data : obj
  ) as Record<string, unknown>;

  const orderId = String(data.order_id ?? data.orderId ?? '').trim();
  if (!orderId) return null;

  const headerEvent =
    typeof headers?.['x-temanqris-event'] === 'string'
      ? headers['x-temanqris-event']
      : '';
  const headerIdemp =
    typeof headers?.['x-temanqris-idempotency-key'] === 'string'
      ? headers['x-temanqris-idempotency-key']
      : '';
  const headerMode =
    typeof headers?.['x-temanqris-mode'] === 'string'
      ? headers['x-temanqris-mode']
      : '';

  const modeRaw = String(data.mode ?? headerMode).toLowerCase();

  return {
    event: String(obj.event ?? headerEvent ?? '').trim(),
    idempotencyKey: String(obj.idempotency_key ?? headerIdemp ?? '').trim(),
    orderId,
    status: String(data.status ?? obj.status ?? '').trim(),
    amount: Math.max(0, Math.round(Number(data.amount ?? 0) || 0)),
    totalAmount: Math.max(0, Math.round(Number(data.total_amount ?? data.totalAmount ?? data.amount ?? 0) || 0)),
    mode: modeRaw === 'sandbox' ? 'sandbox' : 'live',
    confirmedAt:
      typeof data.confirmed_at === 'string'
        ? data.confirmed_at
        : typeof data.confirmedAt === 'string'
          ? data.confirmedAt
          : null,
  };
}
