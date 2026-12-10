# CAKAP — Architecture & Tech Stack Reference

**CAKAP** adalah sistem pencatatan penimbangan balita dan rujukan pertumbuhan bermasalah di Posyandu berbasis **Decoupled Client-Side PWA + Modular Monolith REST API**. Sistem dirancang *offline-first* agar seluruh pencatatan meja timbang, kalkulasi antropometri, dan penerbitan tiket QR rujukan tetap berjalan tanpa koneksi internet, lalu tersinkronisasi otomatis secara idempoten saat jaringan tersedia.

---

## 1. TECH STACK UTAMA

### A. Frontend (`/frontend` — Client-Side PWA)
| Komponen | Teknologi / Library | Peran Teknis |
| :--- | :--- | :--- |
| **Framework & Bundler** | **React 18+ & Vite** | *Single-Page Application* (SPA) murni *client-side* agar seluruh rute mudah di-*cache* tanpa ketergantungan SSR. |
| **Styling UI** | **Tailwind CSS** | Tata letak responsif kontras tinggi, tombol besar ramah layar sentuh pada gawai spesifikasi rendah. |
| **PWA & Cache Luring** | **`vite-plugin-pwa`** (Workbox) | Menyimpan *App Shell* dan aset statis sehingga aplikasi tetap terbuka saat mode pesawat / *blank spot*. |
| **Penyimpanan Lokal** | **`dexie`** (IndexedDB) | Menyimpan data balita, tabel acuan standar antropometri, hasil penimbangan luring, dan antrean sinkronisasi ber-UUID. |
| **Grafik KMS Digital** | **`chart.js` + `react-chartjs-2`** | Merender kurva BB/U sesuai jenis kelamin dengan garis acuan berlabel teks (`+1 SD`, `median`, `-2 SD`, `-3 SD`). |
| **QR Code Luring** | **`qrcode` + `html5-qrcode`** | Membangkitkan QR tiket rujukan di perangkat tanpa internet dan memindai QR lewat kamera perangkat pemeriksa. |
| **Ekspor Laporan** | **`jspdf` + `xlsx`** | Menghasilkan rekap agregat bulanan SKDN format PDF dan Excel langsung dari data lokal maupun server. |

### B. Backend (`/backend` — Modular Monolith REST API)
| Komponen | Teknologi / Library | Peran Teknis |
| :--- | :--- | :--- |
| **Runtime & Framework** | **PHP 8.2+ & Laravel 11** | Monolit modular dengan 6 modul domain: *Auth & Users, Balita & Wali, Penimbangan & Gizi, Rujukan & Tindak Lanjut, Rekap SKDN, Jejak Audit*. |
| **Autentikasi & CORS** | **Laravel Sanctum** (Bearer Token) | Token sesi berumur 12 jam, *middleware* RBAC peran (`kader` vs `bidan`), filter posyandu, serta konfigurasi CORS untuk domain frontend. |
| **Keamanan Data** | **AES-256-GCM + Argon2id/bcrypt** | Enkripsi NIK opsional khusus di sisi server (kunci hanya di `.env`, tidak pernah dikirim ke klien); *hashing* sandi dan OTP. |
| **Notifikasi & OTP** | **Mock WhatsApp Gateway Service** | Antarmuka layanan simulasi di sisi server yang mencatat status pengiriman pesan tiket dan OTP ke log/tabel tanpa *gateway* eksternal. |

### C. Basis Data
- **Production / Cloud:** **MySQL 8** (atau PostgreSQL kompatibel via Laravel Migration).
- **Local Development & Automated Testing:** **SQLite 3** (kompatibel penuh dengan skema 11 tabel pada `diagram/ddl.sql`).

---

## 2. STRUKTUR MONOREPO

```text
cakap/
├── frontend/              # Proyek React + Vite PWA
│   ├── src/
│   │   ├── db/            # Skema Dexie (IndexedDB) & antrean sinkronisasi
│   │   ├── engine/        # Mesin hitung Z-score, koreksi tinggi, N/T, 2T, & rujukan
│   │   ├── pages/         # Layar Kader, Daftar Rujukan Bidan, Portal KMS & SKDN
│   │   └── services/      # Klien HTTP API + Bearer token interceptor
│   └── .env.example       # VITE_API_BASE_URL=http://localhost:8000/api
├── backend/               # Proyek Laravel 11 REST API
│   ├── app/
│   │   ├── Modules/       # 6 modul domain (Auth, Balita, Penimbangan, Rujukan, SKDN, Audit)
│   │   └── Services/      # Kalkulator Z-score server, enkripsi NIK, Mock WhatsApp
│   ├── database/
│   │   ├── migrations/    # Skema 11 tabel selaras diagram/ddl.sql
│   │   └── seeders/       # Seed data dummy realistis (>= 20 balita) & standar antropometri
│   ├── routes/api.php
│   ├── Dockerfile
│   └── .env.example       # Template konfigurasi tanpa kredensial atau kunci rahasia
├── diagram/               # Sumber diagram (.svg, .drawio, .mmd) & ddl.sql
├── docs/                  # Dokumen spesifikasi sistem
└── README.md              # Panduan setup dari nol & daftar akun demo per peran
```

