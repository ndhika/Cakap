import { useCallback, useEffect, useState } from 'react';
import { Link, useOutletContext } from 'react-router-dom';
import iconBack from '../assets/figma/icon-back.svg';
import iconWifioff from '../assets/figma/icon-wifioff.svg';
import AlertBanner from '../components/AlertBanner.jsx';
import {
  daftarkanBalitaOffline,
  getTodayIsoDate,
  hitungUmurBulan,
  listWaliLokal,
} from '../db/balitaRepository.js';

const INITIAL_FORM = {
  namaBalita: '',
  tanggalLahir: '',
  jenisKelamin: 'P',
  modeWali: 'baru',
  existingWaliId: '',
  namaWali: '',
  hubungan: '',
  telepon: '',
  nik: '',
  persetujuanWali: false,
};

const INPUT_CLASS =
  'block min-h-[48px] w-full rounded-[10px] border border-[#dde5e3] bg-white px-3.5 text-base text-[#12211f] placeholder:text-[#5f6f6c]/75 transition focus:border-[#0b6b63] focus:ring-2 focus:ring-[#0b6b63]/20 focus:outline-none disabled:bg-[#f5f8f7]';

export default function DaftarBalitaPage() {
  const outletContext = useOutletContext() || {};
  const { user, refreshLocalState } = outletContext;

  const [form, setForm] = useState(INITIAL_FORM);
  const [waliList, setWaliList] = useState([]);
  const [waliState, setWaliState] = useState('loading');
  const [feedback, setFeedback] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  const todayIso = getTodayIsoDate();
  const umurBulan = form.tanggalLahir
    ? hitungUmurBulan(form.tanggalLahir, todayIso)
    : null;

  const loadWali = useCallback(async () => {
    setWaliState('loading');
    try {
      const items = await listWaliLokal();
      setWaliList(items);
      setWaliState('ready');
    } catch {
      setWaliList([]);
      setWaliState('error');
    }
  }, []);

  useEffect(() => {
    loadWali();
  }, [loadWali]);

  function updateField(field, value) {
    setForm((prev) => ({ ...prev, [field]: value }));
    if (feedback) setFeedback(null);
  }

  async function submitRegistration({ confirmAgeOutOfRange = false } = {}) {
    setSubmitting(true);
    try {
      const result = await daftarkanBalitaOffline(
        {
          ...form,
          posyanduId: user?.posyandu_id,
          confirmAgeOutOfRange,
        },
        { currentUser: user },
      );

      setFeedback(result);

      if (result.meta?.success) {
        setForm(INITIAL_FORM);
        await Promise.all([
          loadWali(),
          typeof refreshLocalState === 'function'
            ? refreshLocalState()
            : Promise.resolve(),
        ]);
      }
    } finally {
      setSubmitting(false);
    }
  }

  function handleSubmit(event) {
    event.preventDefault();
    submitRegistration({ confirmAgeOutOfRange: false });
  }

  const isAgeWarning = feedback?.meta?.code === 'AGE_OUT_OF_RANGE';

  return (
    <div className="overflow-hidden rounded-[18px] border border-[#cddcd9] bg-white shadow-[0_2px_10px_rgba(16,33,31,0.04)]">
      <div className="relative overflow-hidden bg-[#084f49] px-4 py-4 text-white sm:px-6 sm:py-5">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-8 -right-6 h-24 w-24 rounded-full bg-[#f2a93b]/25"
        />
        <div className="relative z-10 flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="font-display text-[20px] leading-snug font-extrabold text-white sm:text-[22px]">
              Daftarkan balita baru
            </h2>
            <p className="mt-1 text-[13px] text-[#cce9e5]">
              Isi data wajib bertanda bintang. Telepon dan NIK bersifat opsional
              dan dapat dilengkapi kemudian.
            </p>
          </div>
          <Link
            to="/kader/timbang"
            className="inline-flex min-h-11 shrink-0 items-center justify-center gap-1.5 rounded-[10px] border border-white/25 bg-white/12 px-3.5 text-[13px] font-semibold text-white transition hover:bg-white/20"
          >
            <img
              src={iconBack}
              alt=""
              width="18"
              height="18"
              className="h-4 w-4 brightness-0 invert"
            />
            <span>Kembali</span>
          </Link>
        </div>
      </div>

      <div className="p-4 sm:p-6">

      {feedback && (
        <div className="mt-4">
          <AlertBanner
            response={feedback}
            onDismiss={isAgeWarning ? null : () => setFeedback(null)}
          >
            {isAgeWarning && (
              <div className="mt-2 flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() =>
                    submitRegistration({ confirmAgeOutOfRange: true })
                  }
                  className="inline-flex min-h-11 items-center justify-center rounded-[10px] bg-[#8f5b00] px-4 text-[13px] font-semibold text-white transition hover:bg-[#754a00] disabled:opacity-60"
                >
                  Ya, tetap simpan balita
                </button>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => setFeedback(null)}
                  className="inline-flex min-h-11 items-center justify-center rounded-[10px] border border-[#8f5b00]/40 bg-white px-4 text-[13px] font-semibold text-[#8f5b00] transition hover:bg-[#fdf1d8]"
                >
                  Periksa tanggal lahir
                </button>
              </div>
            )}
          </AlertBanner>
        </div>
      )}

      <form onSubmit={handleSubmit} className="mt-5 space-y-6" noValidate>
        <div className="grid grid-cols-1 gap-6 md:grid-cols-2 md:gap-8">
          {/* Kolom Kiri: Data Balita */}
          <section aria-labelledby="section-balita" className="space-y-4">
            <h3
              id="section-balita"
              className="font-display text-[16px] font-bold text-[#12211f]"
            >
              Data balita
            </h3>

            <div>
              <label
                htmlFor="nama-balita"
                className="mb-1.5 block text-[13px] font-semibold text-[#3a4a47]"
              >
                Nama balita <span className="text-[#b3261e]">*</span>
              </label>
              <input
                id="nama-balita"
                name="namaBalita"
                type="text"
                required
                maxLength={80}
                autoComplete="off"
                value={form.namaBalita}
                onChange={(e) => updateField('namaBalita', e.target.value)}
                disabled={submitting}
                placeholder="Nama lengkap balita"
                className={INPUT_CLASS}
              />
            </div>

            <div>
              <label
                htmlFor="tanggal-lahir"
                className="mb-1.5 block text-[13px] font-semibold text-[#3a4a47]"
              >
                Tanggal lahir <span className="text-[#b3261e]">*</span>
              </label>
              <input
                id="tanggal-lahir"
                name="tanggalLahir"
                type="date"
                required
                max={todayIso}
                value={form.tanggalLahir}
                onChange={(e) => updateField('tanggalLahir', e.target.value)}
                disabled={submitting}
                className={INPUT_CLASS}
              />
              {umurBulan !== null && umurBulan >= 0 && (
                <p
                  className={`mt-1.5 text-[12px] font-medium ${
                    umurBulan > 60 ? 'text-[#8f5b00]' : 'text-[#5f6f6c]'
                  }`}
                >
                  Usia terhitung: {umurBulan} bulan
                  {umurBulan > 60
                    ? ' (melebihi rentang standar balita 0-60 bulan)'
                    : ''}
                </p>
              )}
            </div>

            <fieldset className="space-y-1.5">
              <legend className="text-[13px] font-semibold text-[#3a4a47]">
                Jenis kelamin <span className="text-[#b3261e]">*</span>
              </legend>
              <div className="grid grid-cols-2 gap-1 rounded-[12px] bg-[#e6f4f2] p-1">
                {[
                  ['L', 'Laki-laki'],
                  ['P', 'Perempuan'],
                ].map(([val, label]) => {
                  const selected = form.jenisKelamin === val;
                  return (
                    <button
                      key={val}
                      type="button"
                      aria-pressed={selected}
                      disabled={submitting}
                      onClick={() => updateField('jenisKelamin', val)}
                      className={`min-h-[44px] rounded-[9px] px-3 text-[14px] font-semibold transition ${
                        selected
                          ? 'border border-[#dde5e3] bg-white text-[#0b6b63]'
                          : 'text-[#5f6f6c] hover:text-[#12211f]'
                      }`}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>
            </fieldset>
          </section>

          {/* Kolom Kanan: Data Wali */}
          <section aria-labelledby="section-wali" className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3
                id="section-wali"
                className="font-display text-[16px] font-bold text-[#12211f]"
              >
                Data wali
              </h3>

              <div
                role="group"
                aria-label="Sumber data wali"
                className="grid grid-cols-2 gap-1 rounded-[10px] bg-[#e6f4f2] p-1"
              >
                {[
                  ['baru', 'Wali baru'],
                  ['eksisting', 'Wali terdaftar'],
                ].map(([mode, label]) => {
                  const active = form.modeWali === mode;
                  return (
                    <button
                      key={mode}
                      type="button"
                      aria-pressed={active}
                      disabled={submitting}
                      onClick={() => updateField('modeWali', mode)}
                      className={`min-h-9 rounded-[8px] px-3 text-[12px] font-semibold transition ${
                        active
                          ? 'border border-[#dde5e3] bg-white text-[#0b6b63]'
                          : 'text-[#5f6f6c] hover:text-[#12211f]'
                      }`}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>
            </div>

            {form.modeWali === 'eksisting' ? (
              <div className="space-y-3">
                {waliState === 'loading' && (
                  <p className="rounded-[12px] border border-[#dde5e3] bg-[#f5f8f7] px-4 py-3 text-[13px] text-[#5f6f6c]">
                    Memuat daftar wali yang tersimpan di perangkat...
                  </p>
                )}

                {waliState === 'error' && (
                  <div className="rounded-[12px] border border-[#b3261e]/35 bg-[#fbe4e1] px-4 py-3 text-[13px] text-[#12211f]">
                    <p>Gagal membaca daftar wali dari perangkat.</p>
                    <button
                      type="button"
                      onClick={loadWali}
                      className="mt-2 inline-flex min-h-10 items-center rounded-[8px] border border-[#b3261e]/40 bg-white px-3 text-[12px] font-semibold text-[#b3261e]"
                    >
                      Coba muat ulang
                    </button>
                  </div>
                )}

                {waliState === 'ready' && waliList.length === 0 && (
                  <div className="rounded-[12px] border border-[#dde5e3] bg-[#f5f8f7] px-4 py-4 text-[13px] text-[#3a4a47]">
                    <p className="font-medium text-[#12211f]">
                      Belum ada data wali tersimpan di perangkat ini.
                    </p>
                    <p className="mt-1 text-[#5f6f6c]">
                      Buat data wali baru terlebih dahulu, atau sinkronkan data
                      posyandu saat online.
                    </p>
                    <button
                      type="button"
                      onClick={() => updateField('modeWali', 'baru')}
                      className="mt-3 inline-flex min-h-11 items-center rounded-[10px] bg-[#0b6b63] px-4 text-[13px] font-semibold text-white transition hover:bg-[#0f8077]"
                    >
                      Isi data wali baru
                    </button>
                  </div>
                )}

                {waliState === 'ready' && waliList.length > 0 && (
                  <div>
                    <label
                      htmlFor="existing-wali"
                      className="mb-1.5 block text-[13px] font-semibold text-[#3a4a47]"
                    >
                      Pilih wali terdaftar{' '}
                      <span className="text-[#b3261e]">*</span>
                    </label>
                    <select
                      id="existing-wali"
                      name="existingWaliId"
                      required
                      value={form.existingWaliId}
                      onChange={(e) =>
                        updateField('existingWaliId', e.target.value)
                      }
                      disabled={submitting}
                      className={INPUT_CLASS}
                    >
                      <option value="">Pilih nama wali...</option>
                      {waliList.map((w) => (
                        <option key={w.wali_id} value={w.wali_id}>
                          {w.nama}
                          {w.hubungan ? ` (${w.hubungan})` : ''}
                          {w.telepon ? ` - ${w.telepon}` : ''}
                        </option>
                      ))}
                    </select>
                    <p className="mt-1.5 text-[12px] text-[#5f6f6c]">
                      Gunakan opsi ini jika mendaftarkan adik atau kakak dari
                      wali yang sudah tercatat.
                    </p>
                  </div>
                )}
              </div>
            ) : (
              <div className="space-y-4">
                <div>
                  <label
                    htmlFor="nama-wali"
                    className="mb-1.5 block text-[13px] font-semibold text-[#3a4a47]"
                  >
                    Nama wali <span className="text-[#b3261e]">*</span>
                  </label>
                  <input
                    id="nama-wali"
                    name="namaWali"
                    type="text"
                    required
                    maxLength={80}
                    autoComplete="name"
                    value={form.namaWali}
                    onChange={(e) => updateField('namaWali', e.target.value)}
                    disabled={submitting}
                    placeholder="Nama lengkap ibu atau wali"
                    className={INPUT_CLASS}
                  />
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="hubungan-wali"
                      className="mb-1.5 block text-[13px] font-semibold text-[#3a4a47]"
                    >
                      Hubungan{' '}
                      <span className="font-normal text-[#5f6f6c]">
                        (opsional)
                      </span>
                    </label>
                    <input
                      id="hubungan-wali"
                      name="hubungan"
                      type="text"
                      maxLength={20}
                      list="hubungan-opsi"
                      value={form.hubungan}
                      onChange={(e) => updateField('hubungan', e.target.value)}
                      disabled={submitting}
                      placeholder="Ibu, Ayah, atau Wali"
                      className={INPUT_CLASS}
                    />
                    <datalist id="hubungan-opsi">
                      <option value="Ibu" />
                      <option value="Ayah" />
                      <option value="Nenek" />
                      <option value="Wali" />
                    </datalist>
                  </div>

                  <div>
                    <label
                      htmlFor="telepon-wali"
                      className="mb-1.5 block text-[13px] font-semibold text-[#3a4a47]"
                    >
                      Nomor telepon{' '}
                      <span className="font-normal text-[#5f6f6c]">
                        (opsional)
                      </span>
                    </label>
                    <input
                      id="telepon-wali"
                      name="telepon"
                      type="tel"
                      inputMode="numeric"
                      autoComplete="tel"
                      maxLength={20}
                      value={form.telepon}
                      onChange={(e) => updateField('telepon', e.target.value)}
                      disabled={submitting}
                      placeholder="Awalan 08 atau 628"
                      className={INPUT_CLASS}
                    />
                  </div>
                </div>

                <p className="-mt-2 text-[12px] text-[#5f6f6c]">
                  Nomor telepon digunakan untuk kode OTP Portal Ibu jika diisi.
                </p>

                <div>
                  <label
                    htmlFor="nik-wali"
                    className="mb-1.5 block text-[13px] font-semibold text-[#3a4a47]"
                  >
                    NIK wali{' '}
                    <span className="font-normal text-[#5f6f6c]">
                      (opsional, 16 digit)
                    </span>
                  </label>
                  <input
                    id="nik-wali"
                    name="nik"
                    type="text"
                    inputMode="numeric"
                    maxLength={16}
                    autoComplete="off"
                    value={form.nik}
                    onChange={(e) =>
                      updateField('nik', e.target.value.replace(/\D/g, ''))
                    }
                    disabled={submitting}
                    placeholder="Masukkan 16 digit angka jika tersedia"
                    className={INPUT_CLASS}
                  />
                  <p className="mt-1.5 text-[12px] text-[#5f6f6c]">
                    Tidak disimpan di daftar perangkat. Langsung dienkripsi di
                    server saat sinkronisasi.
                  </p>
                </div>
              </div>
            )}
          </section>
        </div>

        {/* Persetujuan UU PDP v1 */}
        <div className="border-t border-[#cddcd9] pt-5">
          <label
            htmlFor="persetujuan-wali"
            className="flex items-start gap-3 rounded-[14px] border border-[#ead7b3] bg-[#fbf6ec] px-4 py-3.5 transition hover:border-[#0b6b63]"
          >
            <input
              id="persetujuan-wali"
              name="persetujuanWali"
              type="checkbox"
              checked={form.persetujuanWali}
              onChange={(e) => updateField('persetujuanWali', e.target.checked)}
              disabled={submitting}
              className="mt-0.5 h-5 w-5 shrink-0 rounded border-[#5f6f6c] accent-[#0b6b63]"
            />
            <span className="text-[13px] leading-relaxed text-[#3a4a47]">
              <strong className="font-semibold text-[#12211f]">
                Persetujuan orang tua / wali (UU PDP v1){' '}
                <span className="text-[#b3261e]">*</span>
              </strong>
              <br />
              Wali telah mendapat penjelasan dan menyetujui pencatatan data
              tumbuh kembang anak untuk pelayanan posyandu dan rujukan
              puskesmas.
            </span>
          </label>
        </div>

        {/* Keterangan simpan offline + tombol aksi */}
        <div className="flex flex-col gap-4 border-t border-[#dde5e3] pt-5 md:flex-row md:items-center md:justify-between">
          <div className="flex items-center gap-3 rounded-[14px] border border-[#cce9e5] bg-[#e6f4f2] px-4 py-3 text-[13px] font-medium text-[#3a4a47]">
            <img
              src={iconWifioff}
              alt=""
              width="20"
              height="20"
              className="h-5 w-5 shrink-0"
            />
            <span>Tersimpan di perangkat dan otomatis sinkron saat online.</span>
          </div>

          <div className="flex flex-col-reverse gap-2.5 sm:flex-row sm:justify-end">
            <button
              type="button"
              disabled={submitting}
              onClick={() => {
                setForm(INITIAL_FORM);
                setFeedback(null);
              }}
              className="inline-flex min-h-[52px] items-center justify-center rounded-[12px] border border-[#dde5e3] bg-white px-5 text-[15px] font-semibold text-[#3a4a47] transition hover:border-[#0b6b63] hover:text-[#0b6b63] disabled:opacity-60"
            >
              Reset
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex min-h-[52px] items-center justify-center rounded-[12px] bg-[#0b6b63] px-7 text-[15px] font-semibold text-white transition hover:bg-[#0f8077] active:scale-[0.99] disabled:opacity-60"
            >
              {submitting ? 'Menyimpan...' : 'Simpan balita'}
            </button>
          </div>
        </div>
      </form>
      </div>
    </div>
  );
}
