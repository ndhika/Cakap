import TiketRujukanModal from '../components/TiketRujukanModal.jsx';
import { issueRujukanTicket } from '../db/rujukanRepository.js';
import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  getDaftarBalita,
  getDefaultPosisiUkur,
  simpanPenimbanganOffline,
} from '../db/penimbanganRepository';
import { getPendingQueueCount } from '../db/dexie';
import { hitungUmurBulan } from '../engine/antropometri';
import { subscribeSyncState } from '../services/syncWorker.js';

const INPUT_CLASS =
  'w-full rounded-2xl border border-slate-200 bg-white px-4 py-3 text-[15px] text-slate-900 shadow-[0_1px_2px_rgba(0,0,0,0.03)] placeholder:text-slate-400 focus:border-[#0d635d] focus:outline-none focus:ring-2 focus:ring-[#0d635d]/15';

const POSISI_OPTIONS = [
  ['terlentang', 'Terlentang (<24 bln)'],
  ['berdiri', 'Berdiri (≥24 bln)'],
];

const NAIK_BADGE_CLASS = {
  N: 'bg-emerald-100 text-emerald-800',
  T: 'bg-rose-100 text-rose-800',
  BELUM: 'bg-slate-100 text-slate-700',
};

function getTodayIsoDate() {
  return new Date().toLocaleDateString('en-CA');
}

function formatZScore(val) {
  if (val === null || val === undefined) return '—';
  const num = Number(val);
  return num > 0 ? `+${num.toFixed(2)}` : num.toFixed(2);
}

