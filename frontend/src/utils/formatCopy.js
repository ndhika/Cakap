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
  telepon: 'Nomor telepon',
  telepon_wali: 'Nomor telepon wali',
  nik: 'NIK wali',
  persetujuanWali: 'Persetujuan wali',
  persetujuan_wali: 'Persetujuan wali',
  tanggalTimbang: 'Tanggal timbang',
  tanggal_timbang: 'Tanggal timbang',
  beratKg: 'Berat badan',
  berat_kg: 'Berat badan',
  tinggiCm: 'Tinggi atau panjang badan',
  tinggi_cm: 'Tinggi atau panjang badan',
  posisiUkur: 'Posisi ukur',
  posisi_ukur: 'Posisi ukur',
  posyandu_id: 'Posyandu',
  posyanduId: 'Posyandu',
  catatan: 'Catatan tindak lanjut',
  status: 'Status rujukan',
  status_baru: 'Status rujukan',
  kode_tiket: 'Kode tiket',
  otp: 'Kode OTP',
};

const TONE_TITLES = {
  error: 'Perlu diperbaiki',
  warning: 'Perhatian',
  success: 'Berhasil',
  info: 'Informasi',
};

const CODE_COPY_OVERRIDES = {
  NETWORK_OFFLINE: {
    title: 'Koneksi internet terputus',
    hint: 'Pastikan server aktif atau lanjutkan pencatatan yang mendukung mode perangkat.',
  },
  INVALID_CREDENTIALS: {
    title: 'Gagal masuk ke akun',
    hint: 'Periksa kembali ejaan nama pengguna dan huruf besar-kecil kata sandi.',
  },
  UNAUTHENTICATED: {
    title: 'Sesi masuk perlu diperbarui',
    hint: 'Silakan masuk ulang menggunakan nama pengguna dan kata sandi Anda.',
  },
  VALIDATION_ERROR: {
    title: 'Isian belum lengkap atau belum sesuai',
  },
  CONSENT_REQUIRED: {
    title: 'Persetujuan wali belum dicentang',
  },
  FORBIDDEN_ACCESS: {
    title: 'Akses dibatasi sesuai peran dan wilayah',
  },
  FORBIDDEN_POSYANDU: {
    title: 'Akses dibatasi sesuai wilayah posyandu',
  },
  RATE_LIMITED: {
    title: 'Terlalu banyak percobaan',
    hint: 'Tunggu beberapa menit sebelum mencoba kembali.',
  },
  OTP_INVALID: {
    title: 'Kode OTP belum cocok',
    hint: 'Periksa 6 digit kode terbaru atau kirim ulang OTP jika sudah kedaluwarsa.',
  },
  NON_DIAGNOSIS_NOTICE: {
    title: 'Catatan penapisan pertumbuhan',
  },
};

/**
 * Mengubah simbol perbandingan (<, >, <=, >=) sebelum angka menjadi frasa bahasa Indonesia
 * agar kader, bidan, dan ibu tidak perlu menafsirkan simbol matematika.
 */
export function formatComparisonWords(value) {
  if (value === null || value === undefined) return '';
  return String(value)
    .replace(/(?:<=|≤)\s*(?=-?\d)/g, 'maksimal ')
    .replace(/(?:>=|≥)\s*(?=-?\d)/g, 'minimal ')
    .replace(/<\s*(?=-?\d)/g, 'di bawah ')
    .replace(/>\s*(?=-?\d)/g, 'lebih dari ')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

/**
 * Memetakan nama field teknis (snake_case/camelCase) menjadi label Indonesia yang ramah pengguna.
 */
export function formatFieldLabel(field) {
  if (!field) return 'Isian';
  if (FIELD_LABELS[field]) return FIELD_LABELS[field];
  return String(field)
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .replaceAll('_', ' ')
    .replace(/\b\w/g, (char) => char.toUpperCase());
}

/**
 * Menyusun judul, isi pesan ramah pengguna, dan petunjuk tindak lanjut tanpa mengubah objek meta asli.
 */
export function resolveBannerCopy(meta, tone = 'info') {
  const code = String(meta?.code || '').toUpperCase();
  const override = CODE_COPY_OVERRIDES[code] || null;
  const rawMessage = String(meta?.message || '').trim();

  let friendlyMessage = rawMessage;
  if (!friendlyMessage || /^HTTP \d{3}$/i.test(friendlyMessage) || /Failed to fetch/i.test(friendlyMessage)) {
    friendlyMessage =
      tone === 'error'
        ? 'Permintaan belum dapat diproses oleh server. Periksa koneksi lalu coba beberapa saat lagi.'
        : 'Terjadi kendala sementara saat menghubungi server.';
  }

  return {
    title: override?.title || TONE_TITLES[tone] || TONE_TITLES.info,
    message: formatComparisonWords(friendlyMessage),
    hint:
      override?.hint && tone !== 'info' && tone !== 'success'
        ? override.hint
        : null,
  };
}
