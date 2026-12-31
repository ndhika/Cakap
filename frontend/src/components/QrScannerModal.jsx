import { useEffect, useId, useRef, useState } from 'react';
import { Html5Qrcode } from 'html5-qrcode';
import AlertBanner from './AlertBanner.jsx';
import { createLocalMeta } from '../services/api.js';

/**
 * Mengurai teks hasil pindai QR menjadi metadata non-PII tiket rujukan.
 * Mendukung payload JSON { kode_tiket, inisial, umur_bulan, alasan } maupun teks TKT-XXXXXX.
 */
export function parseQrTicketText(rawText) {
  const trimmed = String(rawText || '').trim();
  if (!trimmed) return null;

  try {
    const parsed = JSON.parse(trimmed);
    if (parsed && typeof parsed === 'object' && typeof parsed.kode_tiket === 'string') {
      const kode = parsed.kode_tiket.trim().toUpperCase();
      if (!kode) return null;
      return {
        kode_tiket: kode,
        inisial: parsed.inisial ? String(parsed.inisial) : null,
        umur_bulan:
          parsed.umur_bulan !== undefined && parsed.umur_bulan !== null
            ? Number(parsed.umur_bulan)
            : null,
        alasan: parsed.alasan ? String(parsed.alasan) : null,
      };
    }
  } catch {
    // Bukan JSON; lanjut coba ekstraksi pola kode tiket
  }

  const match = trimmed.match(/TKT-[A-Z0-9]{4,12}/i);
  if (match) {
    return {
      kode_tiket: match[0].toUpperCase(),
      inisial: null,
      umur_bulan: null,
      alasan: null,
    };
  }

  return null;
}

