import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import AlertBanner from '../components/AlertBanner.jsx';
import QrScannerModal from '../components/QrScannerModal.jsx';
import {
  createLocalMeta,
  fetchRujukanList,
  submitTindakLanjut,
} from '../services/api.js';
import { normalizeApiError } from '../services/auth.js';
import { humanizeComparisonText } from '../utils/uiCopy.js';

const STATUS_TABS = [
  { key: 'diterbitkan', label: 'Terbit' },
  { key: 'diterima', label: 'Diterima' },
  { key: 'ditindaklanjuti', label: 'Tindak lanjut' },
  { key: 'selesai', label: 'Selesai' },
  { key: 'dibatalkan', label: 'Dibatalkan' },
  { key: 'semua', label: 'Semua' },
];

const STATUS_META = {
  diterbitkan: {
    label: 'Terbit',
    badgeClass: 'bg-[#e1edfa] text-[#1d5fa8] border-[#1d5fa8]/30',
  },
  diterima: {
    label: 'Diterima',
    badgeClass: 'bg-[#fdf1d8] text-[#8f5b00] border-[#f2a93b]/60',
  },
  ditindaklanjuti: {
    label: 'Ditindaklanjuti',
    badgeClass: 'bg-[#e6f4f2] text-[#0b6b63] border-[#0b6b63]/30',
  },
  selesai: {
    label: 'Selesai',
    badgeClass: 'bg-[#e3f4ea] text-[#1e7b46] border-[#1e7b46]/30',
  },
  dibatalkan: {
    label: 'Dibatalkan',
    badgeClass: 'bg-[#f5f8f7] text-[#5f6f6c] border-[#dde5e3]',
  },
};

function formatAgeLabel(ticket) {
  if (ticket?.umur_hari >= 1) {
    return `umur ${ticket.umur_hari} hr`;
  }
  return `umur ${ticket?.umur_jam ?? 0} jam`;
}

