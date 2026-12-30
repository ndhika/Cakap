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
 * Bilah status sinkronisasi global (DARING | LURING, jumlah antrean lokal,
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
        aria-label="Status sinkronisasi luring"
        className={`rounded-[16px] border border-[#dde5e3] bg-white p-4 md:p-5 ${className}`}
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <div
              className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-[12px] ${
                hasPending || !isOnline ? 'bg-[#fdf1d8]' : 'bg-[#e3f4ea]'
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
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-display text-[18px] font-extrabold text-[#12211f]">
                  {hasPending
                    ? `${pendingCount} data menunggu`
                    : 'Semua data tersinkron'}
                </h2>
                <span
                  className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                    isOnline
                      ? 'bg-[#e3f4ea] text-[#1e7b46]'
                      : 'bg-[#fdf1d8] text-[#8f5b00]'
                  }`}
                >
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${
                      isOnline ? 'bg-[#1e7b46]' : 'bg-[#8f5b00]'
                    }`}
                  />
                  {isOnline ? 'DARING' : 'LURING'}
                </span>
              </div>

              <p className="mt-1 text-[13px] text-[#5f6f6c]">
                Batas {maxBatch} item/batch &middot; Sinkron terakhir:{' '}
                <strong className="font-semibold text-[#3a4a47]">
                  {formatSyncTime(lastSyncedAt)}
                </strong>
              </p>

              {(hasPending || !isOnline) && (
                <p className="mt-1 font-mono text-[11px] font-semibold text-[#8f5b00]">
                  [OFFLINE_QUEUE_PENDING]
                </p>
              )}
            </div>
          </div>
        </div>

        <div className="mt-4">
          <div className="h-2 w-full overflow-hidden rounded-full bg-[#e6f4f2]">
            <div
              className={`h-full rounded-full transition-all ${
                hasPending ? 'bg-[#f2a93b]' : 'bg-[#1e7b46]'
              }`}
              style={{ width: `${hasPending ? Math.max(progressPct, 6) : 100}%` }}
            />
          </div>
          <p className="mt-1.5 text-[12px] font-medium text-[#5f6f6c]">
            {hasPending
              ? `${Math.min(pendingCount, maxBatch)} dari ${maxBatch} item pada batch berikutnya${pendingCount > maxBatch ? ` (${Math.ceil(pendingCount / maxBatch)} batch otomatis)` : ''}`
              : '0 antre di perangkat · Auto-sync aktif saat daring (<= 60 dtk)'}
          </p>
        </div>

        {onSyncNow && (
          <button
            type="button"
            onClick={onSyncNow}
            disabled={isSyncing || !isOnline}
            className="mt-4 inline-flex min-h-[52px] w-full items-center justify-center gap-2 rounded-[12px] bg-[#0b6b63] px-5 text-[15px] font-semibold text-white transition hover:bg-[#0f8077] active:scale-[0.99] disabled:opacity-60"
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
      </section>
    );
  }

  // Variant header permanen (ringkas & responsif mobile -> desktop)
  return (
    <div
      className={`flex flex-wrap items-center justify-end gap-2 ${className}`}
    >
      <span
        data-testid="connection-badge"
        className={`inline-flex min-h-9 items-center gap-1.5 rounded-full px-2.5 py-1 text-[12px] font-bold ${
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
        <span>{isOnline ? 'DARING' : 'LURING'}</span>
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
            ? 'bg-[#fdf1d8] text-[#8f5b00]'
            : 'bg-[#e6f4f2] text-[#0b6b63]'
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

      <span className="hidden text-[11px] font-medium text-[#5f6f6c] xl:inline">
        {lastSyncedAt ? `Sinkron: ${formatSyncTime(lastSyncedAt)}` : ''}
      </span>

      {onSyncNow && (
        <button
          type="button"
          onClick={onSyncNow}
          disabled={isSyncing || !isOnline}
          className={`inline-flex min-h-11 items-center gap-1.5 rounded-[10px] border px-3 text-[13px] font-semibold transition disabled:opacity-60 ${
            hasPending
              ? 'border-[#0b6b63] bg-[#0b6b63] text-white hover:bg-[#0f8077]'
              : 'border-[#dde5e3] bg-[#f5f8f7] text-[#3a4a47] hover:border-[#0b6b63] hover:text-[#0b6b63]'
          }`}
          title="Kirim antrean luring dan perbarui cache posyandu"
        >
          <img
            src={iconSync}
            alt=""
            width="16"
            height="16"
            className={`h-4 w-4 shrink-0 ${hasPending ? 'brightness-0 invert' : ''} ${isSyncing ? 'animate-spin' : ''}`}
          />
          <span className="hidden sm:inline">
            {isSyncing ? 'Menyinkronkan...' : 'Sinkronkan Sekarang'}
          </span>
          <span className="sm:hidden">
            {isSyncing ? 'Sinkron...' : 'Sinkron'}
          </span>
        </button>
      )}
    </div>
  );
}
