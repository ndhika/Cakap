import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BrowserRouter,
  Link,
  Navigate,
  Route,
  Routes,
  useOutletContext,
} from 'react-router-dom';
import iconChartBrand from './assets/figma/icon-chart-brand.svg';
import iconPlusBrand from './assets/figma/icon-plus-brand.svg';
import iconScaleWhite from './assets/figma/icon-scale-white.svg';
import AlertBanner from './components/AlertBanner.jsx';
import AppLayout from './components/AppLayout.jsx';
import SyncStatusBar from './components/SyncStatusBar.jsx';
import BidanKelolaPage from './pages/BidanKelolaPage.jsx';
import BidanRujukanPage from './pages/BidanRujukanPage.jsx';
import DaftarBalitaPage from './pages/DaftarBalitaPage.jsx';
import LoginPage from './pages/LoginPage.jsx';
import PenimbanganPage from './pages/PenimbanganPage';
import PortalIbuPage from './pages/PortalIbuPage.jsx';
import RekapSkdnPage from './pages/RekapSkdnPage.jsx';
import RiwayatKmsPage from './pages/RiwayatKmsPage.jsx';
import { createLocalMeta, fetchRujukanList } from './services/api.js';
import {
  getDefaultRouteByRole,
  getLocalCacheSummary,
  getStoredUser,
  isAuthenticated,
  normalizeApiError,
} from './services/auth.js';
import { getPendingSyncItems } from './services/syncWorker.js';
import { humanizeComparisonText } from './utils/uiCopy.js';

/**
 * Penjaga rute berbasis sesi lokal (cakap_token & cakap_user).
 * Tidak memblokir akses saat perangkat luring (navigator.onLine === false).
 */
function ProtectedRoute({ allowedRoles = [], children }) {
  if (!isAuthenticated()) {
    return <Navigate to="/login" replace />;
  }

  const user = getStoredUser();
  if (allowedRoles.length > 0 && !allowedRoles.includes(user?.peran)) {
    return (
      <Navigate
        to={getDefaultRouteByRole(user?.peran)}
        replace
        state={{
          toast: createLocalMeta({
            success: false,
            level: 'warning',
            code: 'FORBIDDEN_ACCESS',
            message:
              'Halaman yang diminta tidak sesuai dengan peran akun Anda.',
          }),
        }}
      />
    );
  }

  return children;
}

function RootRedirect() {
  if (isAuthenticated()) {
    const user = getStoredUser();
    return <Navigate to={getDefaultRouteByRole(user?.peran)} replace />;
  }
  return <Navigate to="/login" replace />;
}

function useDexieSummary(cacheRefreshTick) {
  const [summary, setSummary] = useState(null);

  useEffect(() => {
    let active = true;
    getLocalCacheSummary()
      .then((counts) => {
        if (active) setSummary(counts);
      })
      .catch(() => {
        if (active) setSummary(null);
      });
    return () => {
      active = false;
    };
  }, [cacheRefreshTick]);

  return summary;
}

