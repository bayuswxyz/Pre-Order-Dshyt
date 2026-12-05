import { useState, type FormEvent } from 'react';
import { ShieldCheck, Trash2, UserPlus } from 'lucide-react';
import type { AdminAccount } from '../types';
import {
  canRemoveAdminAccount,
  normalizeAdminEmail,
  validateAdminRegistrationInput,
} from '../utils/adminAuthHelpers';
import { formatWIB } from '../utils/adminLedger';

interface AdminAccountsViewProps {
  accounts: AdminAccount[];
  currentUserEmail: string;
  rbacSchemaReady: boolean;
  demoMode: boolean;
  onAddAdmin: (input: {
    fullName: string;
    email: string;
    password: string;
    createAuthCredentials: boolean;
  }) => Promise<string>;
  onRemoveAdmin: (email: string) => Promise<void>;
}

export function AdminAccountsView({
  accounts,
  currentUserEmail,
  rbacSchemaReady,
  demoMode,
  onAddAdmin,
  onRemoveAdmin,
}: AdminAccountsViewProps) {
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [createAuthCredentials, setCreateAuthCredentials] = useState(true);
  const [formError, setFormError] = useState<string | null>(null);
  const [formSuccess, setFormSuccess] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [confirmRemoveEmail, setConfirmRemoveEmail] = useState<string | null>(
    null
  );
  const [busyEmail, setBusyEmail] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(null);
    setFormSuccess(null);

    const validation = validateAdminRegistrationInput({
      fullName,
      email,
      password,
      requirePassword: createAuthCredentials,
    });
    if (!validation.valid) {
      setFormError(validation.error || 'Periksa kembali data admin baru.');
      return;
    }

    setIsSubmitting(true);
    try {
      const note = await onAddAdmin({
        fullName: validation.cleanName,
        email: validation.normalizedEmail,
        password,
        createAuthCredentials,
      });
      setFormSuccess(note);
      setFullName('');
      setEmail('');
      setPassword('');
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : 'Gagal menambahkan akun admin baru.'
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleConfirmRemove(targetEmail: string) {
    setBusyEmail(targetEmail);
    setFormError(null);
    try {
      await onRemoveAdmin(targetEmail);
      setConfirmRemoveEmail(null);
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : 'Gagal mencabut akses admin.'
      );
    } finally {
      setBusyEmail(null);
    }
  }

  return (
    <section aria-label="Kelola Akun Admin" className="space-y-6">
      <div>
        <h2 className="font-[family-name:var(--font-display)] text-2xl font-bold text-[#1A1614]">
          Kelola Akun &amp; Akses Admin
        </h2>
        <p className="mt-1 text-sm text-[#5E544E]">
          Hanya email yang terdaftar di bawah ini yang diizinkan membuka dashboard, membaca pesanan, dan mengelola kas Kopi D&apos;SHYT.
        </p>
      </div>

      {!demoMode && !rbacSchemaReady && (
        <div
          role="alert"
          className="rounded-xl border border-[#FDE68A] bg-[#FFFBEB] p-4 text-xs leading-relaxed text-[#92400E]"
        >
          <p className="font-bold">Daftar Admin Database Belum Aktif</p>
          <p className="mt-1">
            Jalankan query SQL Langkah 4 di Supabase SQL Editor untuk mengaktifkan tabel{' '}
            <span className="font-mono font-semibold">admin_accounts</span> dan mengunci akses database khusus untuk admin terdaftar.
          </p>
        </div>
      )}

      {/* Add New Admin Form */}
      <form
        onSubmit={handleSubmit}
        className="rounded-xl border border-[#E7E2DA] bg-white p-5 space-y-4"
      >
        <div className="flex items-center gap-2">
          <UserPlus className="h-4 w-4 text-[#C2410C]" aria-hidden="true" />
          <h3 className="text-sm font-bold text-[#1A1614]">
            Daftarkan Akun Admin / Kasir Baru
          </h3>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-12">
          <div className="lg:col-span-3">
            <label
              htmlFor="new-admin-name"
              className="block text-xs font-semibold text-[#5E544E]"
            >
              Nama Lengkap
            </label>
            <input
              id="new-admin-name"
              type="text"
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="Contoh: Kasir Sore"
              className="mt-1 h-10 w-full rounded-lg border border-[#DDD6CC] bg-[#FAF8F5] px-3 text-sm text-[#1A1614] focus:border-[#C2410C] focus:bg-white focus:outline-none"
            />
          </div>

          <div className="lg:col-span-4">
            <label
              htmlFor="new-admin-email"
              className="block text-xs font-semibold text-[#5E544E]"
            >
              Email Admin Baru
            </label>
            <input
              id="new-admin-email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="rekan@kopidshyt.id"
              className="mt-1 h-10 w-full rounded-lg border border-[#DDD6CC] bg-[#FAF8F5] px-3 text-sm text-[#1A1614] focus:border-[#C2410C] focus:bg-white focus:outline-none"
            />
          </div>

          {createAuthCredentials && (
            <div className="lg:col-span-3">
              <label
                htmlFor="new-admin-password"
                className="block text-xs font-semibold text-[#5E544E]"
              >
                Kata Sandi Awal (min. 8)
              </label>
              <input
                id="new-admin-password"
                type="password"
                minLength={8}
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="mt-1 h-10 w-full rounded-lg border border-[#DDD6CC] bg-[#FAF8F5] px-3 text-sm text-[#1A1614] focus:border-[#C2410C] focus:bg-white focus:outline-none"
              />
            </div>
          )}

          <div
            className={`flex items-end ${
              createAuthCredentials ? 'lg:col-span-2' : 'lg:col-span-5'
            }`}
          >
            <button
              type="submit"
              disabled={isSubmitting || (!demoMode && !rbacSchemaReady)}
              aria-label="Tambah admin baru"
              className="inline-flex h-10 w-full items-center justify-center gap-1.5 rounded-lg bg-[#C2410C] px-4 text-xs font-semibold text-white hover:bg-[#9A3412] transition-colors whitespace-nowrap cursor-pointer disabled:opacity-60"
            >
              <UserPlus className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{isSubmitting ? 'Menyimpan...' : 'Daftarkan'}</span>
            </button>
          </div>
        </div>

        <label className="inline-flex items-center gap-2 text-xs text-[#5E544E] cursor-pointer">
          <input
            type="checkbox"
            checked={createAuthCredentials}
            onChange={(e) => setCreateAuthCredentials(e.target.checked)}
            className="accent-[#C2410C]"
          />
          <span>
            Sekaligus buatkan akun &amp; kata sandi login Supabase (non-centang jika email sudah punya akun di Supabase Auth)
          </span>
        </label>

        {formError && (
          <p role="alert" className="text-xs font-medium text-[#B91C1C]">
            {formError}
          </p>
        )}

        {formSuccess && (
          <p role="status" className="text-xs font-medium text-[#15803D]">
            {formSuccess}
          </p>
        )}
      </form>

      {/* Authorized Admin Accounts Table */}
      <div className="overflow-x-auto rounded-xl border border-[#E7E2DA] bg-white">
        {accounts.length === 0 ? (
          <div className="p-8 text-center text-sm text-[#6E635C]">
            Belum ada daftar admin tercatat di tabel <span className="font-mono">admin_accounts</span>.
          </div>
        ) : (
          <table className="w-full min-w-[680px] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-[#E7E2DA] bg-[#FAF8F5] text-xs font-semibold text-[#6E635C]">
                <th className="px-4 py-3">Nama &amp; Email</th>
                <th className="px-4 py-3">Peran</th>
                <th className="px-4 py-3">Ditambahkan Oleh</th>
                <th className="px-4 py-3">Terdaftar (WIB)</th>
                <th className="px-4 py-3 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EFEAE2]">
              {accounts.map((acc) => {
                const isSelf =
                  normalizeAdminEmail(acc.email) ===
                  normalizeAdminEmail(currentUserEmail);
                const removable = canRemoveAdminAccount(acc, currentUserEmail);

                return (
                  <tr
                    key={acc.email}
                    className="hover:bg-[#FAF8F5]/70 transition-colors"
                  >
                    <td className="px-4 py-3">
                      <p className="font-semibold text-[#1A1614]">
                        {acc.fullName}
                        {isSelf && (
                          <span className="ml-2 text-xs font-medium text-[#C2410C]">
                            (Anda)
                          </span>
                        )}
                      </p>
                      <p className="font-mono text-xs text-[#6E635C]">
                        {acc.email}
                      </p>
                    </td>
                    <td className="px-4 py-3 text-xs font-semibold">
                      <span
                        className={`inline-flex items-center gap-1 ${
                          acc.role === 'owner'
                            ? 'text-[#C2410C]'
                            : 'text-[#15803D]'
                        }`}
                      >
                        <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{acc.role === 'owner' ? 'Owner Utama' : 'Admin'}</span>
                      </span>
                    </td>
                    <td className="px-4 py-3 text-xs text-[#5E544E]">
                      {acc.addedBy || '-'}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs tabular-nums text-[#5E544E]">
                      {formatWIB(acc.createdAt)}
                    </td>
                    <td className="px-4 py-3 text-right">
                      {!removable ? (
                        <span className="text-xs text-[#9C9189]">Terkunci</span>
                      ) : confirmRemoveEmail === acc.email ? (
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            disabled={busyEmail === acc.email}
                            onClick={() => void handleConfirmRemove(acc.email)}
                            className="h-8 rounded-md bg-[#B91C1C] px-2.5 text-xs font-semibold text-white hover:bg-[#991B1B] cursor-pointer"
                          >
                            Cabut
                          </button>
                          <button
                            type="button"
                            disabled={busyEmail === acc.email}
                            onClick={() => setConfirmRemoveEmail(null)}
                            className="h-8 rounded-md border border-[#DDD6CC] bg-white px-2.5 text-xs font-semibold text-[#5E544E] hover:text-[#1A1614] cursor-pointer"
                          >
                            Batal
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmRemoveEmail(acc.email)}
                          aria-label={`Cabut akses admin ${acc.email}`}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-md text-[#6E635C] hover:bg-[#FEF2F2] hover:text-[#B91C1C] transition-colors cursor-pointer"
                        >
                          <Trash2 className="h-4 w-4" aria-hidden="true" />
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
    </section>
  );
}
