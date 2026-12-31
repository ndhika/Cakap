import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import ibuDekor1 from '../assets/figma/ibu-dekor-1.svg';
import ibuDekor2 from '../assets/figma/ibu-dekor-2.svg';
import iconBack from '../assets/figma/icon-back.svg';
import iconChat from '../assets/figma/icon-chat.svg';
import iconLockInfo from '../assets/figma/icon-lock-info.svg';
import iconShieldBrand from '../assets/figma/icon-shield-brand.svg';
import AlertBanner from '../components/AlertBanner.jsx';
import KmsChart from '../components/KmsChart.jsx';
import {
  createLocalMeta,
  requestIbuOtp,
  verifyIbuOtp,
} from '../services/api.js';

const DEFAULT_DISCLAIMER_TITLE =
  'Informasi Pemantauan Pertumbuhan (Bukan Diagnosis Medis)';
const DEFAULT_DISCLAIMER_MESSAGE =
  'Grafik KMS dan ringkasan ini merupakan hasil penapisan awal pertumbuhan Posyandu berbasis tabel acuan Permenkes No. 2 Tahun 2020, bukan diagnosis medis. Jika ada tanda risiko atau pertanyaan kesehatan anak, silakan berkonsultasi dengan Bidan Desa atau Puskesmas terdekat.';

const STATUS_BADGE_STYLES = {
  baik: 'border-[#1e7b46]/30 bg-[#e3f4ea] text-[#1e7b46]',
  pantau: 'border-[#f2a93b]/60 bg-[#fdf1d8] text-[#8f5b00]',
  perhatian: 'border-[#b3261e]/35 bg-[#fbe4e1] text-[#b3261e]',
  belum_ada_data: 'border-[#dde5e3] bg-[#f5f8f7] text-[#5f6f6c]',
};

const NT_BADGE_STYLES = {
  N: 'bg-[#e3f4ea] text-[#1e7b46]',
  T: 'bg-[#fdf1d8] text-[#8f5b00]',
  BELUM: 'bg-[#e1edfa] text-[#1d5fa8]',
};

function normalizeDigits(value) {
  return String(value || '').replace(/\D+/g, '');
}