function KaderTimbangPage() {
  const { user, isOnline, cacheRefreshTick, onSyncRequest, isSyncing } =
    useOutletContext();
  const summary = useDexieSummary(cacheRefreshTick);

  return (
    <div className="space-y-4">
      {/* Hero Banner Kader */}
      <section className="relative overflow-hidden rounded-[20px] bg-[#084f49] p-5 text-white shadow-[0_6px_20px_rgba(6,61,56,0.16)] md:p-6">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-10 -right-8 h-36 w-36 rounded-full bg-[#f2a93b]/25"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-12 right-16 h-28 w-28 rounded-full bg-[#9fd8d1]/15"
        />

        <div className="relative z-10 flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div className="max-w-lg">
            <span className="inline-flex rounded-full bg-white/15 px-3 py-1 text-[12px] font-semibold text-[#cce9e5]">
              Meja Posyandu Siap Pakai
            </span>
            <h2 className="font-display mt-2.5 text-[22px] leading-snug font-extrabold text-white md:text-[25px]">
              Catat penimbangan cepat, tetap jalan tanpa sinyal
            </h2>
            <p className="mt-1.5 text-[13.5px] leading-relaxed text-[#cce9e5]">
              {user?.last_synced_at
                ? `Sinkron terakhir: ${new Date(user.last_synced_at).toLocaleString('id-ID')}`
                : 'Lakukan sinkronisasi saat online agar daftar balita dan tabel acuan selalu mutakhir.'}
            </p>
          </div>

          <div className="flex flex-col gap-2.5 sm:flex-row md:shrink-0">
            <Link
              to="/kader/timbang"
              className="inline-flex min-h-[50px] items-center justify-center gap-2 rounded-[12px] bg-[#f2a93b] px-5 text-[14.5px] font-extrabold text-[#10211f] shadow-xs transition hover:bg-[#f5b654]"
            >
              <img
                src={iconScaleWhite}
                alt=""
                width="20"
                height="20"
                className="h-5 w-5 brightness-0"
              />
              <span>Mulai Timbang</span>
            </Link>

            <Link
              to="/kader/balita/baru"
              className="inline-flex min-h-[50px] items-center justify-center gap-2 rounded-[12px] border border-white/25 bg-white/12 px-4 text-[14px] font-semibold text-white transition hover:bg-white/20"
            >
              <span>Daftarkan Balita</span>
            </Link>
          </div>
        </div>
      </section>

      {/* 3 Ringkasan Statistik Berwarna Semantik */}
      <section className="grid grid-cols-1 gap-3 sm:grid-cols-3 md:gap-4">
        <div className="rounded-[16px] border border-[#9fd8d1] bg-[#e6f4f2] p-4">
          <p className="text-[12.5px] font-semibold text-[#063d38]">
            Riwayat / Balita
          </p>
          <p className="font-display mt-1 text-[26px] leading-tight font-extrabold text-[#063d38]">
            {summary ? `${summary.penimbangan}/${summary.balita}` : '-'}
          </p>
          <p className="mt-1 text-[12px] text-[#2f423f]">
            Tersimpan di perangkat
          </p>
        </div>

        <div className="rounded-[16px] border border-[#f0b4ae] bg-[#fde5e3] p-4">
          <p className="text-[12.5px] font-semibold text-[#8c1912]">
            Perlu rujukan
          </p>
          <p className="font-display mt-1 text-[26px] leading-tight font-extrabold text-[#a31e16]">
            {summary?.rujukan ?? '-'}
          </p>
          <p className="mt-1 text-[12px] text-[#7f1d1d]">
            Tiket rujukan tercatat
          </p>
        </div>

        <div className="rounded-[16px] border border-[#f3cb83] bg-[#fef0d5] p-4">
          <p className="text-[12.5px] font-semibold text-[#7a4d00]">
            Antre sinkron
          </p>
          <p className="font-display mt-1 text-[26px] leading-tight font-extrabold text-[#7a4d00]">
            {summary?.sync_queue ?? '-'}
          </p>
          <p className="mt-1 text-[12px] text-[#5e3b00]">
            Menunggu dikirim ke server
          </p>
        </div>
      </section>

      {/* Kartu Ringkasan Penyimpanan Perangkat */}
      <section className="rounded-[18px] border border-[#cddcd9] bg-white p-4 shadow-[0_2px_10px_rgba(16,33,31,0.04)] md:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h3 className="font-display text-[17px] font-bold text-[#10211f]">
              Kesiapan data di perangkat (Permenkes 2/2020)
            </h3>
            <p className="mt-1 text-[13px] text-[#516360]">
              Tabel acuan 848 baris dan daftar balita posyandu disimpan lokal
              tanpa NIK.
            </p>
          </div>
        </div>

        <dl className="mt-4 grid grid-cols-2 gap-2.5 lg:grid-cols-4 lg:gap-3">
          {[
            ['Standar PMK 2/2020', summary?.standar_antropometri ?? '-'],
            ['Balita Posyandu', summary?.balita ?? '-'],
            ['Data Wali (0 NIK)', summary?.wali ?? '-'],
            ['Status Gizi', summary?.status_gizi ?? '-'],
          ].map(([label, value]) => (
            <div
              key={label}
              className="rounded-[12px] border border-[#cddcd9] bg-[#f2f7f5] px-3.5 py-3"
            >
              <dt className="text-[12px] font-medium text-[#516360]">
                {label}
              </dt>
              <dd className="font-display mt-0.5 text-[20px] font-extrabold text-[#0b6b63]">
                {value}
              </dd>
            </div>
          ))}
        </dl>

        <div className="mt-5 flex flex-col gap-2.5 md:flex-row md:items-center">
          <button
            type="button"
            onClick={onSyncRequest}
            disabled={isSyncing || !isOnline}
            className="inline-flex min-h-[50px] w-full items-center justify-center gap-2 rounded-[12px] bg-[#0b6b63] px-5 text-[14.5px] font-semibold text-white transition hover:bg-[#0f8077] disabled:opacity-60 md:w-auto"
          >
            <img
              src={iconScaleWhite}
              alt=""
              width="20"
              height="20"
              className="h-5 w-5"
            />
            <span>
              {isSyncing ? 'Menyinkronkan...' : 'Perbarui data posyandu'}
            </span>
          </button>

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 md:flex">
            <Link
              to="/kader/balita/baru"
              className="inline-flex min-h-[48px] items-center justify-center gap-1.5 rounded-[12px] border border-[#0b6b63] bg-white px-4 text-[14px] font-semibold text-[#0b6b63] transition hover:bg-[#e6f4f2]"
            >
              <img
                src={iconPlusBrand}
                alt=""
                width="20"
                height="20"
                className="h-5 w-5"
              />
              <span>Daftarkan balita</span>
            </Link>

            <Link
              to="/kader/skdn"
              className="inline-flex min-h-[48px] items-center justify-center gap-1.5 rounded-[12px] border border-[#0b6b63] bg-white px-4 text-[14px] font-semibold text-[#0b6b63] transition hover:bg-[#e6f4f2]"
            >
              <img
                src={iconChartBrand}
                alt=""
                width="20"
                height="20"
                className="h-5 w-5"
              />
              <span>Rekap SKDN</span>
            </Link>
          </div>
        </div>
      </section>

      <AlertBanner
        response={createLocalMeta({
          success: true,
          level: 'info',
          code: isOnline ? 'OFFLINE_READY' : 'OFFLINE_SESSION_ACTIVE',
          message: isOnline
            ? 'Sesi dan data lokal siap digunakan meski koneksi internet terputus.'
            : 'Anda sedang bekerja tanpa sinyal menggunakan data yang tersimpan di perangkat.',
        })}
      />
    </div>
  );
}

function KaderSinkronPage() {
  const {
    isOnline,
    queueCount,
    syncState,
    cacheRefreshTick,
    onSyncRequest,
    isSyncing,
  } = useOutletContext();
  const [pendingItems, setPendingItems] = useState([]);

  useEffect(() => {
    let active = true;
    getPendingSyncItems()
      .then((items) => {
        if (active) setPendingItems(items);
      })
      .catch(() => {
        if (active) setPendingItems([]);
      });
    return () => {
      active = false;
    };
  }, [cacheRefreshTick, queueCount]);

  const ENTITY_LABELS = {
    wali: 'Data Wali',
    balita: 'Profil Balita',
    persetujuan: 'Persetujuan Wali',
    penimbangan: 'Penimbangan',
    rujukan: 'Tiket Rujukan',
  };

  return (
    <div className="space-y-4">
      <SyncStatusBar
        variant="panel"
        isOnline={isOnline}
        isSyncing={isSyncing}
        pendingCount={queueCount}
        lastSyncedAt={syncState?.lastSyncedAt}
        onSyncNow={onSyncRequest}
      />

      <section className="grid grid-cols-1 gap-3 sm:grid-cols-3 md:gap-4">
        <div className="rounded-[16px] border border-[#a5dec0] bg-[#dff3e7] p-4">
          <p className="text-[12.5px] font-semibold text-[#145830]">
            Berhasil dikirim
          </p>
          <p className="font-display mt-1 text-[26px] leading-tight font-extrabold text-[#176839]">
            {syncState?.lastStats?.pushed ?? 0}
          </p>
        </div>

        <div className="rounded-[16px] border border-[#abcaf0] bg-[#e3eefb] p-4">
          <p className="text-[12.5px] font-semibold text-[#15467d]">
            Tiket diperbarui
          </p>
          <p className="font-display mt-1 text-[26px] leading-tight font-extrabold text-[#185293]">
            {syncState?.lastStats?.ticketUpdates ?? 0}
          </p>
        </div>

        <div className="rounded-[16px] border border-[#f3cb83] bg-[#fef0d5] p-4">
          <p className="text-[12.5px] font-semibold text-[#7a4d00]">Menunggu</p>
          <p className="font-display mt-1 text-[26px] leading-tight font-extrabold text-[#7a4d00]">
            {queueCount}
          </p>
        </div>
      </section>

      <section className="rounded-[18px] border border-[#cddcd9] bg-white p-4 shadow-[0_2px_10px_rgba(16,33,31,0.04)] md:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-display text-[16px] font-bold text-[#10211f]">
            Antrean sinkronisasi ({pendingItems.length})
          </h2>
          <span className="rounded-full bg-[#e6f4f2] px-2.5 py-0.5 text-[12px] font-semibold text-[#063d38]">
            Urutan induk-anak otomatis
          </span>
        </div>

        {pendingItems.length === 0 ? (
          <p className="mt-3 rounded-[12px] border border-[#cddcd9] bg-[#f2f7f5] px-3.5 py-3 text-[13px] text-[#516360]">
            Tidak ada antrean tertunda. Semua catatan offline sudah tersimpan di
            server.
          </p>
        ) : (
          <ul className="mt-3 space-y-2">
            {pendingItems.slice(0, 20).map((item) => (
              <li
                key={`${item.collection}-${item.entity_uuid}`}
                className="flex items-center justify-between gap-3 rounded-[12px] border border-[#cddcd9] bg-[#f2f7f5] px-3.5 py-2.5"
              >
                <div className="min-w-0">
                  <p className="truncate text-[14px] font-semibold text-[#10211f]">
                    {ENTITY_LABELS[item.collection] || item.collection}
                  </p>
                  <p className="truncate font-mono text-[11px] text-[#516360]">
                    ID: {item.entity_uuid.slice(0, 13)}...
                  </p>
                </div>
                <span className="shrink-0 rounded-full bg-[#fef0d5] px-2.5 py-1 text-[11px] font-bold text-[#7a4d00]">
                  Menunggu
                </span>
              </li>
            ))}
          </ul>
        )}

        <p className="mt-3 text-[12.5px] text-[#516360]">
          Kode unik (UUID) tiap data mencegah duplikasi saat koneksi putus di
          tengah pengiriman.
        </p>
      </section>
    </div>
  );
}

function BidanRiwayatListPage() {
  const [items, setItems] = useState([]);
  const [loadState, setLoadState] = useState('loading');
  const [errorBanner, setErrorBanner] = useState(null);
  const [query, setQuery] = useState('');

  const loadChildren = useCallback(async () => {
    setLoadState('loading');
    setErrorBanner(null);
    try {
      const res = await fetchRujukanList();
      const rows = Array.isArray(res?.data?.items)
        ? res.data.items
        : Array.isArray(res?.data)
          ? res.data
          : [];

      const byBalita = new Map();
      for (const row of rows) {
        if (!row?.balita_id || byBalita.has(row.balita_id)) continue;
        byBalita.set(row.balita_id, row);
      }

      setItems(Array.from(byBalita.values()));
      setLoadState('ready');
    } catch (err) {
      setErrorBanner(normalizeApiError(err));
      setLoadState('error');
    }
  }, []);

  useEffect(() => {
    loadChildren();
  }, [loadChildren]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return items;
    return items.filter(
      (item) =>
        String(item.inisial_balita || '').toLowerCase().includes(q) ||
        String(item.posyandu_nama || '').toLowerCase().includes(q) ||
        String(item.kode_tiket || '').toLowerCase().includes(q),
    );
  }, [items, query]);

  return (
    <div className="space-y-4">
      <section className="overflow-hidden rounded-[18px] border border-[#cddcd9] bg-white shadow-[0_2px_10px_rgba(16,33,31,0.04)]">
        <div className="relative overflow-hidden bg-[#084f49] px-4 py-4 text-white sm:px-5">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-8 -right-6 h-24 w-24 rounded-full bg-[#f2a93b]/25"
          />
          <div className="relative z-10 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-[19px] font-extrabold text-white">
                Riwayat &amp; Grafik KMS Balita Binaan
              </h2>
              <p className="mt-0.5 text-[12.5px] text-[#cce9e5]">
                Pilih balita dari tiket rujukan wilayah binaan untuk membuka
                kurva BB/U dan riwayat timbang
              </p>
            </div>
            <button
              type="button"
              onClick={loadChildren}
              disabled={loadState === 'loading'}
              className="inline-flex min-h-11 items-center justify-center rounded-[10px] border border-white/25 bg-white/12 px-4 text-[13px] font-semibold text-white transition hover:bg-white/20 disabled:opacity-60"
            >
              Muat ulang
            </button>
          </div>
        </div>

        <div className="p-4 sm:p-5">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <label htmlFor="cari-riwayat-bidan" className="sr-only">
              Cari inisial, posyandu, atau kode tiket
            </label>
            <input
              id="cari-riwayat-bidan"
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Cari inisial anak, nama posyandu, atau kode tiket..."
              className="min-h-12 w-full rounded-[12px] border border-[#cddcd9] bg-white px-3.5 text-base text-[#10211f] placeholder:text-[#516360]/75 focus:border-[#0b6b63] focus:ring-2 focus:ring-[#0b6b63]/18 focus:outline-none sm:max-w-md"
            />
            <span className="inline-flex items-center rounded-full bg-[#e6f4f2] px-3 py-1 text-[12px] font-semibold text-[#063d38]">
              {filtered.length} balita terdaftar di antrean rujukan
            </span>
          </div>

          {errorBanner && (
            <div className="mt-4">
              <AlertBanner
                response={errorBanner}
                onDismiss={() => setErrorBanner(null)}
              />
            </div>
          )}

          {loadState === 'loading' && (
            <p className="mt-4 rounded-[12px] bg-[#f2f7f5] px-4 py-5 text-[14px] text-[#516360]">
              Memuat daftar balita wilayah binaan...
            </p>
          )}

          {loadState === 'ready' && filtered.length === 0 && (
            <div className="mt-4 rounded-[14px] border border-[#cddcd9] bg-[#f2f7f5] p-5 text-[14px] text-[#516360]">
              Belum ada balita yang cocok dengan pencarian Anda.
            </div>
          )}

          {loadState === 'ready' && filtered.length > 0 && (
            <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2">
              {filtered.map((item) => (
                <article
                  key={item.balita_id}
                  className="flex flex-col justify-between gap-3 rounded-[14px] border border-[#cddcd9] bg-[#f2f7f5] p-4 transition hover:border-[#0b6b63]/50"
                >
                  <div className="space-y-1.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="font-display text-[16px] font-bold text-[#10211f]">
                          Inisial {item.inisial_balita} ({item.umur_bulan} bln)
                        </p>
                        <p className="truncate text-[12.5px] text-[#516360]">
                          {item.posyandu_nama} &middot; Tiket {item.kode_tiket}
                        </p>
                      </div>
                      <span className="shrink-0 rounded-md bg-white px-2.5 py-1 text-[12px] font-semibold text-[#063d38] ring-1 ring-[#cddcd9]">
                        {item.berat_kg} kg / {item.tinggi_cm} cm
                      </span>
                    </div>
                    <p className="text-[13px] text-[#2f423f]">
                      {humanizeComparisonText(item.alasan)}
                    </p>
                  </div>

                  <div className="flex flex-wrap gap-2 pt-1">
                    <Link
                      to={`/bidan/balita/${item.balita_id}/kms`}
                      className="inline-flex min-h-11 flex-1 items-center justify-center rounded-[10px] bg-[#0b6b63] px-4 text-[13.5px] font-semibold text-white transition hover:bg-[#0f8077]"
                    >
                      Buka Grafik KMS
                    </Link>
                    <Link
                      to="/bidan/rujukan"
                      className="inline-flex min-h-11 items-center justify-center rounded-[10px] border border-[#cddcd9] bg-white px-3.5 text-[13px] font-semibold text-[#2f423f] transition hover:border-[#0b6b63] hover:text-[#0b6b63]"
                    >
                      Lihat Tiket
                    </Link>
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}

function SkdnRouteRedirect() {
  if (!isAuthenticated()) {
    return <Navigate to="/login" replace />;
  }
  const user = getStoredUser();
  if (user?.peran === 'bidan') {
    return <Navigate to="/bidan/skdn" replace />;
  }
  if (user?.peran === 'kader') {
    return <Navigate to="/kader/skdn" replace />;
  }
  return <Navigate to="/login" replace />;
}

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<RootRedirect />} />
        <Route path="/login" element={<LoginPage />} />
        <Route path="/ibu" element={<PortalIbuPage />} />
        <Route path="/skdn" element={<SkdnRouteRedirect />} />

        <Route
          path="/kader"
          element={
            <ProtectedRoute allowedRoles={['kader']}>
              <AppLayout />
            </ProtectedRoute>
          }
        >
          <Route index element={<Navigate to="/kader/timbang" replace />} />
          <Route path="beranda" element={<KaderTimbangPage />} />
          <Route path="timbang" element={<PenimbanganPage />} />
          <Route path="balita/baru" element={<DaftarBalitaPage />} />
          <Route
            path="balita/:id/kms"
            element={<RiwayatKmsPage role="kader" />}
          />
          <Route
            path="rujukan"
            element={<Navigate to="/kader/timbang" replace />}
          />
          <Route path="skdn" element={<RekapSkdnPage role="kader" />} />
          <Route path="sinkron" element={<KaderSinkronPage />} />
        </Route>

        <Route
          path="/bidan"
          element={
            <ProtectedRoute allowedRoles={['bidan']}>
              <AppLayout />
            </ProtectedRoute>
          }
        >
          <Route index element={<Navigate to="/bidan/rujukan" replace />} />
          <Route path="rujukan" element={<BidanRujukanPage />} />
          <Route
            path="balita/:id/kms"
            element={<RiwayatKmsPage role="bidan" />}
          />
          <Route path="riwayat" element={<BidanRiwayatListPage />} />
          <Route
            path="kelola"
            element={<BidanKelolaPage initialTab="kader" />}
          />
          <Route
            path="kader"
            element={<BidanKelolaPage initialTab="kader" />}
          />
          <Route path="skdn" element={<RekapSkdnPage role="bidan" />} />
          <Route
            path="audit"
            element={<BidanKelolaPage initialTab="audit" />}
          />
        </Route>

        <Route path="*" element={<RootRedirect />} />
      </Routes>
    </BrowserRouter>
  );
}
