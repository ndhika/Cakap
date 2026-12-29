import { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { daftarkanBalitaOffline } from '../db/balitaRepository';

const INITIAL_FORM = {
  namaBalita: '',
  tanggalLahir: '',
  jenisKelamin: 'P',
  namaWali: '',
  telepon: '',
};

const INPUT_CLASS =
  'w-full rounded-2xl border border-slate-200 bg-white px-4 py-3.5 text-[15px] text-slate-900 shadow-[0_1px_2px_rgba(0,0,0,0.03)] placeholder:text-slate-400 focus:border-[#0d635d] focus:outline-none focus:ring-2 focus:ring-[#0d635d]/15';

function formatTanggal(isoDate) {
  if (!isoDate) return '';
  const [y, m, d] = isoDate.split('-');
  return `${d} / ${m} / ${y}`;
}

export default function DaftarBalitaPage() {
  const [form, setForm] = useState(INITIAL_FORM);
  const [feedback, setFeedback] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const dateRef = useRef(null);

  function updateField(field, value) {
    setForm((prev) => ({ ...prev, [field]: value }));
    if (feedback) setFeedback(null);
  }

  function openDatePicker() {
    const el = dateRef.current;
    if (!el) return;
    if (typeof el.showPicker === 'function') el.showPicker();
    else el.click();
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setSubmitting(true);
    try {
      const result = await daftarkanBalitaOffline(form);
      setFeedback(result);
      if (result.success) setForm(INITIAL_FORM);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen bg-slate-100 sm:py-6">
      <div className="mx-auto flex min-h-screen max-w-[430px] flex-col bg-white sm:min-h-[844px] sm:rounded-3xl sm:shadow-sm">
        <header className="sticky top-0 z-10 flex items-center gap-3 bg-white px-4 pt-5 pb-4">
          <Link
            to="/"
            aria-label="Kembali"
            className="flex h-8 w-8 items-center justify-center rounded-full text-slate-900 hover:bg-slate-100"
          >
            <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" />
            </svg>
          </Link>
          <h1 className="text-[19px] font-bold tracking-tight text-slate-900">
            Daftarkan balita
          </h1>
        </header>

        <form onSubmit={handleSubmit} className="flex flex-1 flex-col px-4 pt-2 pb-6">
          <section className="space-y-4">
            <h2 className="text-[16px] font-bold text-slate-900">Data balita</h2>

            <div>
              <label className="mb-1.5 block text-[13px] font-semibold text-slate-600">
                Nama balita
              </label>
              <input
                type="text"
                maxLength={80}
                value={form.namaBalita}
                onChange={(e) => updateField('namaBalita', e.target.value)}
                placeholder="Aisyah Rahma P."
                className={INPUT_CLASS}
              />
            </div>

            <div>
              <label className="mb-1.5 block text-[13px] font-semibold text-slate-600">
                Tanggal lahir
              </label>
              <div
                onClick={openDatePicker}
                className="flex cursor-pointer items-center gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-3.5 shadow-[0_1px_2px_rgba(0,0,0,0.03)] focus-within:border-[#0d635d] focus-within:ring-2 focus-within:ring-[#0d635d]/15"
              >
                <svg className="h-5 w-5 shrink-0 text-slate-600" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M12 8v4l3 2m6-2a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
                <span className={`text-[15px] ${form.tanggalLahir ? 'text-slate-900' : 'text-slate-400'}`}>
                  {form.tanggalLahir ? formatTanggal(form.tanggalLahir) : '12 / 09 / 2025'}
                </span>
                <input
                  ref={dateRef}
                  type="date"
                  value={form.tanggalLahir}
                  onChange={(e) => updateField('tanggalLahir', e.target.value)}
                  className="sr-only"
                  tabIndex={-1}
                />
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-[13px] font-semibold text-slate-600">
                Jenis kelamin
              </label>
              <div className="grid grid-cols-2 rounded-2xl bg-[#e7f3f1] p-1">
                {[['L', 'Laki-laki'], ['P', 'Perempuan']].map(([val, label]) => (
                  <button
                    key={val}
                    type="button"
                    onClick={() => updateField('jenisKelamin', val)}
                    className={`rounded-xl py-2.5 text-[14px] font-semibold transition ${
                      form.jenisKelamin === val
                        ? 'bg-white text-[#0d635d] shadow-sm'
                        : 'text-slate-500'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
          </section>

          <section className="mt-7 space-y-4">
            <h2 className="text-[16px] font-bold text-slate-900">Data wali</h2>

            <div>
              <label className="mb-1.5 block text-[13px] font-semibold text-slate-600">
                Nama wali
              </label>
              <input
                type="text"
                maxLength={80}
                value={form.namaWali}
                onChange={(e) => updateField('namaWali', e.target.value)}
                placeholder="Rina Wulandari"
                className={INPUT_CLASS}
              />
            </div>

            <div>
              <label className="mb-1.5 block text-[13px] font-semibold text-slate-600">
                Nomor telepon wali
              </label>
              <input
                type="tel"
                value={form.telepon}
                onChange={(e) => updateField('telepon', e.target.value)}
                placeholder="0812 3456 3921"
                className={INPUT_CLASS}
              />
              <p className="mt-1.5 text-[12px] text-slate-500">
                Dipakai untuk kode OTP ibu balita
              </p>
            </div>
          </section>

          <div className="mt-7 flex items-center gap-3 rounded-2xl border border-[#d1e7e4] bg-[#eaf5f3] px-4 py-4 text-[13px] font-medium text-slate-700">
            <svg className="h-5 w-5 shrink-0 text-[#0d635d]" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M3 3l18 18M8.5 16.5a5 5 0 017 0M5 13a10 10 0 014.1-2.4m5.8.2A10 10 0 0119 13M2 9.5a15 15 0 014.6-2.8m5.6-1.2A15 15 0 0122 9.5M12 20h.01" />
            </svg>
            <span>Tersimpan di perangkat; sinkron otomatis.</span>
          </div>

          {feedback && (
            <p
              className={`mt-3 rounded-xl px-3.5 py-2.5 text-xs ${
                feedback.success
                  ? 'bg-[#e6f3f1] text-[#0b564e]'
                  : 'bg-rose-50 text-rose-800'
              }`}
            >
              {feedback.meta.message}
            </p>
          )}

          <div className="mt-auto pt-8">
            <button
              type="submit"
              disabled={submitting}
              className="w-full rounded-2xl bg-[#0d635d] py-3.5 text-[15px] font-bold text-white shadow-sm transition hover:bg-[#0a514c] disabled:opacity-60"
            >
              {submitting ? 'Menyimpan...' : 'Simpan balita'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}