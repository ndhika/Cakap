import { useCallback, useEffect, useRef, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import iconChartInk from '../assets/figma/icon-chart-ink.svg';
import iconFileInk from '../assets/figma/icon-file-ink.svg';
import iconFile from '../assets/figma/icon-file.svg';
import iconHome from '../assets/figma/icon-home.svg';
import iconListBrand from '../assets/figma/icon-list-brand.svg';
import iconScaleBrand from '../assets/figma/icon-scale-brand.svg';
import iconScaleWhite from '../assets/figma/icon-scale-white.svg';
import iconShieldInk from '../assets/figma/icon-shield-ink.svg';
import iconSync from '../assets/figma/icon-sync.svg';
import iconUsers from '../assets/figma/icon-users.svg';
import iconWifioff from '../assets/figma/icon-wifioff.svg';
import {
  checkStandarCacheStatus,
  getStoredUser,
  logoutSession,
} from '../services/auth.js';
import {
  getSyncState,
  refreshSyncState,
  startAutoSyncWorker,
  subscribeSyncState,
  syncNow,
} from '../services/syncWorker.js';
import AlertBanner from './AlertBanner.jsx';
import SkdnReminderBanner from './SkdnReminderBanner.jsx';
import SyncStatusBar from './SyncStatusBar.jsx';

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

function SidebarBrandHeader({ roleBadge, subtitle }) {
  return (
    <div className="relative overflow-hidden border-b border-white/10 px-5 pt-6 pb-5">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-9 -right-7 h-28 w-28 rounded-full bg-[#f2a93b]/20"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-12 -right-10 h-36 w-36 rounded-full border border-[#9fd8d1]/20"
      />

      <div className="relative z-10 flex items-center gap-3">
        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[13px] bg-white/14 ring-1 ring-white/25">
          <img
            src={iconScaleWhite}
            alt="CAKAP"
            width="24"
            height="24"
            className="h-6 w-6"
          />
        </div>
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className="font-display text-[20px] leading-none font-extrabold tracking-tight text-white">
              CAKAP
            </span>
            <span className="rounded-md bg-[#f2a93b] px-2 py-0.5 text-[11px] font-bold text-[#10211f]">
              {roleBadge}
            </span>
          </div>
          <p className="mt-1.5 truncate text-[12px] font-medium text-[#cce9e5]">
            {subtitle}
          </p>
        </div>
      </div>
    </div>
  );
}

function SidebarProfileFooter({ user, roleLabel, onLogout }) {
  return (
    <div className="border-t border-white/10 p-4">
      <div className="rounded-[14px] border border-white/12 bg-[#042e2a] p-3.5">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#f2a93b] text-[13px] font-extrabold text-[#10211f]">
            {getInitials(user?.nama || user?.username)}
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-[14px] font-bold text-white">
              {user?.nama || user?.username || roleLabel}
            </p>
            <p className="truncate text-[12px] text-[#9fd8d1]">{roleLabel}</p>
          </div>
        </div>

        <button
          type="button"
          onClick={onLogout}
          className="mt-3 inline-flex min-h-11 w-full items-center justify-center rounded-[10px] border border-white/20 bg-white/10 px-3 text-[13px] font-semibold text-white transition hover:bg-white/18"
        >
          Keluar akun
        </button>
      </div>
    </div>
  );
}

export default function AppLayout() {
  const location = useLocation();
  const navigate = useNavigate();

  const [user, setUser] = useState(() => getStoredUser());
  const [syncState, setSyncState] = useState(() => getSyncState());
  const [toastEnvelope, setToastEnvelope] = useState(
    () => location.state?.toast || null,
  );
  const [cacheWarning, setCacheWarning] = useState(
    () => location.state?.syncNotice || null,
  );
  const [cacheRefreshTick, setCacheRefreshTick] = useState(0);
  const lastHandledResultRef = useRef(null);

  const isOnline = syncState.isOnline;
  const queueCount = syncState.pendingCount;
  const isSyncing = syncState.isSyncing;

  const refreshLocalState = useCallback(async () => {
    setUser(getStoredUser());
    await refreshSyncState();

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
    const unsubscribe = subscribeSyncState((nextState) => {
      setSyncState(nextState);
      setUser(getStoredUser());

      const res = nextState.lastResult;
      const code = res?.meta?.code;
      if (
        res &&
        res !== lastHandledResultRef.current &&
        (code === 'SYNC_PUSH_COMPLETED' ||
          code === 'OFFLINE_QUEUE_PENDING' ||
          res.meta?.success === false)
      ) {
        lastHandledResultRef.current = res;
        if (code === 'SYNC_PUSH_COMPLETED') {
          setToastEnvelope(res);
          setCacheRefreshTick((prev) => prev + 1);
        } else if (res.meta?.success === false) {
          setToastEnvelope(res);
        }
      }
    });

    const currentUser = getStoredUser();
    let stopWorker = null;
    if (currentUser?.peran === 'kader') {
      stopWorker = startAutoSyncWorker();
    } else {
      refreshSyncState();
    }

    refreshLocalState();

    return () => {
      unsubscribe();
      if (stopWorker) stopWorker();
    };
  }, [refreshLocalState]);

  async function handleManualSync() {
    const result = await syncNow({ trigger: 'manual', pullWhenEmpty: true });
    lastHandledResultRef.current = result;
    setToastEnvelope(result);
    if (result?.meta?.code === 'STANDAR_CACHE_EMPTY') {
      setCacheWarning(result);
    } else if (
      result?.meta?.code === 'SYNC_PUSH_COMPLETED' ||
      result?.meta?.code === 'SYNC_PULL_SUCCESS'
    ) {
      setCacheWarning(null);
    }
    await refreshLocalState();
    setCacheRefreshTick((prev) => prev + 1);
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
    syncState,
    cacheRefreshTick,
    refreshLocalState,
    onSyncRequest: handleManualSync,
    isSyncing,
  };

  // Layout Bidan (Sidebar deep-teal 256px di desktop, header teal + tab strip di tablet/ponsel)
  if (user?.peran === 'bidan') {
    const pageMeta = BIDAN_PAGE_META[location.pathname] || {
      title: 'Dashboard Bidan',
      subtitle: 'Wilayah Posyandu Binaan',
    };

    return (
      <div className="cakap-canvas flex min-h-screen text-[#10211f]">
        <aside className="hidden lg:sticky lg:top-0 lg:flex lg:h-screen lg:w-[256px] lg:shrink-0 lg:flex-col lg:bg-[#063d38] lg:text-white">
          <SidebarBrandHeader
            roleBadge="Bidan"
            subtitle="Wilayah Posyandu Binaan"
          />

          <nav aria-label="Navigasi Bidan" className="flex-1 space-y-1.5 px-3 py-4">
            <p className="px-3 pb-1 text-[11px] font-semibold text-[#9fd8d1]">
              Menu wilayah binaan
            </p>
            {BIDAN_NAV.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                className={({ isActive }) =>
                  `relative flex min-h-[46px] items-center gap-3 rounded-[12px] px-3.5 text-[14px] transition ${
                    isActive
                      ? 'bg-white font-bold text-[#063d38] shadow-xs'
                      : 'font-medium text-[#e6f4f2] hover:bg-white/10 hover:text-white'
                  }`
                }
              >
                {({ isActive }) => (
                  <>
                    {isActive && (
                      <span
                        aria-hidden="true"
                        className="absolute left-1.5 h-6 w-1 rounded-full bg-[#f2a93b]"
                      />
                    )}
                    <img
                      src={item.icon}
                      alt=""
                      width="20"
                      height="20"
                      className={`h-5 w-5 shrink-0 ${
                        isActive ? '' : 'brightness-0 invert opacity-90'
                      }`}
                    />
                    <span className="truncate">{item.label}</span>
                  </>
                )}
              </NavLink>
            ))}
          </nav>

          <SidebarProfileFooter
            user={user}
            roleLabel="Bidan Desa"
            onLogout={handleLogout}
          />
        </aside>

        <div className="flex min-w-0 flex-1 flex-col">
          <header className="sticky top-0 z-20 border-b border-white/10 bg-[#084f49] text-white lg:border-[#cddcd9] lg:bg-white/95 lg:text-[#10211f] lg:backdrop-blur-xs">
            <div className="flex min-h-[64px] items-center justify-between gap-2.5 px-4 py-2.5 lg:px-6 lg:py-3">
              <div className="flex min-w-0 flex-1 items-center gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[11px] bg-white/15 ring-1 ring-white/25 lg:hidden">
                  <img
                    src={iconScaleWhite}
                    alt="CAKAP"
                    width="20"
                    height="20"
                    className="h-5 w-5"
                  />
                </div>
                <div className="min-w-0 flex-1">
                  <h1 className="font-display truncate text-[18px] leading-tight font-extrabold sm:text-[20px] lg:text-[22px]">
                    {pageMeta.title}
                  </h1>
                  <p className="truncate text-[12px] text-[#cce9e5] lg:text-[13px] lg:text-[#516360]">
                    {pageMeta.subtitle}
                  </p>
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-2">
                <span className="hidden rounded-full border border-[#cce9e5] bg-[#e6f4f2] px-3 py-1 text-[12px] font-semibold text-[#063d38] lg:inline-flex">
                  {formatTodayIndonesian()}
                </span>

                {!isOnline && (
                  <span className="inline-flex min-h-9 items-center gap-1.5 rounded-full bg-[#fef0d5] px-3 py-1 text-[12px] font-bold text-[#7a4d00]">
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
                  className="inline-flex min-h-11 items-center justify-center rounded-[10px] border border-white/25 bg-white/12 px-3.5 text-[13px] font-semibold text-white transition hover:bg-white/20 lg:hidden"
                >
                  Keluar
                </button>
              </div>
            </div>

            <nav
              aria-label="Navigasi Bidan Mobile"
              className="flex gap-1.5 overflow-x-auto border-t border-white/10 bg-[#063d38] px-3 py-2 lg:hidden"
            >
              {BIDAN_NAV.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  className={({ isActive }) =>
                    `inline-flex min-h-11 shrink-0 items-center gap-2 rounded-[10px] px-3.5 text-[13px] transition ${
                      isActive
                        ? 'bg-white font-bold text-[#063d38]'
                        : 'font-medium text-[#e6f4f2] hover:bg-white/10'
                    }`
                  }
                >
                  {({ isActive }) => (
                    <>
                      <img
                        src={item.icon}
                        alt=""
                        width="16"
                        height="16"
                        className={`h-4 w-4 shrink-0 ${
                          isActive ? '' : 'brightness-0 invert opacity-90'
                        }`}
                      />
                      <span>{item.label}</span>
                    </>
                  )}
                </NavLink>
              ))}
            </nav>
          </header>

          <main className="mx-auto w-full max-w-6xl flex-1 space-y-4 px-4 py-5 lg:px-6 lg:py-6">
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

  const posyanduLabel =
    user?.posyandu_nama ||
    (user?.posyandu_id ? `Posyandu #${user.posyandu_id}` : 'Posyandu');

  return (
    <div className="cakap-canvas flex min-h-screen text-[#10211f]">
      {/* Sidebar deep-teal khusus laptop/desktop (lg+) */}
      <aside className="hidden lg:sticky lg:top-0 lg:flex lg:h-screen lg:w-[256px] lg:shrink-0 lg:flex-col lg:bg-[#063d38] lg:text-white">
        <SidebarBrandHeader roleBadge="Kader" subtitle={posyanduLabel} />

        <nav aria-label="Navigasi Kader Desktop" className="flex-1 space-y-1.5 px-3 py-4">
          <p className="px-3 pb-1 text-[11px] font-semibold text-[#9fd8d1]">
            Menu posyandu
          </p>
          {KADER_NAV.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              className={({ isActive }) =>
                `relative flex min-h-[46px] items-center justify-between gap-3 rounded-[12px] px-3.5 text-[14px] transition ${
                  isActive
                    ? 'bg-white font-bold text-[#063d38] shadow-xs'
                    : 'font-medium text-[#e6f4f2] hover:bg-white/10 hover:text-white'
                }`
              }
            >
              {({ isActive }) => (
                <>
                  {isActive && (
                    <span
                      aria-hidden="true"
                      className="absolute left-1.5 h-6 w-1 rounded-full bg-[#f2a93b]"
                    />
                  )}
                  <span className="flex min-w-0 items-center gap-3">
                    <img
                      src={item.icon}
                      alt=""
                      width="20"
                      height="20"
                      className={`h-5 w-5 shrink-0 ${
                        isActive ? '' : 'brightness-0 invert opacity-90'
                      }`}
                    />
                    <span className="truncate">{item.label}</span>
                  </span>
                  {item.to === '/kader/sinkron' && queueCount > 0 && (
                    <span className="rounded-full bg-[#f2a93b] px-2 py-0.5 text-[11px] font-extrabold text-[#10211f]">
                      {queueCount}
                    </span>
                  )}
                </>
              )}
            </NavLink>
          ))}
        </nav>

        <SidebarProfileFooter
          user={user}
          roleLabel="Kader Posyandu"
          onLogout={handleLogout}
        />
      </aside>

      <div className="pb-safe-nav flex min-w-0 flex-1 flex-col lg:pb-0">
        <header className="sticky top-0 z-20 border-b border-white/10 bg-[#084f49] text-white lg:border-[#cddcd9] lg:bg-white/95 lg:text-[#10211f] lg:backdrop-blur-xs">
          <div className="mx-auto flex w-full max-w-3xl flex-col gap-2.5 px-4 py-3 lg:max-w-5xl lg:flex-row lg:items-center lg:justify-between lg:px-6">
            <div className="flex min-w-0 items-center justify-between gap-2.5">
              <div className="flex min-w-0 flex-1 items-center gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[11px] bg-white/15 ring-1 ring-white/25 lg:hidden">
                  <img
                    src={iconScaleWhite}
                    alt="CAKAP"
                    width="20"
                    height="20"
                    className="h-5 w-5"
                  />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5 text-[12px] font-medium text-[#cce9e5] lg:text-[#516360]">
                    <span className="rounded-md bg-white/15 px-2 py-0.5 font-semibold text-white lg:bg-[#e6f4f2] lg:text-[#063d38]">
                      {posyanduLabel}
                    </span>
                    <span className="truncate">{formatTodayIndonesian()}</span>
                  </div>
                  <h1 className="font-display mt-0.5 truncate text-[18px] leading-tight font-extrabold sm:text-[21px]">
                    Halo, {user?.nama || user?.username || 'Kader'}
                  </h1>
                </div>
              </div>

              <button
                type="button"
                onClick={handleLogout}
                className="inline-flex min-h-11 shrink-0 items-center justify-center rounded-[10px] border border-white/25 bg-white/12 px-3 text-[13px] font-semibold text-white transition hover:bg-white/20 lg:hidden"
              >
                Keluar
              </button>
            </div>

            <div className="flex min-w-0 items-center lg:shrink-0">
              <SyncStatusBar
                isOnline={isOnline}
                isSyncing={isSyncing}
                pendingCount={queueCount}
                lastSyncedAt={syncState.lastSyncedAt}
                onSyncNow={handleManualSync}
                className="w-full justify-start lg:w-auto lg:justify-end"
              />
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

          {location.pathname !== '/kader/skdn' && (
            <SkdnReminderBanner
              posyanduId={user?.posyandu_id ? Number(user.posyandu_id) : null}
              isOnline={isOnline}
            />
          )}

          <Outlet context={outletContext} />
        </main>
      </div>

      {/* Bottom Tab Bar untuk ponsel & tablet (< lg) */}
      <nav
        aria-label="Navigasi Kader"
        className="bottom-nav-safe fixed right-0 bottom-0 left-0 z-30 border-t border-[#cddcd9] bg-white shadow-[0_-4px_16px_rgba(16,33,31,0.08)] lg:hidden"
      >
        <div className="mx-auto grid h-[74px] max-w-3xl grid-cols-5 items-center px-1.5">
          <NavLink
            to="/kader/beranda"
            className={({ isActive }) =>
              `flex min-h-11 flex-col items-center justify-center gap-1 text-[11.5px] ${
                isActive
                  ? 'font-bold text-[#0b6b63]'
                  : 'font-medium text-[#516360]'
              }`
            }
          >
            {({ isActive }) => (
              <>
                <span
                  className={`flex h-[30px] w-[50px] items-center justify-center rounded-[15px] transition ${
                    isActive ? 'bg-[#e6f4f2]' : ''
                  }`}
                >
                  <img
                    src={iconHome}
                    alt=""
                    width="22"
                    height="22"
                    className="h-5 w-5"
                  />
                </span>
                <span>Beranda</span>
              </>
            )}
          </NavLink>

          <NavLink
            to="/kader/balita/baru"
            className={({ isActive }) =>
              `flex min-h-11 flex-col items-center justify-center gap-1 text-[11.5px] ${
                isActive
                  ? 'font-bold text-[#0b6b63]'
                  : 'font-medium text-[#516360]'
              }`
            }
          >
            {({ isActive }) => (
              <>
                <span
                  className={`flex h-[30px] w-[50px] items-center justify-center rounded-[15px] transition ${
                    isActive ? 'bg-[#e6f4f2]' : ''
                  }`}
                >
                  <img
                    src={iconUsers}
                    alt=""
                    width="22"
                    height="22"
                    className="h-5 w-5"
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
                  className={`-mt-6 flex h-[56px] w-[56px] items-center justify-center rounded-full bg-[#0b6b63] shadow-[0_6px_16px_rgba(11,107,99,0.32)] ring-4 ring-[#fde8c4] transition hover:bg-[#0f8077] ${
                    isActive ? 'scale-105' : ''
                  }`}
                >
                  <img
                    src={iconScaleWhite}
                    alt=""
                    width="26"
                    height="26"
                    className="h-6 w-6"
                  />
                </span>
                <span className="mt-0.5 text-[11.5px] font-bold text-[#0b6b63]">
                  Timbang
                </span>
              </>
            )}
          </NavLink>

          <NavLink
            to="/kader/skdn"
            className={({ isActive }) =>
              `flex min-h-11 flex-col items-center justify-center gap-1 text-[11.5px] ${
                isActive
                  ? 'font-bold text-[#0b6b63]'
                  : 'font-medium text-[#516360]'
              }`
            }
          >
            {({ isActive }) => (
              <>
                <span
                  className={`flex h-[30px] w-[50px] items-center justify-center rounded-[15px] transition ${
                    isActive ? 'bg-[#e6f4f2]' : ''
                  }`}
                >
                  <img
                    src={iconFile}
                    alt=""
                    width="22"
                    height="22"
                    className="h-5 w-5"
                  />
                </span>
                <span>Rekap</span>
              </>
            )}
          </NavLink>

          <NavLink
            to="/kader/sinkron"
            className={({ isActive }) =>
              `relative flex min-h-11 flex-col items-center justify-center gap-1 text-[11.5px] ${
                isActive
                  ? 'font-bold text-[#0b6b63]'
                  : 'font-medium text-[#516360]'
              }`
            }
          >
            {({ isActive }) => (
              <>
                <span
                  className={`relative flex h-[30px] w-[50px] items-center justify-center rounded-[15px] transition ${
                    isActive ? 'bg-[#e6f4f2]' : ''
                  }`}
                >
                  <img
                    src={iconSync}
                    alt=""
                    width="22"
                    height="22"
                    className="h-5 w-5"
                  />
                  {queueCount > 0 && (
                    <span className="absolute -top-1 right-1 rounded-full bg-[#f2a93b] px-1.5 text-[10px] leading-4 font-extrabold text-[#10211f]">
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
