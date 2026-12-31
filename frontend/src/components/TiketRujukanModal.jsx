import { useEffect, useMemo, useState } from 'react';
import QRCode from 'qrcode';
import { buildQrPayload, updateStatusKirimRujukan } from '../db/rujukanRepository.js';
import { apiRequest, createLocalMeta } from '../services/api.js';
import { humanizeComparisonText } from '../utils/uiCopy.js';

const STATUS_BADGE = {
  belum: {
    label: 'Belum Dikirim',
    className: 'bg-slate-100 text-slate-700 border-slate-200',
  },
  terkirim: {
    label: 'Terkirim (Simulasi WA)',
    className: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  },
  gagal: {
    label: 'WA Gagal, Gunakan QR',
    className: 'bg-amber-50 text-amber-800 border-amber-200',
  },
  qr_luring: {
    label: 'Siap Scan QR Luring',
    className: 'bg-sky-50 text-sky-700 border-sky-200',
  },
};

export default function TiketRujukanModal({
  isOpen,
  onClose,
  rujukan,
  balita,
  penimbangan,
  posyanduNama = 'Posyandu Terdaftar',
  teleponWali = '',
  onStatusUpdated,
}) {
  const [statusKirim, setStatusKirim] = useState(rujukan?.status_kirim || 'belum');
  const [dikirimPada, setDikirimPada] = useState(rujukan?.dikirim_pada || null);
  const [qrDataUrl, setQrDataUrl] = useState('');
  const [showQr, setShowQr] = useState(true);
  const [loading, setLoading] = useState(false);
  const [feedback, setFeedback] = useState(null);

  useEffect(() => {
    setStatusKirim(rujukan?.status_kirim || 'belum');
    setDikirimPada(rujukan?.dikirim_pada || null);
    setFeedback(null);
    setShowQr(true);
  }, [rujukan?.rujukan_id, rujukan?.status_kirim, rujukan?.dikirim_pada]);

  useEffect(() => {
    if (!isOpen) return undefined;
    function handleKeyDown(event) {
      if (event.key === 'Escape') {
        onClose?.();
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  const qrPayload = useMemo(() => {
    if (!rujukan) return null;
    return buildQrPayload({
      kode_tiket: rujukan.kode_tiket,
      nama_balita: balita?.nama || '',
      umur_bulan: penimbangan?.umur_bulan ?? 0,
      alasan: rujukan.alasan,
    });
  }, [rujukan, balita?.nama, penimbangan?.umur_bulan]);

  const qrJsonString = useMemo(
    () => (qrPayload ? JSON.stringify(qrPayload) : ''),
    [qrPayload]
  );

  useEffect(() => {
    let cancelled = false;
    if (!isOpen || !qrJsonString) return undefined;

    QRCode.toDataURL(qrJsonString, {
      width: 240,
      margin: 2,
      errorCorrectionLevel: 'M',
    })
      .then((url) => {
        if (!cancelled) setQrDataUrl(url);
      })
      .catch(() => {
        if (!cancelled) {
          setQrDataUrl('');
          setFeedback(
            createLocalMeta({
              success: false,
              level: 'error',
              code: 'QR_RENDER_FAILED',
              message: 'Gagal membuat gambar QR Code luring di perangkat ini.',
            })
          );
        }
      });

    return () => {
      cancelled = true;
    };
  }, [isOpen, qrJsonString]);

  if (!isOpen || !rujukan || !qrPayload) return null;

  const badge = STATUS_BADGE[statusKirim] || STATUS_BADGE.belum;
  const isOffline = typeof navigator !== 'undefined' && !navigator.onLine;

  async function applyLocalStatus(nextStatus) {
    const res = await updateStatusKirimRujukan(rujukan.rujukan_id, nextStatus);
    if (res?.meta?.success && res?.data) {
      setStatusKirim(res.data.status_kirim);
      setDikirimPada(res.data.dikirim_pada);
      onStatusUpdated?.(res.data);
    }
    return res;
  }

  async function handleShare(metode, simulasiGagal = false) {
    setLoading(true);
    setFeedback(null);

    try {
      // Mode luring: langsung simpan status lokal & tampilkan QR tanpa panggil API
      if (isOffline || metode === 'qr_luring') {
        const localRes = await applyLocalStatus('qr_luring');
        setShowQr(true);
        setFeedback(
          isOffline && metode === 'wa'
            ? createLocalMeta({
                success: true,
                level: 'warning',
                code: 'REFERRAL_WA_FALLBACK_QR',
                message: 'Perangkat sedang offline. Tiket tetap aman, tunjukkan QR Code di bawah ini.',
                data: localRes?.data,
              })
            : localRes
        );
        return;
      }

      // Mode daring: catat simulasi pengiriman ke server
      const apiRes = await apiRequest(
        `/rujukan/${encodeURIComponent(rujukan.rujukan_id)}/share`,
        {
          method: 'POST',
          body: JSON.stringify({
            metode,
            telepon_wali: teleponWali || undefined,
            simulasi_gagal: simulasiGagal,
          }),
        }
      );

      const nextStatus = apiRes?.data?.status_kirim || 'gagal';
      await applyLocalStatus(nextStatus);
      setFeedback(apiRes);

      if (nextStatus !== 'terkirim') {
        setShowQr(true);
      }
    } catch {
      // Kegagalan jaringan/server tidak menghapus tiket; langsung fallback ke QR
      await applyLocalStatus('gagal');
      setShowQr(true);
      setFeedback(
        createLocalMeta({
          success: false,
          level: 'warning',
          code: 'REFERRAL_WA_FALLBACK_QR',
          message: 'Pengiriman WhatsApp belum berhasil. Tiket tetap tersimpan, silakan kirim ulang atau tampilkan QR.',
        })
      );
    } finally {
      setLoading(false);
    }
  }

  const ukuranRingkas =
    penimbangan?.berat_kg != null && penimbangan?.tinggi_cm != null
      ? `${penimbangan.berat_kg} kg / ${penimbangan.tinggi_cm} cm`
      : '-';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="tiket-rujukan-title"
    >
      <div className="w-full max-w-md overflow-hidden rounded-[20px] border border-[#cddcd9] bg-white shadow-xl">
        <div className="flex items-start justify-between gap-3 bg-[#084f49] px-5 py-4 text-white">
          <div>
            <p className="text-[11.5px] font-semibold tracking-wide text-[#cce9e5]">
              Tiket Rujukan Privat (Bebas NIK)
            </p>
            <h2
              id="tiket-rujukan-title"
              className="mt-1 font-mono text-2xl font-bold tracking-wide text-[#f2a93b]"
            >
              {qrPayload.kode_tiket}
            </h2>
          </div>
          <span
            className={`rounded-full border px-3 py-1 text-xs font-semibold ${badge.className}`}
          >
            {badge.label}
          </span>
        </div>

        <div className="p-5">

        {/* Ringkasan non-PII */}
        <div className="mt-4 grid grid-cols-2 gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3 text-sm">
          <div>
            <p className="text-xs text-slate-500">Inisial Anak</p>
            <p className="font-semibold text-slate-900">{qrPayload.inisial}</p>
          </div>
          <div>
            <p className="text-xs text-slate-500">Umur</p>
            <p className="font-semibold text-slate-900">{qrPayload.umur_bulan} bulan</p>
          </div>
          <div>
            <p className="text-xs text-slate-500">Ukuran Ringkas</p>
            <p className="font-semibold text-slate-900">{ukuranRingkas}</p>
          </div>
          <div>
            <p className="text-xs text-slate-500">Tanggal / Posyandu</p>
            <p className="font-semibold text-slate-900">
              {penimbangan?.tanggal_timbang || '-'} · {posyanduNama}
            </p>
          </div>
          <div className="col-span-2">
            <p className="text-xs text-[#516360]">Alasan Rujukan</p>
            <p className="font-semibold text-[#10211f]">
              {humanizeComparisonText(qrPayload.alasan)}
            </p>
          </div>
        </div>

        {/* Feedback meta */}
        {feedback?.meta?.message && (
          <div
            className={`mt-4 rounded-xl border p-3 text-sm ${
              feedback.meta.level === 'warning' || feedback.meta.level === 'error'
                ? 'border-amber-200 bg-amber-50 text-amber-900'
                : 'border-emerald-200 bg-emerald-50 text-emerald-900'
            }`}
          >
            <p className="font-medium">{feedback.meta.message}</p>
            {dikirimPada && (
              <p className="mt-1 text-xs opacity-80">
                Dicatat: {new Date(dikirimPada).toLocaleString('id-ID')}
              </p>
            )}
          </div>
        )}

        {/* QR Code Luring */}
        {showQr && (
          <div className="mt-4 flex flex-col items-center rounded-xl border border-dashed border-slate-300 bg-white p-4">
            {qrDataUrl ? (
              <img
                src={qrDataUrl}
                alt={`QR Code tiket rujukan ${qrPayload.kode_tiket}`}
                className="h-48 w-48"
              />
            ) : (
              <p className="py-16 text-sm text-slate-500">Menyiapkan QR Code luring...</p>
            )}
            <p className="mt-2 text-center text-xs text-slate-500">
              Tunjukkan QR ini ke Bidan/Petugas Gizi. Hanya memuat kode tiket, inisial, umur, dan alasan.
            </p>
          </div>
        )}

        {/* Tombol Aksi */}
        <div className="mt-5 flex flex-col gap-2">
          <button
            type="button"
            disabled={loading}
            onClick={() => handleShare('wa')}
            className="min-h-11 w-full rounded-xl bg-teal-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-teal-800 disabled:opacity-60"
          >
            {loading
              ? 'Memproses...'
              : statusKirim === 'gagal' || statusKirim === 'terkirim'
                ? 'Kirim Ulang WA (Simulasi)'
                : 'Kirim via WhatsApp (Simulasi)'}
          </button>

          <button
            type="button"
            disabled={loading}
            onClick={() => handleShare('qr_luring')}
            className="min-h-11 w-full rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60"
          >
            Tampilkan QR Luring
          </button>

          <button
            type="button"
            onClick={onClose}
            className="mt-1 min-h-11 w-full rounded-xl px-4 py-2 text-sm font-medium text-slate-500 hover:bg-slate-100"
          >
            Tutup
          </button>
        </div>
        </div>
      </div>
    </div>
  );
}