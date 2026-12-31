import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import iconLock from '../assets/figma/icon-lock.svg';
import iconScaleBrand from '../assets/figma/icon-scale-brand.svg';
import iconWifioff from '../assets/figma/icon-wifioff.svg';
import loginDekor1 from '../assets/figma/login-dekor-1.svg';
import loginDekor2 from '../assets/figma/login-dekor-2.svg';
import loginDekor3 from '../assets/figma/login-dekor-3.svg';
import AlertBanner from '../components/AlertBanner.jsx';
import { createLocalMeta } from '../services/api.js';
import {
  getDefaultRouteByRole,
  getStoredUser,
  isAuthenticated,
  loginWithCredentials,
  normalizeApiError,
} from '../services/auth.js';

export default function LoginPage() {
  const navigate = useNavigate();
  const location = useLocation();

  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [statusMessage, setStatusMessage] = useState('');
  const [feedback, setFeedback] = useState(() => location.state?.notice || null);
  const [isOnline, setIsOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true,
  );

  useEffect(() => {
    if (isAuthenticated()) {
      const user = getStoredUser();
      navigate(getDefaultRouteByRole(user?.peran), { replace: true });
    }
  }, [navigate]);

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  async function handleSubmit(event) {
    event.preventDefault();
    setFeedback(null);

    if (!username.trim() || !password) {
      setFeedback(
        createLocalMeta({
          success: false,
          level: 'error',
          code: 'VALIDATION_ERROR',
          message: 'Nama pengguna dan kata sandi wajib diisi.',
          errors: {
            ...(!username.trim()
              ? { username: ['Nama pengguna wajib diisi.'] }
              : {}),
            ...(!password ? { password: ['Kata sandi wajib diisi.'] } : {}),
          },
        }),
      );
      return;
    }

    if (!isOnline) {
      setFeedback(
        createLocalMeta({
          success: false,
          level: 'warning',
          code: 'NETWORK_OFFLINE',
          message:
            'Perangkat sedang offline. Masuk pertama kali memerlukan koneksi internet untuk mengunduh data posyandu.',
        }),
      );
      return;
    }

    setSubmitting(true);
    setStatusMessage('Memverifikasi akun...');

    try {
      const { authResponse, syncResult, redirectTo } =
        await loginWithCredentials({ username, password });

      const syncNotice =
        syncResult && syncResult.meta?.level === 'warning' ? syncResult : null;

      navigate(redirectTo, {
        replace: true,
        state: {
          toast: authResponse,
          syncNotice,
        },
      });
    } catch (err) {
      setFeedback(normalizeApiError(err));
    } finally {
      setSubmitting(false);
      setStatusMessage('');
    }
  }

  const offlineBanner = !isOnline
    ? createLocalMeta({
        success: true,
        level: 'warning',
        code: 'NETWORK_OFFLINE',
        message:
          'Perangkat sedang offline. Aktifkan internet jika ini pertama kali Anda masuk di perangkat ini.',
      })
    : null;

  return (
    <div className="cakap-canvas flex min-h-screen flex-col items-center justify-start md:justify-center md:px-6 md:py-10">
      <div className="flex min-h-screen w-full flex-col bg-white md:min-h-0 md:max-w-[520px] md:overflow-hidden md:rounded-[24px] md:border md:border-[#cddcd9] md:shadow-[0_16px_40px_rgba(6,61,56,0.12)] lg:grid lg:max-w-[880px] lg:grid-cols-12">
        {/* Panel Brand: hero atas di ponsel/tablet, panel kiri di laptop/desktop */}
        <header className="relative shrink-0 overflow-hidden bg-[#0b6b63] px-6 pt-8 pb-14 text-white lg:col-span-5 lg:flex lg:flex-col lg:justify-between lg:px-8 lg:py-10">
          <img
            src={loginDekor1}
            alt=""
            aria-hidden="true"
            width="140"
            height="140"
            className="pointer-events-none absolute -top-[10px] -right-[10px] h-[140px] w-[140px] select-none"
          />
          <img
            src={loginDekor2}
            alt=""
            aria-hidden="true"
            width="180"
            height="180"
            className="pointer-events-none absolute top-[170px] -left-[50px] h-[180px] w-[180px] select-none lg:top-auto lg:-bottom-[40px]"
          />
          <img
            src={loginDekor3}
            alt=""
            aria-hidden="true"
            width="120"
            height="120"
            className="pointer-events-none absolute top-[185px] -right-[35px] h-[120px] w-[120px] select-none lg:hidden"
          />

          <div className="relative z-10">
            <div className="flex h-[52px] w-[52px] items-center justify-center rounded-[14px] bg-white">
              <img
                src={iconScaleBrand}
                alt="Logo CAKAP"
                width="28"
                height="28"
                className="h-7 w-7"
              />
            </div>

            <h1 className="font-display mt-4 text-[30px] leading-tight font-extrabold tracking-tight text-white lg:text-[34px]">
              CAKAP
            </h1>
            <p className="mt-2 max-w-[280px] text-[15px] leading-[1.45] font-normal text-white/95">
              Catat timbangan balita, tandai yang perlu dirujuk. Tuntas di satu
              layar.
            </p>
            <span className="mt-3.5 inline-flex rounded-full bg-[#f2a93b] px-3 py-1 text-[12px] font-extrabold text-[#10211f]">
              Posyandu Offline-First
            </span>
          </div>

          <div className="relative z-10 mt-10 hidden items-start gap-3 rounded-[14px] bg-white/12 px-4 py-3.5 lg:flex">
            <img
              src={iconWifioff}
              alt=""
              aria-hidden="true"
              width="20"
              height="20"
              className="mt-0.5 h-5 w-5 shrink-0 brightness-0 invert"
            />
            <p className="text-[13px] leading-[1.45] text-white/95">
              Setelah masuk pertama, aplikasi tetap dapat dipakai tanpa sinyal
              di meja posyandu.
            </p>
          </div>
        </header>

        {/* Sheet Form Putih */}
        <main className="relative z-10 -mt-7 flex flex-1 flex-col justify-center rounded-t-[28px] bg-white px-6 pt-7 pb-8 md:px-8 lg:col-span-7 lg:mt-0 lg:rounded-none lg:px-10 lg:py-10">
          <h2 className="font-display text-[20px] leading-snug font-bold text-[#12211f] lg:text-[22px]">
            Masuk sebagai kader / bidan
          </h2>

          {(offlineBanner || feedback) && (
            <div className="mt-4 space-y-2.5">
              {offlineBanner && <AlertBanner response={offlineBanner} />}
              {feedback && (
                <AlertBanner
                  response={feedback}
                  onDismiss={() => setFeedback(null)}
                />
              )}
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-5 space-y-5" noValidate>
            <div>
              <label
                htmlFor="username"
                className="mb-1.5 block text-[13px] font-semibold text-[#3a4a47]"
              >
                Nama pengguna
              </label>
              <input
                id="username"
                name="username"
                type="text"
                autoComplete="username"
                autoCapitalize="none"
                autoCorrect="off"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                disabled={submitting}
                placeholder="Masukkan nama pengguna"
                className="block min-h-[48px] w-full rounded-[10px] border border-[#dde5e3] bg-white px-3.5 text-base text-[#12211f] placeholder:text-[#5f6f6c]/70 transition focus:border-[#0b6b63] focus:ring-2 focus:ring-[#0b6b63]/20 focus:outline-none disabled:bg-[#f5f8f7]"
              />
            </div>

            <div>
              <label
                htmlFor="password"
                className="mb-1.5 block text-[13px] font-semibold text-[#3a4a47]"
              >
                Kata sandi
              </label>
              <div className="relative flex items-center">
                <img
                  src={iconLock}
                  alt=""
                  aria-hidden="true"
                  width="20"
                  height="20"
                  className="pointer-events-none absolute left-3.5 h-5 w-5"
                />
                <input
                  id="password"
                  name="password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  disabled={submitting}
                  placeholder="Masukkan kata sandi"
                  className="block min-h-[48px] w-full rounded-[10px] border border-[#dde5e3] bg-white pr-12 pl-10 text-base text-[#12211f] placeholder:text-[#5f6f6c]/70 transition focus:border-[#0b6b63] focus:ring-2 focus:ring-[#0b6b63]/20 focus:outline-none disabled:bg-[#f5f8f7]"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={
                    showPassword
                      ? 'Sembunyikan kata sandi'
                      : 'Tampilkan kata sandi'
                  }
                  title={
                    showPassword
                      ? 'Sembunyikan kata sandi'
                      : 'Tampilkan kata sandi'
                  }
                  className="absolute right-0.5 inline-flex min-h-11 min-w-11 items-center justify-center rounded-[8px] text-[#5f6f6c] transition hover:bg-[#e6f4f2] hover:text-[#0b6b63]"
                >
                  {showPassword ? (
                    <svg
                      width="20"
                      height="20"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      aria-hidden="true"
                    >
                      <path d="M2.062 12.348a1 1 0 0 1 0-.696 10.75 10.75 0 0 1 19.876 0 1 1 0 0 1 0 .696 10.75 10.75 0 0 1-19.876 0" />
                      <circle cx="12" cy="12" r="3" />
                    </svg>
                  ) : (
                    <svg
                      width="20"
                      height="20"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      aria-hidden="true"
                    >
                      <path d="M10.733 5.076a10.744 10.744 0 0 1 11.205 6.575 1 1 0 0 1 0 .696 10.747 10.747 0 0 1-1.444 2.49" />
                      <path d="M14.084 14.158a3 3 0 0 1-4.242-4.242" />
                      <path d="M17.479 17.499a10.75 10.75 0 0 1-15.417-5.151 1 1 0 0 1 0-.696 10.75 10.75 0 0 1 4.446-5.143" />
                      <path d="m2 2 20 20" />
                    </svg>
                  )}
                </button>
              </div>
            </div>

            <div className="space-y-3 pt-2">
              <button
                type="submit"
                disabled={submitting}
                className="inline-flex min-h-[52px] w-full items-center justify-center rounded-[12px] bg-[#0b6b63] px-6 text-[15px] font-semibold text-white transition hover:bg-[#0f8077] active:scale-[0.99] disabled:opacity-60"
              >
                {submitting ? statusMessage || 'Memproses...' : 'Masuk'}
              </button>

              <Link
                to="/ibu"
                className="inline-flex min-h-[48px] w-full items-center justify-center rounded-[12px] px-4 text-center text-[15px] font-semibold text-[#0b6b63] transition hover:bg-[#e6f4f2]"
              >
                Saya ibu balita, masuk dengan OTP
              </Link>
            </div>
          </form>

          {/* Kartu Info Mode Offline pada ponsel/tablet */}
          <div className="mt-5 flex items-start gap-3 rounded-[16px] border border-[#cce9e5] bg-[#e6f4f2] px-3.5 py-3.5 lg:hidden">
            <img
              src={iconWifioff}
              alt=""
              aria-hidden="true"
              width="20"
              height="20"
              className="mt-0.5 h-5 w-5 shrink-0"
            />
            <p className="text-[13px] leading-[1.45] font-medium text-[#3a4a47]">
              Setelah masuk pertama, aplikasi tetap berfungsi tanpa sinyal di
              meja posyandu.
            </p>
          </div>
        </main>
      </div>
    </div>
  );
}
