const FIELD_LABELS = {
  username: 'Nama pengguna',
  password: 'Kata sandi',
  nama: 'Nama lengkap',
  namaBalita: 'Nama balita',
  nama_balita: 'Nama balita',
  tanggalLahir: 'Tanggal lahir',
  tanggal_lahir: 'Tanggal lahir',
  jenisKelamin: 'Jenis kelamin',
  jenis_kelamin: 'Jenis kelamin',
  namaWali: 'Nama wali',
  nama_wali: 'Nama wali',
  existingWaliId: 'Wali terdaftar',
  telepon: 'Nomor telepon',
  telepon_wali: 'Nomor telepon wali',
  nik: 'NIK wali',
  persetujuanWali: 'Persetujuan wali',
  persetujuan_wali: 'Persetujuan wali',
  berat_kg: 'Berat badan',
  beratKg: 'Berat badan',
  tinggi_cm: 'Tinggi atau panjang badan',
  tinggiCm: 'Tinggi atau panjang badan',
  tanggal_timbang: 'Tanggal timbang',
  tanggalTimbang: 'Tanggal timbang',
  catatan: 'Catatan tindak lanjut',
  status: 'Status rujukan',
  status_baru: 'Status rujukan',
  posyandu_id: 'Posyandu',
  posyanduId: 'Posyandu',
  kode_tiket: 'Kode tiket',
  otp: 'Kode OTP',
};

const TONE_TITLES = {
  error: 'Perlu diperbaiki',
  warning: 'Perhatian',
  success: 'Berhasil',
  info: 'Informasi',
};

const CODE_HINTS = {
  NETWORK_OFFLINE:
    'Pastikan koneksi internet aktif, atau lanjutkan pencatatan offline jika sudah pernah masuk sebelumnya.',
  INVALID_CREDENTIALS:
    'Periksa kembali ejaan nama pengguna serta huruf besar dan kecil pada kata sandi.',
  UNAUTHENTICATED:
    'Sesi masuk Anda telah berakhir. Silakan masuk kembali untuk melanjutkan.',
  TOO_MANY_ATTEMPTS:
    'Tunggu beberapa saat sebelum mencoba masuk kembali agar akun tetap aman.',
  FORBIDDEN_ACCESS:
    'Gunakan akun yang memiliki hak akses untuk halaman ini.',
  FORBIDDEN_POSYANDU:
    'Pilih data yang berada di bawah wilayah posyandu binaan Anda.',
  STANDAR_CACHE_EMPTY:
    'Hubungkan internet lalu tekan Sinkronkan Sekarang agar tabel acuan terunduh ke perangkat.',
  CONSENT_REQUIRED:
    'Centang kotak persetujuan orang tua atau wali di bagian bawah formulir terlebih dahulu.',
  FOLLOWUP_NOTE_REQUIRED:
    'Tuliskan ringkasan pemeriksaan atau rencana intervensi gizi sebelum menyimpan.',
  OTP_INVALID:
    'Periksa 6 digit angka OTP terbaru lalu masukkan kembali sebelum masa berlaku habis.',
  OTP_RATE_LIMITED:
    'Batas permintaan OTP tercapai. Tunggu hingga 1 jam sebelum meminta kode baru.',
};

/**
 * Mengubah simbol perbandingan (<, >, <=, >=) pada teks tampilan menjadi
 * frasa bahasa Indonesia agar langsung terbaca tanpa mengubah data sumber.
 */
export function humanizeComparisonText(text) {
  if (text === null || text === undefined) return '';
  return String(text)
    .replace(/(<=|≤)\s*(?=-?\d)/g, 'maksimal ')
    .replace(/(>=|≥)\s*(?=-?\d)/g, 'minimal ')
    .replace(/<\s*(-?\d)/g, 'di bawah $1')
    .replace(/>\s*(-?\d)/g, 'lebih dari $1')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

export function humanizeFieldName(field) {
  if (!field) return 'Isian';
  const key = String(field);
  if (FIELD_LABELS[key]) return FIELD_LABELS[key];
  const spaced = key
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .replaceAll('_', ' ')
    .trim();
  return spaced.charAt(0).toUpperCase() + spaced.slice(1);
}

export function resolveAlertMetaCopy(tone, code) {
  const normalizedCode = String(code || '').toUpperCase();
  const title = TONE_TITLES[tone] || TONE_TITLES.info;
  const hint = CODE_HINTS[normalizedCode] || '';
  return { title, hint };
}
