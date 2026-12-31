import { useCallback, useEffect, useState } from 'react';
import { useOutletContext } from 'react-router-dom';
import iconCheckNormal from '../assets/figma/icon-check-normal.svg';
import iconLockInfo from '../assets/figma/icon-lock-info.svg';
import AlertBanner from '../components/AlertBanner.jsx';
import SkdnReminderBanner from '../components/SkdnReminderBanner.jsx';
import { db } from '../db/dexie.js';
import {
  exportSkdnToExcel,
  exportSkdnToPdf,
  flushPendingSkdnAudits,
  formatLabelPeriode,
  formatPeriodeSekarang,
  geserPeriode,
  hitungRekapSkdn,
  isSkdnExportedLocally,
  markSkdnExportedLocally,
  queuePendingSkdnAudit,
} from '../engine/skdn.js';
import { apiRequest, createLocalMeta } from '../services/api.js';
import { normalizeApiError } from '../services/auth.js';

function formatWaktuSingkat(iso) {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  try {
    return new Intl.DateTimeFormat('id-ID', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(d);
  } catch {
    return iso;
  }
}

export default function RekapSkdnPage({ role = 'kader' }) {
  const outletContext = useOutletContext() || {};
  const { user, isOnline = true, cacheRefreshTick = 0 } = outletContext;

  const isBidan = role === 'bidan' || user?.peran === 'bidan';
  const [periode, setPeriode] = useState(() => formatPeriodeSekarang());
  const [selectedPosyanduId, setSelectedPosyanduId] = useState('');
  const [loadState, setLoadState] = useState('loading');
  const [ringkasan, setRingkasan] = useState(null);
  const [posyanduRows, setPosyanduRows] = useState([]);
  const [sudahDiekspor, setSudahDiekspor] = useState(false);
  const [terakhirEkspor, setTerakhirEkspor] = useState(null);
  const [exportingFormat, setExportingFormat] = useState(null);
  const [feedback, setFeedback] = useState(null);

  const loadData = useCallback(async () => {
    setLoadState('loading');
    setFeedback(null);

    if (isBidan) {
      if (!isOnline) {
        setLoadState('error');
        setFeedback(
          createLocalMeta({
            success: false,
            level: 'warning',
            code: 'NETWORK_OFFLINE',
            message:
              'Perangkat sedang offline. Rekap SKDN gabungan Bidan memerlukan koneksi internet.',
          }),
        );
        return;
      }

      try {
        const query = new URLSearchParams({ periode });
        if (selectedPosyanduId) {
          query.set('posyandu_id', selectedPosyanduId);
        }
        const res = await apiRequest(`/skdn?${query.toString()}`, {
          method: 'GET',
        });
        const data = res?.data || {};
        setRingkasan(data.ringkasan || null);
        setPosyanduRows(Array.isArray(data.posyandu) ? data.posyandu : []);
        setSudahDiekspor(Boolean(data.sudah_diekspor));
        const latestTs = (data.posyandu || [])
          .map((r) => r.terakhir_ekspor_pada)
          .filter(Boolean)
          .sort()
          .pop();
        setTerakhirEkspor(latestTs || null);
        setLoadState('ready');
      } catch (err) {
        setFeedback(normalizeApiError(err));
        setLoadState('error');
      }
      return;
    }

    // Mode Kader: hitung langsung secara luring dari IndexedDB (dexie)
    try {
      const [balitaList, penimbanganList, statusGiziList] = await Promise.all([
        db.balita.toArray(),
        db.penimbangan.toArray(),
        db.status_gizi.toArray(),
      ]);

      const ownPosyanduId = user?.posyandu_id ? Number(user.posyandu_id) : null;
      const posyanduNama =
        user?.posyandu_nama ||
        (ownPosyanduId ? `Posyandu #${ownPosyanduId}` : 'Posyandu');

      const computed = hitungRekapSkdn({
        balitaList,
        penimbanganList,
        statusGiziList,
        posyanduId: ownPosyanduId,
        periode,
      });

      const localExported = isSkdnExportedLocally(ownPosyanduId, periode);
      setRingkasan(computed);
      setPosyanduRows([
        {
          ...computed,
          posyandu_nama: posyanduNama,
          sudah_diekspor: localExported,
          terakhir_ekspor_pada: null,
        },
      ]);
      setSudahDiekspor(localExported);
      setTerakhirEkspor(null);
      setLoadState('ready');

      // Bila daring, selaraskan status ekspor dari jejak_audit server & kirim antrean audit tertunda.
      if (isOnline) {
        try {
          await flushPendingSkdnAudits({ request: apiRequest });
          const res = await apiRequest(
            `/skdn?periode=${encodeURIComponent(periode)}`,
            { method: 'GET' },
          );
          const serverRow = res?.data?.posyandu?.[0];
          if (serverRow?.sudah_diekspor) {
            setSudahDiekspor(true);
            setTerakhirEkspor(serverRow.terakhir_ekspor_pada || null);
            markSkdnExportedLocally(
              ownPosyanduId,
              periode,
              serverRow.terakhir_ekspor_pada || new Date().toISOString(),
            );
          }
        } catch {
          // Tetap tampilkan hasil kalkulasi luring bila server tidak terjangkau.
        }
      }
    } catch {
      setLoadState('error');
      setFeedback(
        createLocalMeta({
          success: false,
          level: 'error',
          code: 'SKDN_LOCAL_READ_FAILED',
          message: 'Gagal membaca data lokal untuk menghitung Rekap SKDN.',
        }),
      );
    }
  }, [isBidan, isOnline, periode, selectedPosyanduId, user?.posyandu_id, user?.posyandu_nama]);

  useEffect(() => {
    loadData();
  }, [loadData, cacheRefreshTick]);

  const displayPosyanduNama = isBidan
    ? selectedPosyanduId && posyanduRows.length === 1
      ? posyanduRows[0].posyandu_nama
      : 'Seluruh Posyandu Binaan'
    : posyanduRows[0]?.posyandu_nama ||
      user?.posyandu_nama ||
      (user?.posyandu_id ? `Posyandu #${user.posyandu_id}` : 'Posyandu');

  async function handleExport(format) {
    if (!ringkasan) return;
    setExportingFormat(format);
    setFeedback(null);

    try {
      const exportArgs = {
        ringkasan,
        posyanduRows,
        posyanduNama: displayPosyanduNama,
        periode,
      };

      const filename =
        format === 'xlsx'
          ? await exportSkdnToExcel(exportArgs)
          : await exportSkdnToPdf(exportArgs);

      const targetPosyanduId = isBidan
        ? selectedPosyanduId
          ? Number(selectedPosyanduId)
          : null
        : user?.posyandu_id
          ? Number(user.posyandu_id)
          : null;

      if (isOnline) {
        try {
          const res = await apiRequest('/skdn/export', {
            method: 'POST',
            body: JSON.stringify({
              periode,
              format,
              ...(targetPosyanduId ? { posyandu_id: targetPosyanduId } : {}),
            }),
          });
          const exportedAt =
            res?.data?.diekspor_pada || new Date().toISOString();
          markSkdnExportedLocally(targetPosyanduId, periode, exportedAt);
          setSudahDiekspor(true);
          setTerakhirEkspor(exportedAt);
          if (Array.isArray(res?.data?.posyandu) && res.data.posyandu.length > 0) {
            setPosyanduRows(res.data.posyandu);
          }
          setFeedback({
            ...res,
            meta: {
              ...res.meta,
              level: 'success',
              message: `${res.meta?.message || 'Rekap SKDN berhasil diekspor.'} (${filename})`,
            },
          });
        } catch (apiErr) {
          queuePendingSkdnAudit({
            periode,
            format,
            posyandu_id: targetPosyanduId,
          });
          markSkdnExportedLocally(targetPosyanduId, periode);
          setSudahDiekspor(true);
          const normalized = normalizeApiError(apiErr);
          setFeedback(
            createLocalMeta({
              success: true,
              level: 'warning',
              code: 'SKDN_EXPORTED_OFFLINE',
              message: `Berkas ${filename} berhasil diunduh. Pencatatan jejak audit ditunda hingga koneksi stabil (${normalized.meta.message}).`,
            }),
          );
        }
      } else {
        queuePendingSkdnAudit({
          periode,
          format,
          posyandu_id: targetPosyanduId,
        });
        markSkdnExportedLocally(targetPosyanduId, periode);
        setSudahDiekspor(true);
        setFeedback(
          createLocalMeta({
            success: true,
            level: 'success',
            code: 'SKDN_EXPORTED_OFFLINE',
            message: `Berkas ${filename} berhasil diunduh secara offline. Catatan jejak audit akan dikirim otomatis saat koneksi internet kembali tersedia.`,
          }),
        );
      }
    } catch {
      setFeedback(
        createLocalMeta({
          success: false,
          level: 'error',
          code: 'SKDN_EXPORT_FAILED',
          message: `Gagal membuat berkas ${format.toUpperCase()} Rekap SKDN.`,
        }),
      );
    } finally {
      setExportingFormat(null);
    }
  }

  const dsPercent = Number(ringkasan?.ds_persen ?? 0);
  const ndPercent = Number(ringkasan?.nd_persen ?? 0);

  return (
    <div className="space-y-4">
      {/* Header Periode & Tombol Ekspor */}
      <section className="overflow-hidden rounded-[18px] border border-[#cddcd9] bg-white shadow-[0_2px_10px_rgba(16,33,31,0.04)]">
        <div className="relative overflow-hidden bg-[#084f49] px-4 py-4 text-white sm:px-5">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-8 -right-6 h-24 w-24 rounded-full bg-[#f2a93b]/25"
          />
          <div className="relative z-10 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-[19px] font-extrabold text-white">
                Rekap Bulanan SKDN
              </h2>
              <p className="mt-0.5 text-[12.5px] text-[#cce9e5]">
                Wilayah:{' '}
                <strong className="font-semibold text-white">
                  {displayPosyanduNama}
                </strong>{' '}
                &middot; Agregat S, K, D, N bebas NIK
              </p>
            </div>

            {sudahDiekspor ? (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#dff3e7] px-3 py-1 text-[12px] font-bold text-[#176839]">
                <img
                  src={iconCheckNormal}
                  alt=""
                  width="14"
                  height="14"
                  className="h-3.5 w-3.5"
                />
                Sudah diekspor
                {terakhirEkspor ? ` (${formatWaktuSingkat(terakhirEkspor)})` : ''}
              </span>
            ) : (
              <span className="rounded-full bg-[#fef0d5] px-3 py-1 text-[12px] font-bold text-[#7a4d00]">
                Belum diekspor periode ini
              </span>
            )}
          </div>
        </div>

        <div className="p-4 sm:p-5">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex flex-wrap items-center gap-3">
              <div className="inline-flex flex-wrap items-center gap-1 rounded-[12px] border border-[#cddcd9] bg-[#f2f7f5] p-1">
                <button
                  type="button"
                  onClick={() => setPeriode((p) => geserPeriode(p, -1))}
                  className="inline-flex min-h-11 items-center justify-center rounded-[8px] px-3 text-[13px] font-semibold text-[#2f423f] transition hover:bg-white hover:text-[#0b6b63]"
                >
                  Bulan lalu
                </button>
                <span className="min-w-[138px] px-2 text-center font-display text-[15px] font-bold text-[#10211f]">
                  {formatLabelPeriode(periode)}
                </span>
                <button
                  type="button"
                  onClick={() => setPeriode((p) => geserPeriode(p, 1))}
                  className="inline-flex min-h-11 items-center justify-center rounded-[8px] px-3 text-[13px] font-semibold text-[#2f423f] transition hover:bg-white hover:text-[#0b6b63]"
                >
                  Bulan depan
                </button>
              </div>

              {isBidan && posyanduRows.length > 0 && (
                <div>
                  <label htmlFor="skdn-posyandu-filter" className="sr-only">
                    Filter posyandu
                  </label>
                  <select
                    id="skdn-posyandu-filter"
                    name="posyandu_id"
                    value={selectedPosyanduId}
                    onChange={(e) => setSelectedPosyanduId(e.target.value)}
                    className="min-h-[48px] rounded-[10px] border border-[#cddcd9] bg-white px-3 text-base text-[#10211f] focus:border-[#0b6b63] focus:ring-2 focus:ring-[#0b6b63]/20 focus:outline-none"
                  >
                    <option value="">Seluruh posyandu binaan</option>
                    {posyanduRows.map((row) => (
                      <option key={row.posyandu_id} value={row.posyandu_id}>
                        {row.posyandu_nama}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:flex">
              <button
                type="button"
                disabled={loadState !== 'ready' || exportingFormat !== null}
                onClick={() => handleExport('pdf')}
                className="inline-flex min-h-[50px] items-center justify-center gap-2 rounded-[12px] bg-[#0b6b63] px-5 text-[14.5px] font-semibold text-white transition hover:bg-[#0f8077] disabled:opacity-60"
              >
                <span>
                  {exportingFormat === 'pdf' ? 'Membuat PDF...' : 'Ekspor PDF'}
                </span>
              </button>

              <button
                type="button"
                disabled={loadState !== 'ready' || exportingFormat !== null}
                onClick={() => handleExport('xlsx')}
                className="inline-flex min-h-[50px] items-center justify-center gap-2 rounded-[12px] border border-[#0b6b63] bg-white px-5 text-[14.5px] font-semibold text-[#0b6b63] transition hover:bg-[#e6f4f2] disabled:opacity-60"
              >
                <span>
                  {exportingFormat === 'xlsx'
                    ? 'Membuat Excel...'
                    : 'Ekspor Excel'}
                </span>
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Pengingat tanggal >= 20 bila periode berjalan belum diekspor */}
      {!isBidan && (
        <SkdnReminderBanner
          posyanduId={user?.posyandu_id ? Number(user.posyandu_id) : null}
          isOnline={isOnline}
          periode={periode}
          externalExported={sudahDiekspor}
          showActionLink={false}
        />
      )}

      {feedback && (
        <AlertBanner
          response={feedback}
          onDismiss={() => setFeedback(null)}
        />
      )}

      {loadState === 'loading' && (
        <p className="rounded-[16px] border border-[#dde5e3] bg-white px-4 py-5 text-[14px] text-[#5f6f6c]">
          Menghitung agregat SKDN periode {formatLabelPeriode(periode)}...
        </p>
      )}

      {loadState === 'error' && (
        <div className="rounded-[16px] border border-[#dde5e3] bg-white px-4 py-5 text-[14px] text-[#3a4a47]">
          <p>Data Rekap SKDN belum dapat dimuat.</p>
          <button
            type="button"
            onClick={loadData}
            className="mt-3 inline-flex min-h-11 items-center rounded-[10px] border border-[#0b6b63] bg-white px-4 text-[13px] font-semibold text-[#0b6b63] hover:bg-[#e6f4f2]"
          >
            Muat ulang
          </button>
        </div>
      )}

      {loadState === 'ready' && ringkasan && (
        <>
          {/* 4 Kartu Angka Utama: S, K, D, N */}
          <section
            aria-label="Ringkasan angka S, K, D, N"
            className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4"
          >
            {[
              [
                'S · Sasaran',
                ringkasan.s,
                'balita usia 0-60 bln',
                'border-[#9fd8d1] bg-[#e6f4f2]',
                'text-[#063d38]',
              ],
              [
                'K · Punya KMS',
                ringkasan.k,
                'dari seluruh sasaran',
                'border-[#abcaf0] bg-[#e3eefb]',
                'text-[#15467d]',
              ],
              [
                'D · Ditimbang',
                ringkasan.d,
                'balita unik bulan ini',
                'border-[#f3cb83] bg-[#fef0d5]',
                'text-[#7a4d00]',
              ],
              [
                'N · Naik BB',
                ringkasan.n,
                'status terakhir naik',
                'border-[#a5dec0] bg-[#dff3e7]',
                'text-[#145830]',
              ],
            ].map(([label, value, caption, cardClass, numClass]) => (
              <div
                key={label}
                className={`rounded-[16px] border p-4 ${cardClass}`}
              >
                <p className={`text-[13px] font-semibold ${numClass}`}>
                  {label}
                </p>
                <p
                  className={`font-display mt-1.5 text-[30px] leading-none font-extrabold ${numClass}`}
                >
                  {value}
                </p>
                <p className="mt-2 text-[12px] text-[#2f423f]">{caption}</p>
              </div>
            ))}
          </section>

          {/* 2 Kartu Rasio Cakupan: D/S & N/D */}
          <section
            aria-label="Rasio cakupan SKDN"
            className="grid grid-cols-1 gap-3 md:grid-cols-2 md:gap-4"
          >
            <div className="rounded-[16px] border border-[#dde5e3] bg-white p-4 sm:p-5">
              <div className="flex items-baseline justify-between gap-2">
                <h3 className="text-[14px] font-semibold text-[#3a4a47]">
                  Cakupan D/S (Partisipasi)
                </h3>
                <span className="text-[12px] text-[#5f6f6c]">
                  {ringkasan.d} dari {ringkasan.s} sasaran
                </span>
              </div>
              <p className="font-display mt-2 text-[28px] leading-tight font-extrabold text-[#12211f]">
                {dsPercent.toFixed(1)}%
              </p>
              <div
                role="progressbar"
                aria-label="Persentase Cakupan D per S"
                aria-valuenow={Math.min(100, Math.round(dsPercent))}
                aria-valuemin={0}
                aria-valuemax={100}
                className="mt-3 h-2.5 w-full overflow-hidden rounded-full bg-[#e6f4f2]"
              >
                <div
                  className="h-full rounded-full bg-[#0b6b63] transition-all"
                  style={{ width: `${Math.min(100, Math.max(0, dsPercent))}%` }}
                />
              </div>
            </div>

            <div className="rounded-[16px] border border-[#dde5e3] bg-white p-4 sm:p-5">
              <div className="flex items-baseline justify-between gap-2">
                <h3 className="text-[14px] font-semibold text-[#3a4a47]">
                  Keberhasilan N/D (Naik BB)
                </h3>
                <span className="text-[12px] text-[#5f6f6c]">
                  {ringkasan.n} dari {ringkasan.d} ditimbang
                </span>
              </div>
              <p className="font-display mt-2 text-[28px] leading-tight font-extrabold text-[#12211f]">
                {ndPercent.toFixed(1)}%
              </p>
              <div
                role="progressbar"
                aria-label="Persentase Keberhasilan N per D"
                aria-valuenow={Math.min(100, Math.round(ndPercent))}
                aria-valuemin={0}
                aria-valuemax={100}
                className="mt-3 h-2.5 w-full overflow-hidden rounded-full bg-[#e6f4f2]"
              >
                <div
                  className="h-full rounded-full bg-[#1e7b46] transition-all"
                  style={{ width: `${Math.min(100, Math.max(0, ndPercent))}%` }}
                />
              </div>
            </div>
          </section>

          {/* Rincian per Posyandu (khusus Bidan atau bila > 1 posyandu) */}
          {isBidan && posyanduRows.length > 0 && (
            <section className="rounded-[16px] border border-[#dde5e3] bg-white p-4 sm:p-5">
              <h3 className="font-display mb-3 text-[16px] font-bold text-[#12211f]">
                Rincian per Posyandu Binaan
              </h3>

              <div className="hidden overflow-x-auto md:block">
                <table className="w-full border-collapse text-left text-[14px]">
                  <thead>
                    <tr className="bg-[#e6f4f2] text-[12px] font-semibold tracking-wide text-[#3a4a47] uppercase">
                      <th className="rounded-l-[10px] px-4 py-3">Posyandu</th>
                      <th className="px-3 py-3 text-right">S</th>
                      <th className="px-3 py-3 text-right">K</th>
                      <th className="px-3 py-3 text-right">D</th>
                      <th className="px-3 py-3 text-right">N</th>
                      <th className="px-3 py-3 text-right">D/S</th>
                      <th className="px-3 py-3 text-right">N/D</th>
                      <th className="rounded-r-[10px] px-4 py-3 text-right">
                        Status laporan
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#dde5e3]">
                    {posyanduRows.map((row) => (
                      <tr key={row.posyandu_id}>
                        <td className="px-4 py-3.5 font-semibold text-[#12211f]">
                          {row.posyandu_nama}
                        </td>
                        <td className="px-3 py-3.5 text-right">{row.s}</td>
                        <td className="px-3 py-3.5 text-right">{row.k}</td>
                        <td className="px-3 py-3.5 text-right">{row.d}</td>
                        <td className="px-3 py-3.5 text-right">{row.n}</td>
                        <td className="px-3 py-3.5 text-right font-medium">
                          {Number(row.ds_persen).toFixed(1)}%
                        </td>
                        <td className="px-3 py-3.5 text-right font-medium">
                          {Number(row.nd_persen).toFixed(1)}%
                        </td>
                        <td className="px-4 py-3.5 text-right">
                          {row.sudah_diekspor ? (
                            <span className="inline-flex items-center gap-1 rounded-full bg-[#e3f4ea] px-2.5 py-1 text-[12px] font-semibold text-[#1e7b46]">
                              <img
                                src={iconCheckNormal}
                                alt=""
                                width="14"
                                height="14"
                                className="h-3.5 w-3.5"
                              />
                              Terkirim
                            </span>
                          ) : (
                            <span className="inline-flex items-center rounded-full bg-[#fdf1d8] px-2.5 py-1 text-[12px] font-semibold text-[#8f5b00]">
                              Belum diekspor
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="space-y-2.5 md:hidden">
                {posyanduRows.map((row) => (
                  <article
                    key={row.posyandu_id}
                    className="rounded-[12px] border border-[#dde5e3] bg-[#f5f8f7] p-3.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <h4 className="font-semibold text-[#12211f]">
                        {row.posyandu_nama}
                      </h4>
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                          row.sudah_diekspor
                            ? 'bg-[#e3f4ea] text-[#1e7b46]'
                            : 'bg-[#fdf1d8] text-[#8f5b00]'
                        }`}
                      >
                        {row.sudah_diekspor ? 'Terkirim' : 'Belum diekspor'}
                      </span>
                    </div>
                    <p className="mt-2 text-[13px] text-[#3a4a47]">
                      S: <strong>{row.s}</strong> &middot; K:{' '}
                      <strong>{row.k}</strong> &middot; D:{' '}
                      <strong>{row.d}</strong> &middot; N:{' '}
                      <strong>{row.n}</strong>
                    </p>
                    <p className="mt-1 text-[12px] text-[#5f6f6c]">
                      D/S {Number(row.ds_persen).toFixed(1)}% &middot; N/D{' '}
                      {Number(row.nd_persen).toFixed(1)}%
                    </p>
                  </article>
                ))}
              </div>
            </section>
          )}

          {/* Catatan Privasi UU PDP */}
          <div className="flex items-start gap-3 rounded-[14px] border border-[#1d5fa8]/30 bg-[#e1edfa] px-4 py-3.5 text-[13px] text-[#3a4a47]">
            <img
              src={iconLockInfo}
              alt=""
              width="20"
              height="20"
              className="mt-0.5 h-5 w-5 shrink-0"
            />
            <p>
              Berkas ekspor <strong>{displayPosyanduNama}</strong> hanya berisi
              angka agregat S, K, D, N tanpa NIK maupun daftar nama balita
              bermasalah sesuai prinsip minimasi data UU PDP.
            </p>
          </div>
        </>
      )}
    </div>
  );
}