---

## 3. ATURAN BISNIS & DOMAIN INTI (WAJIB DITEGAKKAN DI KLIEN & SERVER)

1. **Validasi Input Penimbangan (`1` Layar):**
   - Seluruh isian wajib dan ringkasan hasil evaluasi tampil pada satu layar tanpa pindah halaman.
   - Berat badan dicatat dalam kilogram dengan ketelitian maksimal **2 angka di belakang koma**.
   - Rentang berat: `< 0.5 kg` atau `> 40 kg` **ditolak keras**; `0.5 s.d. < 1.5 kg` atau `> 35 s.d. 40 kg` memunculkan **peringatan lunak** yang dapat dikonfirmasi (mendukung kasus bayi BBLR).
   - Rentang tinggi/panjang badan: `30–130 cm`; tanggal timbang tidak boleh `< tanggal_lahir` atau `> hari ini`.
   - Penimbangan kedua pada balita dan bulan kalender yang sama memunculkan peringatan duplikat yang dapat dikonfirmasi.
2. **Koreksi Posisi Ukur ($\pm 0{,}7\text{ cm}$):**
   - Usia `< 24 bulan` standar diukur **terlentang** (Panjang Badan / PB); bila diukur **berdiri**, hasil ditambah `+0.7 cm`.
   - Usia `>= 24 bulan` standar diukur **berdiri** (Tinggi Badan / TB); bila diukur **terlentang**, hasil dikurangi `-0.7 cm`.
3. **Perhitungan Z-Score & Kenaikan Berat (`N` / `T` / `BELUM`):**
   - Menghitung umur bulan penuh pada tanggal timbang, lalu menghitung Z-score 3 indeks (`BB/U`, `PB/U` atau `TB/U`, `BB/PB` atau `BB/TB`) memakai tabel `standar_antropometri` (Permenkes No. 2/2020) sesuai jenis kelamin:
     - Jika $x = M \rightarrow z = 0$; jika $x > M \rightarrow z = (x - M) / (+1\text{SD} - M)$; jika $x < M \rightarrow z = (x - M) / (M - (-1\text{SD}))$, dibulatkan 2 desimal (*half-up*).
   - Perbandingan `N/T`: membandingkan selisih gram terhadap penimbangan terbaru tepat **1 bulan kalender sebelumnya** (`BELUM` jika tidak ada atau bulan terlewat). Jika `delta_gram >= kbm_gram` maka `N`, selain itu `T`.
4. **Empat Kondisi Pemicu Rujukan (`perlu_rujukan = C1 OR C2 OR C3 OR C4`):**
   - `C1 (2T)`: status `T` pada **2 bulan kalender berturut-turut** (bulan terlewat memutus urutan).
   - `C2 (BGM)`: `z_bbu < -3`.
   - `C3 (Wasting)`: `z_bbtb < -2`.
   - `C4 (Turun Ekstrem)`: `umur_bulan < 24` **dan** `delta_gram < -1000`.
   - Maksimal **1 tiket rujukan per penimbangan** (`UNIQUE penimbangan_id`).
5. **RBAC & *State Machine* Rujukan:**
   - Peran `kader` hanya mengelola pendaftaran balita, pencatatan penimbangan, penerbitan/pembagian tiket rujukan, dan ekspor SKDN posyandu miliknya. `kader` **ditolak (`403`)** bila mencoba mengisi tindak lanjut, mengubah status rujukan, mengelola akun, atau membaca jejak audit.
   - Peran `bidan` eksklusif mengisi `tindak_lanjut`, mengubah status rujukan, mengelola akun `kader`, dan membaca `jejak_audit` untuk posyandu binaannya.
   - Transisi status tiket rujukan wajib mengikuti urutan: `diterbitkan -> diterima -> ditindaklanjuti -> selesai` (atau `dibatalkan` dari status mana pun sebelum `selesai`). Loncatan status atau perubahan status final ditolak server dengan **HTTP `409`**.
   - Tiket berstatus `diterbitkan` dengan umur `> 7 hari` otomatis ditandai `TERTUNDA`.
