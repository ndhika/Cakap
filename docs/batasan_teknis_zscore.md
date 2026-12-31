# Batasan Teknis, Metodologi Z-Score, & Ruang Lingkup Prototipe CAKAP

Dokumen ini mencatat perilaku aktual yang terimplementasi pada prototipe **CAKAP** agar dokumentasi, demo, dan pengujian tidak melebih-lebihkan (*overclaim*) kemampuan sistem dibandingkan kode yang berjalan.

---

## 1. Metodologi Penapisan Z-Score (Pendekatan Linier 1-SD vs Rumus Klinis WHO LMS)

Mesin antropometri di klien (`frontend/src/engine/antropometri.js`, fungsi `hitungZScore`) dan di server (`backend/app/Services/AntropometriService.php`, metode `hitungZScore`) menggunakan **pendekatan jarak linier 1-SD per sisi** berbasis kolom tabel acuan (`median`, `sd_min1`, `sd_plus1`), dibulatkan 2 desimal (*half-up*):

- Jika nilai ukur `x > median`: `z = roundHalfUp((x - median) / (sd_plus1 - median), 2)`
- Jika nilai ukur `x < median`: `z = roundHalfUp((x - median) / (median - sd_min1), 2)`
- Jika nilai ukur `x == median`: `z = 0`

**Batasan yang wajib dipahami:**

1. Sistem **tidak** menghitung transformasi pangkat **WHO Anthro LMS** (`((X / M)^L - 1) / (L * S)` beserta koreksi ekor SD23 untuk `|z| > 3`).
2. Pada kurva berat badan yang condong (*skewed*) seperti `BB/U`, `BB/PB`, dan `BB/TB`, angka Z-score di luar rentang `-2 SD` sampai `+2 SD` merupakan **hampiran linier cepat**, sehingga dapat berbeda beberapa persepuluh SD dari perangkat lunak klinis WHO Anthro.
3. Seluruh keluaran Z-score, kategori gizi, dan status `Perlu Rujukan` di CAKAP berfungsi sebagai **penapisan awal meja posyandu (skrining rujukan dini)**, **bukan diagnosis medis atau klinis**. Keputusan klinis tetap berada di tangan Bidan Desa, Petugas Gizi, atau Dokter Puskesmas.

---

## 2. Resolusi & Sumber Tabel Acuan Lokal

Dataset lokal berada di `backend/database/seeders/data/standar_antropometri_pmk_2_2020.json` dengan total **848 baris** untuk kedua jenis kelamin (`L` dan `P`):

| Indeks | Rentang Acuan | Interval | Jumlah Baris |
|---|---|---|---|
| `BB_U` | `0..60` bulan | `1` bulan | `122` |
| `PB_U` | `0..23` bulan | `1` bulan | `48` |
| `TB_U` | `24..60` bulan | `1` bulan | `74` |
| `BB_PB` | `45,0..110,0` cm | **`0,5` cm** | `262` |
| `BB_TB` | `65,0..120,0` cm | **`0,5` cm** | `222` |
| `KBM` | `1..60` bulan | `1` bulan | `120` |

**Batasan tabel acuan:**

- Pencarian baris `BB/PB` dan `BB/TB` (`cariBarisStandar`) mencocokkan tinggi/panjang terkoreksi ke **kelipatan `0,5 cm` terdekat** (selisih maksimal `+-0,25 cm`; bila tepat di tengah dibulatkan ke atas).
- Sebagian baris antara titik jangkar pada dataset prototipe disusun lewat interpolasi dari acuan Permenkes No. 2 Tahun 2020. Ini berbeda dari catatan rancangan awal Gate 1 (`PSPEC-2`) yang menyebut tabel buku lengkap berinterval `0,1 cm`.
- Koreksi posisi ukur (`REQ-D03`) diterapkan otomatis sebelum pencarian tabel: `+0,7 cm` bila anak `< 24` bulan diukur berdiri, dan `-0,7 cm` bila anak `>= 24` bulan diukur terlentang.

---

## 3. Arsitektur Luring, Penyimpanan, & Integrasi Prototipe

1. **Prasyarat Login Daring Pertama (Service Worker vs IndexedDB):**
   - `Service Worker` (`vite-plugin-pwa` / Workbox) hanya menyimpan **aset statis aplikasi** (`HTML`, `JS`, `CSS`, ikon, SVG).
   - Tabel acuan 848 baris, daftar balita posyandu, riwayat penimbangan, dan antrean `sync_queue` disimpan di **IndexedDB (`Dexie.js`)** setelah kader melakukan **login dan sinkronisasi awal saat online** (`GET /api/sync/pull`).
   - Jika kader belum pernah menarik data awal saat online, mesin antropometri tidak menebak nilai Z-score melainkan mengembalikan peringatan `STANDAR_CACHE_EMPTY`.
2. **Simulasi WhatsApp & OTP Portal Ibu:**
   - Pengiriman tiket rujukan via WhatsApp dan kode OTP 6 digit Portal Ibu menggunakan layanan simulasi server (`MockWhatsappService`) yang menulis payload ke `backend/storage/logs/laravel.log`, **bukan** koneksi WhatsApp Business API berbayar.
3. **Basis Data & Cadangan Terenkripsi:**
   - Pengembangan lokal dan seluruh pengujian otomatis PHPUnit berjalan di **SQLite 3**. Skema 11 tabel (`diagram/ddl.sql` dan migrasi Laravel) disiapkan agar kompatibel dengan **MySQL 8**, namun belum melalui uji beban produksi pada server MySQL 8.
   - Perintah `php artisan cakap:backup` menghasilkan arsip terenkripsi `AES-256-GCM` di `storage/app/backups/*.enc`. Eksekusi harian otomatis bergantung pada cron scheduler server saat deployment.
4. **Keterkaitan dengan Dokumen Historis di `docs/`:**
   - Berkas PDF di folder `docs/` (`P03`, `P05`, `G1_v2`, `G2_v1`) adalah arsip artefak penyerahan mata kuliah pada tahap sebelumnya. Bila ada perbedaan rincian antara rancangan awal dan implementasi prototipe (seperti interval tabel `0,1 cm` vs `0,5 cm` atau penempatan tabel di `IndexedDB` bukan `Service Worker`), dokumen ini dan kode sumber merupakan acuan perilaku aktual sistem.