function BalitaPicker({
  selectedBalita,
  umurPreview,
  searchQuery,
  onSearchChange,
  filteredBalita,
  tanggalTimbang,
  onSelect,
  onReset,
}) {
  if (selectedBalita) {
    return (
      <div className="flex items-center justify-between gap-2 rounded-2xl border border-[#0d635d]/30 bg-[#eaf5f3] px-3.5 py-2.5">
        <div>
          <p className="text-[14px] font-bold text-slate-900">{selectedBalita.nama}</p>
          <p className="text-[12px] text-slate-600">
            {selectedBalita.jenis_kelamin === 'L' ? 'Laki-laki' : 'Perempuan'} • Lahir{' '}
            {selectedBalita.tanggal_lahir}
            {umurPreview !== null ? ` • ${umurPreview} bln` : ''}
          </p>
        </div>
        <button
          type="button"
          onClick={onReset}
          className="rounded-lg px-2.5 py-1 text-[12px] font-semibold text-[#0d635d] hover:bg-white"
        >
          Ganti
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-2">
      <input
        type="text"
        value={searchQuery}
        onChange={(e) => onSearchChange(e.target.value)}
        placeholder="Cari nama balita..."
        className={INPUT_CLASS}
      />
      {filteredBalita.length === 0 ? (
        <p className="rounded-xl bg-slate-50 px-3 py-2 text-[12px] text-slate-500">
          Belum ada data balita. Klik <strong>+ Daftarkan balita</strong> dulu.
        </p>
      ) : (
        <div className="max-h-40 space-y-1 overflow-y-auto rounded-2xl border border-slate-200 p-1.5">
          {filteredBalita.map((b) => {
            const umur = hitungUmurBulan(b.tanggal_lahir, tanggalTimbang);
            return (
              <button
                key={b.balita_id}
                type="button"
                onClick={() => onSelect(b)}
                className="flex w-full items-center justify-between rounded-xl px-3 py-2 text-left transition hover:bg-[#eaf5f3]"
              >
                <span className="text-[13px] font-semibold text-slate-900">{b.nama}</span>
                <span className="text-[11px] text-slate-500">
                  {b.jenis_kelamin} • {umur !== null ? `${umur} bln` : '—'}
                </span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

function HasilEvaluasiPanel({ hasil, onTerbitkanRujukan }) {
  const { evaluasi, balita } = hasil;
  const isUnder24 = (evaluasi.umur_bulan ?? 0) < 24;
  const indeksList = [
    { label: 'BB/U', z: evaluasi.z_bbu, kat: evaluasi.kategori_bbu },
    { label: isUnder24 ? 'PB/U' : 'TB/U', z: evaluasi.z_tbu, kat: evaluasi.kategori_tbu },
    { label: isUnder24 ? 'BB/PB' : 'BB/TB', z: evaluasi.z_bbtb, kat: evaluasi.kategori_bbtb },
  ];

  return (
    <div className="space-y-3 rounded-[16px] border border-[#dde5e3] bg-white p-4">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h2 className="text-[16px] font-bold text-slate-900">Hasil Evaluasi</h2>
          <p className="text-[12px] text-slate-500">
            {balita?.nama} • {evaluasi.umur_bulan ?? '—'} bln • Koreksi:{' '}
            {evaluasi.tinggi_koreksi_cm ?? '—'} cm
          </p>
        </div>
        <span
          className={`rounded-full px-3 py-1 text-[12px] font-bold ${
            NAIK_BADGE_CLASS[evaluasi.naik_tidak] || NAIK_BADGE_CLASS.BELUM
          }`}
        >
          {evaluasi.naik_tidak}
        </span>
      </div>

      <div className="grid grid-cols-3 gap-2">
        {indeksList.map((item) => (
          <div
            key={item.label}
            className="rounded-xl border border-slate-200 bg-slate-50 p-2.5 text-center"
          >
            <p className="text-[11px] font-semibold text-slate-500">{item.label}</p>
            <p className="mt-0.5 text-[16px] font-bold text-slate-900">
              {formatZScore(item.z)}
            </p>
            <p className="mt-0.5 text-[10px] leading-tight text-slate-600">
              {item.kat || 'Belum tersedia'}
            </p>
          </div>
        ))}
      </div>

      {evaluasi.selisih_gram !== null && (
        <p className="text-[12px] text-slate-600">
          Selisih BB: <strong>{evaluasi.selisih_gram} g</strong>
          {evaluasi.kbm_gram !== null ? ` (KBM: ${evaluasi.kbm_gram} g)` : ''}
        </p>
      )}

      {evaluasi.perlu_rujukan && (
        <div className="rounded-2xl border border-rose-300 bg-rose-50 p-3.5">
          <p className="text-[14px] font-bold text-rose-900">Perlu Rujukan</p>
          <p className="mt-1 text-[12px] text-rose-800">
            Pemicu: {evaluasi.alasan_rujukan}
          </p>
          <button
            type="button"
            onClick={onTerbitkanRujukan}
            className="mt-3 w-full rounded-xl bg-rose-700 py-2.5 text-[13px] font-bold text-white hover:bg-rose-800"
          >
            Terbitkan Tiket Rujukan
          </button>
        </div>
      )}

      <p className="rounded-xl bg-slate-50 px-3 py-2 text-[11px] text-slate-500">
        <strong>NON_DIAGNOSIS_NOTICE:</strong> Hasil ini merupakan penapisan awal berbasis
        standar antropometri {evaluasi.versi_standar}, bukan diagnosis medis. Konsultasikan ke
        tenaga kesehatan bila diperlukan.
      </p>
    </div>
  );
}

export default function PenimbanganPage() {
  const navigate = useNavigate();

  const [balitaList, setBalitaList] = useState([]);
  const [queueCount, setQueueCount] = useState(0);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedBalita, setSelectedBalita] = useState(null);

  const [tanggalTimbang, setTanggalTimbang] = useState(getTodayIsoDate);
  const [beratKg, setBeratKg] = useState('');
  const [tinggiCm, setTinggiCm] = useState('');
  const [posisiUkur, setPosisiUkur] = useState('terlentang');

  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState(null);
  const [pendingConfirm, setPendingConfirm] = useState(null);
  const [confirmedFlags, setConfirmedFlags] = useState({ weight: false, duplicate: false });
  const [hasil, setHasil] = useState(null);
  const [activeRujukan, setActiveRujukan] = useState(null);
  const [isTiketModalOpen, setIsTiketModalOpen] = useState(false);

  async function handleTerbitkanRujukan() {
    if (!hasil?.balita?.balita_id || !hasil?.penimbangan?.penimbangan_id) return;

    const res = await issueRujukanTicket({
      balita_id: hasil.balita.balita_id,
      penimbangan_id: hasil.penimbangan.penimbangan_id,
      alasan: hasil.evaluasi?.alasan_rujukan,
      diterbitkan_oleh: hasil.penimbangan.dicatat_oleh ?? null,
    });

    if (res?.meta?.success && res?.data) {
      setActiveRujukan(res.data);
      setIsTiketModalOpen(true);
    }
  }

  useEffect(() => {
    Promise.all([getDaftarBalita(), getPendingQueueCount()]).then(([list, count]) => {
      setBalitaList(list);
      setQueueCount(count);
    });

    const unsubscribe = subscribeSyncState((syncState) => {
      setQueueCount(syncState.pendingCount);
    });
    return unsubscribe;
  }, []);

  const filteredBalita = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return balitaList.slice(0, 6);
    return balitaList.filter((b) => (b.nama || '').toLowerCase().includes(q)).slice(0, 10);
  }, [balitaList, searchQuery]);

  const umurPreview = useMemo(
    () => (selectedBalita ? hitungUmurBulan(selectedBalita.tanggal_lahir, tanggalTimbang) : null),
    [selectedBalita, tanggalTimbang],
  );

  function pilihBalita(balita) {
    setSelectedBalita(balita);
    setSearchQuery('');
    setPosisiUkur(getDefaultPosisiUkur(balita.tanggal_lahir, tanggalTimbang));
    setFeedback(null);
    setPendingConfirm(null);
    setConfirmedFlags({ weight: false, duplicate: false });
  }

  function handleTanggalChange(nextDate) {
    setTanggalTimbang(nextDate);
    if (selectedBalita) {
      setPosisiUkur(getDefaultPosisiUkur(selectedBalita.tanggal_lahir, nextDate));
    }
    setPendingConfirm(null);
    setConfirmedFlags((prev) => ({ ...prev, duplicate: false }));
  }

  async function eksekusiSimpan(overrideFlags = confirmedFlags) {
    setSubmitting(true);
    setFeedback(null);
    try {
      const result = await simpanPenimbanganOffline({
        balitaId: selectedBalita?.balita_id || '',
        tanggalTimbang,
        beratKg,
        tinggiCm,
        posisiUkur,
        confirmedWeight: overrideFlags.weight,
        confirmedDuplicate: overrideFlags.duplicate,
      });

      if (!result.meta?.success) {
        const confirmType = result.meta?.confirm_type;
        if (confirmType === 'weight' || confirmType === 'duplicate') {
          setPendingConfirm({ type: confirmType, message: result.meta.message });
        } else {
          setPendingConfirm(null);
          setFeedback(result);
        }
        return;
      }

      setPendingConfirm(null);
      setConfirmedFlags({ weight: false, duplicate: false });
      setFeedback(result);
      setHasil(result.data);
      setQueueCount(await getPendingQueueCount());
    } finally {
      setSubmitting(false);
    }
  }

  function handleConfirmLanjut() {
    if (!pendingConfirm) return;
    const nextFlags = { ...confirmedFlags, [pendingConfirm.type]: true };
    setConfirmedFlags(nextFlags);
    setPendingConfirm(null);
    eksekusiSimpan(nextFlags);
  }

  const feedbackClass = !feedback?.meta?.success
    ? 'bg-rose-50 text-rose-800'
    : feedback?.meta?.level === 'warning'
      ? 'bg-amber-50 text-amber-900'
      : 'bg-[#e6f3f1] text-[#0b564e]';

  return (
    <div className="space-y-4">
      <div className="rounded-[16px] border border-[#dde5e3] bg-white p-4">
        <div className="mb-4 flex items-center justify-between gap-2">
          <h1 className="text-[19px] font-bold tracking-tight text-slate-900">
            Catat penimbangan
          </h1>
          <span className="rounded-full bg-[#eaf5f3] px-2.5 py-1 text-[11px] font-semibold text-[#0d635d]">
            Antrean: {queueCount}
          </span>
        </div>

        <div className="mb-4 space-y-2">
          <div className="flex items-center justify-between">
            <label className="text-[13px] font-semibold text-slate-600">Pilih balita</label>
            <Link
              to="/kader/balita/baru"
              className="text-[12px] font-semibold text-[#0d635d] hover:underline"
            >
              + Daftarkan balita
            </Link>
          </div>

          <BalitaPicker
            selectedBalita={selectedBalita}
            umurPreview={umurPreview}
            searchQuery={searchQuery}
            onSearchChange={setSearchQuery}
            filteredBalita={filteredBalita}
            tanggalTimbang={tanggalTimbang}
            onSelect={pilihBalita}
            onReset={() => {
              setSelectedBalita(null);
              setPendingConfirm(null);
            }}
          />
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            eksekusiSimpan();
          }}
          className="space-y-3.5"
        >
          <div>
            <label className="mb-1 block text-[13px] font-semibold text-slate-600">
              Tanggal timbang
            </label>
            <input
              type="date"
              value={tanggalTimbang}
              onChange={(e) => handleTanggalChange(e.target.value)}
              className={INPUT_CLASS}
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-[13px] font-semibold text-slate-600">
                Berat (kg)
              </label>
              <input
                type="text"
                inputMode="decimal"
                value={beratKg}
                onChange={(e) => {
                  setBeratKg(e.target.value);
                  setPendingConfirm(null);
                  setConfirmedFlags((prev) => ({ ...prev, weight: false }));
                }}
                placeholder="8.45"
                className={INPUT_CLASS}
              />
            </div>

            <div>
              <label className="mb-1 block text-[13px] font-semibold text-slate-600">
                Tinggi / PB (cm)
              </label>
              <input
                type="text"
                inputMode="decimal"
                value={tinggiCm}
                onChange={(e) => {
                  setTinggiCm(e.target.value);
                  setPendingConfirm(null);
                }}
                placeholder="72.5"
                className={INPUT_CLASS}
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-[13px] font-semibold text-slate-600">
              Posisi ukur{' '}
              <span className="font-normal text-slate-400">(otomatis sesuai umur)</span>
            </label>
            <div className="grid grid-cols-2 rounded-2xl bg-[#e7f3f1] p-1">
              {POSISI_OPTIONS.map(([val, label]) => (
                <button
                  key={val}
                  type="button"
                  onClick={() => setPosisiUkur(val)}
                  className={`rounded-xl py-2 text-[12px] font-semibold transition ${
                    posisiUkur === val
                      ? 'bg-white text-[#0d635d] shadow-sm'
                      : 'text-slate-500'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {pendingConfirm && (
            <div className="rounded-2xl border border-amber-300 bg-amber-50 p-3.5 text-[13px] text-amber-950">
              <p className="font-bold">Konfirmasi diperlukan</p>
              <p className="mt-1 text-[12px]">{pendingConfirm.message}</p>
              <div className="mt-3 flex gap-2">
                <button
                  type="button"
                  onClick={handleConfirmLanjut}
                  className="rounded-xl bg-amber-600 px-3.5 py-2 text-[12px] font-bold text-white hover:bg-amber-700"
                >
                  Ya, tetap simpan
                </button>
                <button
                  type="button"
                  onClick={() => setPendingConfirm(null)}
                  className="rounded-xl border border-amber-300 bg-white px-3.5 py-2 text-[12px] font-semibold text-amber-900"
                >
                  Batal
                </button>
              </div>
            </div>
          )}

          {feedback && (
            <p className={`rounded-xl px-3.5 py-2.5 text-xs ${feedbackClass}`}>
              {feedback.meta.message}
            </p>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded-2xl bg-[#0d635d] py-3.5 text-[15px] font-bold text-white shadow-sm transition hover:bg-[#0a514c] disabled:opacity-60"
          >
            {submitting ? 'Menyimpan...' : 'Simpan'}
          </button>
        </form>
      </div>

      {hasil && (
        <HasilEvaluasiPanel
          hasil={hasil}
          onTerbitkanRujukan={handleTerbitkanRujukan}
        />
      )}

      <TiketRujukanModal
        isOpen={isTiketModalOpen}
        onClose={() => setIsTiketModalOpen(false)}
        rujukan={activeRujukan}
        balita={hasil?.balita}
        penimbangan={hasil?.penimbangan}
        onStatusUpdated={(updated) => setActiveRujukan(updated)}
      />
    </div>
  );
}