6. **Privasi Data (Minimisasi & Enkripsi):**
   - NIK wali bersifat opsional (*progressive profiling*) dan dienkripsi `AES-256-GCM` hanya di server. NIK **tidak pernah** disimpan di IndexedDB, tidak dikirim ke klien, serta **dilarang** muncul di tiket, payload QR, pesan simulasi WhatsApp, log audit, maupun berkas ekspor SKDN.
   - Tiket dan QR hanya memuat `kode_tiket`, inisial anak, umur bulan, dan alasan rujukan.

---

## 4. RINGKASAN SKEMA 11 TABEL BASIS DATA (ACUAN `diagram/ddl.sql`)

| Tabel | PK & Tipe | Foreign Key & Constraint Kunci |
| :--- | :--- | :--- |
| `posyandu` | `posyandu_id` (`INT`) | `bidan_pembina_id -> pengguna` |
| `pengguna` | `pengguna_id` (`INT`) | `username UNIQUE`, `peran IN ('kader','bidan')`, `posyandu_id -> posyandu` (wajib untuk `kader`), `aktif IN (0,1)` |
| `wali` | `wali_id` (`CHAR(36)` UUID klien) | `telepon UNIQUE NULL`, `nik_terenkripsi BLOB NULL`, `otp_hash`, `otp_kadaluarsa`, `otp_percobaan (0..3)`, `otp_diminta_pada` |
| `balita` | `balita_id` (`CHAR(36)` UUID klien) | `jenis_kelamin IN ('L','P')`, `posyandu_id -> posyandu`, `wali_id -> wali`, `punya_kms` |
| `persetujuan_wali` | `persetujuan_id` (`CHAR(36)` UUID klien) | `balita_id -> balita`, `wali_id -> wali`, `dicatat_oleh -> pengguna` |
| `penimbangan` | `penimbangan_id` (`CHAR(36)` UUID klien) | `balita_id -> balita`, `CHECK berat_kg BETWEEN 0.5 AND 40`, `CHECK tinggi_cm BETWEEN 30 AND 130`, `posisi_ukur IN ('terlentang','berdiri')`, `diterima_server_pada` |
| `status_gizi` | `penimbangan_id` (`CHAR(36)` PK, FK) | Relasi `1:1 -> penimbangan`; `z_bbu`, `z_tbu`, `z_bbtb`, `kategori_bbu`, `kategori_tbu`, `kategori_bbtb`, `naik_tidak IN ('N','T','BELUM')`, `dua_t`, `bgm`, `perlu_rujukan` |
| `rujukan` | `rujukan_id` (`CHAR(36)` UUID klien) | Relasi `1:0..1`: `penimbangan_id UNIQUE -> penimbangan`; `kode_tiket UNIQUE`, `status`, `status_kirim IN ('belum','terkirim','gagal','qr_luring')`, `dikirim_pada`, `diterima_server_pada` |
| `tindak_lanjut` | `tindak_lanjut_id` (`CHAR(36)` UUID) | `rujukan_id -> rujukan`, `dicatat_oleh -> pengguna` (khusus peran `bidan`) |
| `standar_antropometri` | `standar_id` (`INT`) | `indeks IN ('BB_U','PB_U','TB_U','BB_PB','BB_TB','KBM')`, `jenis_kelamin`, `nilai_acuan`, `sd_min3..sd_plus3`, `median`, `kbm_gram` |
| `jejak_audit` | `audit_id` (`CHAR(36)` UUID) | *Append-only*; `pengguna_id -> pengguna`, `jenis_aksi` (termasuk `ekspor_rekap_skdn`), `jenis_objek`, `objek_id`, `detail`, `waktu` |

---

## 5. ALUR OFFLINE-FIRST & PROTOKOL SINKRONISASI IDEMPOTEN

```text
[1. Online Awal]    Login -> GET /api/sync/pull -> Simpan daftar balita posyandu & tabel standar ke IndexedDB
        │
        ▼
[2. Mode Luring]    Input 1 layar -> Bangkitkan UUID di klien -> Simpan ke tabel lokal & queue Dexie
        │                            -> Mesin aturan JS hitung Z-score, N/T, 2T, & flag rujukan (<= 1 dtk)
        │                            -> Tampilkan indikator "LURING | N antre"
        ▼
[3. Tiket Darurat]  Bila perlu_rujukan -> Buat rujukan ber-UUID (TKT-XXXXXX) -> Render QR Code luring
        │
        ▼
[4. Sinyal Kembali] Auto-sync -> POST /api/sync/push berurutan (wali -> balita -> persetujuan -> penimbangan -> rujukan)
                               -> Server proses dalam DB::transaction (upsert by UUID = 0 duplikat)
                               -> Kembalikan synced_ids -> Frontend hapus item selesai dari antrean lokal
```

