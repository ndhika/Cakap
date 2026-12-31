import { useCallback, useEffect, useState } from 'react';
import iconCheckNormal from '../assets/figma/icon-check-normal.svg';
import iconLockInfo from '../assets/figma/icon-lock-info.svg';
import AlertBanner from '../components/AlertBanner.jsx';
import { apiRequest, createLocalMeta } from '../services/api.js';
import { normalizeApiError } from '../services/auth.js';

const AKSI_OPTIONS = [
  { value: '', label: 'Semua aksi' },
  { value: 'kelola_akun', label: 'Kelola akun kader' },
  { value: 'ubah_status_rujukan', label: 'Ubah status rujukan' },
  { value: 'koreksi_timbang', label: 'Koreksi penimbangan' },
  { value: 'ekspor_rekap_skdn', label: 'Ekspor rekap SKDN' },
  { value: 'login_akun_nonaktif', label: 'Login akun nonaktif' },
  { value: 'login_gagal_beruntun', label: 'Login gagal beruntun' },
];

const AKSI_LABEL_MAP = Object.fromEntries(
  AKSI_OPTIONS.filter((o) => o.value).map((o) => [o.value, o.label]),
);

const INITIAL_NEW_KADER = {
  username: '',
  nama: '',
  posyandu_id: '',
  password: '',
};

const INITIAL_FILTERS = {
  jenis_aksi: '',
  dari: '',
  sampai: '',
};

const INPUT_CLASS =
  'block min-h-[44px] w-full rounded-[10px] border border-[#dde5e3] bg-white px-3 text-base text-[#12211f] placeholder:text-[#5f6f6c]/75 transition focus:border-[#0b6b63] focus:ring-2 focus:ring-[#0b6b63]/20 focus:outline-none disabled:bg-[#f5f8f7]';

function formatWaktu(iso) {
  if (!iso) return 'Belum pernah';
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
    return iso;
  }
}