function formatDateTime(iso) {
  if (!iso) return '-';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return String(iso);
  try {
    return new Intl.DateTimeFormat('id-ID', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(date);
  } catch {
    return String(iso);
  }
}

export default function BidanRujukanPage() {
  const [tickets, setTickets] = useState([]);
  const [summary, setSummary] = useState({
    total: 0,
    tertunda: 0,
    by_status: {
      diterbitkan: 0,
      diterima: 0,
      ditindaklanjuti: 0,
      selesai: 0,
      dibatalkan: 0,
    },
  });
  const [loadingState, setLoadingState] = useState('loading');
  const [feedback, setFeedback] = useState(null);

  const [activeTab, setActiveTab] = useState('diterbitkan');
  const [onlyTertunda, setOnlyTertunda] = useState(false);
  const [searchInput, setSearchInput] = useState('');
  const [appliedSearch, setAppliedSearch] = useState('');
  const [selectedId, setSelectedId] = useState(null);

  const [nextStatus, setNextStatus] = useState('');
  const [catatan, setCatatan] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [scannerOpen, setScannerOpen] = useState(false);

  const loadTickets = useCallback(async ({ preferredId = null } = {}) => {
    setLoadingState('loading');
    try {
      const res = await fetchRujukanList();
      const rows = Array.isArray(res?.data) ? res.data : [];
      setTickets(rows);
      if (res?.meta?.summary) {
        setSummary(res.meta.summary);
      } else {
        setSummary({
          total: rows.length,
          tertunda: rows.filter((r) => r.is_tertunda).length,
          by_status: {
            diterbitkan: rows.filter((r) => r.status === 'diterbitkan').length,
            diterima: rows.filter((r) => r.status === 'diterima').length,
            ditindaklanjuti: rows.filter((r) => r.status === 'ditindaklanjuti').length,
            selesai: rows.filter((r) => r.status === 'selesai').length,
            dibatalkan: rows.filter((r) => r.status === 'dibatalkan').length,
          },
        });
      }

      if (preferredId) {
        setSelectedId(preferredId);
      } else if (rows.length > 0) {
        setSelectedId((prev) =>
          prev && rows.some((r) => r.rujukan_id === prev) ? prev : rows[0].rujukan_id,
        );
      } else {
        setSelectedId(null);
      }
      setLoadingState('ready');
    } catch (err) {
      setFeedback(normalizeApiError(err));
      setLoadingState('error');
    }
  }, []);

  useEffect(() => {
    loadTickets();
  }, [loadTickets]);

  const filteredTickets = useMemo(() => {
    const keyword = appliedSearch.trim().toUpperCase();
    return tickets.filter((ticket) => {
      if (activeTab !== 'semua' && ticket.status !== activeTab) {
        return false;
      }
      if (onlyTertunda && !ticket.is_tertunda) {
        return false;
      }
      if (keyword && !String(ticket.kode_tiket || '').toUpperCase().includes(keyword)) {
        return false;
      }
      return true;
    });
  }, [tickets, activeTab, onlyTertunda, appliedSearch]);

  const selectedTicket = useMemo(
    () => tickets.find((t) => t.rujukan_id === selectedId) || null,
    [tickets, selectedId],
  );

  // Sinkronkan opsi status default saat tiket terpilih berubah
  useEffect(() => {
    const allowed = selectedTicket?.allowed_next_statuses || [];
    setNextStatus(allowed[0] || '');
    setCatatan('');
  }, [selectedTicket?.rujukan_id, selectedTicket?.status]);

  const focusTicketByCode = useCallback(
    async (kodeInput, { fromQr = false } = {}) => {
      const normalized = String(kodeInput || '').trim().toUpperCase();
      if (!normalized) return;

      setSearchInput(normalized);
      setAppliedSearch(normalized);
      setOnlyTertunda(false);

      let found =
        tickets.find((t) => String(t.kode_tiket).toUpperCase() === normalized) ||
        tickets.find((t) => String(t.kode_tiket).toUpperCase().includes(normalized));

      if (!found) {
        try {
          const res = await fetchRujukanList({ kode_tiket: normalized });
          const remoteRows = Array.isArray(res?.data) ? res.data : [];
          if (remoteRows.length > 0) {
            found = remoteRows[0];
            await loadTickets({ preferredId: found.rujukan_id });
          }
        } catch (err) {
          setFeedback(normalizeApiError(err));
          return;
        }
      }

      if (found) {
        setSelectedId(found.rujukan_id);
        setActiveTab(found.status);
        setFeedback(
          createLocalMeta({
            success: true,
            level: 'success',
            code: fromQr ? 'QR_TICKET_FOUND' : 'REFERRAL_TICKET_FOUND',
            message: fromQr
              ? `QR berhasil dipindai. Tiket ${found.kode_tiket} (${found.inisial_balita}) dibuka.`
              : `Tiket ${found.kode_tiket} (${found.inisial_balita}) ditemukan.`,
          }),
        );
      } else {
        setFeedback(
          createLocalMeta({
            success: false,
            level: 'warning',
            code: 'REFERRAL_TICKET_NOT_FOUND',
            message: fromQr
              ? `Kode tiket ${normalized} belum ditemukan di antrean posyandu binaan. Pastikan kader sudah melakukan sinkronisasi data.`
              : `Kode tiket ${normalized} tidak ditemukan di antrean posyandu binaan Anda.`,
          }),
        );
      }
    },
    [tickets, loadTickets],
  );

  const handleQrDetected = useCallback(
    (parsed) => {
      setScannerOpen(false);
      focusTicketByCode(parsed.kode_tiket, { fromQr: true });
    },
    [focusTicketByCode],
  );

  function handleSearchSubmit(event) {
    event.preventDefault();
    const cleaned = searchInput.trim().toUpperCase();
    if (!cleaned) {
      setAppliedSearch('');
      return;
    }
    focusTicketByCode(cleaned, { fromQr: false });
  }

  function handleResetSearch() {
    setSearchInput('');
    setAppliedSearch('');
    setOnlyTertunda(false);
  }

  async function handleSubmitFollowUp(event) {
    event.preventDefault();
    if (!selectedTicket) return;

    const trimmedNote = catatan.trim();
    if (!trimmedNote) {
      setFeedback(
        createLocalMeta({
          success: false,
          level: 'error',
          code: 'FOLLOWUP_NOTE_REQUIRED',
          message: 'Catatan tindak lanjut wajib diisi sebelum menyimpan perubahan status.',
        }),
      );
      return;
    }

    if (!nextStatus) return;

    setSubmitting(true);
    setFeedback(null);
    try {
      const res = await submitTindakLanjut(selectedTicket.rujukan_id, {
        status: nextStatus,
        catatan: trimmedNote,
      });

      setFeedback({
        ...res,
        meta: {
          ...res?.meta,
          level: 'success',
        },
      });
      setCatatan('');
      setActiveTab(nextStatus);
      await loadTickets({ preferredId: selectedTicket.rujukan_id });
    } catch (err) {
      setFeedback(normalizeApiError(err));
    } finally {
      setSubmitting(false);
    }
  }

  const totalTertunda = tickets.filter((t) => t.is_tertunda).length;

  return (
    <div className="space-y-4">
      {/* Header & Aksi Cepat */}
      <section className="overflow-hidden rounded-[18px] border border-[#cddcd9] bg-white shadow-[0_2px_10px_rgba(16,33,31,0.04)]">
        <div className="relative overflow-hidden bg-[#084f49] px-4 py-4 text-white sm:px-5">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-8 -right-6 h-24 w-24 rounded-full bg-[#f2a93b]/25"
          />
          <div className="relative z-10 flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="font-display text-[19px] font-extrabold text-white sm:text-[20px]">
                Daftar Rujukan Posyandu Binaan
              </h2>
              <p className="mt-0.5 text-[12.5px] text-[#cce9e5]">
                Urut dari umur tiket terlama, tanpa menampilkan NIK
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setScannerOpen(true)}
                className="inline-flex min-h-11 items-center justify-center rounded-[12px] bg-[#f2a93b] px-4 text-[14px] font-extrabold text-[#10211f] shadow-xs transition hover:bg-[#f5b654]"
              >
                Pindai QR Tiket
              </button>
              <button
                type="button"
                onClick={() => loadTickets({ preferredId: selectedId })}
                disabled={loadingState === 'loading'}
                className="inline-flex min-h-11 items-center justify-center rounded-[12px] border border-white/25 bg-white/12 px-4 text-[14px] font-semibold text-white transition hover:bg-white/20 disabled:opacity-60"
              >
                Muat ulang
              </button>
            </div>
          </div>
        </div>

        <div className="p-4 sm:p-5">
          {/* Ringkasan & Pencarian Kode Tiket */}
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex min-h-9 items-center rounded-full border border-[#9fd8d1] bg-[#e6f4f2] px-3 py-1 text-[12.5px] font-semibold text-[#063d38]">
                Total tiket: {tickets.length}
              </span>
              <button
                type="button"
                onClick={() => {
                  setOnlyTertunda((prev) => !prev);
                  setActiveTab('diterbitkan');
                }}
                className={`inline-flex min-h-11 items-center rounded-full px-3.5 py-1 text-[12.5px] font-bold transition ${
                  onlyTertunda
                    ? 'bg-[#a31e16] text-white'
                    : totalTertunda > 0
                      ? 'bg-[#fde5e3] text-[#a31e16] ring-1 ring-[#f0b4ae] hover:bg-[#a31e16] hover:text-white'
                      : 'bg-[#f2f7f5] text-[#516360] ring-1 ring-[#cddcd9]'
                }`}
              >
                Tertunda lebih dari 7 hari: {totalTertunda}
              </button>
            </div>

            <form
              onSubmit={handleSearchSubmit}
              className="flex w-full gap-2 sm:w-auto"
            >
              <input
                type="text"
                aria-label="Cari kode tiket rujukan"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value.toUpperCase())}
                placeholder="Ketik kode tiket (mis. TKT-7F3A12)"
                className="min-h-11 flex-1 rounded-[10px] border border-[#cddcd9] bg-white px-3 font-mono text-base text-[#10211f] uppercase placeholder:font-sans placeholder:text-[13px] placeholder:normal-case placeholder:text-[#516360]/75 focus:border-[#0b6b63] focus:ring-2 focus:ring-[#0b6b63]/20 focus:outline-none sm:w-64"
              />
              <button
                type="submit"
                className="inline-flex min-h-11 shrink-0 items-center justify-center rounded-[10px] bg-[#0b6b63] px-4 text-[13px] font-semibold text-white transition hover:bg-[#0f8077]"
              >
                Cari
              </button>
              {(appliedSearch || onlyTertunda) && (
                <button
                  type="button"
                  onClick={handleResetSearch}
                  className="inline-flex min-h-11 shrink-0 items-center justify-center rounded-[10px] border border-[#cddcd9] bg-white px-3 text-[13px] font-semibold text-[#516360] hover:text-[#10211f]"
                >
                  Reset
                </button>
              )}
            </form>
          </div>

          {/* Tab Filter Status */}
          <div
            role="tablist"
            aria-label="Filter status rujukan"
            className="mt-4 flex flex-wrap gap-2"
          >
            {STATUS_TABS.map((tab) => {
              const count =
                tab.key === 'semua'
                  ? tickets.length
                  : summary?.by_status?.[tab.key] ??
                    tickets.filter((t) => t.status === tab.key).length;
              const selected = activeTab === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  onClick={() => {
                    setActiveTab(tab.key);
                    if (tab.key !== 'diterbitkan') setOnlyTertunda(false);
                  }}
                  className={`inline-flex min-h-11 items-center gap-1.5 rounded-[10px] border px-3.5 text-[13px] font-semibold transition ${
                    selected
                      ? 'border-[#0b6b63] bg-[#0b6b63] text-white shadow-xs'
                      : 'border-[#cddcd9] bg-[#f2f7f5] text-[#2f423f] hover:border-[#0b6b63]/50 hover:bg-white'
                  }`}
                >
                  <span>{tab.label}</span>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${
                      selected
                        ? 'bg-[#f2a93b] text-[#10211f]'
                        : 'bg-white text-[#516360]'
                    }`}
                  >
                    {count}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {feedback && (
        <AlertBanner
          response={feedback}
          onDismiss={() => setFeedback(null)}
        />
      )}

      {/* Konten Utama: Daftar Tiket + Detail Tindak Lanjut */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Daftar Tiket */}
        <section
          aria-label="Daftar antrean tiket rujukan"
          className="space-y-2.5 lg:col-span-5"
        >
          {loadingState === 'loading' && (
            <div className="rounded-[14px] border border-[#dde5e3] bg-white p-5 text-[14px] text-[#5f6f6c]">
              Memuat antrean tiket rujukan...
            </div>
          )}

          {loadingState === 'error' && (
            <div className="rounded-[14px] border border-[#dde5e3] bg-white p-5 text-[14px] text-[#3a4a47]">
              <p>Antrean rujukan belum berhasil dimuat dari server.</p>
              <button
                type="button"
                onClick={() => loadTickets()}
                className="mt-3 inline-flex min-h-11 items-center rounded-[10px] border border-[#0b6b63] px-4 text-[13px] font-semibold text-[#0b6b63] hover:bg-[#e6f4f2]"
              >
                Coba lagi
              </button>
            </div>
          )}

          {loadingState === 'ready' && filteredTickets.length === 0 && (
            <div className="rounded-[14px] border border-[#dde5e3] bg-white p-5 text-[14px] text-[#5f6f6c]">
              Tidak ada tiket rujukan pada filter ini.
            </div>
          )}

          {loadingState === 'ready' &&
            filteredTickets.map((ticket) => {
              const isSelected = ticket.rujukan_id === selectedId;
              const statusInfo = STATUS_META[ticket.status] || STATUS_META.diterbitkan;
              const borderClass = ticket.is_tertunda
                ? isSelected
                  ? 'border-[#a31e16] bg-[#fff7f6] ring-2 ring-[#a31e16]/20'
                  : 'border-[#f0b4ae] bg-white hover:border-[#a31e16]'
                : isSelected
                  ? 'border-[#0b6b63] bg-[#e6f4f2]/70 ring-2 ring-[#0b6b63]/20'
                  : 'border-[#cddcd9] bg-white hover:border-[#0b6b63]/60';

              return (
                <button
                  key={ticket.rujukan_id}
                  type="button"
                  onClick={() => setSelectedId(ticket.rujukan_id)}
                  className={`w-full rounded-[14px] border p-4 text-left shadow-[0_1px_4px_rgba(16,33,31,0.03)] transition ${borderClass}`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-mono text-[14px] font-bold text-[#10211f]">
                        {ticket.kode_tiket}{' '}
                        <span className="font-sans font-semibold text-[#2f423f]">
                          {ticket.inisial_balita} ({ticket.umur_bulan} bln)
                        </span>
                      </p>
                      <p className="mt-0.5 text-[12px] text-[#516360]">
                        {ticket.posyandu_nama}
                      </p>
                    </div>
                    <span className="shrink-0 rounded-md bg-[#f2f7f5] px-2 py-0.5 text-[12px] font-semibold text-[#516360]">
                      {formatAgeLabel(ticket)}
                    </span>
                  </div>

                  <p className="mt-2 text-[13px] font-medium text-[#10211f]">
                    {humanizeComparisonText(ticket.alasan)}
                  </p>

                  <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
                    <span
                      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${statusInfo.badgeClass}`}
                    >
                      {statusInfo.label}
                    </span>

                    {ticket.is_tertunda && (
                      <span className="inline-flex items-center rounded-[6px] bg-[#a31e16] px-2.5 py-0.5 text-[11px] font-bold tracking-wide text-white">
                        Tertunda
                      </span>
                    )}
                  </div>
                </button>
              );
            })}
        </section>

        {/* Panel Detail Tiket & Formulir Tindak Lanjut */}
        <section
          aria-label="Detail dan tindak lanjut rujukan"
          className="rounded-[16px] border border-[#dde5e3] bg-white p-4 sm:p-5 lg:col-span-7"
        >
          {!selectedTicket ? (
            <div className="py-12 text-center text-[14px] text-[#5f6f6c]">
              Pilih tiket dari daftar di samping atau pindai QR Code untuk melihat detail dan mencatat tindak lanjut.
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#dde5e3] pb-3.5">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="font-display text-[18px] font-bold text-[#12211f]">
                      Detail {selectedTicket.kode_tiket} (inisial {selectedTicket.inisial_balita}, tanpa NIK)
                    </h2>
                    {selectedTicket.is_tertunda && (
                      <span className="inline-flex items-center rounded-[6px] bg-[#b3261e] px-2.5 py-0.5 text-[11px] font-bold text-white">
                        TERTUNDA
                      </span>
                    )}
                  </div>
                  <p className="mt-1 text-[13px] text-[#5f6f6c]">
                    {selectedTicket.posyandu_nama} &middot; {selectedTicket.posyandu_desa} &middot; Diterbitkan {formatDateTime(selectedTicket.diterbitkan_pada)}
                  </p>
                </div>

                <Link
                  to={`/bidan/balita/${selectedTicket.balita_id}/kms`}
                  className="inline-flex min-h-11 items-center rounded-[10px] border border-[#0b6b63] bg-white px-3.5 text-[13px] font-semibold text-[#0b6b63] transition hover:bg-[#e6f4f2]"
                >
                  Lihat Kurva KMS
                </Link>
              </div>

              {/* Ringkasan Antropometri Non-PII */}
              <div className="grid grid-cols-1 gap-2.5 rounded-[12px] border border-[#dde5e3] bg-[#f5f8f7] p-3.5 text-[13px] sm:grid-cols-3">
                <div>
                  <p className="text-[12px] text-[#5f6f6c]">BB / {selectedTicket.umur_bulan < 24 ? 'PB' : 'TB'}</p>
                  <p className="mt-0.5 font-semibold text-[#12211f]">
                    {selectedTicket.berat_kg} kg | {selectedTicket.tinggi_cm} cm
                  </p>
                </div>
                <div>
                  <p className="text-[12px] text-[#5f6f6c]">Umur / Status</p>
                  <p className="mt-0.5 font-semibold text-[#12211f]">
                    {selectedTicket.umur_bulan} bln &middot; {(STATUS_META[selectedTicket.status] || STATUS_META.diterbitkan).label}
                  </p>
                </div>
                <div>
                  <p className="text-[12px] text-[#5f6f6c]">Riwayat N/T</p>
                  <p className="mt-0.5 font-semibold text-[#12211f]">
                    {Array.isArray(selectedTicket.riwayat_nt) && selectedTicket.riwayat_nt.length > 0
                      ? selectedTicket.riwayat_nt.join(', ')
                      : '-'}
                  </p>
                </div>
                <div className="sm:col-span-3">
                  <p className="text-[12px] text-[#516360]">Alasan Rujukan</p>
                  <p className="mt-0.5 font-semibold text-[#10211f]">
                    {humanizeComparisonText(selectedTicket.alasan)}
                  </p>
                </div>
              </div>

              {/* Formulir Tindak Lanjut */}
              {selectedTicket.allowed_next_statuses?.length > 0 ? (
                <form onSubmit={handleSubmitFollowUp} className="space-y-3">
                  <div>
                    <label
                      htmlFor="catatan-tindak-lanjut"
                      className="mb-1.5 block text-[13px] font-semibold text-[#10211f]"
                    >
                      Catatan tindak lanjut &amp; intervensi gizi (khusus Bidan):
                    </label>
                    <textarea
                      id="catatan-tindak-lanjut"
                      rows={4}
                      value={catatan}
                      disabled={submitting}
                      onChange={(e) => setCatatan(e.target.value)}
                      placeholder="Tuliskan hasil pemeriksaan klinis dan rencana intervensi gizi..."
                      className="block w-full rounded-[12px] border border-[#cddcd9] bg-white px-3.5 py-2.5 text-base text-[#10211f] placeholder:text-[#516360]/75 focus:border-[#0b6b63] focus:ring-2 focus:ring-[#0b6b63]/20 focus:outline-none disabled:bg-[#f2f7f5]"
                    />
                  </div>

                  <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
                    <div className="flex-1">
                      <label
                        htmlFor="status-rujukan-baru"
                        className="mb-1.5 block text-[13px] font-semibold text-[#10211f]"
                      >
                        Status baru:
                      </label>
                      <select
                        id="status-rujukan-baru"
                        value={nextStatus}
                        disabled={submitting}
                        onChange={(e) => setNextStatus(e.target.value)}
                        className="min-h-12 w-full rounded-[12px] border border-[#cddcd9] bg-white px-3 text-base font-medium text-[#10211f] focus:border-[#0b6b63] focus:ring-2 focus:ring-[#0b6b63]/20 focus:outline-none disabled:bg-[#f2f7f5]"
                      >
                        {selectedTicket.allowed_next_statuses.map((st) => (
                          <option key={st} value={st}>
                            {(STATUS_META[st] || { label: st }).label}
                          </option>
                        ))}
                      </select>
                    </div>

                    <button
                      type="submit"
                      disabled={submitting}
                      className="inline-flex min-h-12 items-center justify-center rounded-[12px] bg-[#0b6b63] px-6 text-[14px] font-bold text-white transition hover:bg-[#0f8077] disabled:opacity-60 sm:w-auto"
                    >
                      {submitting ? 'Menyimpan...' : 'Simpan tindak lanjut'}
                    </button>
                  </div>
                </form>
              ) : (
                <AlertBanner
                  response={createLocalMeta({
                    success: true,
                    level: 'info',
                    code: 'REFERRAL_FINAL_STATUS',
                    message: `Tiket ini sudah berada pada status final (${(STATUS_META[selectedTicket.status] || { label: selectedTicket.status }).label}) dan tidak dapat diubah kembali.`,
                  })}
                />
              )}

              <p className="text-[12px] font-medium text-[#b3261e]">
                Hanya akun bidan pembina dapat mengisi &amp; menutup tiket (RBAC + log audit append-only).
              </p>

              {/* Riwayat Tindak Lanjut */}
              <div className="space-y-2 border-t border-[#dde5e3] pt-3.5">
                <h3 className="text-[13px] font-bold text-[#12211f]">
                  Riwayat tindak lanjut ({selectedTicket.tindak_lanjut?.length || 0})
                </h3>
                {(!selectedTicket.tindak_lanjut || selectedTicket.tindak_lanjut.length === 0) ? (
                  <p className="rounded-[10px] bg-[#f5f8f7] px-3.5 py-2.5 text-[13px] text-[#5f6f6c]">
                    Belum ada catatan tindak lanjut untuk tiket ini.
                  </p>
                ) : (
                  <ol className="space-y-2">
                    {selectedTicket.tindak_lanjut.map((tl) => {
                      const info = STATUS_META[tl.status_baru] || STATUS_META.diterbitkan;
                      return (
                        <li
                          key={tl.tindak_lanjut_id}
                          className="rounded-[10px] border border-[#dde5e3] bg-[#f5f8f7] px-3.5 py-2.5 text-[13px]"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span
                              className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-semibold ${info.badgeClass}`}
                            >
                              {info.label}
                            </span>
                            <span className="text-[11px] text-[#5f6f6c]">
                              {tl.dicatat_oleh_nama || 'Bidan Pembina'} &middot; {formatDateTime(tl.dicatat_pada)}
                            </span>
                          </div>
                          <p className="mt-1.5 text-[#12211f]">{tl.catatan}</p>
                        </li>
                      );
                    })}
                  </ol>
                )}
              </div>
            </div>
          )}
        </section>
      </div>

      {/* Tautan Cepat sesuai Wireframe 5.3 */}
      <nav aria-label="Menu cepat bidan desa" className="grid grid-cols-3 gap-2.5">
        <Link
          to="/bidan/skdn"
          className="inline-flex min-h-11 items-center justify-center rounded-[12px] border border-[#dde5e3] bg-white px-3 text-[13px] font-semibold text-[#0b6b63] transition hover:border-[#0b6b63] hover:bg-[#e6f4f2]"
        >
          Rekap SKDN
        </Link>
        <Link
          to="/bidan/kader"
          className="inline-flex min-h-11 items-center justify-center rounded-[12px] border border-[#dde5e3] bg-white px-3 text-[13px] font-semibold text-[#0b6b63] transition hover:border-[#0b6b63] hover:bg-[#e6f4f2]"
        >
          Akun Kader
        </Link>
        <Link
          to="/bidan/audit"
          className="inline-flex min-h-11 items-center justify-center rounded-[12px] border border-[#dde5e3] bg-white px-3 text-[13px] font-semibold text-[#0b6b63] transition hover:border-[#0b6b63] hover:bg-[#e6f4f2]"
        >
          Jejak Audit
        </Link>
      </nav>

      <QrScannerModal
        isOpen={scannerOpen}
        onClose={() => setScannerOpen(false)}
        onTicketDetected={handleQrDetected}
      />
    </div>
  );
}