---

## 6. KONTRAK REST API (12 ENDPOINT)

Seluruh *endpoint* terproteksi menyertakan *header* `Authorization: Bearer <token_sanctum>` dan `Accept: application/json`. Seluruh respons JSON API (baik sukses `2xx` maupun galat `4xx`/`5xx`) wajib dibungkus melalui `App\Support\ApiResponse` dengan format standar `{ "meta": { "success", "http_status", "code", "message", "timestamp" }, "data": ..., "errors": ... }` (lihat rincian lengkap pada [`PRD.md`](PRD.md)).

| Modul | Method & Endpoint | Aktor | Fungsi & Kode Respons |
| :--- | :--- | :--- | :--- |
| **Autentikasi** | `POST /api/auth/login` | Kader, Bidan | Verifikasi username/sandi; kembalikan token (12 jam), peran, & `posyandu_id`. Kunci 15 menit pasca 5 gagal (`200`, `401`, `429`). |
| | `POST /api/auth/logout` | Kader, Bidan | Mencabut token Sanctum aktif (`200`, `401`). |
| **Sinkron Luring** | `GET /api/sync/pull` | Kader | Mengambil daftar wali/balita posyandu miliknya, riwayat penimbangan, dan `standar_antropometri` (`200`, `401`, `403`). |
| | `POST /api/sync/push` | Kader | Menerima antrean luring ber-UUID (maks. 200 item/paket), validasi ulang, *upsert* idempoten, hitung ulang `status_gizi`, isi `diterima_server_pada` (`200`, `401`, `403`, `422`). |
| **Rujukan & Tindak Lanjut** | `GET /api/rujukan` | Kader, Bidan | Mengambil daftar tiket terurut umur tiket + tanda `TERTUNDA` bila > 7 hari belum diterima (`200`, `401`). |
| | `POST /api/rujukan/{id}/share` | Kader | Mencatat distribusi simulasi WhatsApp (`terkirim`/`gagal`) atau `qr_luring` beserta `dikirim_pada` (`200`, `403`, `422`). |
| | `PATCH /api/rujukan/{id}/tindak-lanjut` | **Bidan** | Validasi transisi status berurutan, simpan `tindak_lanjut`, perbarui `rujukan`, dan tulis `jejak_audit` (`200`, `403`, `409`, `422`). |
| **Riwayat & Portal Ibu** | `GET /api/balita/{id}/riwayat` | Kader, Bidan | Mengambil riwayat penimbangan urut terbaru (`N`/`T`/`BELUM`) dan titik kurva KMS BB/U (`200`, `403`, `404`). |
| | `POST /api/ibu/otp/request` | Ibu Balita | Memicu OTP simulasi 6 digit (berlaku 5 menit, maks. 3/jam/nomor) dengan respons seragam anti-enumerasi (`200`, `429`). |
| | `POST /api/ibu/otp/verify` | Ibu Balita | Verifikasi OTP (maks. 3 percobaan) -> mengembalikan grafik KMS dan ringkasan bahasa awam khusus anak milik wali tersebut (`200`, `401`, `429`). |
| **Rekap SKDN** | `POST /api/skdn/export` | Kader, Bidan | Menghitung/mengonfirmasi agregat `S, K, D, N`, rasio `D/S` & `N/D` bulan `YYYY-MM`, dan menulis log `ekspor_rekap_skdn` ke `jejak_audit` (`200`, `403`, `422`). |
| **Akun & Audit** | `GET/POST/PATCH /api/kader` & `GET /api/audit` | **Bidan** | Mengelola/menonaktifkan akun kader (tulis log audit) dan membaca daftar `jejak_audit` (*append-only*) (`200`, `201`, `403`, `422`). |

