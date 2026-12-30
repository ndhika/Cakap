import { useCallback, useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import iconChartInk from '../assets/figma/icon-chart-ink.svg';
import iconFileInk from '../assets/figma/icon-file-ink.svg';
import iconFile from '../assets/figma/icon-file.svg';
import iconHome from '../assets/figma/icon-home.svg';
import iconListBrand from '../assets/figma/icon-list-brand.svg';
import iconScaleWhite from '../assets/figma/icon-scale-white.svg';
import iconShieldInk from '../assets/figma/icon-shield-ink.svg';
import iconSyncWarn from '../assets/figma/icon-sync-warn.svg';
import iconSync from '../assets/figma/icon-sync.svg';
import iconUsers from '../assets/figma/icon-users.svg';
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
  { to: '/bidan/kader', label: 'Akun & audit', icon: iconShieldInk },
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
  '/bidan/kader': {
    title: 'Akun & audit',
    subtitle: 'Kelola akun kader posyandu dan jejak audit perubahan penting',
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
            'Perangkat sedang luring. Sinkronisasi akan berjalan saat koneksi internet kembali tersedia.',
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

  // Layout khusus Bidan sesuai Figma HF / D01 Antrean Rujukan (Sidebar 240px + Top bar 72px)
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
              <img src={iconScaleWhite} alt="CAKAP" className="h-6 w-6" />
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
                <img src={item.icon} alt="" className="h-5 w-5 shrink-0" />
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
              <div className="flex items-center gap-3">
                <div className="flex h-9 w-9 items-center justify-center rounded-[10px] bg-[#0b6b63] lg:hidden">
                  <img src={iconScaleWhite} alt="CAKAP" className="h-5 w-5" />
                </div>
                <div>
                  <h1 className="font-display text-[20px] leading-tight font-extrabold text-[#12211f] lg:text-[22px]">
                    {pageMeta.title}
                  </h1>
                  <p className="text-[13px] text-[#5f6f6c]">
                    {pageMeta.subtitle}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <span
                  className={`inline-flex min-h-9 items-center gap-1.5 rounded-full px-3 py-1 text-[12px] font-semibold ${
                    isOnline
                      ? 'bg-[#e3f4ea] text-[#1e7b46]'
                      : 'bg-[#fdf1d8] text-[#8f5b00]'
                  }`}
                >
                  <span
                    className={`h-2 w-2 rounded-full ${
                      isOnline ? 'bg-[#1e7b46]' : 'bg-[#8f5b00]'
                    }`}
                  />
                  {isOnline ? 'DARING' : 'LURING'}
                </span>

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
                        : 'font-medium text-[#3a4a47]'
                    }`
                  }
                >
                  <img src={item.icon} alt="" className="h-4 w-4 shrink-0" />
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

  // Layout khusus Kader sesuai Figma HF / M02 Beranda Kader (Mobile-first + Bottom Tab Bar + Center FAB Timbang)
  const posyanduLabel =
    user?.posyandu_nama ||
    (user?.posyandu_id ? `Posyandu #${user.posyandu_id}` : 'Posyandu');

  return (
    <div className="flex min-h-screen flex-col bg-[#f5f8f7] pb-[88px] text-[#12211f]">
      <header className="sticky top-0 z-20 border-b border-[#dde5e3]/80 bg-[#f5f8f7]/95 backdrop-blur-xs">
        <div className="mx-auto flex w-full max-w-[600px] items-start justify-between gap-3 px-4 pt-4 pb-3">
          <div className="min-w-0">
            <p className="truncate text-[13px] font-medium text-[#5f6f6c]">
              {posyanduLabel} &middot; {formatTodayIndonesian()}
            </p>
            <h1 className="font-display mt-0.5 truncate text-[22px] leading-tight font-extrabold text-[#12211f] sm:text-[24px]">
              Halo, {user?.nama || user?.username || 'Kader'}
            </h1>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={handleManualSync}
              disabled={isSyncing}
              className={`inline-flex min-h-11 items-center gap-1.5 rounded-full px-3 text-[12px] font-semibold transition disabled:opacity-60 ${
                !isOnline || queueCount > 0
                  ? 'bg-[#fdf1d8] text-[#8f5b00] hover:bg-[#f2a93b]/25'
                  : 'bg-[#e3f4ea] text-[#1e7b46] hover:bg-[#cce9e5]'
              }`}
              title="Sinkronkan data luring"
            >
              <img src={iconSyncWarn} alt="" className="h-4 w-4 shrink-0" />
              <span>
                {isSyncing
                  ? 'Sinkron...'
                  : !isOnline
                    ? 'LURING'
                    : queueCount > 0
                      ? `${queueCount} menunggu`
                      : 'DARING'}
              </span>
            </button>

            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex min-h-11 items-center justify-center rounded-[12px] border border-[#dde5e3] bg-white px-3 text-[12px] font-semibold text-[#3a4a47] transition hover:border-[#0b6b63] hover:text-[#0b6b63]"
            >
              Keluar
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-[600px] flex-1 space-y-4 px-4 py-4">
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

      {/* Bottom Tab Bar sesuai Figma HF / M02 (3:338) */}
      <nav
        aria-label="Navigasi Kader"
        className="fixed right-0 bottom-0 left-0 z-30 border-t border-[#dde5e3] bg-white"
      >
        <div className="mx-auto grid h-[72px] max-w-[600px] grid-cols-5 items-center px-2">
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
                  <img src={iconHome} alt="" className="h-6 w-6" />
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
                  <img src={iconUsers} alt="" className="h-6 w-6" />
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
                  className={`-mt-6 flex h-[58px] w-[58px] items-center justify-center rounded-full bg-[#0b6b63] shadow-[0_6px_16px_rgba(11,107,99,0.32)] ring-4 ring-white transition hover:bg-[#0f8077] ${
                    isActive ? 'scale-105' : ''
                  }`}
                >
                  <img src={iconScaleWhite} alt="" className="h-7 w-7" />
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
                  <img src={iconFile} alt="" className="h-6 w-6" />
                </span>
                <span>Rekap</span>
              </>
            )}
          </NavLink>

          <NavLink
            to="/kader/sinkron"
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
                  <img src={iconSync} alt="" className="h-6 w-6" />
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
