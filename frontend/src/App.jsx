import { useEffect, useState } from 'react';
import {
  BrowserRouter,
  Link,
  Navigate,
  Route,
  Routes,
  useOutletContext,
} from 'react-router-dom';
import ibuDekor1 from './assets/figma/ibu-dekor-1.svg';
import ibuDekor2 from './assets/figma/ibu-dekor-2.svg';
import iconBack from './assets/figma/icon-back.svg';
import iconChartBrand from './assets/figma/icon-chart-brand.svg';
import iconChat from './assets/figma/icon-chat.svg';
import iconLockInfo from './assets/figma/icon-lock-info.svg';
import iconPlusBrand from './assets/figma/icon-plus-brand.svg';
import iconScaleWhite from './assets/figma/icon-scale-white.svg';
import iconShieldBrand from './assets/figma/icon-shield-brand.svg';
import AlertBanner from './components/AlertBanner.jsx';
import AppLayout from './components/AppLayout.jsx';
import SyncStatusBar from './components/SyncStatusBar.jsx';
import BidanKelolaPage from './pages/BidanKelolaPage.jsx';
import LoginPage from './pages/LoginPage.jsx';
import DaftarBalitaPage from './pages/DaftarBalitaPage.jsx';
import PenimbanganPage from './pages/PenimbanganPage';
import RiwayatKmsPage from './pages/RiwayatKmsPage.jsx';
import { createLocalMeta } from './services/api.js';
import {
  getDefaultRouteByRole,
  getLocalCacheSummary,
  getStoredUser,
  isAuthenticated,
} from './services/auth.js';
import { getPendingSyncItems } from './services/syncWorker.js';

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
      {/* 3 Ringkasan Statistik */}
      <section className="grid grid-cols-1 gap-2.5 sm:grid-cols-3 md:gap-4">
        <div className="rounded-[16px] border border-[#dde5e3] bg-white p-4">
          <p className="font-display text-[24px] leading-tight font-extrabold text-[#12211f]">
            {summary ? `${summary.penimbangan}/${summary.balita}` : '-'}
          </p>
          <p className="mt-1.5 text-[13px] font-medium text-[#5f6f6c]">
            Riwayat / Balita
          </p>
        </div>

        <div className="rounded-[16px] border border-[#dde5e3] bg-white p-4">
          <p className="font-display text-[24px] leading-tight font-extrabold text-[#b3261e]">
            {summary?.rujukan ?? '-'}
          </p>
          <p className="mt-1.5 text-[13px] font-medium text-[#5f6f6c]">
            Perlu rujukan
          </p>
        </div>

        <div className="rounded-[16px] border border-[#dde5e3] bg-white p-4">
          <p className="font-display text-[24px] leading-tight font-extrabold text-[#8f5b00]">
            {summary?.sync_queue ?? '-'}
          </p>
          <p className="mt-1.5 text-[13px] font-medium text-[#5f6f6c]">
            Antre sinkron
          </p>
        </div>
      </section>

      {/* Kartu Ringkasan Penyimpanan Perangkat */}
      <section className="rounded-[16px] border border-[#dde5e3] bg-white p-4 md:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="font-display text-[18px] font-bold text-[#12211f]">
              Kesiapan data di perangkat (Permenkes 2/2020)
            </h2>
            <p className="mt-1 text-[13px] text-[#5f6f6c]">
              {user?.last_synced_at
                ? `Sinkron terakhir: ${new Date(user.last_synced_at).toLocaleString('id-ID')}`
                : 'Belum ada catatan waktu sinkronisasi.'}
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
              className="rounded-[12px] border border-[#dde5e3] bg-[#f5f8f7] px-3.5 py-3"
            >
              <dt className="text-[12px] font-medium text-[#5f6f6c]">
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
            className="inline-flex min-h-[52px] w-full items-center justify-center gap-2 rounded-[12px] bg-[#0b6b63] px-5 text-[15px] font-semibold text-white transition hover:bg-[#0f8077] disabled:opacity-60 md:w-auto"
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
              className="inline-flex min-h-[48px] items-center justify-center gap-1.5 rounded-[12px] border-[1.5px] border-[#0b6b63] bg-white px-4 text-[14px] font-semibold text-[#0b6b63] transition hover:bg-[#e6f4f2]"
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
              className="inline-flex min-h-[48px] items-center justify-center gap-1.5 rounded-[12px] border-[1.5px] border-[#0b6b63] bg-white px-4 text-[14px] font-semibold text-[#0b6b63] transition hover:bg-[#e6f4f2]"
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

      <section className="grid grid-cols-3 gap-2.5 md:gap-4">
        <div className="rounded-[16px] border border-[#dde5e3] bg-white p-4">
          <p className="font-display text-[24px] leading-tight font-extrabold text-[#1e7b46]">
            {syncState?.lastStats?.pushed ?? 0}
          </p>
          <p className="mt-1 text-[12px] font-medium text-[#5f6f6c]">
            Berhasil dikirim
          </p>
        </div>

        <div className="rounded-[16px] border border-[#dde5e3] bg-white p-4">
          <p className="font-display text-[24px] leading-tight font-extrabold text-[#1d5fa8]">
            {syncState?.lastStats?.ticketUpdates ?? 0}
          </p>
          <p className="mt-1 text-[12px] font-medium text-[#5f6f6c]">
            Tiket diperbarui
          </p>
        </div>

        <div className="rounded-[16px] border border-[#dde5e3] bg-white p-4">
          <p className="font-display text-[24px] leading-tight font-extrabold text-[#8f5b00]">
            {queueCount}
          </p>
          <p className="mt-1 text-[12px] font-medium text-[#5f6f6c]">
            Menunggu
          </p>
        </div>
      </section>

      <section className="rounded-[16px] border border-[#dde5e3] bg-white p-4 md:p-5">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-display text-[16px] font-bold text-[#12211f]">
            Antrean sinkronisasi ({pendingItems.length})
          </h2>
          <span className="text-[12px] text-[#5f6f6c]">
            Urutan induk-anak otomatis
          </span>
        </div>

        {pendingItems.length === 0 ? (
          <p className="mt-3 rounded-[12px] bg-[#f5f8f7] px-3.5 py-3 text-[13px] text-[#5f6f6c]">
            Tidak ada antrean tertunda. Semua catatan luring sudah tersimpan di
            server.
          </p>
        ) : (
          <ul className="mt-3 space-y-2">
            {pendingItems.slice(0, 20).map((item) => (
              <li
                key={`${item.collection}-${item.entity_uuid}`}
                className="flex items-center justify-between gap-3 rounded-[12px] border border-[#dde5e3] bg-[#f5f8f7] px-3.5 py-2.5"
              >
                <div className="min-w-0">
                  <p className="truncate text-[14px] font-semibold text-[#12211f]">
                    {ENTITY_LABELS[item.collection] || item.collection}
                  </p>
                  <p className="truncate font-mono text-[11px] text-[#5f6f6c]">
                    UUID: {item.entity_uuid.slice(0, 13)}…
                  </p>
                </div>
                <span className="shrink-0 rounded-full bg-[#fdf1d8] px-2.5 py-1 text-[11px] font-bold text-[#8f5b00]">
                  Menunggu
                </span>
              </li>
            ))}
          </ul>
        )}

        <p className="mt-3 text-[12px] text-[#5f6f6c]">
          Kode unik (UUID) tiap data mencegah duplikasi saat koneksi putus di
          tengah pengiriman.
        </p>
      </section>
    </div>
  );
}

