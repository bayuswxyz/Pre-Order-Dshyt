import type { AdminAccount } from '../types';

export interface AdminRegistrationValidationInput {
  fullName: string;
  email: string;
  password: string;
  confirmPassword?: string;
  requirePassword: boolean;
}

export function normalizeAdminEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function isValidEmailFormat(email: string): boolean {
  const normalized = normalizeAdminEmail(email);
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(normalized);
}

export function validateAdminRegistrationInput(
  input: AdminRegistrationValidationInput
): { valid: boolean; error?: string; normalizedEmail: string; cleanName: string } {
  const cleanName = input.fullName.trim();
  const normalizedEmail = normalizeAdminEmail(input.email);

  if (!cleanName) {
    return {
      valid: false,
      error: 'Nama lengkap admin wajib diisi.',
      normalizedEmail,
      cleanName,
    };
  }

  if (!normalizedEmail || !isValidEmailFormat(normalizedEmail)) {
    return {
      valid: false,
      error: 'Masukkan alamat email yang valid.',
      normalizedEmail,
      cleanName,
    };
  }

  if (input.requirePassword) {
    if (!input.password || input.password.length < 8) {
      return {
        valid: false,
        error: 'Kata sandi minimal 8 karakter.',
        normalizedEmail,
        cleanName,
      };
    }

    if (
      input.confirmPassword !== undefined &&
      input.password !== input.confirmPassword
    ) {
      return {
        valid: false,
        error: 'Konfirmasi kata sandi tidak cocok.',
        normalizedEmail,
        cleanName,
      };
    }
  }

  return {
    valid: true,
    normalizedEmail,
    cleanName,
  };
}

export function canRemoveAdminAccount(
  target: Pick<AdminAccount, 'email' | 'role'>,
  currentUserEmail: string | null | undefined
): boolean {
  if (target.role === 'owner') return false;
  const normalizedCurrent = normalizeAdminEmail(currentUserEmail || '');
  const normalizedTarget = normalizeAdminEmail(target.email);
  if (normalizedCurrent && normalizedCurrent === normalizedTarget) {
    return false;
  }
  return true;
}

export function isMissingAdminSchemaError(error: unknown): boolean {
  const errObj = (typeof error === 'object' && error !== null ? error : {}) as {
    code?: string;
    message?: string;
  };
  const code = (errObj.code || '').trim();
  const message = (errObj.message || '').toLowerCase();

  return (
    code === '42P01' ||
    code === '42883' ||
    code === 'PGRST202' ||
    code === 'PGRST205' ||
    message.includes('does not exist') ||
    message.includes('could not find the function') ||
    message.includes('could not find the table') ||
    message.includes('schema cache')
  );
}

export function buildAdminEmailRedirectUrl(origin?: string): string | undefined {
  const candidate =
    typeof origin === 'string'
      ? origin.trim()
      : typeof window !== 'undefined'
        ? window.location.origin
        : '';
  if (!candidate || !/^https?:\/\//i.test(candidate)) {
    return undefined;
  }
  return `${candidate.replace(/\/+$/, '')}/admin`;
}
