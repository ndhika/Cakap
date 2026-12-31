import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import AlertBanner from '../components/AlertBanner.jsx';
import TiketRujukanModal from '../components/TiketRujukanModal.jsx';
import { getPendingQueueCount } from '../db/dexie';
import {
  getDaftarBalita,
  getDefaultPosisiUkur,
  simpanPenimbanganOffline,
} from '../db/penimbanganRepository';
import { issueRujukanTicket } from '../db/rujukanRepository.js';
import { hitungUmurBulan } from '../engine/antropometri';
import { subscribeSyncState } from '../services/syncWorker.js';
import { humanizeComparisonText } from '../utils/uiCopy.js';

const INPUT_CLASS =
  'min-h-12 w-full rounded-[12px] border border-[#cddcd9] bg-white px-3.5 py-2.5 text-base text-[#10211f] placeholder:text-[#516360]/75 transition focus:border-[#0b6b63] focus:outline-none focus:ring-2 focus:ring-[#0b6b63]/18';

const POSISI_OPTIONS = [
  ['terlentang', 'Terlentang (di bawah 24 bln)'],
  ['berdiri', 'Berdiri (24 bln ke atas)'],
];

const NAIK_BADGE_CLASS = {
  N: 'bg-[#dff3e7] text-[#176839] ring-1 ring-[#a5dec0]',
  T: 'bg-[#fde5e3] text-[#a31e16] ring-1 ring-[#f0b4ae]',
  BELUM: 'bg-[#e3eefb] text-[#185293] ring-1 ring-[#abcaf0]',
};

function getTodayIsoDate() {
  return new Date().toLocaleDateString('en-CA');
}

function formatZScore(val) {
  if (val === null || val === undefined) return '-';
  const num = Number(val);
  return num > 0 ? `+${num.toFixed(2)}` : num.toFixed(2);
}

function getInitials(name) {
  const parts = String(name || 'B')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return String(parts[0] || 'B').slice(0, 2).toUpperCase();
}

