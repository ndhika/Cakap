# Checklist QA, Uji NFR 3T, & Lembar Uji Kegunaan (REQ-N07, REQ-N08, REQ-N09, REQ-D06)

Dokumen ini menjadi acuan verifikasi kualitas pra-Gate 3 (G3) dan demo UAS untuk sistem **CAKAP**. Seluruh pengujian menggunakan data sintetis/dummy (0 NIK penduduk asli dan 0 data pribadi nyata).

---

## 1. Ringkasan Target & Verifikasi NFR Otomatis

| Kode | Parameter | Target | Metode Uji | Hasil / Bukti |
|---|---|---|---|---|
| `REQ-D06` | Retensi data pertumbuhan | Default `60` bulan, konfigurabel `60..300` bulan (25 tahun), tanpa auto-delete | `config/cakap.php` + `RetentionPolicy` + `SecurityIdorSuiteTest` | Lulus (`auto_purge_enabled = false`, tolak `< 60` dan `> 300`) |
| `REQ-N07` | Keamanan Anti-IDOR & RBAC | `>= 10` skenario lintas hak & lintas posyandu wajib `403` / `401` | `php artisan test --filter=SecurityIdorSuiteTest` | Lulus (`18` skenario lintas peran/wilayah + envelope `meta`) |
| `REQ-N09` | Backup terenkripsi & pemulihan | Enkripsi `AES-256-GCM`, RPO `<= 24` jam, restore `100%` baris identik | `php artisan cakap:backup` & `--restore` | Lulus (11 tabel domain 100% identik, 0 teks polos di `.enc`) |
| `REQ-N05` | Kalkulasi Z-score di klien | `<= 1` detik per penimbangan | `node --test src/engine/antropometri.test.mjs` | Lulus (`<= 50 ms` rata-rata 100 iterasi) |
| `REQ-N01` | Ukuran bundel PWA | Total precache `<= 5 MB` | `npm run build` di `frontend/` | Lulus (`2.18 MB` precache; `jspdf` & `xlsx` lazy-loaded) |
| `REQ-N01` | Muat awal pada Slow 3G | `<= 8` detik (first load & cold reload) | Chrome DevTools Network -> **Slow 3G** (lihat Bagian 2) | Diisi saat uji lapangan / demo |
| `REQ-N02` | Ketahanan Offline & Force-Close | `0` data hilang saat tab ditutup paksa & `0` duplikat saat sync | Prosedur Bagian 3 | Diisi saat uji lapangan / demo |
| `REQ-N08` | Uji Kegunaan 5 Wakil Pengguna | Pelatihan `<= 15` mnt, input timbang median `<= 45` dtk, `>= 4/5` lulus tugas pertama | Lembar Tugas Bagian 4 | Diisi saat sesi uji 5 responden |

---

## 2. Prosedur Uji Jaringan Slow 3G & Ukuran Bundel (`REQ-N01`)

### A. Verifikasi Ukuran Bundel (`<= 5 MB`)
1. Jalankan build produksi:
   ```powershell
   cd frontend
   npm run build
   ```
2. Catat ukuran total `precache` pada output `vite-plugin-pwa` (batas lulus: `<= 5120 KiB`).
3. Pastikan file hasil ekspor (`jspdf` dan `xlsx`) terpisah ke chunk dinamis agar tidak membebani muat awal.

### B. Simulasi Slow 3G (`<= 8` detik)
1. Jalankan `npm run preview` lalu buka di Google Chrome (`Incognito` agar cache bersih).
2. Buka DevTools (`F12`) -> tab **Network** -> centang **Disable cache** -> pilih profil **Slow 3G**.
3. Muat ulang halaman `/login` dan catat waktu `DOMContentLoaded` dan `Load`:
   - Percobaan 1: `_____ detik`
   - Percobaan 2: `_____ detik`
   - Percobaan 3: `_____ detik`
   - Median: `_____ detik` (Lulus jika `<= 8.0` detik).
4. Matikan **Disable cache**, muat ulang sekali lagi untuk memastikan Service Worker melayani aset dari cache lokal secara instan.

---

## 3. Prosedur Uji Force-Close Offline & Sinkronisasi Tanpa Duplikasi (`REQ-N02`, `REQ-N03`)

1. Login sebagai `kader01` / `Password123!` saat online agar cache IndexedDB (`standar_antropometri` & balita posyandu) terisi penuh.
2. Buka DevTools (`F12`) -> tab **Network** -> ubah ke **Offline**.
3. Lakukan 2 aksi offline:
   - Daftarkan 1 balita baru di `/kader/balita/baru` (isi wajib saja + centang persetujuan UU PDP v1).
   - Catat 1 penimbangan balita di `/kader/timbang` (picu kondisi risiko agar tiket rujukan terbit offline).
