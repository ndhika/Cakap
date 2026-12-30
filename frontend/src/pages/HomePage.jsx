import { useEffect, useState } from 'react';
import AlertBanner from '../components/AlertBanner.jsx';
import SyncStatusBar from '../components/SyncStatusBar.jsx';
import { API_BASE_URL, checkApiHealth } from '../services/api.js';
import {
  getSyncState,
  refreshSyncState,
  subscribeSyncState,
  syncNow,
} from '../services/syncWorker.js';

const MODULES = [
  {
    title: 'Meja Timbang Kader (Offline-First)',
    badge: 'Kader',
    description:
      'Input 1 layar tanpa pindah halaman, koreksi posisi ukur ±0,7 cm, kalkulasi Z-score lokal < 1 detik, serta antrean sinkronisasi IndexedDB.',
  },
  {
    title: 'Rujukan & Tindak Lanjut Bidan',
    badge: 'Bidan',
    description:
      'Pemantauan tiket 2T, BGM, Wasting, dan Turun Ekstrem, pemindai QR luring, serta alur status berurutan hingga selesai.',
  },
  {
    title: 'Portal KMS Ibu & Rekap SKDN',
    badge: 'Wali & Agregat',
    description:
      'Akses grafik KMS berbasis OTP simulasi serta ekspor rekap bulanan S, K, D, N (PDF/Excel) tanpa membocorkan NIK.',
  },
];

export default function HomePage() {
  const [syncState, setSyncState] = useState(() => getSyncState());
  const [healthState, setHealthState] = useState({ status: 'idle', message: '' });
  const [syncFeedback, setSyncFeedback] = useState(null);

  useEffect(() => {
    const unsubscribe = subscribeSyncState(setSyncState);
    refreshSyncState();
    return unsubscribe;
  }, []);

  async function handleSyncNow() {
    const res = await syncNow({ trigger: 'manual', pullWhenEmpty: true });
    setSyncFeedback(res);
  }

  async function handleCheckHealth() {
    setHealthState({ status: 'loading', message: 'Memeriksa koneksi API...' });
    try {
      const res = await checkApiHealth();
      setHealthState({
        status: 'ok',
        message: `[${res.meta?.code || 'OK'}] ${res.meta?.message || 'API Aktif'} (${res.data?.service || 'cakap-api'} — ${res.meta?.timestamp || ''})`,
      });
    } catch (err) {
      setHealthState({
        status: 'error',
        message: `[${err.code || 'NETWORK_ERROR'}] Tidak terhubung ke ${API_BASE_URL} (${err.message})`,
      });
    }
  }

  return (
    <div className="min-h-screen bg-[#f5f8f7] text-[#12211f]">
      <header className="border-b border-[#dde5e3] bg-white shadow-xs">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3 px-4 py-3.5">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-[12px] bg-[#0b6b63] text-lg font-bold text-white">
              C
            </div>
            <div>
              <h1 className="font-display text-lg font-bold leading-tight text-[#12211f]">
                CAKAP Posyandu
              </h1>
              <p className="text-xs text-[#5f6f6c]">
                Pencatatan Penimbangan &amp; Rujukan Offline-First
              </p>
            </div>
          </div>

          <SyncStatusBar
            isOnline={syncState.isOnline}
            isSyncing={syncState.isSyncing}
            pendingCount={syncState.pendingCount}
            lastSyncedAt={syncState.lastSyncedAt}
            onSyncNow={handleSyncNow}
          />
        </div>
      </header>

      <main className="mx-auto max-w-5xl space-y-5 px-4 py-6">
        {syncFeedback && (
          <AlertBanner
            response={syncFeedback}
            onDismiss={() => setSyncFeedback(null)}
          />
        )}

        <section className="rounded-[16px] border border-[#dde5e3] bg-white p-5">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="font-display text-base font-bold text-[#12211f]">
                Fondasi PWA &amp; Koneksi Backend
              </h2>
              <p className="mt-1 text-sm text-[#5f6f6c]">
                Target API:{' '}
                <code className="rounded bg-[#f5f8f7] px-1.5 py-0.5 font-mono text-xs text-[#12211f]">
                  {API_BASE_URL}
                </code>
              </p>
            </div>
            <button
              type="button"
              onClick={handleCheckHealth}
              disabled={healthState.status === 'loading'}
              className="inline-flex min-h-11 items-center justify-center rounded-[12px] bg-[#0b6b63] px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-[#0f8077] disabled:opacity-60"
            >
              {healthState.status === 'loading' ? 'Memeriksa...' : 'Cek /api/health'}
            </button>
          </div>

          {healthState.status !== 'idle' && (
            <div
              className={`mt-4 rounded-[12px] border px-4 py-3 text-sm ${
                healthState.status === 'ok'
                  ? 'border-[#1e7b46]/35 bg-[#e3f4ea] text-[#1e7b46]'
                  : healthState.status === 'error'
                    ? 'border-[#b3261e]/35 bg-[#fbe4e1] text-[#b3261e]'
                    : 'border-[#dde5e3] bg-[#f5f8f7] text-[#3a4a47]'
              }`}
            >
              {healthState.message}
            </div>
          )}
        </section>

        <section className="grid gap-4 md:grid-cols-3">
          {MODULES.map((mod) => (
            <article
              key={mod.title}
              className="flex flex-col justify-between rounded-[16px] border border-[#dde5e3] bg-white p-5"
            >
              <div>
                <span className="inline-block rounded-full bg-[#e6f4f2] px-2.5 py-1 text-xs font-semibold text-[#0b6b63]">
                  {mod.badge}
                </span>
                <h3 className="font-display mt-3 text-base font-bold text-[#12211f]">
                  {mod.title}
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-[#5f6f6c]">
                  {mod.description}
                </p>
              </div>
              <div className="mt-4 border-t border-[#dde5e3] pt-3 text-xs font-medium text-[#5f6f6c]">
                Mendukung pencatatan luring &amp; auto-sync
              </div>
            </article>
          ))}
        </section>
      </main>
    </div>
  );
}