function getKategoriCardClass(kat) {
  const text = String(kat || '').toLowerCase();
  if (!text) {
    return 'border-[#cddcd9] bg-[#f2f7f5] text-[#2f423f]';
  }
  if (
    text.includes('sangat') ||
    text.includes('buruk') ||
    text.includes('obesitas')
  ) {
    return 'border-[#f0b4ae] bg-[#fde5e3] text-[#8c1912]';
  }
  if (
    text.includes('kurang') ||
    text.includes('pendek') ||
    text.includes('risiko') ||
    text.includes('lebih')
  ) {
    return 'border-[#f3cb83] bg-[#fef0d5] text-[#7a4d00]';
  }
  if (text.includes('normal') || text.includes('baik')) {
    return 'border-[#a5dec0] bg-[#dff3e7] text-[#145830]';
  }
  return 'border-[#cddcd9] bg-[#f2f7f5] text-[#2f423f]';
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
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-[14px] border border-[#9fd8d1] bg-[#e6f4f2] p-3.5">
        <div className="flex min-w-0 items-center gap-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#0b6b63] text-[13px] font-bold text-white">
            {getInitials(selectedBalita.nama)}
          </div>
          <div className="min-w-0">
            <p className="truncate text-[15px] font-bold text-[#10211f]">
              {selectedBalita.nama}
            </p>
            <p className="truncate text-[12.5px] text-[#2f423f]">
              {selectedBalita.jenis_kelamin === 'L' ? 'Laki-laki' : 'Perempuan'}{' '}
              &middot; Lahir {selectedBalita.tanggal_lahir}
              {umurPreview !== null ? ` · ${umurPreview} bln` : ''}
            </p>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <Link
            to={`/kader/balita/${selectedBalita.balita_id}/kms`}
            className="inline-flex min-h-11 items-center rounded-[10px] border border-[#0b6b63]/35 bg-white px-3 text-[13px] font-semibold text-[#0b6b63] transition hover:bg-[#f2f7f5]"
          >
            Lihat KMS
          </Link>
          <button
            type="button"
            onClick={onReset}
            className="inline-flex min-h-11 items-center rounded-[10px] bg-white px-3 text-[13px] font-semibold text-[#2f423f] ring-1 ring-[#cddcd9] transition hover:text-[#0b6b63]"
          >
            Ganti
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-2">
      <input
        id="cari-balita-timbang"
        type="text"
        value={searchQuery}
        onChange={(e) => onSearchChange(e.target.value)}
        placeholder="Cari nama balita..."
        className={INPUT_CLASS}
      />
      {filteredBalita.length === 0 ? (
        <p className="rounded-[12px] border border-[#ead7b3] bg-[#fbf6ec] px-3.5 py-3 text-[13px] text-[#4f3b16]">
          Belum ada data balita yang cocok. Klik <strong>Daftarkan balita</strong>{' '}
          untuk menambah profil baru.
        </p>
      ) : (
        <div className="max-h-48 space-y-1.5 overflow-y-auto rounded-[14px] border border-[#cddcd9] bg-[#f2f7f5] p-2">
          {filteredBalita.map((b) => {
            const umur = hitungUmurBulan(b.tanggal_lahir, tanggalTimbang);
            return (
              <button
                key={b.balita_id}
                type="button"
                onClick={() => onSelect(b)}
                className="flex min-h-11 w-full items-center justify-between gap-2 rounded-[10px] border border-transparent bg-white px-3 py-2 text-left transition hover:border-[#9fd8d1] hover:bg-[#e6f4f2]"
              >
                <span className="min-w-0 truncate text-[14px] font-semibold text-[#10211f]">
                  {b.nama}
                </span>
                <span className="shrink-0 rounded-md bg-[#f2f7f5] px-2 py-0.5 text-[12px] font-medium text-[#516360]">
                  {b.jenis_kelamin} &middot; {umur !== null ? `${umur} bln` : '-'}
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
    {
      label: isUnder24 ? 'PB/U' : 'TB/U',
      z: evaluasi.z_tbu,
      kat: evaluasi.kategori_tbu,
    },
    {
      label: isUnder24 ? 'BB/PB' : 'BB/TB',
      z: evaluasi.z_bbtb,
      kat: evaluasi.kategori_bbtb,
    },
  ];

  return (
    <section
      aria-label="Hasil penapisan awal"
      className="overflow-hidden rounded-[18px] border border-[#cddcd9] bg-white shadow-[0_2px_10px_rgba(16,33,31,0.04)]"
    >
      <div className="border-b border-[#cddcd9] bg-[#f2f7f5] px-4 py-3.5 md:px-5">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <h2 className="font-display text-[17px] font-bold text-[#10211f]">
              Hasil Penapisan Awal
            </h2>
            <p className="mt-0.5 truncate text-[13px] text-[#516360]">
              {balita?.nama} &middot; {evaluasi.umur_bulan ?? '-'} bln &middot;
              Tinggi koreksi: {evaluasi.tinggi_koreksi_cm ?? '-'} cm
            </p>
          </div>
          <span
            className={`shrink-0 rounded-full px-3 py-1 text-[12px] font-bold ${
              NAIK_BADGE_CLASS[evaluasi.naik_tidak] || NAIK_BADGE_CLASS.BELUM
            }`}
          >
            {evaluasi.naik_tidak}
          </span>
        </div>
      </div>

      <div className="space-y-4 p-4 md:p-5">
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
          {indeksList.map((item) => (
            <div
              key={item.label}
              className={`rounded-[14px] border p-3 text-center ${getKategoriCardClass(item.kat)}`}
            >
              <p className="text-[11.5px] font-semibold opacity-80">
                {item.label}
              </p>
              <p className="font-display mt-1 text-[20px] font-extrabold">
                {formatZScore(item.z)}
              </p>
              <p className="mt-1 text-[11.5px] leading-tight font-medium">
                {item.kat || 'Belum tersedia'}
              </p>
            </div>
          ))}
        </div>

        {evaluasi.selisih_gram !== null && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-[12px] border border-[#cddcd9] bg-[#f2f7f5] px-3.5 py-2.5 text-[13px] text-[#2f423f]">
            <span>
              Selisih berat bulan ini:{' '}
              <strong className="text-[#10211f]">
                {evaluasi.selisih_gram} g
              </strong>
            </span>
            {evaluasi.kbm_gram !== null && (
              <span className="font-medium text-[#063d38]">
                Target KBM: {evaluasi.kbm_gram} g
              </span>
            )}
          </div>
        )}

        {evaluasi.perlu_rujukan && (
          <div className="rounded-[14px] border border-[#f0b4ae] bg-[#fde5e3] p-4">
            <p className="text-[15px] font-bold text-[#8c1912]">
              Perlu Rujukan Segera
            </p>
            <p className="mt-1 text-[13px] leading-relaxed text-[#7f1d1d]">
              Alasan: {humanizeComparisonText(evaluasi.alasan_rujukan)}
            </p>
            <button
              type="button"
              onClick={onTerbitkanRujukan}
              className="mt-3 min-h-12 w-full rounded-[12px] bg-[#a31e16] px-4 py-2.5 text-[14px] font-bold text-white transition hover:bg-[#8c1912]"
            >
              Terbitkan Tiket Rujukan
            </button>
          </div>
        )}

        <p className="rounded-[12px] border border-[#ead7b3] bg-[#fbf6ec] px-3.5 py-3 text-[12px] leading-relaxed text-[#4f3b16]">
          Catatan penapisan awal: Z-score dihitung dengan pendekatan linier 1-SD
          dari tabel acuan Permenkes No. 2/2020 (interval tinggi atau panjang
          0,5 cm) untuk skrining posyandu, bukan diagnosis medis.
        </p>
      </div>
    </section>
  );
}

export default function PenimbanganPage() {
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
  const [confirmedFlags, setConfirmedFlags] = useState({
    weight: false,
    duplicate: false,
  });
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
    Promise.all([getDaftarBalita(), getPendingQueueCount()]).then(
      ([list, count]) => {
        setBalitaList(list);
        setQueueCount(count);
      },
    );

    const unsubscribe = subscribeSyncState((syncState) => {
      setQueueCount(syncState.pendingCount);
    });
    return unsubscribe;
  }, []);

  const filteredBalita = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return balitaList.slice(0, 6);
    return balitaList
      .filter((b) => (b.nama || '').toLowerCase().includes(q))
      .slice(0, 10);
  }, [balitaList, searchQuery]);

  const umurPreview = useMemo(
    () =>
      selectedBalita
        ? hitungUmurBulan(selectedBalita.tanggal_lahir, tanggalTimbang)
        : null,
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
          setPendingConfirm({
            type: confirmType,
            message: humanizeComparisonText(result.meta.message),
          });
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

  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 lg:items-start">
      <div className="overflow-hidden rounded-[18px] border border-[#cddcd9] bg-white shadow-[0_2px_10px_rgba(16,33,31,0.04)] lg:col-span-7">
        {/* Banner Konteks Meja Timbang */}
        <div className="relative overflow-hidden bg-[#084f49] px-4 py-4 text-white md:px-5">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-8 -right-6 h-24 w-24 rounded-full bg-[#f2a93b]/25"
          />
          <div className="relative z-10 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h1 className="font-display text-[19px] font-extrabold tracking-tight text-white">
                Catat penimbangan
              </h1>
              <p className="mt-0.5 text-[12.5px] text-[#cce9e5]">
                Input berat dan tinggi dalam satu layar, siap offline
              </p>
            </div>
            <span className="rounded-full bg-[#f2a93b] px-3 py-1 text-[12px] font-extrabold text-[#10211f]">
              Antrean: {queueCount}
            </span>
          </div>
        </div>

        <div className="p-4 md:p-5">
          <div className="mb-4 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="cari-balita-timbang"
                className="text-[13px] font-semibold text-[#2f423f]"
              >
                Pilih balita
              </label>
              <Link
                to="/kader/balita/baru"
                className="inline-flex min-h-11 items-center rounded-[10px] bg-[#e6f4f2] px-3 text-[13px] font-semibold text-[#063d38] transition hover:bg-[#cce9e5]"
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
            className="space-y-4"
          >
            <div>
              <label
                htmlFor="tanggal-timbang"
                className="mb-1.5 block text-[13px] font-semibold text-[#2f423f]"
              >
                Tanggal timbang
              </label>
              <input
                id="tanggal-timbang"
                type="date"
                value={tanggalTimbang}
                onChange={(e) => handleTanggalChange(e.target.value)}
                className={INPUT_CLASS}
              />
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="berat-kg"
                  className="mb-1.5 block text-[13px] font-semibold text-[#2f423f]"
                >
                  Berat badan (kg)
                </label>
                <input
                  id="berat-kg"
                  type="text"
                  inputMode="decimal"
                  value={beratKg}
                  onChange={(e) => {
                    setBeratKg(e.target.value);
                    setPendingConfirm(null);
                    setConfirmedFlags((prev) => ({ ...prev, weight: false }));
                  }}
                  placeholder="0,5 sampai 40 kg"
                  className={INPUT_CLASS}
                />
              </div>

              <div>
                <label
                  htmlFor="tinggi-cm"
                  className="mb-1.5 block text-[13px] font-semibold text-[#2f423f]"
                >
                  Tinggi atau PB (cm)
                </label>
                <input
                  id="tinggi-cm"
                  type="text"
                  inputMode="decimal"
                  value={tinggiCm}
                  onChange={(e) => {
                    setTinggiCm(e.target.value);
                    setPendingConfirm(null);
                  }}
                  placeholder="30 sampai 130 cm"
                  className={INPUT_CLASS}
                />
              </div>
            </div>

            <div>
              <span className="mb-1.5 block text-[13px] font-semibold text-[#2f423f]">
                Posisi ukur{' '}
                <span className="font-normal text-[#516360]">
                  (menyesuaikan usia anak)
                </span>
              </span>
              <div className="grid grid-cols-1 gap-1.5 rounded-[14px] border border-[#cce9e5] bg-[#e6f4f2] p-1.5 sm:grid-cols-2">
                {POSISI_OPTIONS.map(([val, label]) => (
                  <button
                    key={val}
                    type="button"
                    aria-pressed={posisiUkur === val}
                    onClick={() => setPosisiUkur(val)}
                    className={`min-h-11 rounded-[10px] px-3 text-[13px] font-semibold transition ${
                      posisiUkur === val
                        ? 'bg-[#0b6b63] text-white shadow-xs'
                        : 'text-[#2f423f] hover:bg-white/70 hover:text-[#10211f]'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            {pendingConfirm && (
              <div className="rounded-[14px] border border-[#f3cb83] bg-[#fef0d5] p-4 text-[13px] text-[#5e3b00]">
                <p className="font-bold text-[#7a4d00]">
                  Periksa kembali angka timbangan
                </p>
                <p className="mt-1 leading-relaxed">{pendingConfirm.message}</p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={handleConfirmLanjut}
                    className="min-h-11 rounded-[10px] bg-[#7a4d00] px-4 py-2 text-[13px] font-bold text-white transition hover:bg-[#5e3b00]"
                  >
                    Simpan data ini
                  </button>
                  <button
                    type="button"
                    onClick={() => setPendingConfirm(null)}
                    className="min-h-11 rounded-[10px] border border-[#7a4d00]/30 bg-white px-4 py-2 text-[13px] font-semibold text-[#7a4d00] transition hover:bg-[#fff7e8]"
                  >
                    Ubah angka
                  </button>
                </div>
              </div>
            )}

            {feedback && (
              <AlertBanner
                response={feedback}
                onDismiss={() => setFeedback(null)}
              />
            )}

            <button
              type="submit"
              disabled={submitting}
              className="min-h-[50px] w-full rounded-[12px] bg-[#0b6b63] py-3 text-[15px] font-bold text-white shadow-xs transition hover:bg-[#0f8077] active:scale-[0.99] disabled:opacity-60"
            >
              {submitting ? 'Menyimpan...' : 'Simpan hasil timbang'}
            </button>
          </form>
        </div>
      </div>

      <div className="lg:col-span-5">
        {hasil ? (
          <HasilEvaluasiPanel
            hasil={hasil}
            onTerbitkanRujukan={handleTerbitkanRujukan}
          />
        ) : (
          <aside className="overflow-hidden rounded-[18px] border border-[#cddcd9] bg-white shadow-[0_2px_10px_rgba(16,33,31,0.04)]">
            <div className="border-b border-[#ead7b3] bg-[#fbf6ec] px-4 py-3.5 md:px-5">
              <h2 className="font-display text-[17px] font-bold text-[#10211f]">
                Hasil Penapisan Awal
              </h2>
              <p className="mt-0.5 text-[12.5px] text-[#6a5122]">
                Tampil otomatis tepat setelah tombol simpan ditekan
              </p>
            </div>

            <div className="space-y-3.5 p-4 md:p-5">
              <p className="text-[13.5px] leading-relaxed text-[#2f423f]">
                Pilih balita lalu simpan hasil timbang untuk melihat perkiraan
                status pertumbuhan pada tiga indeks sekaligus:
              </p>

              <ul className="space-y-2 text-[13px] text-[#2f423f]">
                <li className="rounded-[12px] border border-[#cce9e5] bg-[#e6f4f2] px-3.5 py-2.5">
                  <strong className="text-[#063d38]">BB/U, PB/U atau TB/U, BB/PB atau BB/TB:</strong>{' '}
                  perkiraan Z-score dengan pendekatan linier 1-SD.
                </li>
                <li className="rounded-[12px] border border-[#f3cb83] bg-[#fef0d5] px-3.5 py-2.5">
                  <strong className="text-[#7a4d00]">Status kenaikan N atau T:</strong>{' '}
                  dibandingkan terhadap KBM dan catatan bulan lalu.
                </li>
                <li className="rounded-[12px] border border-[#f0b4ae] bg-[#fde5e3] px-3.5 py-2.5">
                  <strong className="text-[#8c1912]">Penanda rujukan dini:</strong>{' '}
                  muncul otomatis untuk 2T, BGM, wasting, atau turun berat drastis
                  pada usia di bawah 24 bulan.
                </li>
              </ul>

              <p className="rounded-[12px] border border-[#ead7b3] bg-[#fbf6ec] px-3.5 py-2.5 text-[12px] leading-relaxed text-[#4f3b16]">
                Perhitungan memakai tabel acuan Permenkes No. 2/2020 (interval
                tinggi atau panjang 0,5 cm) untuk skrining posyandu, bukan
                diagnosis medis.
              </p>
            </div>
          </aside>
        )}
      </div>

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
