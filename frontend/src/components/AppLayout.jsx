import { useCallback, useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import iconChartInk from '../assets/figma/icon-chart-ink.svg';
import iconFileInk from '../assets/figma/icon-file-ink.svg';
import iconFile from '../assets/figma/icon-file.svg';
import iconHome from '../assets/figma/icon-home.svg';
import iconListBrand from '../assets/figma/icon-list-brand.svg';
import iconScaleBrand from '../assets/figma/icon-scale-brand.svg';
import iconScaleWhite from '../assets/figma/icon-scale-white.svg';
import iconShieldInk from '../assets/figma/icon-shield-ink.svg';
import iconSyncWarn from '../assets/figma/icon-sync-warn.svg';
import iconSync from '../assets/figma/icon-sync.svg';
import iconUsers from '../assets/figma/icon-users.svg';
import iconWifioff from '../assets/figma/icon-wifioff.svg';
import { getPendingQueueCount } from '../db/dexie.js';
import { createLocalMeta } from '../services/api.js';
import {
  checkStandarCacheStatus,
  getStoredUser,
  logoutSession,
  normalizeApiError,
  syncPullForKader,
} from '../services/auth.js';
import AlertBanner from './AlertBanner.jsx';

const BIDAN_NAV = [
  { to: '/bidan/rujukan', label: 'Antrean rujukan', icon: iconListBrand },
  { to: '/bidan/riwayat', label: 'Riwayat balita', icon: iconChartInk },
  { to: '/bidan/skdn', label: 'Rekap SKDN', icon: iconFileInk },
  { to: '/bidan/kelola', label: 'Akun & audit', icon: iconShieldInk },
];

const KADER_NAV = [
  { to: '/kader/beranda', label: 'Beranda', icon: iconHome },
  { to: '/kader/timbang', label: 'Timbang balita', icon: iconScaleBrand },
  { to: '/kader/balita/baru', label: 'Daftarkan balita', icon: iconUsers },
  { to: '/kader/skdn', label: 'Rekap SKDN', icon: iconFile },
  { to: '/kader/sinkron', label: 'Sinkronisasi', icon: iconSync },
];

const BIDAN_PAGE_META = {
  '/bidan/rujukan': {
    title: 'Antrean rujukan',
    subtitle: 'Pantau dan tindak lanjuti tiket rujukan posyandu binaan',
  },
  '/bidan/riwayat': {
    title: 'Riwayat balita',
    subtitle: 'Riwayat penimbangan dan kurva KMS balita wilayah binaan',
  },
  '/bidan/skdn': {
    title: 'Rekap SKDN',
    subtitle: 'Agregat cakupan bulanan S, K, D, N tanpa paparan data pribadi',
  },
  '/bidan/kelola': {
    title: 'Akun kader & jejak audit',
    subtitle: 'Kelola akses akun kader binaan dan pantau perubahan penting',
  },
  '/bidan/kader': {
    title: 'Akun kader & jejak audit',
    subtitle: 'Kelola akses akun kader binaan dan pantau perubahan penting',
  },
  '/bidan/audit': {
    title: 'Jejak audit',
    subtitle: 'Catatan append-only aktivitas rujukan, akun, dan ekspor SKDN',
  },
};

function getInitials(name) {
  const parts = String(name || 'CA')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return String(parts[0] || 'CA')
    .slice(0, 2)
    .toUpperCase();
}

function formatTodayIndonesian() {
  try {
    return new Intl.DateTimeFormat('id-ID', {
      weekday: 'long',
      day: 'numeric',
      month: 'short',
    }).format(new Date());
  } catch {
    return '';
  }
}

export default function AppLayout() {
  const location = useLocation();
  const navigate = useNavigate();

  const [user, setUser] = useState(() => getStoredUser());
  const [isOnline, setIsOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true,
  );
  const [queueCount, setQueueCount] = useState(0);
  const [isSyncing, setIsSyncing] = useState(false);
  const [toastEnvelope, setToastEnvelope] = useState(
    () => location.state?.toast || null,
  );
  const [cacheWarning, setCacheWarning] = useState(
    () => location.state?.syncNotice || null,
  );
  const [cacheRefreshTick, setCacheRefreshTick] = useState(0);

  const refreshLocalState = useCallback(async () => {
    setUser(getStoredUser());
    try {
      const pending = await getPendingQueueCount();
      setQueueCount(pending);
    } catch {
      setQueueCount(0);
    }

    const currentUser = getStoredUser();
    if (currentUser?.peran === 'kader') {
      const status = await checkStandarCacheStatus();
      if (status.meta.code === 'STANDAR_CACHE_EMPTY') {
        setCacheWarning(status);
      } else {
        setCacheWarning((prev) =>
          prev?.meta?.code === 'STANDAR_CACHE_EMPTY' ? null : prev,
        );
      }
    }
  }, []);

  useEffect(() => {
    if (location.state?.toast) {
      setToastEnvelope(location.state.toast);
    }
    if (location.state?.syncNotice) {
      setCacheWarning(location.state.syncNotice);
    }
  }, [location.state]);

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    refreshLocalState();

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, [refreshLocalState]);

  async function handleManualSync() {
    if (!isOnline) {
      setToastEnvelope(
        createLocalMeta({
          success: true,
          level: 'warning',
          code: 'NETWORK_OFFLINE',
          message:
            'Perangkat sedang offline. Data akan disinkronkan otomatis saat koneksi internet kembali tersedia.',
        }),
      );
      return;
    }

    setIsSyncing(true);
    try {
      const result = await syncPullForKader();
      setToastEnvelope(result);
      if (result.meta.code === 'STANDAR_CACHE_EMPTY') {
        setCacheWarning(result);
      } else {
        setCacheWarning(null);
      }
      await refreshLocalState();
      setCacheRefreshTick((prev) => prev + 1);
    } catch (err) {
      setToastEnvelope(normalizeApiError(err));
    } finally {
      setIsSyncing(false);
    }
  }

  async function handleLogout() {
    const logoutMeta = await logoutSession();
    navigate('/login', {
      replace: true,
      state: { notice: logoutMeta },
    });
  }

  const outletContext = {
    user,
    isOnline,
    queueCount,
    cacheRefreshTick,
    refreshLocalState,
    onSyncRequest: handleManualSync,
    isSyncing,
  };

  // Layout Bidan (Sidebar 240px di laptop/desktop, tab horizontal di tablet/ponsel)
  if (user?.peran === 'bidan') {
    const pageMeta = BIDAN_PAGE_META[location.pathname] || {
      title: 'Dashboard Bidan',
      subtitle: 'Wilayah Posyandu Binaan',
    };

    return (
      <div className="flex min-h-screen bg-[#f5f8f7] text-[#12211f]">
        <aside className="hidden lg:flex lg:w-[240px] lg:shrink-0 lg:flex-col lg:border-r lg:border-[#dde5e3] lg:bg-white">
          <div className="flex items-center gap-3 px-6 pt-5 pb-6">
            <div className="flex h-10 w-10 items-center justify-center rounded-[12px] bg-[#0b6b63]">
              <img
                src={iconScaleWhite}
                alt="CAKAP"
                width="24"
                height="24"
                className="h-6 w-6"
              />
            </div>
            <span className="font-display text-[20px] font-extrabold tracking-tight text-[#12211f]">
              CAKAP
            </span>
          </div>

          <nav aria-label="Navigasi Bidan" className="flex-1 space-y-1 px-3">
            {BIDAN_NAV.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                className={({ isActive }) =>
                  `flex min-h-[44px] items-center gap-3 rounded-[10px] px-3.5 text-[14px] transition ${
                    isActive
                      ? 'bg-[#e6f4f2] font-bold text-[#0b6b63]'
                      : 'font-medium text-[#3a4a47] hover:bg-[#f5f8f7]'
                  }`
                }
              >
                <img
                  src={item.icon}
                  alt=""
                  width="20"
                  height="20"
                  className="h-5 w-5 shrink-0"
                />
                <span>{item.label}</span>
              </NavLink>
            ))}
          </nav>

          <div className="border-t border-[#dde5e3] p-4">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#e6f4f2] text-[13px] font-bold text-[#0b6b63]">
                {getInitials(user?.nama || user?.username)}
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-[14px] font-bold text-[#12211f]">
                  {user?.nama || user?.username}
                </p>
                <p className="truncate text-[12px] text-[#5f6f6c]">
                  Bidan Desa
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={handleLogout}
              className="mt-3 inline-flex min-h-11 w-full items-center justify-center rounded-[10px] border border-[#dde5e3] bg-[#f5f8f7] px-3 text-[13px] font-semibold text-[#3a4a47] transition hover:bg-[#e6f4f2] hover:text-[#0b6b63]"
            >
              Keluar
            </button>
          </div>
        </aside>

        <div className="flex min-w-0 flex-1 flex-col">
          <header className="sticky top-0 z-20 border-b border-[#dde5e3] bg-white">
            <div className="flex min-h-[72px] flex-wrap items-center justify-between gap-3 px-4 py-3 lg:px-6">
              <div className="flex min-w-0 items-center gap-3">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] bg-[#0b6b63] lg:hidden">
                  <img
                    src={iconScaleWhite}
                    alt="CAKAP"
                    width="20"
                    height="20"
                    className="h-5 w-5"
                  />
                </div>
                <div className="min-w-0">
                  <h1 className="font-display truncate text-[20px] leading-tight font-extrabold text-[#12211f] lg:text-[22px]">
                    {pageMeta.title}
                  </h1>
                  <p className="truncate text-[13px] text-[#5f6f6c]">
                    {pageMeta.subtitle}
                  </p>
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-2">
                {!isOnline && (
                  <span className="inline-flex min-h-9 items-center gap-1.5 rounded-[10px] bg-[#fdf1d8] px-3 py-1 text-[13px] font-semibold text-[#8f5b00]">
                    <img
                      src={iconWifioff}
                      alt=""
                      width="16"
                      height="16"
                      className="h-4 w-4 shrink-0"
                    />
                    <span>Offline</span>
                  </span>
                )}

                <button
                  type="button"
                  onClick={handleLogout}
                  className="inline-flex min-h-11 items-center justify-center rounded-[10px] border border-[#dde5e3] bg-white px-3.5 text-[13px] font-semibold text-[#3a4a47] transition hover:bg-[#f5f8f7] lg:hidden"
                >
                  Keluar
                </button>
              </div>
            </div>

            <nav
              aria-label="Navigasi Bidan Mobile"
              className="flex gap-1.5 overflow-x-auto border-t border-[#dde5e3] px-4 py-2 lg:hidden"
            >
              {BIDAN_NAV.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  className={({ isActive }) =>
                    `inline-flex min-h-11 shrink-0 items-center gap-2 rounded-[10px] px-3 text-[13px] transition ${
                      isActive
                        ? 'bg-[#e6f4f2] font-bold text-[#0b6b63]'
                        : 'font-medium text-[#3a4a47] hover:bg-[#f5f8f7]'
                    }`
                  }
                >
                  <img
                    src={item.icon}
                    alt=""
                    width="16"
                    height="16"
                    className="h-4 w-4 shrink-0"
                  />
                  <span>{item.label}</span>
                </NavLink>
              ))}
            </nav>
          </header>

          <main className="mx-auto w-full max-w-6xl flex-1 space-y-4 px-4 py-5 lg:px-6">
            {toastEnvelope && (
              <AlertBanner
                response={toastEnvelope}
                onDismiss={() => setToastEnvelope(null)}
              />
            )}
            <Outlet context={outletContext} />
          </main>
        </div>
      </div>
    );
  }

  // Layout Kader responsif 3-tahap:
  // Ponsel (< md): header ringkas + bottom tab bar dengan tombol Timbang
  // Tablet (md - < lg): kontainer adaptif max-w-3xl + bottom tab bar rapi
  // Laptop/Desktop (lg+): sidebar kiri 240px + ruang kerja lapang max-w-5xl
  const posyanduLabel =
    user?.posyandu_nama ||
    (user?.posyandu_id ? `Posyandu #${user.posyandu_id}` : 'Posyandu');

  const syncNeedsAttention = !isOnline || queueCount > 0;
  const syncLabel = isSyncing
    ? 'Menyinkronkan...'
    : !isOnline
      ? queueCount > 0
        ? `Offline (${queueCount})`
        : 'Offline'
      : queueCount > 0
        ? `${queueCount} belum sinkron`
        : 'Sinkronisasi';

  return (
    <div className="flex min-h-screen bg-[#f5f8f7] text-[#12211f]">
      {/* Sidebar kiri khusus laptop/desktop (lg+) */}
      <aside className="hidden lg:flex lg:w-[240px] lg:shrink-0 lg:flex-col lg:border-r lg:border-[#dde5e3] lg:bg-white">
        <div className="flex items-center gap-3 px-6 pt-5 pb-6">
          <div className="flex h-10 w-10 items-center justify-center rounded-[12px] bg-[#0b6b63]">
            <img
              src={iconScaleWhite}
              alt="CAKAP"
              width="24"
              height="24"
              className="h-6 w-6"
            />
          </div>
          <div className="min-w-0">
            <span className="font-display block text-[20px] leading-none font-extrabold tracking-tight text-[#12211f]">
              CAKAP
            </span>
            <span className="mt-1 block truncate text-[12px] text-[#5f6f6c]">
              {posyanduLabel}
            </span>
          </div>
        </div>

        <nav aria-label="Navigasi Kader Desktop" className="flex-1 space-y-1 px-3">
          {KADER_NAV.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              className={({ isActive }) =>
                `flex min-h-[44px] items-center justify-between gap-3 rounded-[10px] px-3.5 text-[14px] transition ${
                  isActive
                    ? 'bg-[#e6f4f2] font-bold text-[#0b6b63]'
                    : 'font-medium text-[#3a4a47] hover:bg-[#f5f8f7]'
                }`
              }
            >
              <span className="flex min-w-0 items-center gap-3">
                <img
                  src={item.icon}
                  alt=""
                  width="20"
                  height="20"
                  className="h-5 w-5 shrink-0"
                />
                <span className="truncate">{item.label}</span>
              </span>
              {item.to === '/kader/sinkron' && queueCount > 0 && (
                <span className="rounded-full bg-[#fdf1d8] px-2 py-0.5 text-[11px] font-bold text-[#8f5b00]">
                  {queueCount}
                </span>
              )}
            </NavLink>
          ))}
        </nav>

        <div className="border-t border-[#dde5e3] p-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#e6f4f2] text-[13px] font-bold text-[#0b6b63]">
              {getInitials(user?.nama || user?.username)}
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-[14px] font-bold text-[#12211f]">
                {user?.nama || user?.username || 'Kader'}
              </p>
              <p className="truncate text-[12px] text-[#5f6f6c]">
                Kader Posyandu
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleLogout}
            className="mt-3 inline-flex min-h-11 w-full items-center justify-center rounded-[10px] border border-[#dde5e3] bg-[#f5f8f7] px-3 text-[13px] font-semibold text-[#3a4a47] transition hover:bg-[#e6f4f2] hover:text-[#0b6b63]"
          >
            Keluar
          </button>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col pb-[88px] lg:pb-0">
        <header className="sticky top-0 z-20 border-b border-[#dde5e3] bg-white">
          <div className="mx-auto flex w-full max-w-3xl items-center justify-between gap-3 px-4 py-3 lg:max-w-5xl lg:px-6">
            <div className="min-w-0">
              <p className="truncate text-[13px] font-medium text-[#5f6f6c]">
                {posyanduLabel} &middot; {formatTodayIndonesian()}
              </p>
              <h1 className="font-display mt-0.5 truncate text-[20px] leading-tight font-extrabold text-[#12211f] sm:text-[22px]">
                Halo, {user?.nama || user?.username || 'Kader'}
              </h1>
            </div>

            <div className="flex shrink-0 items-center gap-2">
              <button
                type="button"
                onClick={handleManualSync}
                disabled={isSyncing}
                className={`inline-flex min-h-11 items-center gap-1.5 rounded-[10px] border px-3 text-[13px] font-semibold transition disabled:opacity-60 ${
                  syncNeedsAttention
                    ? 'border-[#f2a93b]/70 bg-[#fdf1d8] text-[#8f5b00] hover:bg-[#f2a93b]/25'
                    : 'border-[#dde5e3] bg-[#f5f8f7] text-[#3a4a47] hover:border-[#0b6b63] hover:text-[#0b6b63]'
                }`}
                title="Perbarui dan sinkronkan data perangkat"
              >
                <img
                  src={syncNeedsAttention ? iconSyncWarn : iconSync}
                  alt=""
                  width="16"
                  height="16"
                  className="h-4 w-4 shrink-0"
                />
                <span>{syncLabel}</span>
              </button>

              <button
                type="button"
                onClick={handleLogout}
                className="inline-flex min-h-11 items-center justify-center rounded-[10px] border border-[#dde5e3] bg-white px-3 text-[13px] font-semibold text-[#3a4a47] transition hover:border-[#0b6b63] hover:text-[#0b6b63] lg:hidden"
              >
                Keluar
              </button>
            </div>
          </div>
        </header>

        <main className="mx-auto w-full max-w-3xl flex-1 space-y-4 px-4 py-4 md:py-6 lg:max-w-5xl lg:px-6">
          {toastEnvelope && (
            <AlertBanner
              response={toastEnvelope}
              onDismiss={() => setToastEnvelope(null)}
            />
          )}

          {cacheWarning && (
            <AlertBanner
              response={cacheWarning}
              onDismiss={() => setCacheWarning(null)}
            />
          )}

          <Outlet context={outletContext} />
        </main>
      </div>

      {/* Bottom Tab Bar untuk ponsel & tablet (< lg) */}
      <nav
        aria-label="Navigasi Kader"
        className="fixed right-0 bottom-0 left-0 z-30 border-t border-[#dde5e3] bg-white lg:hidden"
      >
        <div className="mx-auto grid h-[72px] max-w-3xl grid-cols-5 items-center px-2">
          <NavLink
            to="/kader/beranda"
            className={({ isActive }) =>
              `flex min-h-11 flex-col items-center justify-center gap-1 text-[12px] ${
                isActive
                  ? 'font-semibold text-[#0b6b63]'
                  : 'font-medium text-[#5f6f6c]'
              }`
            }
          >
            {({ isActive }) => (
              <>
                <span
                  className={`flex h-[30px] w-[52px] items-center justify-center rounded-[15px] transition ${
                    isActive ? 'bg-[#e6f4f2]' : ''
                  }`}
                >
                  <img
                    src={iconHome}
                    alt=""
                    width="24"
                    height="24"
                    className="h-6 w-6"
                  />
                </span>
                <span>Beranda</span>
              </>
            )}
          </NavLink>

          <NavLink
            to="/kader/balita/baru"
            className={({ isActive }) =>
              `flex min-h-11 flex-col items-center justify-center gap-1 text-[12px] ${
                isActive
                  ? 'font-semibold text-[#0b6b63]'
                  : 'font-medium text-[#5f6f6c]'
              }`
            }
          >
            {({ isActive }) => (
              <>
                <span
                  className={`flex h-[30px] w-[52px] items-center justify-center rounded-[15px] transition ${
                    isActive ? 'bg-[#e6f4f2]' : ''
                  }`}
                >
                  <img
                    src={iconUsers}
                    alt=""
                    width="24"
                    height="24"
                    className="h-6 w-6"
                  />
                </span>
                <span>Balita</span>
              </>
            )}
          </NavLink>

          <NavLink
            to="/kader/timbang"
            className="flex flex-col items-center justify-center"
          >
            {({ isActive }) => (
              <>
                <span
                  className={`-mt-6 flex h-[58px] w-[58px] items-center justify-center rounded-full bg-[#0b6b63] shadow-[0_6px_16px_rgba(11,107,99,0.28)] ring-4 ring-white transition hover:bg-[#0f8077] ${
                    isActive ? 'scale-105' : ''
                  }`}
                >
                  <img
                    src={iconScaleWhite}
                    alt=""
                    width="28"
                    height="28"
                    className="h-7 w-7"
                  />
                </span>
                <span className="mt-0.5 text-[12px] font-semibold text-[#0b6b63]">
                  Timbang
                </span>
              </>
            )}
          </NavLink>

          <NavLink
            to="/kader/skdn"
            className={({ isActive }) =>
              `flex min-h-11 flex-col items-center justify-center gap-1 text-[12px] ${
                isActive
                  ? 'font-semibold text-[#0b6b63]'
                  : 'font-medium text-[#5f6f6c]'
              }`
            }
          >
            {({ isActive }) => (
              <>
                <span
                  className={`flex h-[30px] w-[52px] items-center justify-center rounded-[15px] transition ${
                    isActive ? 'bg-[#e6f4f2]' : ''
                  }`}
                >
                  <img
                    src={iconFile}
                    alt=""
                    width="24"
                    height="24"
                    className="h-6 w-6"
                  />
                </span>
                <span>Rekap</span>
              </>
            )}
          </NavLink>

          <NavLink
            to="/kader/sinkron"
            className={({ isActive }) =>
              `relative flex min-h-11 flex-col items-center justify-center gap-1 text-[12px] ${
                isActive
                  ? 'font-semibold text-[#0b6b63]'
                  : 'font-medium text-[#5f6f6c]'
              }`
            }
          >
            {({ isActive }) => (
              <>
                <span
                  className={`relative flex h-[30px] w-[52px] items-center justify-center rounded-[15px] transition ${
                    isActive ? 'bg-[#e6f4f2]' : ''
                  }`}
                >
                  <img
                    src={iconSync}
                    alt=""
                    width="24"
                    height="24"
                    className="h-6 w-6"
                  />
                  {queueCount > 0 && (
                    <span className="absolute -top-1 right-1 rounded-full bg-[#8f5b00] px-1.5 text-[10px] leading-4 font-bold text-white">
                      {queueCount}
                    </span>
                  )}
                </span>
                <span>Sinkron</span>
              </>
            )}
          </NavLink>
        </div>
      </nav>
    </div>
  );
}
