import iconCheckNormal from '../assets/figma/icon-check-normal.svg';
import iconSyncWarn from '../assets/figma/icon-sync-warn.svg';
import iconSync from '../assets/figma/icon-sync.svg';
import iconWifioff from '../assets/figma/icon-wifioff.svg';
import { getConfiguredBatchSize } from '../services/syncWorker.js';

function formatSyncTime(isoString) {
  if (!isoString) return 'Belum pernah sinkron';
  try {
    return new Intl.DateTimeFormat('id-ID', {
      hour: '2-digit',
      minute: '2-digit',
      day: '2-digit',
      month: 'short',
    }).format(new Date(isoString));
  } catch {
    return isoString;
  }
}

/**
 * Bilah status sinkronisasi global (status koneksi, jumlah antrean lokal,
 * waktu sinkron terakhir, dan tombol Sinkronkan Sekarang).
 */
export default function SyncStatusBar({
  isOnline = true,
  isSyncing = false,
  pendingCount = 0,
  lastSyncedAt = null,
  onSyncNow = null,
  variant = 'header',
  className = '',
}) {
  const hasPending = pendingCount > 0;
  const maxBatch = getConfiguredBatchSize();

  if (variant === 'panel') {
    const progressPct = Math.min(
      100,
      Math.round((Math.min(pendingCount, maxBatch) / maxBatch) * 100),
    );

    return (
      <section
        aria-label="Status sinkronisasi perangkat"
        className={`overflow-hidden rounded-[18px] border border-[#cddcd9] bg-white shadow-[0_2px_10px_rgba(16,33,31,0.04)] ${className}`}
      >
        <div className="relative overflow-hidden bg-[#084f49] px-4 py-4 text-white sm:px-5">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-8 -right-6 h-24 w-24 rounded-full bg-[#f2a93b]/20"
          />
          <div className="relative z-10 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div
                className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-[12px] ${
                  hasPending || !isOnline ? 'bg-[#fef0d5]' : 'bg-[#dff3e7]'
                }`}
              >
                <img
                  src={
                    !isOnline
                      ? iconWifioff
                      : hasPending
                        ? iconSyncWarn
                        : iconCheckNormal
                  }
                  alt=""
                  width="24"
                  height="24"
                  className="h-6 w-6"
                />
              </div>
              <div>
                <h2 className="font-display text-[18px] font-extrabold text-white">
                  {hasPending
                    ? `${pendingCount} data menunggu dikirim`
                    : 'Semua data sudah tersinkron'}
                </h2>
                <p className="mt-0.5 text-[12.5px] text-[#cce9e5]">
                  Sinkron terakhir:{' '}
                  <strong className="font-semibold text-white">
                    {formatSyncTime(lastSyncedAt)}
                  </strong>
                </p>
              </div>
            </div>

            <span
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[12px] font-bold ${
                isOnline
                  ? 'bg-[#dff3e7] text-[#176839]'
                  : 'bg-[#fef0d5] text-[#7a4d00]'
              }`}
            >
              <span
                className={`h-2 w-2 rounded-full ${
                  isOnline ? 'bg-[#176839]' : 'bg-[#7a4d00]'
                }`}
              />
              {isOnline ? 'Terhubung' : 'Offline'}
            </span>
          </div>
        </div>

        <div className="p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-2 text-[13px] text-[#516360]">
            <span>Batas pengiriman: maksimal {maxBatch} data per paket</span>
            {!isOnline && hasPending && (
              <span className="font-semibold text-[#7a4d00]">
                Menunggu koneksi internet untuk mengirim antrean
              </span>
            )}
          </div>

          <div className="mt-3">
            <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#e6f4f2]">
              <div
                className={`h-full rounded-full transition-all ${
                  hasPending ? 'bg-[#f2a93b]' : 'bg-[#176839]'
                }`}
                style={{
                  width: `${hasPending ? Math.max(progressPct, 8) : 100}%`,
                }}
              />
            </div>
            <p className="mt-2 text-[12.5px] font-medium text-[#516360]">
              {hasPending
                ? `${Math.min(pendingCount, maxBatch)} dari ${maxBatch} data pada paket berikutnya${pendingCount > maxBatch ? ` (${Math.ceil(pendingCount / maxBatch)} paket otomatis)` : ''}`
                : '0 antre di perangkat · Sinkron otomatis aktif saat terhubung (maksimal 60 detik)'}
            </p>
          </div>

          {onSyncNow && (
            <button
              type="button"
              onClick={onSyncNow}
              disabled={isSyncing || !isOnline}
              className="mt-4 inline-flex min-h-[50px] w-full items-center justify-center gap-2 rounded-[12px] bg-[#0b6b63] px-5 text-[15px] font-semibold text-white transition hover:bg-[#0f8077] active:scale-[0.99] disabled:opacity-60"
            >
              <img
                src={iconSync}
                alt=""
                width="20"
                height="20"
                className={`h-5 w-5 brightness-0 invert ${isSyncing ? 'animate-spin' : ''}`}
              />
              <span>
                {isSyncing ? 'Menyinkronkan...' : 'Sinkronkan Sekarang'}
              </span>
            </button>
          )}
        </div>
      </section>
    );
  }

  // Variant header permanen (kontras tinggi pada header teal mobile & putih desktop)
  return (
    <div
      className={`flex flex-wrap items-center justify-end gap-2 ${className}`}
    >
      <span
        data-testid="connection-badge"
        className={`inline-flex min-h-9 items-center gap-1.5 rounded-full px-2.5 py-1 text-[12px] font-bold ${
          isOnline
            ? 'bg-[#dff3e7] text-[#176839]'
            : 'bg-[#fef0d5] text-[#7a4d00]'
        }`}
      >
        <span
          className={`h-2 w-2 rounded-full ${
            isOnline ? 'bg-[#176839]' : 'bg-[#7a4d00]'
          }`}
        />
        <span>{isOnline ? 'Terhubung' : 'Offline'}</span>
      </span>

      <span
        data-testid="queue-badge"
        title={
          lastSyncedAt
            ? `Sinkron terakhir: ${formatSyncTime(lastSyncedAt)}`
            : 'Belum pernah sinkron'
        }
        className={`inline-flex min-h-9 items-center gap-1.5 rounded-full px-2.5 py-1 text-[12px] font-semibold ${
          hasPending
            ? 'bg-[#fef0d5] text-[#7a4d00]'
            : 'bg-[#e6f4f2] text-[#063d38]'
        }`}
      >
        <img
          src={hasPending ? iconSyncWarn : iconCheckNormal}
          alt=""
          width="14"
          height="14"
          className="h-3.5 w-3.5 shrink-0"
        />
        <span>{hasPending ? `${pendingCount} antre` : 'Tersinkron'}</span>
      </span>

      <span className="hidden text-[12px] font-medium text-[#516360] xl:inline">
        {lastSyncedAt ? `Sinkron: ${formatSyncTime(lastSyncedAt)}` : ''}
      </span>

      {onSyncNow && (
        <button
          type="button"
          onClick={onSyncNow}
          disabled={isSyncing || !isOnline}
          className={`inline-flex min-h-11 items-center gap-1.5 rounded-[10px] border px-3 text-[13px] font-semibold transition disabled:opacity-60 ${
            hasPending
              ? 'border-[#d98a16] bg-[#f2a93b] text-[#10211f] hover:bg-[#f5b654]'
              : 'border-[#cddcd9] bg-white text-[#10211f] hover:border-[#0b6b63] hover:text-[#0b6b63]'
          }`}
          title="Kirim antrean luring dan perbarui cache posyandu"
        >
          <img
            src={iconSync}
            alt=""
            width="16"
            height="16"
            className={`h-4 w-4 shrink-0 ${isSyncing ? 'animate-spin' : ''}`}
          />
          <span className="hidden sm:inline">
            {isSyncing ? 'Menyinkronkan...' : 'Sinkronkan'}
          </span>
          <span className="sm:hidden">
            {isSyncing ? 'Sinkron...' : 'Sinkron'}
          </span>
        </button>
      )}
    </div>
  );
}