4. Catat angka antrean di header (`N menunggu`).
5. **Tutup paksa tab browser** (atau tutup seluruh jendela Chrome), lalu buka kembali `http://localhost:5173` dalam kondisi **masih Offline**.
6. **Verifikasi Ketahanan**:
   - [ ] Aplikasi tetap terbuka ke halaman Kader tanpa meminta login ulang.
   - [ ] Balita baru, penimbangan, tiket rujukan, dan angka antrean di IndexedDB tetap utuh (`0` data hilang).
7. Kembalikan jaringan ke **Online** dan tunggu auto-sync (`<= 60` detik) atau klik **Sinkronkan**:
   - [ ] Antrean turun menjadi `0`.
   - [ ] Tidak ada baris duplikat pada database server maupun di perangkat.

---

## 4. Prosedur Verifikasi Backup Terenkripsi & Restore (`REQ-N09`)

```powershell
cd backend

# 1. Buat arsip backup terenkripsi AES-256-GCM ke storage/app/backups/
php artisan cakap:backup

# 2. Uji pemulihan ke file SQLite kosong baru (ganti nama file .enc sesuai output langkah 1)
php artisan cakap:backup --restore="storage/app/backups/cakap_YYYYMMDD_HHMMSS.enc" --target="storage/app/backups/restore_check.sqlite"
```

- [ ] Output langkah 1 menampilkan `Backup terenkripsi dibuat: storage/app/backups/cakap_YYYYMMDD_HHMMSS.enc`.
- [ ] Output langkah 2 menampilkan total baris terpulihkan `100%` identik pada seluruh 11 tabel domain.
- [ ] Folder `storage/app/backups/` tidak muncul di `git status` (sudah diabaikan `.gitignore`).
- [ ] Hapus file uji `restore_check.sqlite` setelah verifikasi selesai.

---

## 5. Lembar Tugas Uji Kegunaan 5 Wakil Pengguna (`REQ-N08`)

**Ketentuan Pelaksanaan:**
- Jumlah responden: **5 wakil pengguna** (kader/mahasiswa yang memerankan kader & bidan).
- Durasi pengarahan/pelatihan awal: **`<= 15` menit** per sesi.
- Kriteria kelulusan: **`>= 4 dari 5` responden** menyelesaikan seluruh tugas pada percobaan pertama tanpa intervensi langsung, dengan median waktu input timbang 1 layar **`<= 45` detik**.

### Daftar 5 Tugas Uji
- **T1 (Login & Kesiapan Offline):** Masuk memakai akun `kader01`, pastikan indikator siap pakai dan jumlah standar Permenkes 2/2020 termuat.
- **T2 (Daftar Balita Cepat):** Buka `/kader/balita/baru`, daftarkan 1 balita dummy tanpa mengisi telepon/NIK, centang persetujuan UU PDP v1, lalu simpan.
- **T3 (Timbang 1 Layar - Diukur Waktu `<= 45` dtk):** Buka `/kader/timbang`, pilih balita, masukkan berat (kg), tinggi (cm), posisi ukur, simpan, dan baca status gizi + warna risiko.
- **T4 (Tiket Rujukan & Tindak Lanjut Bidan):** Tampilkan tiket rujukan / QR luring (pastikan 0 NIK), lalu login `bidan01` untuk melihat antrean di `/bidan/rujukan` dan mencatat 1 tindak lanjut.
- **T5 (Rekap SKDN & Audit):** Ekspor PDF/Excel di `/skdn` (pastikan 0 nama balita & 0 NIK), lalu cek catatan `ekspor_rekap_skdn` di tab **Jejak audit** (`/bidan/kelola`).

### Tabel Pencatatan Responden

| Responden | Peran Simulasi | Durasi Pelatihan (mnt) | T1 (L/G) | T2 (L/G) | T3 Waktu (dtk) | T4 (L/G) | T5 (L/G) | Status Akhir | Catatan Hambatan |
|---|---|---:|:---:|:---:|---:|:---:|:---:|:---:|---|
| R1 | Kader / Bidan | | | | | | | | |
| R2 | Kader / Bidan | | | | | | | | |
| R3 | Kader / Bidan | | | | | | | | |
| R4 | Kader / Bidan | | | | | | | | |
| R5 | Kader / Bidan | | | | | | | | |

*Keterangan: `L` = Lulus percobaan pertama, `G` = Gagal / perlu bantuan.*

**Ringkasan Hasil Sesi:**
- Jumlah lulus percobaan pertama: `___ / 5` (Target: `>= 4 / 5`)
- Median waktu T3 (input 1 layar): `___ detik` (Target: `<= 45` detik)
- Keputusan Gate 3 (`REQ-N08`): `[ ] LULUS` / `[ ] PERLU PERBAIKAN`