function ModulePlaceholderPage({ badge, title, description }) {
  return (
    <section className="rounded-[16px] border border-[#dde5e3] bg-white p-5">
      <span className="inline-block rounded-full bg-[#e6f4f2] px-2.5 py-1 text-[12px] font-semibold text-[#0b6b63]">
        {badge}
      </span>
      <h2 className="font-display mt-3 text-[18px] font-bold text-[#12211f]">
        {title}
      </h2>
      <p className="mt-1.5 text-[14px] leading-relaxed text-[#5f6f6c]">
        {description}
      </p>
    </section>
  );
}

/**
 * Halaman Portal Ibu sesuai Figma HF / W01 Portal Ibu - OTP (4:809)
 * (kerangka visual + navigasi luring; verifikasi OTP penuh pada tiket Portal Ibu).
 */
function PortalIbuPage() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-start bg-[#f5f8f7] md:justify-center md:px-6 md:py-10">
      <div className="flex min-h-screen w-full flex-col bg-[#f5f8f7] md:min-h-0 md:max-w-[520px] md:overflow-hidden md:rounded-[24px] md:border md:border-[#dde5e3] md:bg-white md:shadow-[0_14px_36px_rgba(18,33,31,0.07)]">
        <header className="flex min-h-[64px] items-center gap-3 border-b border-[#dde5e3] bg-white px-4 md:px-6">
          <Link
            to="/login"
            aria-label="Kembali ke login petugas"
            className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-[10px] transition hover:bg-[#e6f4f2]"
          >
            <img src={iconBack} alt="" width="24" height="24" className="h-6 w-6" />
          </Link>
          <h1 className="font-display text-[18px] font-bold text-[#12211f]">
            Masuk ibu balita
          </h1>
        </header>

        <div className="relative overflow-hidden bg-[#e6f4f2] px-6 py-7 text-center">
          <img
            src={ibuDekor1}
            alt=""
            aria-hidden="true"
            width="92"
            height="92"
            className="pointer-events-none absolute top-3 right-3 h-[92px] w-[92px] select-none"
          />
          <img
            src={ibuDekor2}
            alt=""
            aria-hidden="true"
            width="80"
            height="80"
            className="pointer-events-none absolute top-0 left-2 h-[80px] w-[80px] select-none"
          />
          <img
            src={iconShieldBrand}
            alt=""
            width="48"
            height="48"
            className="relative z-10 mx-auto h-12 w-12"
          />
          <p className="relative z-10 mt-4 text-[14px] font-semibold text-[#3a4a47]">
            Pantau tumbuh anak lewat kode OTP
          </p>
        </div>

        <main className="flex-1 space-y-4 bg-[#f5f8f7] px-4 py-5 md:bg-white md:px-6 md:py-6">
          <div>
            <label
              htmlFor="ibu-telepon"
              className="mb-1.5 block text-[13px] font-semibold text-[#3a4a47]"
            >
              Nomor telepon wali
            </label>
            <div className="relative flex items-center">
              <img
                src={iconChat}
                alt=""
                aria-hidden="true"
                width="20"
                height="20"
                className="pointer-events-none absolute left-3.5 h-5 w-5"
              />
              <input
                id="ibu-telepon"
                type="tel"
                inputMode="numeric"
                disabled
                placeholder="Masukkan nomor HP wali (segera tersedia)"
                className="block min-h-[48px] w-full rounded-[10px] border border-[#dde5e3] bg-white pr-3.5 pl-10 text-base text-[#12211f] disabled:bg-[#f5f8f7] disabled:opacity-75"
              />
            </div>
          </div>

          <AlertBanner
            response={createLocalMeta({
              success: true,
              level: 'info',
              code: 'PORTAL_IBU_COMING_SOON',
              message:
                'Verifikasi OTP WhatsApp untuk Portal Ibu sedang disiapkan dan akan segera aktif.',
            })}
          />

          <div className="flex items-center gap-3 rounded-[14px] border border-[#1d5fa8]/35 bg-[#e1edfa] px-3.5 py-3.5">
            <img
              src={iconLockInfo}
              alt=""
              aria-hidden="true"
              width="20"
              height="20"
              className="h-5 w-5 shrink-0"
            />
            <p className="text-[13px] font-medium text-[#3a4a47]">
              Hanya data anak Anda yang dapat dilihat.
            </p>
          </div>

          <Link
            to="/login"
            className="inline-flex min-h-[52px] w-full items-center justify-center rounded-[12px] bg-[#0b6b63] px-4 text-[15px] font-semibold text-white transition hover:bg-[#0f8077]"
          >
            Kembali ke Masuk Kader / Bidan
          </Link>
        </main>
      </div>
    </div>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<RootRedirect />} />
        <Route path="/login" element={<LoginPage />} />
        <Route path="/ibu" element={<PortalIbuPage />} />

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
          <Route path="balita/:id/kms" element={<RiwayatKmsPage role="kader" />} />
          <Route
            path="rujukan"
            element={
              <ModulePlaceholderPage
                badge="Kader · Rujukan"
                title="Tiket Rujukan & QR Luring"
                description="Daftar tiket rujukan balita berisiko beserta pembagian simulasi WhatsApp dan QR luring bebas NIK."
              />
            }
          />
          <Route
            path="skdn"
            element={
              <ModulePlaceholderPage
                badge="Kader · Pelaporan"
                title="Rekapitulasi SKDN Bulanan"
                description="Rekap agregat S, K, D, N dan pengingat batas pelaporan tanggal 25."
              />
            }
          />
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
          <Route
            path="rujukan"
            element={
              <ModulePlaceholderPage
                badge="Bidan Desa · Rujukan"
                title="Antrean Rujukan & Tindak Lanjut"
                description="Daftar tiket rujukan posyandu binaan beserta penanda TERTUNDA > 7 hari dan alur tindak lanjut berurutan."
              />
            }
          />
          <Route path="balita/:id/kms" element={<RiwayatKmsPage role="bidan" />} />
          <Route
            path="riwayat"
            element={
              <ModulePlaceholderPage
                badge="Bidan Desa · KMS"
                title="Riwayat & Grafik KMS Balita"
                description="Pantau riwayat penimbangan dan kurva referensi BB/U balita pada posyandu binaan."
              />
            }
          />
          <Route path="kelola" element={<BidanKelolaPage initialTab="kader" />} />
          <Route path="kader" element={<BidanKelolaPage initialTab="kader" />} />
          <Route
            path="skdn"
            element={
              <ModulePlaceholderPage
                badge="Bidan Desa · Pelaporan"
                title="Rekapitulasi SKDN Posyandu Binaan"
                description="Pemantauan agregat cakupan D/S dan N/D tanpa paparan data pribadi."
              />
            }
          />
          <Route path="audit" element={<BidanKelolaPage initialTab="audit" />} />
        </Route>

        <Route path="*" element={<RootRedirect />} />
      </Routes>
    </BrowserRouter>
  );
}