### Contoh Payload JSON `POST /api/sync/push`
```json
{
  "wali": [
    {
      "wali_id": "550e8400-e29b-41d4-a716-446655440001",
      "nama": "Siti Aminah",
      "telepon": null,
      "hubungan": "Ibu"
    }
  ],
  "balita": [
    {
      "balita_id": "550e8400-e29b-41d4-a716-446655440002",
      "wali_id": "550e8400-e29b-41d4-a716-446655440001",
      "nama": "Bima Pratama",
      "tanggal_lahir": "2025-09-10",
      "jenis_kelamin": "L",
      "posyandu_id": 1,
      "punya_kms": true,
      "dibuat_pada": "2026-11-21T08:00:00Z"
    }
  ],
  "persetujuan": [
    {
      "persetujuan_id": "550e8400-e29b-41d4-a716-446655440003",
      "balita_id": "550e8400-e29b-41d4-a716-446655440002",
      "wali_id": "550e8400-e29b-41d4-a716-446655440001",
      "versi_teks": "v1",
      "disetujui_pada": "2026-11-21T08:00:00Z"
    }
  ],
  "penimbangan": [
    {
      "penimbangan_id": "550e8400-e29b-41d4-a716-446655440004",
      "balita_id": "550e8400-e29b-41d4-a716-446655440002",
      "tanggal_timbang": "2026-11-21",
      "berat_kg": 8.45,
      "tinggi_cm": 74.0,
      "posisi_ukur": "terlentang",
      "dibuat_pada": "2026-11-21T08:01:00Z"
    }
  ],
  "rujukan": [
    {
      "rujukan_id": "550e8400-e29b-41d4-a716-446655440005",
      "balita_id": "550e8400-e29b-41d4-a716-446655440002",
      "penimbangan_id": "550e8400-e29b-41d4-a716-446655440004",
      "kode_tiket": "TKT-7F3A12",
      "alasan": "2T; BB/PB < -2 SD",
      "diterbitkan_pada": "2026-11-21T08:01:30Z"
    }
  ]
}
```
> **Implementasi Server:** Proses seluruh blok di atas dalam `DB::transaction(...)` berurutan (`wali -> balita -> persetujuan -> penimbangan -> rujukan`). Gunakan `updateOrCreate` / `firstOrCreate` berdasarkan UUID agar pengiriman ulang akibat koneksi putus-nyambung menghasilkan **0 duplikat**, verifikasi `posyandu_id` milik token pengirim (anti-IDOR), hitung ulang `status_gizi` di server, isi `diterima_server_pada = now()`, lalu kembalikan `{ "synced_ids": [...], "conflicts": [] }`.

---

## 7. TARGET NON-FUNGSIONAL (NFR), KEAMANAN, & DEPLOYMENT

### A. Target Kinerja & Keandalan
- **Ukuran *Bundle* Awal:** `<= 5 MB` (target `< 2 MB`), muat awal `<= 8 detik` pada profil jaringan 3G, berjalan lancar di Android RAM `2 GB` (Chrome).
- **Kecepatan Alur:** Penyelesaian input penimbangan 1 layar `<= 45 detik`; komputasi Z-score, N/T, 2T, dan flag risiko di klien `<= 1 detik` setelah Simpan.
- **Keandalan Luring & Sinkron:** `0` data hilang setelah aplikasi ditutup paksa atau perangkat di-*restart*; sinkronisasi selesai `<= 5 menit` untuk antrean hingga `200` data dengan `0` duplikat.

### B. Standar Keamanan Wajib
- **Autentikasi & *Rate Limit*:** Token Sanctum berumur 12 jam; login terkunci 15 menit setelah 5 kali gagal per username/IP; OTP berlaku 5 menit, maksimal 3 percobaan salah & 3 permintaan/jam per nomor.
- **Perlindungan Kerentanan:** Kueri ORM berparameter (anti-SQLi), *output escaping* + header CSP (anti-XSS), token CSRF / `SameSite=Strict`, verifikasi kepemilikan posyandu/balita di setiap *request* (anti-IDOR), dan **wajib HTTPS** (prasyarat mutlak Service Worker PWA & akses kamera pemindai QR).
- **Rahasia & Data Uji:** Kunci enkripsi NIK (`AES-256-GCM`), kredensial DB, dan `APP_KEY` hanya disimpan di `.env` (tidak masuk Git). Seluruh *seeder* wajib memakai data dummy realistis (dilarang menggunakan data pribadi penduduk asli).

### C. Lingkungan Deployment
- **Frontend (React + Vite):** Deploy statis ke **Vercel** (HTTPS otomatis, gratis).
- **Backend (Laravel 11 + MySQL 8):**
  - *Cloud:* Jalankan container `Dockerfile` Laravel pada **Azure / DigitalOcean** (kredit pelajar), **Railway**, atau **Render** + **TiDB Cloud** (dengan *health-check ping* `/api/health`).
  - *Lokal / Cadangan Offline:* Jalankan melalui **Laragon** (`php artisan serve`) + **SQLite 3** bila lingkungan uji tidak memiliki koneksi internet.
