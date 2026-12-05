import { useEffect, useState, type FormEvent } from 'react';
import { ArrowLeft, Coffee, Lock, PlayCircle, UserPlus } from 'lucide-react';

interface AdminLoginScreenProps {
  supabaseConfigured: boolean;
  hasAnyAdmin: boolean;
  rbacSchemaReady: boolean;
  onLogin: (email: string, password: string) => Promise<void>;
  onRegisterFirstAdmin: (input: {
    fullName: string;
    email: string;
    password: string;
    confirmPassword: string;
  }) => Promise<{ needsEmailConfirmation: boolean; message: string }>;
  onEnterDemoMode: () => void;
  onBackToStorefront: () => void;
}

export function AdminLoginScreen({
  supabaseConfigured,
  hasAnyAdmin,
  rbacSchemaReady,
  onLogin,
  onRegisterFirstAdmin,
  onEnterDemoMode,
  onBackToStorefront,
}: AdminLoginScreenProps) {
  const canFirstSetup = supabaseConfigured && rbacSchemaReady && !hasAnyAdmin;
  const [mode, setMode] = useState<'login' | 'first-setup'>(() =>
    canFirstSetup ? 'first-setup' : 'login'
  );

  useEffect(() => {
    setMode(canFirstSetup ? 'first-setup' : 'login');
  }, [canFirstSetup]);

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function handleLoginSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    const trimmedEmail = email.trim();
    if (!trimmedEmail || !password) {
      setErrorMsg('Email dan kata sandi admin wajib diisi.');
      return;
    }

    setIsSubmitting(true);
    try {
      await onLogin(trimmedEmail, password);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Gagal masuk ke dashboard admin.'
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleFirstSetupSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    setIsSubmitting(true);
    try {
      const result = await onRegisterFirstAdmin({
        fullName,
        email,
        password,
        confirmPassword,
      });
      if (result.needsEmailConfirmation) {
        setSuccessMsg(result.message);
        setMode('login');
        setPassword('');
        setConfirmPassword('');
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Gagal mendaftarkan admin pertama.'
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#FAF8F5] text-[#1A1614] flex flex-col justify-between px-4 py-8">
      <div className="mx-auto w-full max-w-[1280px]">
        <button
          type="button"
          onClick={onBackToStorefront}
          className="inline-flex h-10 items-center gap-2 rounded-lg border border-[#E7E2DA] bg-white px-4 text-xs font-semibold text-[#1A1614] hover:bg-[#EFEAE2] transition-colors whitespace-nowrap cursor-pointer"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Kembali ke Storefront</span>
        </button>
      </div>

      <main className="mx-auto my-8 w-full max-w-[460px]">
        <div className="rounded-xl border border-[#E7E2DA] bg-white p-6 sm:p-8">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-[#1A1614] text-white shrink-0">
              <Coffee className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <h1 className="font-[family-name:var(--font-display)] text-2xl font-bold text-[#1A1614]">
                {mode === 'first-setup'
                  ? 'Buat Akun Admin Pertama'
                  : "Panel Admin Kopi D'SHYT"}
              </h1>
              <p className="text-xs text-[#6E635C]">
                {mode === 'first-setup'
                  ? 'Pendaftaran 1x untuk Owner · Terkunci otomatis setelah selesai'
                  : 'Log Penjualan · Performa Produk · Arus Kas · Nota Digital'}
              </p>
            </div>
          </div>

          {successMsg && (
            <div
              role="status"
              className="mt-5 rounded-lg border border-[#BBF7D0] bg-[#F0FDF4] px-3 py-2.5 text-xs font-medium text-[#15803D]"
            >
              {successMsg}
            </div>
          )}

          {!supabaseConfigured ? (
            <div className="mt-6 space-y-4">
              <div className="rounded-lg border border-[#E7E2DA] bg-[#FAF8F5] p-4 text-xs leading-relaxed text-[#5E544E]">
                <p className="font-semibold text-[#1A1614]">
                  Kredensial Supabase belum terpasang di environment saat ini
                </p>
                <p className="mt-1">
                  Tambahkan <span className="font-mono">VITE_SUPABASE_URL</span> dan{' '}
                  <span className="font-mono">VITE_SUPABASE_ANON_KEY</span> agar halaman
                  admin terhubung ke database live. Anda tetap bisa mencoba seluruh fitur
                  admin menggunakan Mode Demo di bawah ini.
                </p>
              </div>

              <button
                type="button"
                onClick={onEnterDemoMode}
                className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-[#1A1614] px-4 text-sm font-semibold text-white hover:bg-[#C2410C] transition-colors cursor-pointer"
              >
                <PlayCircle className="h-4 w-4" aria-hidden="true" />
                <span>Masuk Mode Demo Admin</span>
              </button>
            </div>
          ) : mode === 'first-setup' ? (
            <form onSubmit={handleFirstSetupSubmit} className="mt-6 space-y-4">
              <div className="rounded-lg border border-[#E7E2DA] bg-[#FAF8F5] p-3 text-xs text-[#5E544E]">
                Belum ada admin terdaftar. Daftarkan akun <span className="font-semibold text-[#1A1614]">Owner</span> pertama Anda — setelah berhasil, formulir pendaftaran publik otomatis terkunci.
              </div>

              <div>
                <label
                  htmlFor="setup-fullname"
                  className="block text-xs font-semibold text-[#1A1614]"
                >
                  Nama Lengkap Owner / Admin
                </label>
                <input
                  id="setup-fullname"
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Contoh: Bayu Satrio"
                  className="mt-1.5 h-10 w-full rounded-lg border border-[#DDD6CC] bg-[#FAF8F5] px-3 text-sm text-[#1A1614] placeholder:text-[#9C9189] focus:border-[#C2410C] focus:bg-white focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="setup-email"
                  className="block text-xs font-semibold text-[#1A1614]"
                >
                  Email Admin Pertama
                </label>
                <input
                  id="setup-email"
                  type="email"
                  autoComplete="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="admin@kopidshyt.id"
                  className="mt-1.5 h-10 w-full rounded-lg border border-[#DDD6CC] bg-[#FAF8F5] px-3 text-sm text-[#1A1614] placeholder:text-[#9C9189] focus:border-[#C2410C] focus:bg-white focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="setup-password"
                    className="block text-xs font-semibold text-[#1A1614]"
                  >
                    Kata Sandi (min. 8)
                  </label>
                  <input
                    id="setup-password"
                    type="password"
                    autoComplete="new-password"
                    minLength={8}
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="mt-1.5 h-10 w-full rounded-lg border border-[#DDD6CC] bg-[#FAF8F5] px-3 text-sm text-[#1A1614] placeholder:text-[#9C9189] focus:border-[#C2410C] focus:bg-white focus:outline-none"
                  />
                </div>

                <div>
                  <label
                    htmlFor="setup-confirm"
                    className="block text-xs font-semibold text-[#1A1614]"
                  >
                    Ulangi Sandi
                  </label>
                  <input
                    id="setup-confirm"
                    type="password"
                    autoComplete="new-password"
                    minLength={8}
                    required
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="••••••••"
                    className="mt-1.5 h-10 w-full rounded-lg border border-[#DDD6CC] bg-[#FAF8F5] px-3 text-sm text-[#1A1614] placeholder:text-[#9C9189] focus:border-[#C2410C] focus:bg-white focus:outline-none"
                  />
                </div>
              </div>

              {errorMsg && (
                <div
                  role="alert"
                  className="rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-3 py-2.5 text-xs font-medium text-[#B91C1C]"
                >
                  {errorMsg}
                </div>
              )}

              <button
                type="submit"
                disabled={isSubmitting}
                className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-[#C2410C] px-4 text-sm font-semibold text-white hover:bg-[#9A3412] transition-colors cursor-pointer disabled:opacity-60"
              >
                <UserPlus className="h-4 w-4" aria-hidden="true" />
                <span>
                  {isSubmitting ? 'Mendaftarkan...' : 'Daftarkan Admin Pertama'}
                </span>
              </button>

              <div className="pt-1 text-center">
                <button
                  type="button"
                  onClick={() => {
                    setErrorMsg(null);
                    setMode('login');
                  }}
                  className="text-xs font-semibold text-[#5E544E] underline underline-offset-4 hover:text-[#1A1614] cursor-pointer"
                >
                  Sudah punya akun Supabase? Login untuk klaim admin
                </button>
              </div>
            </form>
          ) : (
            <form onSubmit={handleLoginSubmit} className="mt-6 space-y-4">
              <div>
                <label
                  htmlFor="admin-email"
                  className="block text-xs font-semibold text-[#1A1614]"
                >
                  Email Admin Supabase
                </label>
                <input
                  id="admin-email"
                  type="email"
                  autoComplete="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="admin@kopidshyt.id"
                  className="mt-1.5 h-10 w-full rounded-lg border border-[#DDD6CC] bg-[#FAF8F5] px-3 text-sm text-[#1A1614] placeholder:text-[#9C9189] focus:border-[#C2410C] focus:bg-white focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="admin-password"
                  className="block text-xs font-semibold text-[#1A1614]"
                >
                  Kata Sandi
                </label>
                <input
                  id="admin-password"
                  type="password"
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="mt-1.5 h-10 w-full rounded-lg border border-[#DDD6CC] bg-[#FAF8F5] px-3 text-sm text-[#1A1614] placeholder:text-[#9C9189] focus:border-[#C2410C] focus:bg-white focus:outline-none"
                />
              </div>

              {errorMsg && (
                <div
                  role="alert"
                  className="rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-3 py-2.5 text-xs font-medium text-[#B91C1C]"
                >
                  {errorMsg}
                </div>
              )}

              <button
                type="submit"
                disabled={isSubmitting}
                className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-[#C2410C] px-4 text-sm font-semibold text-white hover:bg-[#9A3412] transition-colors cursor-pointer disabled:opacity-60"
              >
                <Lock className="h-4 w-4" aria-hidden="true" />
                <span>{isSubmitting ? 'Memverifikasi...' : 'Masuk Dashboard Admin'}</span>
              </button>

              {canFirstSetup ? (
                <div className="pt-1 text-center">
                  <button
                    type="button"
                    onClick={() => {
                      setErrorMsg(null);
                      setMode('first-setup');
                    }}
                    className="text-xs font-semibold text-[#C2410C] underline underline-offset-4 hover:text-[#9A3412] cursor-pointer"
                  >
                    Belum ada admin? Buat Akun Admin Pertama
                  </button>
                </div>
              ) : (
                <p className="text-xs leading-relaxed text-[#6E635C]">
                  Pendaftaran publik terkunci. Admin baru hanya dapat didaftarkan oleh Owner/Admin aktif dari dalam dashboard.
                </p>
              )}
            </form>
          )}
        </div>
      </main>

      <footer className="mx-auto w-full max-w-[1280px] text-center text-xs text-[#786D65]">
        Kopi D&apos;SHYT — Ngopi Lah nak, Nanti sakit 😂
      </footer>
    </div>
  );
}
