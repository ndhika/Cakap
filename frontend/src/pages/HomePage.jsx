import { useEffect, useState } from 'react';
import { getPendingQueueCount } from '../db/dexie';
import { API_BASE_URL, checkApiHealth } from '../services/api';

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
  const [isOnline, setIsOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true,
  );
  const [queueCount, setQueueCount] = useState(0);
  const [healthState, setHealthState] = useState({ status: 'idle', message: '' });

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    getPendingQueueCount()
      .then(setQueueCount)
      .catch(() => setQueueCount(0));

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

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
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <header className="border-b border-teal-800/20 bg-teal-700 text-white shadow-sm">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3 px-4 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/15 text-lg font-bold tracking-tight">
              C
            </div>
            <div>
              <h1 className="text-lg font-bold leading-tight">CAKAP Posyandu</h1>
              <p className="text-xs text-teal-100">
                Pencatatan Penimbangan &amp; Rujukan Offline-First
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
            <span
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 ${
                isOnline
                  ? 'bg-emerald-500/20 text-emerald-50 ring-1 ring-emerald-300/40'
                  : 'bg-amber-400 text-slate-950'
              }`}
            >
              <span
                className={`h-2 w-2 rounded-full ${
                  isOnline ? 'bg-emerald-300' : 'bg-slate-900'
                }`}
              />
              {isOnline ? 'DARING' : 'LURING'}
            </span>
            <span className="rounded-full bg-white/15 px-3 py-1.5 text-white ring-1 ring-white/25">
              {queueCount} antre lokal
            </span>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl space-y-6 px-4 py-6">
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Fondasi PWA &amp; Koneksi Backend
              </h2>
              <p className="mt-1 text-sm text-slate-600">
                Target API: <code className="rounded bg-slate-100 px-1.5 py-0.5 text-xs font-mono text-slate-800">{API_BASE_URL}</code>
              </p>
            </div>
            <button
              type="button"
              onClick={handleCheckHealth}
              disabled={healthState.status === 'loading'}
              className="inline-flex min-h-11 items-center justify-center rounded-xl bg-teal-700 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-teal-800 active:scale-[0.99] disabled:opacity-60"
            >
              {healthState.status === 'loading' ? 'Memeriksa...' : 'Cek /api/health'}
            </button>
          </div>

          {healthState.status !== 'idle' && (
            <div
              className={`mt-4 rounded-xl border px-4 py-3 text-sm ${
                healthState.status === 'ok'
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                  : healthState.status === 'error'
                    ? 'border-rose-200 bg-rose-50 text-rose-900'
                    : 'border-slate-200 bg-slate-50 text-slate-700'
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
              className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-xs"
            >
              <div>
                <span className="inline-block rounded-lg bg-teal-50 px-2.5 py-1 text-xs font-semibold text-teal-800">
                  {mod.badge}
                </span>
                <h3 className="mt-3 text-base font-bold text-slate-900">
                  {mod.title}
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-600">
                  {mod.description}
                </p>
              </div>
              <div className="mt-4 border-t border-slate-100 pt-3 text-xs font-medium text-slate-500">
                Siap diimplementasikan pada backlog fitur
              </div>
            </article>
          ))}
        </section>
      </main>
    </div>
  );
}
