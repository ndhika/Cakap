# CAKAP — Sistem Pencatatan Penimbangan & Rujukan Posyandu Offline-First

**CAKAP** (*Catatan Antropometri Kader & Aksi Penimbangan*) adalah aplikasi *Progressive Web App* (PWA) berarsitektur *offline-first* yang dirancang untuk membantu Kader Posyandu, Bidan Desa / Petugas Gizi Puskesmas, serta Ibu Balita dalam mencatat penimbangan, menghitung status gizi secara instan tanpa internet, menerbitkan tiket rujukan 2T/BGM/Wasting/Turun Ekstrem beserta QR Code luring, hingga memantau tindak lanjut rujukan secara terpadu.

---

## Ringkasan Arsitektur & Tech Stack

Repositori ini menggunakan arsitektur **Decoupled Offline-First PWA Client + Modular Monolith REST API**:

- **Frontend (`/frontend`):** React 18 + Vite 6 + **Tailwind CSS v4** + `vite-plugin-pwa` (Workbox) + **Dexie.js** (IndexedDB untuk antrean sinkronisasi ber-UUID) + `chart.js` + `qrcode` / `html5-qrcode` + `jspdf` & `xlsx`.
- **Backend (`/backend`):** PHP 8.2+ & **Laravel 11** (Monolit Modular: *Auth, Balita, Penimbangan, Rujukan, SKDN, Audit*) + **Laravel Sanctum** (Bearer Token + RBAC `kader` / `bidan`) + CORS terkonfigurasi.
- **Basis Data:** Skema 11 tabel (`diagram/ddl.sql`) yang mendukung **SQLite 3** (pengembangan lokal & pengujian otomatis) maupun **MySQL 8** (produksi).

Rincian spesifikasi domain, aturan Z-score Permenkes No. 2/2020, protokol sinkronisasi idempoten, dan kontrak 12 endpoint REST API terdokumentasi di [`TECHSTACK.md`](TECHSTACK.md).

---

## Struktur Monorepo

```text
cakap/
├── frontend/       # React 18 + Vite + Tailwind CSS + Offline-First PWA
├── backend/        # Laravel 11 Modular Monolith REST API + Sanctum + 11-Table Schema
├── diagram/        # Sumber diagram (.svg, .drawio, .mmd), ddl.sql, & skrip konsistensi
├── docs/           # Dokumen spesifikasi sistem & perancangan proyek
├── TECHSTACK.md    # Referensi teknis tim pengembang & kontrak REST API
└── README.md       # Panduan setup proyek & daftar akun demo
```

---

## Panduan Menjalankan dari Nol (Lokal)

### Prasyarat
- **Node.js** `>= 20` & **npm**
- **PHP** `>= 8.2` (ekstensi `pdo_sqlite`, `pdo_mysql`, `mbstring`, `openssl`, `fileinfo`, `bcmath`, `intl`, `zip`) & **Composer**

### 1. Setup Backend (`/backend`)

```bash
cd backend
composer install
cp .env.example .env
php artisan key:generate
```

Pastikan berkas database SQLite tersedia lalu jalankan migrasi + *seeder* data demo sintetis:

```bash
# Linux/macOS:
touch database/database.sqlite
# Windows PowerShell:
# New-Item -ItemType File -Force database/database.sqlite

php artisan migrate --seed
php artisan serve --port=8000
```

Uji endpoint kesehatan API melalui `http://localhost:8000/api/health`.

### 2. Setup Frontend (`/frontend`)

Buka terminal baru:

```bash
cd frontend
npm install
cp .env.example .env
npm run dev
```

Aplikasi frontend berjalan di `http://localhost:5173`. Untuk menguji build produksi + Service Worker PWA:

```bash
npm run build
npm run preview
```

---

## Daftar Akun Demo Sintetis (UU PDP Compliant)

> **Catatan Privasi:** Seluruh data pada *seeder* merupakan **data dummy sintetis** dan tidak menggunakan data pribadi penduduk asli. Berkas `.env` dan database lokal tidak pernah disertakan ke repositori.

| Peran | Username / Nomor | Kata Sandi / Mode | Cakupan Akses |
| :--- | :--- | :--- | :--- |
| **Bidan Desa** | `bidan01` | `Password123!` | Mengelola tiket rujukan & `tindak_lanjut`, manajemen akun kader, dan membaca `jejak_audit`. |
| **Kader Posyandu** | `kader01` | `Password123!` | Pencatatan penimbangan luring, sinkronisasi posyandu (`Posyandu Melati 01`), tiket QR, & ekspor SKDN. |
| **Ibu Balita (Portal KMS)** | `081200000001` | OTP Simulasi (`MockWhatsappService`) | Melihat grafik KMS BB/U dan ringkasan pertumbuhan khusus anak yang terkait. |

> **Membaca Kode OTP Simulasi (Portal Ibu `/ibu`):** Setelah meminta OTP pada nomor wali terdaftar, kode OTP 6 digit dicatat oleh `MockWhatsappService::kirimOtp()` di `backend/storage/logs/laravel.log` (cari baris `[MockWA] Simulasi pengiriman OTP portal ibu.` lalu baca nilai `otp_preview`). Kode OTP berlaku **5 menit**, dengan batas maksimal **3 permintaan/jam** dan **3 kali salah verifikasi** per kode.

---

## Dokumen & Sumber Diagram

- [`diagram/`](diagram/) — Seluruh sumber diagram terstruktur (`.svg`, `.drawio`, `.mmd`) dan skema [`diagram/ddl.sql`](diagram/ddl.sql).
- [`docs/`](docs/) — Dokumen spesifikasi proyek (`P03`, `P05`, dan `G1 v2`).
