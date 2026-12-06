import QRCode from 'qrcode';
import type { AdminOrder } from '../types';
import {
  formatTemanQrisClientHttpError,
  parseTemanQrisJsonSafe,
} from './temanqrisError';

export interface CashierTemanQrisPayment {
  orderId: string;
  paymentAttemptId: string;
  linkCode: string;
  paymentUrl: string;
  qrImage: string;
  amount: number;
  totalAmount: number;
  expiresAt: string | null;
  mode: 'live' | 'sandbox' | 'demo';
}

export class TemanQrisConfigError extends Error {
  configured = false;
  constructor(message: string) {
    super(message);
    this.name = 'TemanQrisConfigError';
  }
}

async function ensureQrImageDataUrl(
  qrImage: string,
  paymentUrl: string,
  order: AdminOrder
): Promise<string> {
  if (qrImage) return qrImage;
  const fallbackPayload =
    paymentUrl ||
    `KOPI-DSHYT|${order.kodeReferensi}|RP${order.totalNumeric}|${order.nama}`;
  return QRCode.toDataURL(fallbackPayload, {
    width: 320,
    margin: 2,
    color: { dark: '#1A1614', light: '#FFFFFF' },
  });
}

export async function createKasirTemanQrisPayment(
  order: AdminOrder,
  options: { accessToken?: string; demoMode?: boolean }
): Promise<{ alreadyPaid: boolean; payment: CashierTemanQrisPayment | null }> {
  if (options.demoMode) {
    const demoQr = await QRCode.toDataURL(
      `DEMO-TEMANQRIS|${order.kodeReferensi}|${order.totalNumeric}`,
      {
        width: 320,
        margin: 2,
        color: { dark: '#1A1614', light: '#FFFFFF' },
      }
    );
    return {
      alreadyPaid: order.statusPembayaran === 'Lunas',
      payment:
        order.statusPembayaran === 'Lunas'
          ? null
          : {
              orderId: order.kodeReferensi,
              paymentAttemptId: `demo-${order.id}`,
              linkCode: 'DEMO-QRIS',
              paymentUrl: '',
              qrImage: demoQr,
              amount: order.totalNumeric,
              totalAmount: order.totalNumeric,
              expiresAt: new Date(Date.now() + 15 * 60 * 1000).toISOString(),
              mode: 'demo',
            },
    };
  }

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (options.accessToken) {
    headers['X-Supabase-Token'] = options.accessToken;
  }

  const res = await fetch('/api/payments/temanqris/create', {
    method: 'POST',
    headers,
    body: JSON.stringify({ orderId: order.kodeReferensi }),
  });

  const rawText = await res.text();
  const data = parseTemanQrisJsonSafe(rawText) as {
    configured?: boolean;
    alreadyPaid?: boolean;
    payment?: CashierTemanQrisPayment | null;
    error?: string;
    message?: string;
    detail?: string;
  };

  if (data.configured === false) {
    throw new TemanQrisConfigError(
      data.error || 'TEMANQRIS_API_KEY belum dikonfigurasi di server.'
    );
  }

  if (!res.ok) {
    throw new Error(
      formatTemanQrisClientHttpError(
        res.status,
        rawText,
        data,
        'Gagal membuat tagihan QRIS'
      )
    );
  }

  if (data.alreadyPaid || !data.payment) {
    return { alreadyPaid: Boolean(data.alreadyPaid), payment: null };
  }

  const qrImage = await ensureQrImageDataUrl(
    data.payment.qrImage,
    data.payment.paymentUrl,
    order
  );

  return {
    alreadyPaid: false,
    payment: {
      ...data.payment,
      qrImage,
    },
  };
}

export async function checkKasirTemanQrisStatus(
  orderId: string,
  options: { accessToken?: string; demoMode?: boolean }
): Promise<{ paid: boolean; status: string }> {
  if (options.demoMode) {
    return { paid: false, status: 'Menunggu Pembayaran' };
  }

  const headers: Record<string, string> = {};
  if (options.accessToken) {
    headers['X-Supabase-Token'] = options.accessToken;
  }

  const res = await fetch(
    `/api/payments/temanqris/status?orderId=${encodeURIComponent(orderId)}`,
    { method: 'GET', headers }
  );

  const data = (await res.json().catch(() => ({}))) as {
    paid?: boolean;
    status?: string;
  };
  if (!res.ok) {
    return { paid: false, status: 'Menunggu Pembayaran' };
  }

  return {
    paid: Boolean(data.paid),
    status: data.status || 'Menunggu Pembayaran',
  };
}

export async function simulateSandboxTemanQrisPayment(
  orderId: string,
  options: { accessToken?: string; demoMode?: boolean }
): Promise<{ paid: boolean }> {
  if (options.demoMode) {
    return { paid: true };
  }

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (options.accessToken) {
    headers['X-Supabase-Token'] = options.accessToken;
  }

  const res = await fetch('/api/payments/temanqris/sandbox-simulate', {
    method: 'POST',
    headers,
    body: JSON.stringify({ orderId }),
  });

  const rawText = await res.text();
  const data = parseTemanQrisJsonSafe(rawText) as {
    paid?: boolean;
    error?: string;
    message?: string;
    detail?: string;
  };
  if (!res.ok) {
    throw new Error(
      formatTemanQrisClientHttpError(
        res.status,
        rawText,
        data,
        'Gagal menjalankan simulasi pembayaran Sandbox'
      )
    );
  }

  return { paid: Boolean(data.paid) };
}