function formatCountdown(seconds) {
  const safe = Math.max(0, Number(seconds) || 0);
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export default function PortalIbuPage() {
  const [step, setStep] = useState('phone'); // 'phone' | 'otp' | 'dashboard'
  const [telepon, setTelepon] = useState('');
  const [otp, setOtp] = useState('');
  const [countdown, setCountdown] = useState(0);
  const [isLoading, setIsLoading] = useState(false);
  const [feedback, setFeedback] = useState(null);
  const [portalData, setPortalData] = useState(null);
  const [selectedChildId, setSelectedChildId] = useState(null);

  useEffect(() => {
    if (step !== 'otp' || countdown <= 0) return undefined;
    const timer = window.setInterval(() => {
      setCountdown((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [step, countdown]);

  const activeChildren = portalData?.anak || [];
  const activeChild =
    activeChildren.find((item) => item.balita_id === selectedChildId) ||
    activeChildren[0] ||
    null;

  async function handleRequestOtp(event) {
    if (event) event.preventDefault();
    const cleaned = normalizeDigits(telepon);
    if (cleaned.length < 8 || cleaned.length > 15) {
      setFeedback(
        createLocalMeta({
          success: false,
          level: 'warning',
          code: 'PHONE_INVALID',
          message: 'Masukkan nomor telepon wali yang valid (8-15 digit angka).',
        }),
      );
      return;
    }

    setIsLoading(true);
    setFeedback(null);
    try {
      const response = await requestIbuOtp(cleaned);
      setTelepon(cleaned);
      setOtp('');
      setCountdown(Number(response?.data?.expires_in_seconds) || 300);
      setStep('otp');
      setFeedback(response);
    } catch (error) {
      setFeedback(
        error?.payload?.meta
          ? error.payload
          : createLocalMeta({
              success: false,
              level: 'error',
              code: error?.code || 'OTP_REQUEST_FAILED',
              message:
                error?.message ||
                'Tidak dapat mengirim permintaan OTP saat ini. Periksa koneksi Anda.',
              errors: error?.errors || null,
            }),
      );
    } finally {
      setIsLoading(false);
    }
  }

  async function handleVerifyOtp(event) {
    event.preventDefault();
    const cleanedOtp = normalizeDigits(otp).slice(0, 6);
    if (cleanedOtp.length !== 6) {
      setFeedback(
        createLocalMeta({
          success: false,
          level: 'warning',
          code: 'OTP_FORMAT_INVALID',
          message: 'Kode OTP harus terdiri dari tepat 6 digit angka.',
        }),
      );
      return;
    }

    setIsLoading(true);
    setFeedback(null);
    try {
      const response = await verifyIbuOtp(telepon, cleanedOtp);
      const data = response?.data || null;
      setPortalData(data);
      setSelectedChildId(data?.anak?.[0]?.balita_id || null);
      setStep('dashboard');
      setOtp('');
      setCountdown(0);
      setFeedback(null);
    } catch (error) {
      setFeedback(
        error?.payload?.meta
          ? error.payload
          : createLocalMeta({
              success: false,
              level: 'error',
              code: error?.code || 'OTP_VERIFY_FAILED',
              message:
                error?.message ||
                'Verifikasi OTP gagal. Pastikan kode benar dan belum kedaluwarsa.',
              errors: error?.errors || null,
            }),
      );
    } finally {
      setIsLoading(false);
    }
  }

  function handleChangePhone() {
    setStep('phone');
    setOtp('');
    setCountdown(0);
    setFeedback(null);
  }

  function handleLogoutPortal() {
    setPortalData(null);
    setSelectedChildId(null);
    setOtp('');
    setCountdown(0);
    setStep('phone');
    setFeedback(
      createLocalMeta({
        success: true,
        level: 'info',
        code: 'PORTAL_IBU_CLOSED',
        message: 'Sesi Portal Ibu telah ditutup.',
      }),
    );
  }

  if (step === 'dashboard' && portalData) {
    const disclaimerTitle =
      portalData.disclaimer?.title || DEFAULT_DISCLAIMER_TITLE;
    const disclaimerMessage =
      portalData.disclaimer?.message || DEFAULT_DISCLAIMER_MESSAGE;
    const ringkasan = activeChild?.ringkasan_awam || null;
    const lastMeasure = ringkasan?.penimbangan_terakhir || null;
    const statusStyle =
      STATUS_BADGE_STYLES[ringkasan?.tingkat] ||
      STATUS_BADGE_STYLES.belum_ada_data;

    return (
      <div className="cakap-canvas min-h-screen px-3 py-4 md:px-6 md:py-8">
        <div className="mx-auto w-full max-w-[860px] space-y-4">
          {/* Header Portal Ibu */}
          <header className="relative flex flex-wrap items-center justify-between gap-3 overflow-hidden rounded-[18px] bg-[#084f49] px-4 py-4 text-white shadow-[0_4px_16px_rgba(6,61,56,0.14)] md:px-6">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -top-8 -right-6 h-24 w-24 rounded-full bg-[#f2a93b]/25"
            />
            <div className="relative z-10 flex items-center gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[12px] bg-white">
                <img
                  src={iconShieldBrand}
                  alt=""
                  width="24"
                  height="24"
                  className="h-6 w-6"
                />
              </div>
              <div>
                <h1 className="font-display text-[18px] leading-tight font-extrabold text-white">
                  Portal KMS Ibu Balita
                </h1>
                <p className="text-[13px] text-[#cce9e5]">
                  {portalData.wali?.nama || 'Wali Balita'}
                  {portalData.wali?.hubungan
                    ? ` · ${portalData.wali.hubungan}`
                    : ''}
                  {portalData.wali?.telepon_masked
                    ? ` (${portalData.wali.telepon_masked})`
                    : ''}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={handleLogoutPortal}
              className="relative z-10 inline-flex min-h-[44px] items-center justify-center rounded-[10px] border border-white/25 bg-white/12 px-4 text-[14px] font-semibold text-white transition hover:bg-white/20"
            >
              Keluar
            </button>
          </header>

          {/* Kotak Penafian Resmi (NON_DIAGNOSIS_NOTICE) */}
          <section aria-label="Penafian non-diagnosis">
            <AlertBanner
              response={createLocalMeta({
                success: true,
                level: 'warning',
                code: 'NON_DIAGNOSIS_NOTICE',
                message: `${disclaimerTitle}: ${disclaimerMessage}`,
              })}
            />
          </section>

          {activeChildren.length === 0 ? (
            <section className="rounded-[18px] border border-[#dde5e3] bg-white p-6 text-center">
              <h2 className="font-display text-[17px] font-bold text-[#12211f]">
                Belum ada data anak yang terhubung
              </h2>
              <p className="mt-1.5 text-[14px] text-[#5f6f6c]">
                Hubungi Kader Posyandu tempat anak ditimbang untuk memastikan
                nomor telepon wali sudah terdaftar.
              </p>
            </section>
          ) : (
            <>
              {/* Tab Pemilih Anak */}
              {activeChildren.length > 1 && (
                <nav
                  aria-label="Pilih anak"
                  className="flex flex-wrap gap-2"
                >
                  {activeChildren.map((child) => {
                    const isSelected = child.balita_id === activeChild?.balita_id;
                    return (
                      <button
                        key={child.balita_id}
                        type="button"
                        onClick={() => setSelectedChildId(child.balita_id)}
                        className={`inline-flex min-h-[44px] items-center gap-2 rounded-[12px] border px-4 text-[14px] font-semibold transition ${
                          isSelected
                            ? 'border-[#0b6b63] bg-[#0b6b63] text-white'
                            : 'border-[#dde5e3] bg-white text-[#12211f] hover:bg-[#e6f4f2]'
                        }`}
                      >
                        <span>{child.nama}</span>
                        <span
                          className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${
                            isSelected
                              ? 'bg-white/20 text-white'
                              : 'bg-[#f5f8f7] text-[#5f6f6c]'
                          }`}
                        >
                          {child.jenis_kelamin === 'P' ? 'P' : 'L'}
                        </span>
                      </button>
                    );
                  })}
                </nav>
              )}

              {/* Kartu Ringkasan Bahasa Awam */}
              {activeChild && (
                <section className="rounded-[18px] border border-[#dde5e3] bg-white p-4 md:p-6">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <h2 className="font-display text-[20px] font-bold text-[#12211f]">
                        {activeChild.nama}
                      </h2>
                      <p className="mt-0.5 text-[13px] text-[#5f6f6c]">
                        {activeChild.jenis_kelamin === 'P'
                          ? 'Perempuan'
                          : 'Laki-laki'}{' '}
                        · Lahir {activeChild.tanggal_lahir} ·{' '}
                        {activeChild.posyandu?.nama || 'Posyandu'}
                      </p>
                    </div>
                    <span
                      className={`inline-flex items-center rounded-full border px-3 py-1.5 text-[13px] font-bold ${statusStyle}`}
                    >
                      {ringkasan?.status_label || 'Pemantauan Posyandu'}
                    </span>
                  </div>

                  {ringkasan && (
                    <div className="mt-4 rounded-[14px] bg-[#f5f8f7] p-4">
                      <p className="text-[14px] leading-relaxed font-medium text-[#12211f]">
                        {ringkasan.penjelasan}
                      </p>
                      <p className="mt-1.5 text-[13px] leading-relaxed text-[#5f6f6c]">
                        {ringkasan.saran}
                      </p>
                    </div>
                  )}

                  {lastMeasure && (
                    <dl className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                      <div className="rounded-[12px] border border-[#dde5e3] bg-white px-3.5 py-2.5">
                        <dt className="text-[12px] text-[#5f6f6c]">
                          Tanggal timbang
                        </dt>
                        <dd className="mt-0.5 text-[15px] font-bold text-[#12211f]">
                          {lastMeasure.tanggal_timbang}
                        </dd>
                      </div>
                      <div className="rounded-[12px] border border-[#dde5e3] bg-white px-3.5 py-2.5">
                        <dt className="text-[12px] text-[#5f6f6c]">Umur</dt>
                        <dd className="mt-0.5 text-[15px] font-bold text-[#12211f]">
                          {lastMeasure.umur_bulan} bulan
                        </dd>
                      </div>
                      <div className="rounded-[12px] border border-[#dde5e3] bg-white px-3.5 py-2.5">
                        <dt className="text-[12px] text-[#5f6f6c]">
                          Berat badan
                        </dt>
                        <dd className="mt-0.5 text-[15px] font-bold text-[#0b6b63]">
                          {Number(lastMeasure.berat_kg).toFixed(2)} kg
                        </dd>
                      </div>
                      <div className="rounded-[12px] border border-[#dde5e3] bg-white px-3.5 py-2.5">
                        <dt className="text-[12px] text-[#5f6f6c]">
                          Tinggi / PB
                        </dt>
                        <dd className="mt-0.5 text-[15px] font-bold text-[#12211f]">
                          {Number(lastMeasure.tinggi_cm).toFixed(1)} cm
                        </dd>
                      </div>
                    </dl>
                  )}
                </section>
              )}

              {/* Grafik KMS BB/U */}
              {activeChild && (
                <section className="rounded-[18px] border border-[#dde5e3] bg-white p-4 md:p-6">
                  <div className="mb-3">
                    <h3 className="font-display text-[17px] font-bold text-[#12211f]">
                      Grafik KMS Berat Badan menurut Umur (BB/U)
                    </h3>
                    <p className="mt-0.5 text-[13px] text-[#5f6f6c]">
                      Acuan standar Permenkes No. 2 Tahun 2020 untuk anak{' '}
                      {activeChild.jenis_kelamin === 'P'
                        ? 'perempuan'
                        : 'laki-laki'}
                      .
                    </p>
                  </div>
                  <KmsChart
                    kurvaBbu={activeChild.kurva_bbu || []}
                    riwayat={activeChild.riwayat || []}
                    jenisKelamin={activeChild.jenis_kelamin}
                  />
                </section>
              )}

              {/* Riwayat Penimbangan Ringkas */}
              {activeChild && (
                <section className="rounded-[18px] border border-[#dde5e3] bg-white p-4 md:p-6">
                  <h3 className="font-display text-[17px] font-bold text-[#12211f]">
                    Riwayat Penimbangan Anak
                  </h3>
                  {(activeChild.riwayat || []).length === 0 ? (
                    <p className="mt-3 rounded-[12px] bg-[#f5f8f7] px-4 py-3 text-[13px] text-[#5f6f6c]">
                      Belum ada riwayat penimbangan yang tercatat.
                    </p>
                  ) : (
                    <div className="mt-3 overflow-x-auto">
                      <table className="w-full min-w-[520px] border-collapse text-left text-[13px]">
                        <thead>
                          <tr className="border-b border-[#dde5e3] text-[#5f6f6c]">
                            <th className="py-2.5 pr-3 font-semibold">Tanggal</th>
                            <th className="py-2.5 pr-3 font-semibold">Umur</th>
                            <th className="py-2.5 pr-3 font-semibold">Berat</th>
                            <th className="py-2.5 pr-3 font-semibold">Tinggi</th>
                            <th className="py-2.5 pr-3 font-semibold">Status</th>
                            <th className="py-2.5 font-semibold">Keterangan BB/U</th>
                          </tr>
                        </thead>
                        <tbody>
                          {activeChild.riwayat.map((row) => {
                            const ntStyle =
                              NT_BADGE_STYLES[row.naik_tidak] ||
                              NT_BADGE_STYLES.BELUM;
                            return (
                              <tr
                                key={row.penimbangan_id}
                                className="border-b border-[#dde5e3]/70 last:border-b-0"
                              >
                                <td className="py-2.5 pr-3 font-medium text-[#12211f]">
                                  {row.tanggal_timbang}
                                </td>
                                <td className="py-2.5 pr-3 text-[#3a4a47]">
                                  {row.umur_bulan} bln
                                </td>
                                <td className="py-2.5 pr-3 font-semibold text-[#12211f]">
                                  {Number(row.berat_kg).toFixed(2)} kg
                                </td>
                                <td className="py-2.5 pr-3 text-[#3a4a47]">
                                  {Number(row.tinggi_cm).toFixed(1)} cm
                                </td>
                                <td className="py-2.5 pr-3">
                                  <span
                                    className={`inline-block rounded-full px-2.5 py-0.5 text-[11px] font-bold ${ntStyle}`}
                                  >
                                    {row.naik_tidak}
                                  </span>
                                </td>
                                <td className="py-2.5 text-[#3a4a47]">
                                  {row.kategori_bbu || '-'}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}
                </section>
              )}
            </>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="cakap-canvas flex min-h-screen flex-col items-center justify-start md:justify-center md:px-6 md:py-10">
      <div className="flex min-h-screen w-full flex-col bg-[#e9f0ee] md:min-h-0 md:max-w-[520px] md:overflow-hidden md:rounded-[24px] md:border md:border-[#cddcd9] md:bg-white md:shadow-[0_14px_36px_rgba(16,33,31,0.09)]">
        <header className="flex min-h-[64px] items-center justify-between gap-3 border-b border-white/10 bg-[#084f49] px-4 text-white md:px-6">
          <h1 className="font-display text-[18px] font-extrabold text-white">
            Masuk ibu balita
          </h1>
          <Link
            to="/login"
            className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-[10px] border border-white/25 bg-white/12 px-3 text-[13px] font-semibold text-white transition hover:bg-white/20"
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
        </header>

        <div className="relative overflow-hidden bg-[#e6f4f2] px-6 py-7 text-center">
          <img
            src={ibuDekor1}
            alt=""
            aria-hidden="true"
            width="92"
            height="92"
            className="pointer-events-none absolute top-3 right-3 h-[92px] w-[92px] select-none"
          />
          <img
            src={ibuDekor2}
            alt=""
            aria-hidden="true"
            width="80"
            height="80"
            className="pointer-events-none absolute top-0 left-2 h-[80px] w-[80px] select-none"
          />
          <img
            src={iconShieldBrand}
            alt=""
            width="48"
            height="48"
            className="relative z-10 mx-auto h-12 w-12"
          />
          <p className="relative z-10 mt-4 text-[14px] font-semibold text-[#3a4a47]">
            {step === 'phone'
              ? 'Pantau tumbuh anak lewat kode OTP'
              : 'Masukkan 6 digit kode OTP Anda'}
          </p>
        </div>

        <main className="flex-1 space-y-4 bg-[#e9f0ee] px-4 py-5 md:bg-white md:px-6 md:py-6">
          {feedback && (
            <AlertBanner
              response={feedback}
              onDismiss={() => setFeedback(null)}
            />
          )}

          {step === 'phone' ? (
            <form onSubmit={handleRequestOtp} className="space-y-4">
              <div>
                <label
                  htmlFor="ibu-telepon"
                  className="mb-1.5 block text-[13px] font-semibold text-[#3a4a47]"
                >
                  Nomor telepon wali
                </label>
                <div className="relative flex items-center">
                  <img
                    src={iconChat}
                    alt=""
                    aria-hidden="true"
                    width="20"
                    height="20"
                    className="pointer-events-none absolute left-3.5 h-5 w-5"
                  />
                  <input
                    id="ibu-telepon"
                    type="tel"
                    inputMode="numeric"
                    autoComplete="tel"
                    value={telepon}
                    onChange={(e) => setTelepon(e.target.value)}
                    placeholder="Contoh: 081200000001"
                    className="block min-h-[48px] w-full rounded-[10px] border border-[#dde5e3] bg-white pr-3.5 pl-10 text-base text-[#12211f] focus:border-[#0b6b63] focus:outline-none"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={isLoading}
                className="inline-flex min-h-[52px] w-full items-center justify-center rounded-[12px] bg-[#0b6b63] px-4 text-[15px] font-semibold text-white transition hover:bg-[#0f8077] disabled:opacity-60"
              >
                {isLoading ? 'Mengirim kode OTP...' : 'Kirim Kode OTP'}
              </button>
            </form>
          ) : (
            <form onSubmit={handleVerifyOtp} className="space-y-4">
              <div className="flex items-center justify-between rounded-[12px] border border-[#dde5e3] bg-[#f5f8f7] px-3.5 py-2.5 text-[13px]">
                <span className="text-[#3a4a47]">
                  Nomor: <strong className="text-[#12211f]">{telepon}</strong>
                </span>
                <button
                  type="button"
                  onClick={handleChangePhone}
                  className="font-semibold text-[#0b6b63] hover:underline"
                >
                  Ganti nomor
                </button>
              </div>

              <div>
                <div className="mb-1.5 flex items-center justify-between gap-2">
                  <label
                    htmlFor="ibu-otp"
                    className="block text-[13px] font-semibold text-[#3a4a47]"
                  >
                    Kode OTP (6 digit)
                  </label>
                  <span
                    className={`text-[12px] font-semibold ${
                      countdown > 0 ? 'text-[#0b6b63]' : 'text-[#b3261e]'
                    }`}
                  >
                    {countdown > 0
                      ? `Berlaku ${formatCountdown(countdown)}`
                      : 'Waktu habis'}
                  </span>
                </div>
                <input
                  id="ibu-otp"
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={6}
                  value={otp}
                  onChange={(e) =>
                    setOtp(normalizeDigits(e.target.value).slice(0, 6))
                  }
                  placeholder="••••••"
                  className="block min-h-[52px] w-full rounded-[10px] border border-[#dde5e3] bg-white px-4 text-center font-mono text-[22px] font-bold tracking-[0.45em] text-[#12211f] focus:border-[#0b6b63] focus:outline-none"
                />
                <p className="mt-1.5 text-[12px] text-[#5f6f6c]">
                  Maksimal 3 kali percobaan salah. Pada mode demo, kode OTP
                  tercatat di log simulasi server.
                </p>
              </div>

              <button
                type="submit"
                disabled={isLoading}
                className="inline-flex min-h-[52px] w-full items-center justify-center rounded-[12px] bg-[#0b6b63] px-4 text-[15px] font-semibold text-white transition hover:bg-[#0f8077] disabled:opacity-60"
              >
                {isLoading ? 'Memverifikasi...' : 'Verifikasi & Lihat KMS'}
              </button>

              <button
                type="button"
                disabled={isLoading}
                onClick={handleRequestOtp}
                className="inline-flex min-h-[46px] w-full items-center justify-center rounded-[12px] border-[1.5px] border-[#0b6b63] bg-white px-4 text-[14px] font-semibold text-[#0b6b63] transition hover:bg-[#e6f4f2] disabled:opacity-60"
              >
                Kirim ulang OTP
              </button>
            </form>
          )}

          <div className="flex items-center gap-3 rounded-[14px] border border-[#1d5fa8]/35 bg-[#e1edfa] px-3.5 py-3.5">
            <img
              src={iconLockInfo}
              alt=""
              aria-hidden="true"
              width="20"
              height="20"
              className="h-5 w-5 shrink-0"
            />
            <p className="text-[13px] font-medium text-[#3a4a47]">
              Hanya data anak Anda yang dapat dilihat.
            </p>
          </div>
        </main>
      </div>
    </div>
  );
}
