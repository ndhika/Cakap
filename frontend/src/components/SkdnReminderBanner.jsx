import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  SKDN_EXPORTED_EVENT,
  evaluasiPengingatSkdn,
  flushPendingSkdnAudits,
  formatPeriodeSekarang,
  isSkdnExportedLocally,
  markSkdnExportedLocally,
} from '../engine/skdn.js';
import { apiRequest } from '../services/api.js';
import AlertBanner from './AlertBanner.jsx';

/**
 * Pengingat otomatis batas pelaporan Rekap SKDN tanggal 25 (REQ-F12).
 * Aktif mulai tanggal 20 sampai akhir bulan berjalan bila belum ada ekspor
 * (log ekspor_rekap_skdn) untuk periode dan posyandu terkait.
 */
export default function SkdnReminderBanner({
  posyanduId = null,
  isOnline = true,
  showActionLink = true,
  periode = formatPeriodeSekarang(),
  externalExported = null,
  className = '',
}) {
  const [sudahDiekspor, setSudahDiekspor] = useState(() => {
    if (typeof externalExported === 'boolean') return externalExported;
    return isSkdnExportedLocally(posyanduId, periode);
  });

  const syncExportStatus = useCallback(async () => {
    if (typeof externalExported === 'boolean') {
      setSudahDiekspor(externalExported);
      return;
    }

    if (isSkdnExportedLocally(posyanduId, periode)) {
      setSudahDiekspor(true);
    }

    if (!isOnline) {
      return;
    }

    try {
      await flushPendingSkdnAudits({ request: apiRequest });
      const res = await apiRequest(
        `/skdn?periode=${encodeURIComponent(periode)}`,
        { method: 'GET' },
      );
      const serverExported = Boolean(res?.data?.sudah_diekspor);
      setSudahDiekspor(serverExported);
      if (serverExported) {
        const lastTs =
          res?.data?.posyandu?.[0]?.terakhir_ekspor_pada ||
          new Date().toISOString();
        markSkdnExportedLocally(posyanduId, periode, lastTs);
      }
    } catch {
      // Tetap gunakan status lokal bila server tidak terjangkau.
    }
  }, [externalExported, isOnline, periode, posyanduId]);

  useEffect(() => {
    syncExportStatus();
  }, [syncExportStatus]);

  useEffect(() => {
    function handleExported(event) {
      if (!event?.detail || event.detail.periode === periode) {
        setSudahDiekspor(true);
      }
    }

    window.addEventListener(SKDN_EXPORTED_EVENT, handleExported);
    return () => {
      window.removeEventListener(SKDN_EXPORTED_EVENT, handleExported);
    };
  }, [periode]);

  const reminderMeta = evaluasiPengingatSkdn({
    periode,
    sudahDiekspor,
  });

  if (!reminderMeta) {
    return null;
  }

  return (
    <AlertBanner response={reminderMeta} className={className}>
      {showActionLink && (
        <div className="pt-1">
          <Link
            to="/kader/skdn"
            className="inline-flex min-h-10 items-center justify-center rounded-[10px] bg-[#8f5b00] px-3.5 text-[13px] font-semibold text-white transition hover:bg-[#754a00]"
          >
            Buka Rekap SKDN
          </Link>
        </div>
      )}
    </AlertBanner>
  );
}
