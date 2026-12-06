export interface ParsedTemanQrisResponse {
  configured?: boolean;
  alreadyPaid?: boolean;
  paid?: boolean;
  status?: string;
  payment?: unknown;
  error?: string;
  message?: string;
  detail?: string;
}

export function parseTemanQrisJsonSafe(rawText: string): ParsedTemanQrisResponse {
  const trimmed = rawText.trim();
  if (!trimmed) return {};
  try {
    const parsed = JSON.parse(trimmed);
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return parsed as ParsedTemanQrisResponse;
    }
  } catch {
    // non-JSON response (e.g., HTML 403 from edge proxy/WAF)
  }
  return {};
}

export function formatTemanQrisClientHttpError(
  status: number,
  rawText: string,
  parsed: ParsedTemanQrisResponse,
  fallbackPrefix = 'Gagal membuat tagihan QRIS'
): string {
  const jsonMsg = [parsed.error, parsed.message, parsed.detail].find(
    (v): v is string => typeof v === 'string' && v.trim().length > 0
  );
  if (jsonMsg) {
    return jsonMsg.trim();
  }

  const lower = rawText.toLowerCase();
  if (status === 403) {
    if (lower.includes('vercel') || lower.includes('security checkpoint') || lower.includes('_vercel')) {
      return 'Permintaan ke /api/payments/temanqris/create diblokir Vercel (HTTP 403). Periksa Firewall / Attack Challenge Mode atau Deployment Protection di dashboard Vercel.';
    }
    if (lower.includes('cloudflare') || lower.includes('cf-ray') || lower.includes('just a moment')) {
      return 'Permintaan diblokir proteksi Cloudflare (HTTP 403).';
    }
    if (lower.includes('<html') || lower.includes('<!doctype')) {
      const titleMatch = /<title[^>]*>([^<]+)<\/title>/i.exec(rawText);
      const titleHint = titleMatch?.[1]?.trim();
      return titleHint
        ? `Endpoint API mengembalikan halaman HTML 403 (${titleHint}) dari proxy/firewall sebelum mencapai backend.`
        : 'Endpoint API mengembalikan halaman HTML 403 (kemungkinan diblokir proteksi deployment / WAF / proxy preview, bukan dari backend TemanQRIS).';
    }
    return `${fallbackPrefix} (HTTP 403 · akses ditolak oleh proxy/server sebelum mencapai handler API).`;
  }

  return `${fallbackPrefix} (HTTP ${status}).`;
}