export default function QrScannerModal({ isOpen, onClose, onTicketDetected }) {
  const reactId = useId();
  const scannerElementId = `cakap-qr-reader-${reactId.replaceAll(':', '')}`;
  const scannerRef = useRef(null);
  const handledRef = useRef(false);

  const [cameraStatus, setCameraStatus] = useState('idle');
  const [feedback, setFeedback] = useState(null);
  const [manualCode, setManualCode] = useState('');

  useEffect(() => {
    if (!isOpen) {
      return undefined;
    }

    let cancelled = false;
    handledRef.current = false;
    setCameraStatus('starting');
    setFeedback(null);
    setManualCode('');

    const stopScannerSafely = async () => {
      const instance = scannerRef.current;
      scannerRef.current = null;
      if (!instance) return;
      try {
        if (instance.isScanning) {
          await instance.stop();
        }
      } catch {
        // Abaikan jika stream kamera sudah berhenti
      }
      try {
        instance.clear();
      } catch {
        // Abaikan jika elemen DOM sudah dilepas
      }
    };

    const startScanner = async () => {
      try {
        if (
          typeof navigator === 'undefined' ||
          !navigator.mediaDevices ||
          !navigator.mediaDevices.getUserMedia
        ) {
          throw new Error('CAMERA_API_UNAVAILABLE');
        }

        const scanner = new Html5Qrcode(scannerElementId);
        scannerRef.current = scanner;

        await scanner.start(
          { facingMode: 'environment' },
          {
            fps: 10,
            qrbox: { width: 220, height: 220 },
          },
          async (decodedText) => {
            if (handledRef.current || cancelled) return;

            const parsed = parseQrTicketText(decodedText);
            if (!parsed) {
              setFeedback(
                createLocalMeta({
                  success: false,
                  level: 'warning',
                  code: 'QR_INVALID_PAYLOAD',
                  message:
                    'Format QR Code tidak dikenali sebagai tiket rujukan CAKAP. Gunakan QR tiket resmi atau ketik kode tiket manual.',
                }),
              );
              return;
            }

            handledRef.current = true;
            await stopScannerSafely();
            if (!cancelled) {
              onTicketDetected?.(parsed);
            }
          },
          () => {
            // Frame tanpa QR adalah kondisi normal saat memindai
          },
        );

        if (!cancelled) {
          setCameraStatus('active');
        } else {
          await stopScannerSafely();
        }
      } catch {
        await stopScannerSafely();
        if (!cancelled) {
          setCameraStatus('unavailable');
          setFeedback(
            createLocalMeta({
              success: false,
              level: 'warning',
              code: 'QR_CAMERA_UNAVAILABLE',
              message:
                'Kamera tidak dapat diakses atau izin ditolak. Silakan masukkan kode tiket (contoh: TKT-7F3A12) secara manual di bawah.',
            }),
          );
        }
      }
    };

    const timer = window.setTimeout(() => {
      if (!cancelled) {
        startScanner();
      }
    }, 80);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      stopScannerSafely();
    };
  }, [isOpen, onTicketDetected, scannerElementId]);

  if (!isOpen) return null;

  function handleManualSubmit(event) {
    event.preventDefault();
    const parsed = parseQrTicketText(manualCode);
    if (!parsed) {
      setFeedback(
        createLocalMeta({
          success: false,
          level: 'warning',
          code: 'QR_INVALID_PAYLOAD',
          message:
            'Masukkan kode tiket yang valid dengan format TKT-XXXXXX (misalnya TKT-7F3A12).',
        }),
      );
      return;
    }

    handledRef.current = true;
    onTicketDetected?.(parsed);
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#12211f]/60 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="qr-scanner-modal-title"
    >
      <div className="w-full max-w-md space-y-4 rounded-[20px] border border-[#dde5e3] bg-white p-5 shadow-xl">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-[12px] font-semibold tracking-wide text-[#0b6b63] uppercase">
              Pemindai QR Luring (Bebas NIK)
            </p>
            <h2
              id="qr-scanner-modal-title"
              className="font-display mt-0.5 text-[18px] font-bold text-[#12211f]"
            >
              Pindai tiket rujukan
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup pemindai QR"
            className="inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-[10px] border border-[#dde5e3] text-[20px] font-semibold text-[#5f6f6c] transition hover:border-[#0b6b63] hover:text-[#12211f]"
          >
            &times;
          </button>
        </div>

        <div className="overflow-hidden rounded-[14px] border border-[#dde5e3] bg-[#f5f8f7]">
          <div
            id={scannerElementId}
            className={cameraStatus === 'unavailable' ? 'hidden' : 'min-h-[240px] w-full'}
          />
          {cameraStatus === 'starting' && (
            <p className="px-4 py-6 text-center text-[13px] text-[#5f6f6c]">
              Menyiapkan kamera untuk memindai QR Code...
            </p>
          )}
          {cameraStatus === 'unavailable' && (
            <p className="px-4 py-8 text-center text-[13px] text-[#5f6f6c]">
              Gunakan formulir kode tiket manual di bawah ini.
            </p>
          )}
        </div>

        {feedback && (
          <AlertBanner
            response={feedback}
            onDismiss={() => setFeedback(null)}
          />
        )}

        <form onSubmit={handleManualSubmit} className="space-y-2.5 border-t border-[#dde5e3] pt-3">
          <label
            htmlFor="manual-qr-kode"
            className="block text-[13px] font-semibold text-[#3a4a47]"
          >
            Atau ketik kode tiket manual
          </label>
          <div className="flex gap-2">
            <input
              id="manual-qr-kode"
              type="text"
              value={manualCode}
              onChange={(e) => setManualCode(e.target.value.toUpperCase())}
              placeholder="Contoh: TKT-7F3A12"
              className="min-h-11 flex-1 rounded-[10px] border border-[#dde5e3] bg-white px-3 font-mono text-[14px] text-[#12211f] uppercase placeholder:font-sans placeholder:normal-case placeholder:text-[#5f6f6c]/75 focus:border-[#0b6b63] focus:ring-2 focus:ring-[#0b6b63]/20 focus:outline-none"
            />
            <button
              type="submit"
              className="inline-flex min-h-11 shrink-0 items-center justify-center rounded-[10px] bg-[#0b6b63] px-4 text-[14px] font-semibold text-white transition hover:bg-[#0f8077]"
            >
              Cari
            </button>
          </div>
        </form>

        <p className="text-[12px] text-[#5f6f6c]">
          QR hanya memuat kode tiket, inisial anak, umur, dan alasan rujukan, tanpa NIK maupun nama lengkap.
        </p>
      </div>
    </div>
  );
}