export default function BidanKelolaPage({ initialTab = 'kader' }) {
  const [activeTab, setActiveTab] = useState(initialTab);

  // State Tab Akun Kader
  const [kaderList, setKaderList] = useState([]);
  const [posyanduList, setPosyanduList] = useState([]);
  const [kaderState, setKaderState] = useState('loading');
  const [kaderFeedback, setKaderFeedback] = useState(null);
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [newKader, setNewKader] = useState(INITIAL_NEW_KADER);
  const [submittingCreate, setSubmittingCreate] = useState(false);
  const [busyKaderId, setBusyKaderId] = useState(null);
  const [moveDrafts, setMoveDrafts] = useState({});
  const [confirmDeactivateId, setConfirmDeactivateId] = useState(null);

  // State Tab Jejak Audit
  const [auditList, setAuditList] = useState([]);
  const [pagination, setPagination] = useState({
    current_page: 1,
    per_page: 25,
    total: 0,
    last_page: 1,
  });
  const [auditState, setAuditState] = useState('loading');
  const [auditFeedback, setAuditFeedback] = useState(null);
  const [filterDraft, setFilterDraft] = useState(INITIAL_FILTERS);
  const [appliedFilters, setAppliedFilters] = useState(INITIAL_FILTERS);
  const [auditPage, setAuditPage] = useState(1);

  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab]);

  const loadKader = useCallback(async () => {
    setKaderState('loading');
    try {
      const res = await apiRequest('/kader', { method: 'GET' });
      const rows = res?.data?.kader || [];
      const posyandu = res?.data?.posyandu || [];
      setKaderList(rows);
      setPosyanduList(posyandu);
      setMoveDrafts(
        Object.fromEntries(rows.map((k) => [k.pengguna_id, String(k.posyandu_id)])),
      );
      setNewKader((prev) =>
        prev.posyandu_id || posyandu.length === 0
          ? prev
          : { ...prev, posyandu_id: String(posyandu[0].posyandu_id) },
      );
      setKaderState('ready');
    } catch (err) {
      setKaderFeedback(normalizeApiError(err));
      setKaderState('error');
    }
  }, []);

  const loadAudit = useCallback(async (filters, page) => {
    setAuditState('loading');
    setAuditFeedback(null);
    try {
      const params = new URLSearchParams();
      params.set('page', String(page));
      params.set('per_page', '25');
      if (filters.jenis_aksi) params.set('jenis_aksi', filters.jenis_aksi);
      if (filters.dari) params.set('dari', filters.dari);
      if (filters.sampai) params.set('sampai', filters.sampai);

      const res = await apiRequest(`/audit?${params.toString()}`, {
        method: 'GET',
      });
      setAuditList(Array.isArray(res?.data) ? res.data : []);
      if (res?.meta?.pagination) {
        setPagination(res.meta.pagination);
      }
      setAuditState('ready');
    } catch (err) {
      setAuditFeedback(normalizeApiError(err));
      setAuditState('error');
    }
  }, []);

  useEffect(() => {
    loadKader();
  }, [loadKader]);

  useEffect(() => {
    loadAudit(appliedFilters, auditPage);
  }, [appliedFilters, auditPage, loadAudit]);

  async function handleCreateKader(event) {
    event.preventDefault();
    setKaderFeedback(null);

    if (newKader.password.length < 8) {
      setKaderFeedback(
        createLocalMeta({
          success: false,
          level: 'error',
          code: 'VALIDATION_ERROR',
          message: 'Kata sandi kader baru minimal 8 karakter.',
        }),
      );
      return;
    }

    setSubmittingCreate(true);
    try {
      const res = await apiRequest('/kader', {
        method: 'POST',
        body: JSON.stringify({
          username: newKader.username.trim(),
          nama: newKader.nama.trim(),
          password: newKader.password,
          posyandu_id: Number(newKader.posyandu_id),
        }),
      });
      setKaderFeedback(res);
      setNewKader({
        ...INITIAL_NEW_KADER,
        posyandu_id: posyanduList[0] ? String(posyanduList[0].posyandu_id) : '',
      });
      setShowCreateForm(false);
      await Promise.all([loadKader(), loadAudit(appliedFilters, 1)]);
    } catch (err) {
      setKaderFeedback(normalizeApiError(err));
    } finally {
      setSubmittingCreate(false);
    }
  }

  async function handleMovePosyandu(kader) {
    const nextPosyanduId = Number(moveDrafts[kader.pengguna_id]);
    if (!nextPosyanduId || nextPosyanduId === kader.posyandu_id) return;

    setBusyKaderId(kader.pengguna_id);
    setKaderFeedback(null);
    try {
      const res = await apiRequest(`/kader/${kader.pengguna_id}`, {
        method: 'PATCH',
        body: JSON.stringify({ posyandu_id: nextPosyanduId }),
      });
      setKaderFeedback(res);
      await Promise.all([loadKader(), loadAudit(appliedFilters, 1)]);
    } catch (err) {
      setKaderFeedback(normalizeApiError(err));
    } finally {
      setBusyKaderId(null);
    }
  }

  async function handleToggleAktif(kader, nextAktif) {
    setBusyKaderId(kader.pengguna_id);
    setKaderFeedback(null);
    try {
      const res = await apiRequest(`/kader/${kader.pengguna_id}`, {
        method: 'PATCH',
        body: JSON.stringify({ aktif: nextAktif }),
      });
      setKaderFeedback(res);
      setConfirmDeactivateId(null);
      await Promise.all([loadKader(), loadAudit(appliedFilters, 1)]);
    } catch (err) {
      setKaderFeedback(normalizeApiError(err));
    } finally {
      setBusyKaderId(null);
    }
  }

  function handleApplyAuditFilter(event) {
    event.preventDefault();
    setAuditPage(1);
    setAppliedFilters({ ...filterDraft });
  }

  function handleResetAuditFilter() {
    setFilterDraft(INITIAL_FILTERS);
    setAuditPage(1);
    setAppliedFilters(INITIAL_FILTERS);
  }

  return (
    <div className="space-y-4">
      {/* Tab switcher Akun Kader & Jejak Audit */}
      <div
        role="tablist"
        aria-label="Pengelolaan akun dan audit"
        className="inline-grid w-full grid-cols-2 gap-1.5 rounded-[14px] border border-[#cddcd9] bg-white p-1.5 shadow-[0_2px_8px_rgba(16,33,31,0.04)] sm:w-auto"
      >
        {[
          ['kader', `Akun kader (${kaderList.length})`],
          ['audit', 'Jejak audit'],
        ].map(([tabKey, label]) => {
          const selected = activeTab === tabKey;
          return (
            <button
              key={tabKey}
              type="button"
              role="tab"
              aria-selected={selected}
              onClick={() => setActiveTab(tabKey)}
              className={`min-h-11 rounded-[10px] px-4 text-[14px] font-semibold transition ${
                selected
                  ? 'bg-[#0b6b63] text-white shadow-xs'
                  : 'text-[#516360] hover:bg-[#e6f4f2] hover:text-[#10211f]'
              }`}
            >
              {label}
            </button>
          );
        })}
      </div>

      {activeTab === 'kader' && (
        <section
          role="tabpanel"
          aria-label="Daftar akun kader"
          className="space-y-4 rounded-[16px] border border-[#dde5e3] bg-white p-4 sm:p-6"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-[18px] font-bold text-[#12211f]">
                Akun kader posyandu binaan
              </h2>
              <p className="mt-0.5 text-[13px] text-[#5f6f6c]">
                Buat akun baru, pindahkan penugasan posyandu, atau nonaktifkan
                akses kader secara langsung.
              </p>
            </div>

            <button
              type="button"
              onClick={() => {
                setShowCreateForm((prev) => !prev);
                setKaderFeedback(null);
              }}
              className="inline-flex min-h-11 items-center justify-center rounded-[12px] bg-[#0b6b63] px-4 text-[14px] font-semibold text-white transition hover:bg-[#0f8077]"
            >
              {showCreateForm ? 'Tutup formulir' : '+ Buat akun kader'}
            </button>
          </div>

          {kaderFeedback && (
            <AlertBanner
              response={kaderFeedback}
              onDismiss={() => setKaderFeedback(null)}
            />
          )}

          {showCreateForm && (
            <form
              onSubmit={handleCreateKader}
              className="space-y-4 rounded-[14px] border border-[#cce9e5] bg-[#f5f8f7] p-4"
            >
              <h3 className="font-display text-[15px] font-bold text-[#12211f]">
                Buat akun kader baru
              </h3>

              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <div>
                  <label
                    htmlFor="kader-username"
                    className="mb-1.5 block text-[13px] font-semibold text-[#3a4a47]"
                  >
                    Username <span className="text-[#b3261e]">*</span>
                  </label>
                  <input
                    id="kader-username"
                    name="username"
                    type="text"
                    required
                    minLength={3}
                    maxLength={40}
                    value={newKader.username}
                    onChange={(e) =>
                      setNewKader((prev) => ({ ...prev, username: e.target.value }))
                    }
                    disabled={submittingCreate}
                    placeholder="Huruf, angka, titik, atau garis bawah"
                    className={INPUT_CLASS}
                  />
                </div>

                <div>
                  <label
                    htmlFor="kader-nama"
                    className="mb-1.5 block text-[13px] font-semibold text-[#3a4a47]"
                  >
                    Nama lengkap <span className="text-[#b3261e]">*</span>
                  </label>
                  <input
                    id="kader-nama"
                    name="nama"
                    type="text"
                    required
                    maxLength={80}
                    value={newKader.nama}
                    onChange={(e) =>
                      setNewKader((prev) => ({ ...prev, nama: e.target.value }))
                    }
                    disabled={submittingCreate}
                    placeholder="Nama kader posyandu"
                    className={INPUT_CLASS}
                  />
                </div>

                <div>
                  <label
                    htmlFor="kader-posyandu"
                    className="mb-1.5 block text-[13px] font-semibold text-[#3a4a47]"
                  >
                    Posyandu binaan <span className="text-[#b3261e]">*</span>
                  </label>
                  <select
                    id="kader-posyandu"
                    name="posyandu_id"
                    required
                    value={newKader.posyandu_id}
                    onChange={(e) =>
                      setNewKader((prev) => ({
                        ...prev,
                        posyandu_id: e.target.value,
                      }))
                    }
                    disabled={submittingCreate || posyanduList.length === 0}
                    className={INPUT_CLASS}
                  >
                    {posyanduList.map((pos) => (
                      <option key={pos.posyandu_id} value={pos.posyandu_id}>
                        {pos.nama} ({pos.desa})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="kader-password"
                    className="mb-1.5 block text-[13px] font-semibold text-[#3a4a47]"
                  >
                    Kata sandi awal <span className="text-[#b3261e]">*</span>
                  </label>
                  <input
                    id="kader-password"
                    name="password"
                    type="password"
                    required
                    minLength={8}
                    value={newKader.password}
                    onChange={(e) =>
                      setNewKader((prev) => ({ ...prev, password: e.target.value }))
                    }
                    disabled={submittingCreate}
                    placeholder="Minimal 8 karakter"
                    className={INPUT_CLASS}
                  />
                </div>
              </div>

              <div className="flex flex-wrap justify-end gap-2">
                <button
                  type="button"
                  disabled={submittingCreate}
                  onClick={() => setShowCreateForm(false)}
                  className="inline-flex min-h-11 items-center justify-center rounded-[10px] border border-[#dde5e3] bg-white px-4 text-[14px] font-semibold text-[#3a4a47] hover:border-[#0b6b63]"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={submittingCreate}
                  className="inline-flex min-h-11 items-center justify-center rounded-[10px] bg-[#0b6b63] px-5 text-[14px] font-semibold text-white transition hover:bg-[#0f8077] disabled:opacity-60"
                >
                  {submittingCreate ? 'Menyimpan...' : 'Simpan akun kader'}
                </button>
              </div>
            </form>
          )}

          {kaderState === 'loading' && (
            <p className="rounded-[12px] border border-[#dde5e3] bg-[#f5f8f7] px-4 py-4 text-[14px] text-[#5f6f6c]">
              Memuat daftar akun kader binaan...
            </p>
          )}

          {kaderState === 'error' && (
            <div className="rounded-[12px] border border-[#dde5e3] bg-[#f5f8f7] px-4 py-4 text-[14px] text-[#3a4a47]">
              <p>Daftar kader belum berhasil dimuat dari server.</p>
              <button
                type="button"
                onClick={loadKader}
                className="mt-3 inline-flex min-h-11 items-center rounded-[10px] border border-[#0b6b63] bg-white px-4 text-[13px] font-semibold text-[#0b6b63] hover:bg-[#e6f4f2]"
              >
                Muat ulang
              </button>
            </div>
          )}

          {kaderState === 'ready' && kaderList.length === 0 && (
            <div className="rounded-[12px] border border-[#dde5e3] bg-[#f5f8f7] px-4 py-5 text-[14px] text-[#3a4a47]">
              <p className="font-semibold text-[#12211f]">
                Belum ada akun kader pada posyandu binaan Anda.
              </p>
              <p className="mt-1 text-[13px] text-[#5f6f6c]">
                Tambahkan akun kader pertama agar petugas posyandu dapat masuk
                dan mencatat penimbangan.
              </p>
            </div>
          )}

          {kaderState === 'ready' && kaderList.length > 0 && (
            <>
              {/* Tabel Desktop/Tablet */}
              <div className="hidden overflow-x-auto md:block">
                <table className="w-full border-collapse text-left text-[14px]">
                  <thead>
                    <tr className="bg-[#e6f4f2] text-[12px] font-semibold tracking-wide text-[#3a4a47] uppercase">
                      <th className="rounded-l-[10px] px-4 py-3">Nama</th>
                      <th className="px-4 py-3">Posyandu</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3">Terakhir masuk</th>
                      <th className="rounded-r-[10px] px-4 py-3 text-right">
                        Aksi
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#dde5e3]">
                    {kaderList.map((kader) => {
                      const isBusy = busyKaderId === kader.pengguna_id;
                      const draftPosyandu =
                        moveDrafts[kader.pengguna_id] ?? String(kader.posyandu_id);
                      const posyanduChanged =
                        Number(draftPosyandu) !== kader.posyandu_id;
                      const askingConfirm =
                        confirmDeactivateId === kader.pengguna_id;

                      return (
                        <tr key={kader.pengguna_id} className="align-middle">
                          <td className="px-4 py-3.5">
                            <p className="font-semibold text-[#12211f]">
                              {kader.nama}
                            </p>
                            <p className="text-[12px] text-[#5f6f6c]">
                              @{kader.username}
                            </p>
                          </td>

                          <td className="px-4 py-3.5">
                            <div className="flex items-center gap-2">
                              <select
                                id={`desktop-posyandu-${kader.pengguna_id}`}
                                name={`desktop_posyandu_${kader.pengguna_id}`}
                                aria-label={`Posyandu untuk ${kader.nama}`}
                                value={draftPosyandu}
                                disabled={isBusy}
                                onChange={(e) =>
                                  setMoveDrafts((prev) => ({
                                    ...prev,
                                    [kader.pengguna_id]: e.target.value,
                                  }))
                                }
                                className="min-h-10 rounded-[8px] border border-[#dde5e3] bg-white px-2.5 text-[13px] text-[#12211f]"
                              >
                                {posyanduList.map((pos) => (
                                  <option
                                    key={pos.posyandu_id}
                                    value={pos.posyandu_id}
                                  >
                                    {pos.nama}
                                  </option>
                                ))}
                              </select>
                              {posyanduChanged && (
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => handleMovePosyandu(kader)}
                                  className="inline-flex min-h-10 items-center rounded-[8px] bg-[#0b6b63] px-3 text-[12px] font-semibold text-white hover:bg-[#0f8077] disabled:opacity-60"
                                >
                                  Pindah
                                </button>
                              )}
                            </div>
                          </td>

                          <td className="px-4 py-3.5">
                            {kader.aktif ? (
                              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#e3f4ea] px-2.5 py-1 text-[12px] font-semibold text-[#1e7b46]">
                                <img
                                  src={iconCheckNormal}
                                  alt=""
                                  width="14"
                                  height="14"
                                  className="h-3.5 w-3.5"
                                />
                                Aktif
                              </span>
                            ) : (
                              <span className="inline-flex items-center rounded-full bg-[#f5f8f7] px-2.5 py-1 text-[12px] font-semibold text-[#5f6f6c] ring-1 ring-[#dde5e3]">
                                Nonaktif
                              </span>
                            )}
                          </td>

                          <td className="px-4 py-3.5 text-[13px] text-[#5f6f6c]">
                            {formatWaktu(kader.terakhir_masuk)}
                          </td>

                          <td className="px-4 py-3.5 text-right">
                            {askingConfirm ? (
                              <div className="inline-flex flex-wrap items-center justify-end gap-2">
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => handleToggleAktif(kader, false)}
                                  className="inline-flex min-h-10 items-center rounded-[10px] bg-[#b3261e] px-3 text-[12px] font-semibold text-white hover:bg-[#931f18] disabled:opacity-60"
                                >
                                  Cabut akses
                                </button>
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => setConfirmDeactivateId(null)}
                                  className="inline-flex min-h-10 items-center rounded-[10px] border border-[#dde5e3] bg-white px-3 text-[12px] font-semibold text-[#3a4a47]"
                                >
                                  Batal
                                </button>
                              </div>
                            ) : kader.aktif ? (
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() =>
                                  setConfirmDeactivateId(kader.pengguna_id)
                                }
                                className="inline-flex min-h-10 items-center justify-center rounded-[10px] border-[1.5px] border-[#0b6b63] bg-white px-4 text-[13px] font-semibold text-[#0b6b63] transition hover:bg-[#e6f4f2] disabled:opacity-60"
                              >
                                Nonaktifkan
                              </button>
                            ) : (
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => handleToggleAktif(kader, true)}
                                className="inline-flex min-h-10 items-center justify-center rounded-[10px] border-[1.5px] border-[#0b6b63] bg-white px-4 text-[13px] font-semibold text-[#0b6b63] transition hover:bg-[#e6f4f2] disabled:opacity-60"
                              >
                                Aktifkan
                              </button>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Daftar Kartu Mobile (< md) */}
              <div className="space-y-3 md:hidden">
                {kaderList.map((kader) => {
                  const isBusy = busyKaderId === kader.pengguna_id;
                  const draftPosyandu =
                    moveDrafts[kader.pengguna_id] ?? String(kader.posyandu_id);
                  const posyanduChanged =
                    Number(draftPosyandu) !== kader.posyandu_id;
                  const askingConfirm =
                    confirmDeactivateId === kader.pengguna_id;

                  return (
                    <article
                      key={kader.pengguna_id}
                      className="space-y-3 rounded-[14px] border border-[#dde5e3] bg-[#f5f8f7] p-4"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <h3 className="truncate text-[15px] font-bold text-[#12211f]">
                            {kader.nama}
                          </h3>
                          <p className="text-[12px] text-[#5f6f6c]">
                            @{kader.username} &middot;{' '}
                            {formatWaktu(kader.terakhir_masuk)}
                          </p>
                        </div>
                        <span
                          className={`shrink-0 rounded-full px-2.5 py-1 text-[12px] font-semibold ${
                            kader.aktif
                              ? 'bg-[#e3f4ea] text-[#1e7b46]'
                              : 'bg-white text-[#5f6f6c] ring-1 ring-[#dde5e3]'
                          }`}
                        >
                          {kader.aktif ? 'Aktif' : 'Nonaktif'}
                        </span>
                      </div>

                      <div className="flex items-center gap-2">
                        <select
                          id={`mobile-posyandu-${kader.pengguna_id}`}
                          name={`mobile_posyandu_${kader.pengguna_id}`}
                          aria-label={`Posyandu untuk ${kader.nama}`}
                          value={draftPosyandu}
                          disabled={isBusy}
                          onChange={(e) =>
                            setMoveDrafts((prev) => ({
                              ...prev,
                              [kader.pengguna_id]: e.target.value,
                            }))
                          }
                          className="min-h-11 flex-1 rounded-[10px] border border-[#dde5e3] bg-white px-3 text-base text-[#12211f]"
                        >
                          {posyanduList.map((pos) => (
                            <option
                              key={pos.posyandu_id}
                              value={pos.posyandu_id}
                            >
                              {pos.nama}
                            </option>
                          ))}
                        </select>
                        {posyanduChanged && (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleMovePosyandu(kader)}
                            className="inline-flex min-h-11 shrink-0 items-center rounded-[10px] bg-[#0b6b63] px-3.5 text-[13px] font-semibold text-white"
                          >
                            Pindah
                          </button>
                        )}
                      </div>

                      {askingConfirm ? (
                        <div className="flex gap-2">
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleToggleAktif(kader, false)}
                            className="inline-flex min-h-11 flex-1 items-center justify-center rounded-[10px] bg-[#b3261e] px-3 text-[13px] font-semibold text-white"
                          >
                            Ya, nonaktifkan
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => setConfirmDeactivateId(null)}
                            className="inline-flex min-h-11 flex-1 items-center justify-center rounded-[10px] border border-[#dde5e3] bg-white px-3 text-[13px] font-semibold text-[#3a4a47]"
                          >
                            Batal
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() =>
                            kader.aktif
                              ? setConfirmDeactivateId(kader.pengguna_id)
                              : handleToggleAktif(kader, true)
                          }
                          className="inline-flex min-h-11 w-full items-center justify-center rounded-[10px] border-[1.5px] border-[#0b6b63] bg-white px-4 text-[14px] font-semibold text-[#0b6b63]"
                        >
                          {kader.aktif ? 'Nonaktifkan akun' : 'Aktifkan akun'}
                        </button>
                      )}
                    </article>
                  );
                })}
              </div>
            </>
          )}
        </section>
      )}

      {activeTab === 'audit' && (
        <section
          role="tabpanel"
          aria-label="Daftar jejak audit"
          className="space-y-4 rounded-[16px] border border-[#dde5e3] bg-white p-4 sm:p-6"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2.5">
              <h2 className="font-display text-[18px] font-bold text-[#12211f]">
                Jejak audit
              </h2>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#e6f4f2] px-2.5 py-1 text-[12px] font-semibold text-[#3a4a47]">
                <img
                  src={iconLockInfo}
                  alt=""
                  width="14"
                  height="14"
                  className="h-3.5 w-3.5"
                />
                Hanya-baca
              </span>
            </div>
            <p className="text-[13px] text-[#5f6f6c]">
              Total {pagination.total} catatan perubahan penting (bebas NIK)
            </p>
          </div>

          <form
            onSubmit={handleApplyAuditFilter}
            className="grid grid-cols-1 gap-3 rounded-[14px] border border-[#dde5e3] bg-[#f5f8f7] p-3.5 sm:grid-cols-2 lg:grid-cols-4"
          >
            <div>
              <label
                htmlFor="filter-aksi"
                className="mb-1 block text-[12px] font-semibold text-[#3a4a47]"
              >
                Jenis aksi
              </label>
              <select
                id="filter-aksi"
                name="jenis_aksi"
                value={filterDraft.jenis_aksi}
                onChange={(e) =>
                  setFilterDraft((prev) => ({
                    ...prev,
                    jenis_aksi: e.target.value,
                  }))
                }
                className={INPUT_CLASS}
              >
                {AKSI_OPTIONS.map((opt) => (
                  <option key={opt.value || 'all'} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="filter-dari"
                className="mb-1 block text-[12px] font-semibold text-[#3a4a47]"
              >
                Dari tanggal
              </label>
              <input
                id="filter-dari"
                name="dari"
                type="date"
                value={filterDraft.dari}
                onChange={(e) =>
                  setFilterDraft((prev) => ({ ...prev, dari: e.target.value }))
                }
                className={INPUT_CLASS}
              />
            </div>

            <div>
              <label
                htmlFor="filter-sampai"
                className="mb-1 block text-[12px] font-semibold text-[#3a4a47]"
              >
                Sampai tanggal
              </label>
              <input
                id="filter-sampai"
                name="sampai"
                type="date"
                value={filterDraft.sampai}
                onChange={(e) =>
                  setFilterDraft((prev) => ({ ...prev, sampai: e.target.value }))
                }
                className={INPUT_CLASS}
              />
            </div>

            <div className="flex items-end gap-2">
              <button
                type="submit"
                className="inline-flex min-h-[44px] flex-1 items-center justify-center rounded-[10px] bg-[#0b6b63] px-4 text-[14px] font-semibold text-white transition hover:bg-[#0f8077]"
              >
                Terapkan
              </button>
              <button
                type="button"
                onClick={handleResetAuditFilter}
                className="inline-flex min-h-[44px] items-center justify-center rounded-[10px] border border-[#dde5e3] bg-white px-3.5 text-[13px] font-semibold text-[#3a4a47] hover:border-[#0b6b63]"
              >
                Reset
              </button>
            </div>
          </form>

          {auditFeedback && (
            <AlertBanner
              response={auditFeedback}
              onDismiss={() => setAuditFeedback(null)}
            />
          )}

          {auditState === 'loading' && (
            <p className="rounded-[12px] border border-[#dde5e3] bg-[#f5f8f7] px-4 py-4 text-[14px] text-[#5f6f6c]">
              Memuat catatan jejak audit...
            </p>
          )}

          {auditState === 'error' && (
            <div className="rounded-[12px] border border-[#dde5e3] bg-[#f5f8f7] px-4 py-4 text-[14px] text-[#3a4a47]">
              <p>Catatan jejak audit tidak dapat dimuat saat ini.</p>
              <button
                type="button"
                onClick={() => loadAudit(appliedFilters, auditPage)}
                className="mt-3 inline-flex min-h-11 items-center rounded-[10px] border border-[#0b6b63] bg-white px-4 text-[13px] font-semibold text-[#0b6b63]"
              >
                Coba lagi
              </button>
            </div>
          )}

          {auditState === 'ready' && auditList.length === 0 && (
            <div className="rounded-[12px] border border-[#dde5e3] bg-[#f5f8f7] px-4 py-5 text-[14px] text-[#3a4a47]">
              <p className="font-semibold text-[#12211f]">
                Tidak ada catatan audit yang cocok dengan filter ini.
              </p>
              <p className="mt-1 text-[13px] text-[#5f6f6c]">
                Ubah jenis aksi atau rentang tanggal untuk melihat riwayat
                aktivitas lainnya.
              </p>
            </div>
          )}

          {auditState === 'ready' && auditList.length > 0 && (
            <>
              <div className="hidden overflow-x-auto md:block">
                <table className="w-full border-collapse text-left text-[13px]">
                  <thead>
                    <tr className="bg-[#e6f4f2] text-[12px] font-semibold tracking-wide text-[#3a4a47] uppercase">
                      <th className="rounded-l-[10px] px-4 py-3">Waktu</th>
                      <th className="px-4 py-3">Aktor</th>
                      <th className="px-4 py-3">Aksi</th>
                      <th className="px-4 py-3">Objek</th>
                      <th className="rounded-r-[10px] px-4 py-3">Detail</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#dde5e3]">
                    {auditList.map((row) => (
                      <tr key={row.audit_id} className="align-top">
                        <td className="px-4 py-3 whitespace-nowrap text-[#5f6f6c]">
                          {formatWaktu(row.waktu)}
                        </td>
                        <td className="px-4 py-3">
                          <p className="font-semibold text-[#12211f]">
                            {row.aktor_nama || row.aktor_username || `ID #${row.pengguna_id}`}
                          </p>
                          {row.aktor_username && (
                            <p className="text-[12px] text-[#5f6f6c]">
                              @{row.aktor_username}
                            </p>
                          )}
                        </td>
                        <td className="px-4 py-3">
                          <span className="inline-block rounded-full bg-[#e6f4f2] px-2.5 py-0.5 text-[12px] font-semibold text-[#0b6b63]">
                            {AKSI_LABEL_MAP[row.jenis_aksi] || row.jenis_aksi}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-[#3a4a47]">
                          <span className="font-medium">{row.jenis_objek}</span>
                          <span className="block max-w-[140px] truncate text-[12px] text-[#5f6f6c]">
                            {row.objek_id}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-[#12211f]">
                          {row.detail || '-'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="space-y-2.5 md:hidden">
                {auditList.map((row) => (
                  <article
                    key={row.audit_id}
                    className="space-y-1.5 rounded-[12px] border border-[#dde5e3] bg-[#f5f8f7] p-3.5 text-[13px]"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="rounded-full bg-[#e6f4f2] px-2.5 py-0.5 text-[12px] font-semibold text-[#0b6b63]">
                        {AKSI_LABEL_MAP[row.jenis_aksi] || row.jenis_aksi}
                      </span>
                      <span className="text-[12px] text-[#5f6f6c]">
                        {formatWaktu(row.waktu)}
                      </span>
                    </div>
                    <p className="font-semibold text-[#12211f]">
                      {row.aktor_nama || row.aktor_username || `ID #${row.pengguna_id}`}{' '}
                      <span className="font-normal text-[#5f6f6c]">
                        ({row.jenis_objek})
                      </span>
                    </p>
                    {row.detail && (
                      <p className="text-[#3a4a47]">{row.detail}</p>
                    )}
                  </article>
                ))}
              </div>

              {/* Paginasi */}
              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#dde5e3] pt-4 text-[13px] text-[#5f6f6c]">
                <span>
                  Halaman {pagination.current_page} dari {pagination.last_page}{' '}
                  ({pagination.total} catatan)
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={pagination.current_page <= 1}
                    onClick={() => setAuditPage((p) => Math.max(1, p - 1))}
                    className="inline-flex min-h-11 items-center rounded-[10px] border border-[#dde5e3] bg-white px-4 font-semibold text-[#3a4a47] hover:border-[#0b6b63] disabled:opacity-50"
                  >
                    Sebelumnya
                  </button>
                  <button
                    type="button"
                    disabled={pagination.current_page >= pagination.last_page}
                    onClick={() =>
                      setAuditPage((p) => Math.min(pagination.last_page, p + 1))
                    }
                    className="inline-flex min-h-11 items-center rounded-[10px] border border-[#dde5e3] bg-white px-4 font-semibold text-[#3a4a47] hover:border-[#0b6b63] disabled:opacity-50"
                  >
                    Berikutnya
                  </button>
                </div>
              </div>
            </>
          )}
        </section>
      )}
    </div>
  );
}
