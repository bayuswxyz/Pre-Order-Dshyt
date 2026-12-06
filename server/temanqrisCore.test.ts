import test from 'node:test';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import {
  buildSandboxSimulatePayload,
  buildTemanQrisCreatePayload,
  extractWebhookEventData,
  isSandboxApiKey,
  isTemanQrisPaidStatus,
  normalizeTemanQrisPaymentResponse,
  sanitizeSafeMediaOrWebUrl,
  verifyTemanQrisWebhookSignature,
} from './temanqrisCore.ts';

test('buildTemanQrisCreatePayload validates order_id, positive amount, and webhook URL', () => {
  const payload = buildTemanQrisCreatePayload({
    orderId: 'DSHYT-261205-001',
    amount: 28000,
    webhookUrl: 'https://kopidshyt.vercel.app/api/payments/temanqris/webhook',
  });

  assert.equal(payload.order_id, 'DSHYT-261205-001');
  assert.equal(payload.amount, 28000);
  assert.equal(
    payload.webhook_url,
    'https://kopidshyt.vercel.app/api/payments/temanqris/webhook'
  );

  assert.throws(() =>
    buildTemanQrisCreatePayload({ orderId: '', amount: 15000 })
  );
  assert.throws(() =>
    buildTemanQrisCreatePayload({ orderId: 'ORD-1', amount: 0 })
  );
});

test('normalizeTemanQrisPaymentResponse expands relative links and detects sandbox mode', () => {
  const normalized = normalizeTemanQrisPaymentResponse(
    {
      success: true,
      payment_mode: 'gateway',
      payment_attempt_id: 'attempt-123',
      payment_link: {
        id: 456,
        linkCode: 'aZ3kQ9mP2xLw',
        url: '/p/aZ3kQ9mP2xLw',
        qr_image: 'data:image/png;base64,iVBORw0KGgo=',
        orderId: 'DSHYT-261205-001',
        amount: 28000,
        totalAmount: 28123,
        expiresAt: '2026-12-05T15:00:00Z',
      },
    },
    {
      fallbackOrderId: 'DSHYT-261205-001',
      fallbackAmount: 28000,
      apiKey: 'tq_test_sample_sandbox_key',
    }
  );

  assert.equal(normalized.mode, 'sandbox');
  assert.equal(isSandboxApiKey('tq_test_sample_sandbox_key'), true);
  assert.equal(normalized.paymentUrl, 'https://temanqris.com/p/aZ3kQ9mP2xLw');
  assert.equal(normalized.qrImage, 'data:image/png;base64,iVBORw0KGgo=');
  assert.equal(normalized.amount, 28000);
  assert.equal(normalized.totalAmount, 28123);

  // Blocks unsafe javascript: URLs
  assert.equal(sanitizeSafeMediaOrWebUrl('javascript:alert(1)'), '');
});

test('verifyTemanQrisWebhookSignature verifies exact HMAC-SHA256 raw body signatures', () => {
  const secret = 'whsec_test_kopidshyt_secret';
  const rawBody = JSON.stringify({
    event: 'payment.confirmed',
    idempotency_key: 'idemp-001',
    data: {
      order_id: 'DSHYT-261205-001',
      amount: 28000,
      total_amount: 28123,
      status: 'COMPLETED',
    },
  });

  const digest = createHmac('sha256', secret).update(rawBody).digest('hex');
  const validHeader = `sha256=${digest}`;

  assert.equal(
    verifyTemanQrisWebhookSignature(Buffer.from(rawBody), validHeader, secret),
    true
  );
  assert.equal(
    verifyTemanQrisWebhookSignature(Buffer.from(`${rawBody} `), validHeader, secret),
    false
  );
  assert.equal(
    verifyTemanQrisWebhookSignature(Buffer.from(rawBody), validHeader, 'wrong_secret'),
    false
  );
  assert.equal(
    verifyTemanQrisWebhookSignature(Buffer.from(rawBody), '', secret),
    false
  );
});

test('isTemanQrisPaidStatus and extractWebhookEventData parse confirmed events accurately', () => {
  const body = {
    event: 'payment.confirmed',
    idempotency_key: 'key-99',
    data: {
      order_id: 'DSHYT-261205-009',
      amount: 15000,
      total_amount: 15042,
      status: 'COMPLETED',
      mode: 'live',
      confirmed_at: '2026-12-05T10:00:00Z',
    },
  };

  assert.equal(isTemanQrisPaidStatus(body), true);
  assert.equal(
    isTemanQrisPaidStatus({ event: 'payment.awaiting_confirmation', data: { status: 'PENDING' } }),
    false
  );

  const extracted = extractWebhookEventData(body);
  assert.ok(extracted);
  assert.equal(extracted.orderId, 'DSHYT-261205-009');
  assert.equal(extracted.totalAmount, 15042);
  assert.equal(extracted.mode, 'live');
});

test('isTemanQrisPaidStatus detects nested payment_link and payment_attempt paid statuses and sandbox simulate payload sends result', () => {
  assert.deepEqual(buildSandboxSimulatePayload(), { result: 'paid' });
  assert.deepEqual(buildSandboxSimulatePayload('late_paid'), { result: 'late_paid' });

  assert.equal(
    isTemanQrisPaidStatus({
      payment_link: { orderId: 'DSHYT-1', status: 'paid' },
      payment_attempt: { status: 'pending' },
    }),
    true
  );
  assert.equal(
    isTemanQrisPaidStatus({
      data: {
        payment_link: { status: 'pending' },
        payment_attempt: { status: 'confirmed' },
      },
    }),
    true
  );
  assert.equal(
    isTemanQrisPaidStatus({
      payment_link: { status: 'pending' },
      payment_attempt: { status: 'expired' },
    }),
    false
  );
});
