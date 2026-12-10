# CAKAP — Product Requirements Document (PRD), Aturan Best Practices, & Backlog Eksekusi

**Versi Dokumen:** `2.0`  
**Acuan Spesifikasi:** Dokumen G1 v2 (`REQ-F01..F15`, `REQ-N01..N09`, `REQ-D01..D07`, `PSPEC-1..5`), `diagram/ddl.sql`, & [`TECHSTACK.md`](cakap/TECHSTACK.md)  
**Target Stack:** React 18 + Vite 6 + Tailwind CSS v4 + PWA/Dexie (`/frontend`) & Laravel 11 + Sanctum + SQLite/MySQL 8 (`/backend`)

> **Kontrak Kerja Tim (PM → Developer):**  
> Dokumen ini adalah rujukan tunggal bagi seluruh pengembang Frontend & Backend. **Seluruh angka ambang batas, operator perbandingan (`<`, `<=`, `>`, `>=`), pembungkus respons `meta` (`success`, `warning/info`, `error`), aturan *RBAC*, standar *best practices* kode, serta *Expected Output* per tiket di bawah ini bersifat mengikat.** Kode yang menyimpang dari angka, format respons, atau aturan domain pada dokumen ini dianggap gagal memenuhi *Acceptance Criteria*.

---

## 1. Ringkasan Produk, Aktor, & Matriks Hak Akses (RBAC)

### 1.1 Masalah yang Diselesaikan & Tujuan Produk
**CAKAP** (*Catatan Antropometri Kader & Aksi Penimbangan*) menyelesaikan 5 masalah lapangan Posyandu di wilayah 3T/perdesaan:
1. Pencatatan kertas memo sobekan yang rawan hilang dan salah salin ke register folio.
2. Keterlambatan deteksi kasus **2T** (berat tidak naik 2 bulan berturut-turut) dan pertumbuhan bermasalah akibat *plotting* KMS manual (3–5 menit/anak).
3. Rujukan berupa foto register buram di grup WhatsApp dengan jeda tindak lanjut bidan 1–2 minggu.
4. Sinyal tidak stabil (*blank spot*) dan dominasi HP Android RAM `2 GB` yang membuat sistem *online-only* gagal dipakai saat hari buka Posyandu.
5. Stigma sosial akibat pengumuman lisan status BGM serta keterlambatan rekap bulanan **SKDN** melewati batas tanggal `25`.

### 1.2 Definisi Aktor & Layanan Simulasi
1. **`kader` (Kader Posyandu):** Terikat pada tepat **1** `posyandu_id` (`posyandu_id IS NOT NULL`). Hanya boleh membaca dan menulis data milik posyandu tempatnya ditugaskan (`anti-IDOR`).
2. **`bidan` (Bidan Desa / Tenaga Gizi Puskesmas):** Membina `1..N` posyandu (`posyandu.bidan_pembina_id == pengguna_id`). Berwenang eksklusif mengisi `tindak_lanjut`, memajukan/menutup status rujukan, mengelola akun `kader`, dan membaca `jejak_audit`.
3. **`ibu` (Ibu / Wali Balita):** Tidak memiliki akun `pengguna`; masuk ke Portal KMS menggunakan verifikasi OTP 6 digit melalui `wali.telepon` dan hanya boleh melihat grafik serta ringkasan bahasa awam untuk balita miliknya sendiri (`balita.wali_id`).
4. **`MockWhatsappService` (Layanan Eksternal Simulasi):** Antarmuka simulasi di sisi backend yang mencatat status pengiriman tiket rujukan dan OTP ke log/tabel tanpa memanggil gateway WhatsApp/SMS berbayar eksternal.

### 1.3 Matriks Peran – Hak Akses (Wajib Ditegakkan di Server API, Bukan Sekadar UI)

| Modul / Fitur | Use Case & REQ | `kader` (Posyandu Sendiri) | `bidan` (Posyandu Binaan) | `ibu` (Anak Sendiri via OTP) |
| :--- | :--- | :--- | :--- | :--- |
| Daftar Balita, Wali, & Consent | `UC-01` / `REQ-F01` | **ubah** (Buat & Lihat) | **lihat** | **tidak** (`401`/`403`) |
| Catat Penimbangan | `UC-02` / `REQ-F02` | **ubah** (Buat/Koreksi) | **lihat** | **tidak** (`401`/`403`) |
| Hitung & Lihat Status Gizi | `UC-03` / `REQ-F03, F04` | **lihat** | **lihat** | **lihat** (ringkasan awam) |
| Terbit & Bagikan Tiket Rujukan | `UC-04` / `REQ-F05, F06` | **ubah** (Terbit & Share) | **lihat** | **tidak** (`401`/`403`) |
| Catat Tindak Lanjut & Ubah Status Rujukan | `UC-05` / `REQ-F07, D04` | **lihat** *(submit ditolak **`403`**)* | **ubah** | **tidak** (`401`/`403`) |
| Riwayat & Grafik KMS Digital | `UC-06` / `REQ-F08, F09, F10` | **lihat** | **lihat** | **lihat** (via OTP anak sendiri) |
| Susun & Ekspor Rekap SKDN | `UC-07` / `REQ-F11, F12` | **ubah** (Ekspor) | **ubah** (Ekspor) | **tidak** (`401`/`403`) |
| Sinkronkan Antrean Data Luring | `UC-08` / `REQ-F13` | **ubah** | **tidak** (`403`) | **tidak** (`401`/`403`) |
| Kelola Akun Kader | `UC-09` / `REQ-F14` | **tidak** (`403`) | **ubah** | **tidak** (`401`/`403`) |
| Lihat Jejak Audit (*Append-Only*) | `UC-09` / `REQ-F15` | **tidak** (`403`) | **lihat** | **tidak** (`401`/`403`) |

> **Aturan Keras RBAC:** Akses lintas `posyandu_id` (misal Kader Posyandu A mengakses `balita_id` Posyandu B, atau Bidan membuka posyandu non-binaan) wajib ditolak server dengan **HTTP `403`** (`FORBIDDEN_ACCESS`, `REQ-N07`).

---

## 2. Scope Pengerjaan (In-Scope MoSCoW vs Out-of-Scope)

### 2.1 Rencana Fase Eksekusi (Prioritas MoSCoW — 31 Kebutuhan Penuh)
Urutan eksekusi memprioritaskan seluruh kebutuhan **Must** (`18` dari `31` = `58,1%`) agar selesai 100% terlebih dahulu tanpa ketergantungan ke *Should/Could*:

- **Fase 1 — Core MVP (`Must` — 18 Kebutuhan, Wajib 100% Jalan & Lulus Uji):**
  - Fungsional (`9`): `REQ-F01` (Daftar Balita/Wali + Consent), `REQ-F02` (Timbang 1 Layar), `REQ-F03` (Hitung Z-score 3 Indeks Lokal), `REQ-F04` (Deteksi N/T, 2T, & 4 Kondisi Rujukan), `REQ-F05` (Terbit Tiket `TKT-XXXXXX`), `REQ-F07` (Antrean Rujukan & Tindak Lanjut Bidan Berjenjang), `REQ-F13` (Sinkron Luring Otomatis Idempoten), `REQ-F14` (Kelola Akun Kader), `REQ-F15` (Catat & Lihat Jejak Audit).
  - Non-Fungsional & Domain (`9`): `REQ-N01..N04, N06` dan `REQ-D01, D02, D04, D05`.
- **Fase 2 — Fitur Pendukung Bernilai Tinggi (`Should` — 10 Kebutuhan):**
  - Fungsional (`4`): `REQ-F06` (Bagikan Tiket via Simulasi WA atau QR Luring), `REQ-F08` (Tabel Riwayat Penimbangan `N/T/BELUM`), `REQ-F09` (Grafik KMS Digital Berlabel Teks), `REQ-F11` (Susun & Ekspor Rekap SKDN PDF/Excel + Catat Audit).
  - Non-Fungsional & Domain (`6`): `REQ-N05` (Hitung klien `<= 1 dtk`), `REQ-N07` (Uji Anti-IDOR `403`), `REQ-N09` (Backup harian terenkripsi), `REQ-D03` (Koreksi posisi ukur $\pm 0{,}7\text{ cm}$), `REQ-D06` (Retensi konfigurabel `60`–`300` bulan), `REQ-D07` (Ketelitian berat 2 desimal).
- **Fase 3 — Pengayaan (`Could` — 3 Kebutuhan, Dikerjakan Setelah Fase 1 & 2 Stabil):**
  - `REQ-F10` (Portal KMS Ibu via OTP 6 Digit), `REQ-F12` (Banner Pengingat Ekspor SKDN Tanggal 20–25), `REQ-N08` (Uji Kegunaan 5 Wakil Pengguna).

### 2.2 Explicit Out-of-Scope (`Won't Have` — Larangan Pengembangan)
- [ ] **TIDAK ADA** fitur diagnosis penyakit klinis, peresepan obat, telemedisin, maupun input PMT Pemulihan medis bagi peran `kader` (`REQ-D04`). Tampilan non-rujukan untuk kader hanya saran penyuluhan gizi umum & pemantauan rutin.
- [ ] **TIDAK ADA** modul pemantauan Ibu Hamil, pencatatan jadwal Imunisasi, skrining Posbindu PTM/Lansia, maupun pembukuan kas/keuangan Posyandu.
- [ ] **TIDAK ADA** integrasi API eksternal berbayar (WhatsApp Business API / SMS Gateway sungguhan); seluruh pengiriman wajib melewati `MockWhatsappService`.
- [ ] **TIDAK ADA** penyimpanan atau penayangan NIK pada IndexedDB klien (`dexie`), payload JSON respons API, layar tiket, QR Code, teks simulasi WA, tabel `jejak_audit`, maupun berkas ekspor SKDN (`REQ-D05`).
- [ ] **TIDAK ADA** endpoint atau tombol `PUT`/`PATCH`/`DELETE` pada tabel `jejak_audit` (*append-only* mutlak), dan **TIDAK ADA** *cron* penghapusan otomatis data penimbangan balita (`REQ-D06`).

---

## 3. Master Checklist Angka, Ambang Batas, & Aturan Domain

### A. Batasan Field Input, Panjang Karakter, & Profil (`REQ-F01`, `REQ-D05`, `ddl.sql`)
- [ ] **`posyandu`**: `nama` wajib `1..80` karakter; `desa` wajib `1..60` karakter; `rw` opsional (`NULL`), maks. `5` karakter.
- [ ] **`pengguna`**: `username` wajib unik `3..40` karakter (`^[a-zA-Z0-9_.-]+$`); `password` wajib `>= 8` karakter (hash `Argon2id` atau `bcrypt`); `nama` wajib `1..80` karakter; `peran` tepat `'kader'` atau `'bidan'`; bila `'kader'`, `posyandu_id` wajib terisi (`NOT NULL`).
- [ ] **`wali` (*Progressive Profiling*)**:
  - `wali_id`: UUID v4 dibuat di klien (`CHAR(36)`).
  - `nama`: wajib `1..80` karakter.
  - `telepon`: **opsional** (`NULL` sah). Bila diisi, wajib unik, format `08...` atau `628...`, panjang `10..20` karakter.
  - `hubungan`: opsional (`Ibu`, `Ayah`, `Wali`), maks. `20` karakter.
  - `nik`: **opsional**. Bila diisi, tepat **`16` digit angka** (`^\d{16}$`). Dikirim satu arah ke server untuk dienkripsi `AES-256-GCM` ke kolom `nik_terenkripsi` lalu **langsung dibuang** dari memori/IndexedDB klien pasca-sinkron.
- [ ] **`persetujuan_wali` (UU PDP Pasal 20 & 25)**: Checkbox persetujuan wali wajib **`true`**. Bila tidak dicentang -> tolak (`CONSENT_REQUIRED`). Simpan `persetujuan_id` (UUID), `versi_teks = "v1"`, `disetujui_pada` (ISO-8601), `dicatat_oleh`.
- [ ] **`balita`**:
  - `balita_id`: UUID v4 dibuat di klien (`CHAR(36)`).
  - `nama`: wajib `1..80` karakter; `jenis_kelamin`: wajib `'L'` atau `'P'`; `punya_kms`: boolean default `true` (`1`).
  - `tanggal_lahir`: wajib `YYYY-MM-DD` dan `<= hari_ini`. Jika umur saat ini **`> 60` bulan** -> **peringatan lunak** konfirmasi.

### B. Batasan Angka Form Penimbangan 1 Layar (`REQ-F02`, `REQ-D07`, `PSPEC-1`)
- [ ] **Aturan 1 Layar (`REQ-F02`):** Pemilihan balita, `tanggal_timbang`, `berat_kg`, `tinggi_cm`, `posisi_ukur`, tombol **Simpan**, hasil Z-score 3 indeks, status `N/T/BELUM`, dan kotak peringatan **Perlu Rujukan** tampil pada **1 halaman** tanpa pindah rute.
- [ ] **`tanggal_timbang`**: wajib `tanggal_lahir <= tanggal_timbang <= tanggal_hari_ini`.
- [ ] **`berat_kg` (Ketelitian & Rentang)**:
  - Maksimal **`2` angka di belakang koma** (`0,01 kg` = `10 g`, `/^\d+(\.\d{1,2})?$/`). Input `3` desimal (mis. `8.455`) -> **Tolak Keras (`422`)**.
  - `< 0.50` kg atau `> 40.00` kg -> **Tolak Keras (`422`)**.
  - `0.50 <= berat_kg < 1.50` kg atau `35.00 < berat_kg <= 40.00` kg -> **Peringatan Lunak (wajib konfirmasi)** untuk mendukung kasus valid BBLR.
  - `1.50 <= berat_kg <= 35.00` kg -> **Lolos langsung**.
- [ ] **`tinggi_cm`**:
  - `< 30.0` cm atau `> 130.0` cm -> **Tolak Keras (`422`)**.
  - `30.0 <= tinggi_cm <= 130.0` cm -> **Lolos validasi form** (bila tinggi terkoreksi di luar tabel Permenkes `PB 45.0–110.0 cm` / `TB 65.0–120.0 cm`, data tetap disimpan dengan `z_bbtb = null`, `kategori_bbtb = "Di luar rentang standar"`).
- [ ] **`posisi_ukur`**: wajib `'terlentang'` atau `'berdiri'` (default UI otomatis: `< 24` bln -> `'terlentang'`, `>= 24` bln -> `'berdiri'`).
- [ ] **Duplikat Bulan Kalender Sama**: Bila sudah ada penimbangan `balita_id` pada `YYYY-MM` yang sama -> tampilkan **Peringatan Lunak konfirmasi duplikat**.

### C. Aturan Kalkulasi Antropometri, Koreksi Posisi, KBM, & 4 Kondisi Rujukan (`REQ-F03, F04, D01..D03`)
- [ ] **Umur Bulan Penuh (`umur_bulan`):** `(tahun_timbang - tahun_lahir) * 12 + (bulan_timbang - bulan_lahir) - (hari_timbang < hari_lahir ? 1 : 0)`, min. `0`.
- [ ] **Koreksi Posisi Ukur $\pm 0{,}7\text{ cm}$ (`REQ-D03`):**
  - `umur_bulan < 24` & `posisi_ukur === 'berdiri'` -> `tinggi_koreksi = tinggi_cm + 0.7`
  - `umur_bulan >= 24` & `posisi_ukur === 'terlentang'` -> `tinggi_koreksi = tinggi_cm - 0.7`
  - Selain itu -> `tinggi_koreksi = tinggi_cm`. Simpan `tinggi_cm` asli ke DB; gunakan `tinggi_koreksi` untuk lookup Z-score.
- [ ] **Pemilihan Indeks:** `< 24` bln memakai `BB_U`, `PB_U`, `BB_PB`; `>= 24` bln memakai `BB_U`, `TB_U`, `BB_TB`.
- [ ] **Rumus & Pembulatan Z-Score:** $z = 0{,}00$ jika $x=M$; $(x-M)/(+1\text{SD}-M)$ jika $x>M$; $(x-M)/(M-(-1\text{SD}))$ jika $x<M$. Bulatkan **`2` desimal *half-up*** sebelum menentukan kategori.
- [ ] **Operator Titik Batas Kategori (`PSPEC-2 BR-2`, Wajib Persis!):**
  - **`BB/U`:** `z < -3.00` (`Berat badan sangat kurang`, `bgm = true`); `-3.00 <= z < -2.00` (`Berat badan kurang`); `-2.00 <= z <= 1.00` (`Berat badan normal`); `z > 1.00` (`Risiko berat badan lebih`).
  - **`PB/U` atau `TB/U`:** `z < -3.00` (`Sangat pendek`); `-3.00 <= z < -2.00` (`Pendek`); `-2.00 <= z <= 3.00` (`Normal`); `z > 3.00` (`Tinggi`).
  - **`BB/PB` atau `BB/TB`:** `z < -3.00` (`Gizi buruk`); `-3.00 <= z < -2.00` (`Gizi kurang`); `-2.00 <= z <= 1.00` (`Gizi baik`); `1.00 < z <= 2.00` (`Berisiko gizi lebih`); `2.00 < z <= 3.00` (`Gizi lebih`); `z > 3.00` (`Obesitas`).
- [ ] **Tabel KBM Minimal (`kbm_gram` per `umur_bulan`):**
  - `0` bln / tanpa riwayat bulan lalu -> `BELUM`
  - `1` bln: `800 g` | `2` bln: `900 g` | `3` bln: `800 g` | `4` bln: `600 g` | `5` bln: `500 g` | `6` bln: `400 g` | `7` bln: `400 g` | `8..11` bln: `300 g` | `12..60` bln: `200 g`.
- [ ] **Aturan `N`, `T`, `BELUM`, & `2T`:**
  - Bandingkan terhadap penimbangan terbaru pada **tepat `1` bulan kalender sebelumnya** (`YYYY-(MM-1)`). Jika bulan lalu absen/terlewat -> `naik_tidak = 'BELUM'`, `dua_t = false`.
  - `selisih_gram = Math.round((berat_sekarang - berat_bulan_lalu) * 1000)`. `selisih_gram >= kbm_gram` -> `'N'`, selain itu -> `'T'`.
  - `dua_t = true` hanya jika `naik_tidak_sekarang === 'T'` DAN `naik_tidak_bulan_lalu === 'T'`.
- [ ] **4 Kondisi Rujukan (`perlu_rujukan = C1 || C2 || C3 || C4`):**
  - `C1 (2T)`: `dua_t === true`
  - `C2 (BGM)`: `z_bbu !== null && z_bbu < -3.00`
  - `C3 (Wasting)`: `z_bbtb !== null && z_bbtb < -2.00`
  - `C4 (Turun Ekstrem)`: `umur_bulan < 24 && selisih_gram !== null && selisih_gram < -1000`
  - Seluruh **16 kombinasi** tabel keputusan `PSPEC-4` (15 `RUJUK`, hanya baris ke-16 semua salah = `tidak`) wajib lulus *unit test*.

### D. Batasan Tiket Rujukan, State Machine, SKDN, Retensi, Keamanan, & NFR
- [ ] **Tiket & QR (`REQ-F05, F06`):** Maks. `1` tiket per `penimbangan_id` (`UNIQUE penimbangan_id`). `kode_tiket` berformat `TKT-XXXXXX` (`6` karakter dari `ABCDEFGHJKLMNPQRSTUVWXYZ23456789`). Tiket/WA/QR hanya boleh memuat `kode_tiket`, **inisial anak** (maks. `3` huruf kapital awal tiap kata), `umur_bulan`, ringkasan ukur, `alasan`, `tanggal_timbang`, & nama `posyandu` (0 nama lengkap & 0 NIK). `status_kirim`: `'belum' | 'terkirim' | 'gagal' | 'qr_luring'`.
- [ ] **State Machine Rujukan (`REQ-F07`):** `diterbitkan -> diterima -> ditindaklanjuti -> selesai` (atau `-> dibatalkan` dari status sebelum `selesai`). Status final `selesai`/`dibatalkan` terkunci (`409`). Label **`TERTUNDA`** muncul jika `status === 'diterbitkan'` dan umur tiket `> 7 hari` (`> 168 jam`).
- [ ] **Grafik KMS, SKDN, & Retensi (`REQ-F09, F11, F12, D06`):**
  - Kurva BB/U mencantumkan label teks eksplisit `+1 SD`, `Median`, `-2 SD`, `-3 SD (BGM)`.
  - SKDN bulan `YYYY-MM`: `S` (terdaftar usia `<= 60` bln), `K` (`S` ber-KMS), `D` (unik ditimbang bulan ini), `N` (status akhir bulan ini = `'N'`); rasio `D/S (%)` & `N/D (%)`. Ekspor agregat menulis log `ekspor_rekap_skdn` ke `jejak_audit`. Banner pengingat muncul tgl **`20..31`** bila belum ada log bulan berjalan.
  - Retensi data pertumbuhan: konfigurabel via `CAKAP_RETENTION_MONTHS` (`default: 60`, maks. `300` bulan / `25` tahun), tanpa penghapusan otomatis (`REQ-D06`).
- [ ] **Keamanan, Rate Limit, Sinkron, & NFR (`REQ-N01..N09`):**
  - Sanctum token TTL `720` menit (`12` jam); Lockout login `5` gagal -> kunci `15` menit (`429`); OTP `6` digit, kadaluarsa `5` menit, maks. `3` salah & `3` request/jam/nomor (`429`, pesan anti-enumerasi).
  - Auto-sync `<= 60` detik saat `online`; maks. `200` item/batch; selesai `<= 5` menit (`0` duplikat); bundel awal `<= 5 MB`; muat awal 3G `<= 8` detik; input kader median `<= 45` detik; hitung Z-score klien `<= 1` detik; `0` data hilang pasca-tutup paksa; backup harian terenkripsi (`RPO <= 24` jam); seeder minimal `>= 20` balita dummy sintetis.

---

## 4. Kontrak Pembungkus Universal `meta` (Success, Warning/Info, & Error)

**Aturan Baku:** Seluruh respons JSON Backend (`App\Support\ApiResponse`) dan wrapper status lokal Frontend (`createLocalMeta` di `frontend/src/services/api.js`) **wajib** memakai struktur 3 kunci tingkat atas: **`meta`**, **`data`**, dan **`errors`**.

### 4.1 Skema JSON Resmi

#### A. Respons Sukses Backend (`200 OK` / `201 Created`)
```json
{
  "meta": {
    "success": true,
    "http_status": 200,
    "code": "SYNC_PUSH_COMPLETED",
    "message": "Sinkronisasi data berhasil tanpa duplikasi.",
    "timestamp": "2026-12-10T19:20:00+07:00"
  },
  "data": {
    "synced_ids": ["550e8400-e29b-41d4-a716-446655440004"],
    "ticket_updates": [],
    "conflicts": []
  },
  "errors": null
}
```
> *Catatan Daftar/Paginasi:* metadata tambahan seperti `pagination` (`page`, `per_page`, `total`, `last_page`) atau ringkasan statistik diletakkan di dalam objek `meta` (`$extraMeta` pada `ApiResponse::success(...)`).

#### B. Respons Galat / Penolakan Backend (`4xx` / `5xx`)
```json
{
  "meta": {
    "success": false,
    "http_status": 422,
    "code": "WEIGHT_OUT_OF_BOUNDS",
    "message": "Berat badan ditolak: nilai harus berada di antara 0,50 kg hingga 40,00 kg.",
    "timestamp": "2026-12-10T19:20:00+07:00"
  },
  "data": null,
  "errors": {
    "berat_kg": [
      "Berat badan ditolak: nilai harus berada di antara 0,50 kg hingga 40,00 kg."
    ]
  }
}
```

#### C. Pembungkus Status & Warning Lokal Frontend (`createLocalMeta`)
```json
{
  "meta": {
    "success": true,
    "http_status": 200,
    "level": "warning",
    "code": "WEIGHT_CONFIRM_REQUIRED",
    "message": "Berat badan di luar rentang lazim (1,50–35,00 kg). Konfirmasi jika ini benar (mis. bayi BBLR)?",
    "timestamp": "2026-12-10T19:20:00.000Z"
  },
  "data": { "berat_kg": 1.25 },
  "errors": null
}
```

---

### 4.2A Katalog Resmi Pesan Sukses (`meta.success = true`)

| Kode (`meta.code`) | HTTP / Konteks | Teks Baku (`meta.message`) |
| :--- | :--- | :--- |
| `HEALTH_OK` | `200` `GET /health` | `"Layanan API CAKAP beroperasi normal."` |
| `AUTH_LOGIN_SUCCESS` | `200` `POST /auth/login` | `"Berhasil masuk ke sistem CAKAP."` |
| `AUTH_LOGOUT_SUCCESS` | `200` `POST /auth/logout` | `"Sesi Anda berhasil diakhiri."` |
| `BALITA_REGISTERED_OFFLINE` | Lokal (`createLocalMeta`) | `"Profil balita dan persetujuan wali disimpan di perangkat dan masuk antrean sinkronisasi."` |
| `WEIGHING_SAVED_LOCAL_NORMAL` | Lokal (`createLocalMeta`) | `"Penimbangan tersimpan di perangkat. Pertumbuhan balita dalam kategori aman."` |
| `WEIGHING_SAVED_LOCAL_REFERRAL` | Lokal (`createLocalMeta`) | `"Penimbangan tersimpan. Balita ditandai Perlu Rujukan dan siap diterbitkan tiket."` |
| `SYNC_PULL_SUCCESS` | `200` `GET /sync/pull` | `"Data posyandu dan tabel standar antropometri berhasil dimuat."` |
| `SYNC_PUSH_COMPLETED` | `200` `POST /sync/push` | `"Sinkronisasi data berhasil tanpa duplikasi."` |
| `REFERRAL_TICKET_ISSUED` | Lokal / `201` | `"Tiket rujukan berhasil diterbitkan tanpa data NIK."` |
| `REFERRAL_LIST_LOADED` | `200` `GET /rujukan` | `"Daftar tiket rujukan berhasil dimuat."` |
| `REFERRAL_SHARED_WA` | `200` `POST /rujukan/{id}/share` | `"Simulasi pengiriman tiket melalui WhatsApp berhasil dicatat."` |
| `REFERRAL_SHARED_QR` | `200` / Lokal | `"Tiket siap dipindai melalui QR Code luring."` |
| `FOLLOWUP_SAVED` | `200` `PATCH /rujukan/{id}/tindak-lanjut` | `"Tindak lanjut dan pembaruan status rujukan berhasil disimpan."` |
| `BALITA_HISTORY_LOADED` | `200` `GET /balita/{id}/riwayat` | `"Riwayat penimbangan dan kurva KMS berhasil dimuat."` |
| `SKDN_EXPORTED` | `200` `POST /skdn/export` | `"Rekap agregat bulanan SKDN berhasil diekspor dan dicatat pada jejak audit."` |
| `KADER_LIST_LOADED` | `200` `GET /kader` | `"Daftar akun kader posyandu binaan berhasil dimuat."` |
| `KADER_CREATED` | `201` `POST /kader` | `"Akun kader posyandu baru berhasil dibuat."` |
| `KADER_UPDATED` | `200` `PATCH /kader/{id}` | `"Data atau status aktif akun kader berhasil diperbarui."` |
| `AUDIT_LOGS_LOADED` | `200` `GET /audit` | `"Daftar jejak audit berhasil dimuat."` |
| `OTP_REQUEST_ACCEPTED` | `200` `POST /ibu/otp/request` | `"Jika nomor telepon terdaftar, kode verifikasi OTP telah dikirim (berlaku 5 menit)."` |
| `OTP_VERIFIED_SUCCESS` | `200` `POST /ibu/otp/verify` | `"Verifikasi OTP berhasil. Menampilkan grafik KMS anak Anda."` |

---

### 4.2B Katalog Resmi Peringatan Lunak, Info, Disclaimer, & Banner (`level: "warning" | "info"`)

| Kode (`meta.code`) | Konteks UI | Teks Baku (`meta.message`) |
| :--- | :--- | :--- |
| `AGE_OUT_OF_RANGE` | Daftar Balita > 60 bln | `"Umur anak melebihi 60 bulan (di luar rentang standar balita 0–60 bulan). Tetap lanjutkan pendaftaran?"` |
| `WEIGHT_CONFIRM_REQUIRED` | Timbang `0.50–<1.50` / `>35.00–40.00` kg | `"Berat badan di luar rentang lazim (1,50–35,00 kg). Konfirmasi jika ini benar (mis. bayi BBLR)?"` |
| `DUPLICATE_MONTH_ENTRY` | Timbang ulang di `YYYY-MM` sama | `"Balita ini sudah ditimbang pada bulan ini. Tetap simpan sebagai pencatatan tambahan?"` |
| `STANDAR_CACHE_EMPTY` | Cache `standar_antropometri` kosong | `"Data penimbangan tersimpan, namun tabel standar antropometri luring belum tersedia. Lakukan sinkronisasi awal saat online."` |
| `ANTHROPOMETRY_OUT_OF_TABLE` | Umur > 60 bln / Tinggi di luar PMK | `"Sebagian indeks berada di luar rentang tabel acuan Permenkes No. 2/2020 dan ditandai 'Di luar rentang standar'."` |
| `NO_PREVIOUS_MONTH_HISTORY` | Tidak ada penimbangan `YYYY-(MM-1)` | `"Riwayat penimbangan tepat 1 bulan sebelumnya belum tersedia; kenaikan berat ditandai BELUM."` |
| `OFFLINE_QUEUE_PENDING` | Status bar saat luring / ada antrean | `"Mode luring aktif. Perubahan disimpan aman di perangkat dan menunggu sinkronisasi."` |
| `REFERRAL_DELAYED_FLAG` | Tiket `diterbitkan` > 7 hari | `"TERTUNDA: Tiket rujukan belum diterima petugas lebih dari 7 hari."` |
| `REFERRAL_WA_FALLBACK_QR` | Nomor wali kosong / gagal simulasi WA | `"Nomor wali belum tersedia atau simulasi gagal; gunakan QR Code luring agar rujukan tetap berjalan."` |
| `SKDN_DEADLINE_REMINDER` | Tanggal `20..31` belum ekspor SKDN | `"Pengingat: Rekap bulanan SKDN periode ini belum diekspor (batas pelaporan tanggal 25)."` |
| `NON_DIAGNOSIS_NOTICE` | Portal KMS Ibu & Layar Rujukan Kader | `"Informasi ini adalah hasil pemantauan pertumbuhan berbasis standar Kemenkes RI dan bukan merupakan diagnosis medis. Konsultasikan ke bidan atau petugas puskesmas bila ada keluhan."` |

---

### 4.2C Katalog Resmi Pesan Error & Penolakan (`meta.success = false`)

| Kode (`meta.code`) | HTTP | Sumber | Teks Baku (`meta.message`) |
| :--- | :--- | :--- | :--- |
| `VALIDATION_ERROR` | `422` | BE General | `"Data yang dikirim tidak valid."` |
| `CONSENT_REQUIRED` | `422` | FE + BE | `"Persetujuan orang tua/wali wajib dicentang sebelum menyimpan data balita."` |
| `INVALID_BIRTH_DATE` | `422` | FE + BE | `"Tanggal lahir tidak boleh lebih dari hari ini."` |
| `INVALID_WEIGH_DATE` | `422` | FE + BE | `"Tanggal timbang tidak boleh sebelum tanggal lahir atau melebihi hari ini."` |
| `INVALID_WEIGHT_PRECISION` | `422` | FE + BE | `"Berat badan maksimal menggunakan 2 angka di belakang koma (ketelitian 0,01 kg)."` |
| `WEIGHT_OUT_OF_BOUNDS` | `422` | FE + BE | `"Berat badan ditolak: nilai harus berada di antara 0,50 kg hingga 40,00 kg."` |
| `HEIGHT_OUT_OF_BOUNDS` | `422` | FE + BE | `"Panjang/tinggi badan harus berada di antara 30,0 cm hingga 130,0 cm."` |
| `INVALID_NIK_FORMAT` | `422` | FE + BE | `"NIK wali opsional, namun bila diisi harus tepat 16 digit angka."` |
| `SYNC_BATCH_TOO_LARGE` | `422` | BE | `"Jumlah item sinkronisasi maksimal 200 data per pengiriman."` |
| `FOLLOWUP_NOTE_REQUIRED` | `422` | FE + BE | `"Catatan hasil konfirmasi dan intervensi gizi wajib diisi."` |
| `UNAUTHENTICATED` | `401` | BE Auth | `"Sesi tidak valid atau telah berakhir. Silakan masuk kembali."` |
| `INVALID_CREDENTIALS` | `401` | BE Auth | `"Username atau kata sandi salah, atau akun Anda sedang dinonaktifkan."` |
| `OTP_INVALID_OR_EXPIRED` | `401` | BE OTP | `"Nomor telepon tidak terdaftar atau kode OTP tidak valid/kedaluwarsa."` *(Identik anti-enumerasi!)* |
| `FORBIDDEN_ACCESS` | `403` | BE RBAC | `"Akses ditolak: peran atau wilayah posyandu Anda tidak memiliki izin untuk tindakan ini."` |
| `RESOURCE_NOT_FOUND` | `404` | BE | `"Data atau endpoint yang diminta tidak ditemukan."` |
| `INVALID_STATUS_TRANSITION` | `409` | BE | `"Perubahan status rujukan ditolak karena melanggar urutan alur atau tiket sudah berstatus final."` |
| `DUPLICATE_REFERRAL_TICKET` | `409` | BE | `"Tiket rujukan untuk penimbangan ini sudah pernah diterbitkan."` |
| `LOGIN_RATE_LIMITED` | `429` | BE Auth | `"Terlalu banyak percobaan masuk gagal. Silakan coba kembali dalam 15 menit."` |
| `OTP_RATE_LIMITED` | `429` | BE OTP | `"Batas permintaan atau percobaan OTP tercapai. Silakan coba lagi nanti."` |
| `ENDPOINT_NOT_IMPLEMENTED` | `501` | BE Stub | `"Kerangka kontrak API tersedia; siap diimplementasikan pada backlog fitur."` |

---

## 5. Aturan & Best Practices Development Tim

Seluruh kontributor wajib mematuhi standar di bawah ini pada setiap *Pull Request*:

### 5.1 Alur Git, Branching, & Commit
- Buat branch khusus per tiket dari `main`: `feat/ticket-<XX>-<slug>` atau `fix/ticket-<XX>-<slug>` (contoh: `feat/ticket-07-sync-push`). **Dilarang `push --force` atau commit langsung ke `main`.**
- Gunakan format *Conventional Commits*: `feat(sync): implement idempotent push transaction` atau `test(antropometri): add 16-row decision table test`.
- Setiap PR wajib menautkan `Closes #<nomor_issue>` dan mencantumkan bukti uji (`php artisan test` / `npm run build` / uji luring DevTools).
- **Kebersihan Repo:** Tidak pernah menaruh `.env`, `*.sqlite`, kunci enkripsi, kredensial, atau data penduduk asli ke Git.

### 5.2 Best Practices Backend (`/backend` — Laravel 11 Modular Monolith)
1. **Struktur Terpisah per Tanggung Jawab:** Letakkan aturan validasi di `FormRequest`, alur HTTP tipis di `Controller` (`app/Modules/<Modul>/Controllers/`), logika domain & transaksi di `Service` (`DB::transaction(...)`), serta query via Eloquent Model / Query Builder berparameter (**0 raw SQL concatenations**).
2. **Pembungkus `meta` Wajib 100%:** Setiap endpoint **wajib** mengembalikan `ApiResponse::success(...)` atau `ApiResponse::error(...)` dari `app/Support/ApiResponse.php`. Dilarang mengembalikan `response()->json([...])` telanjang.
3. **RBAC & Anti-IDOR Berlapis:** Verifikasi token Sanctum, peran (`kader`/`bidan`), dan kepemilikan `posyandu_id` pada **setiap** endpoint terproteksi di sisi server — jangan pernah mempercayai `posyandu_id` dari body request begitu saja tanpa dicocokkan ke pengguna terautentikasi.
4. **Enkripsi & Minimisasi UU PDP:** Enkripsi NIK hanya di server lewat `NikCryptoService`; gunakan `$hidden` pada Model; pastikan NIK dan nama lengkap anak tidak pernah bocor ke respon rujukan/WA/QR/audit/SKDN.
5. **Audit Append-Only:** Gunakan helper terpusat untuk menulis ke `jejak_audit` di dalam transaksi yang sama dengan mutasi utama (tindak lanjut rujukan, kelola akun, koreksi timbang, ekspor SKDN).

### 5.3 Best Practices Frontend (`/frontend` — React 18 + Vite + Tailwind + PWA)
1. **Pemisahan Lapisan Jelas:** Logika murni Z-score/N-T/2T di `src/engine/`, operasi IndexedDB di `src/db/`, pemanggil REST API di `src/services/`, dan komponen tampilan di `src/pages/` & `src/components/`. Jangan menulis rumus matematika antropometri langsung di dalam JSX halaman.
2. **Handling `meta` Seragam:** Gunakan `apiRequest(...)` untuk panggilan daring dan `createLocalMeta(...)` untuk status/peringatan luring sehingga komponen Alert/Toast membaca `res.meta.code`, `res.meta.message`, dan `errors` secara seragam.
3. **UI Ramah 3T & Low-End Android (Tailwind CSS):** Gunakan *mobile-first layout*, tombol sentuh minimal `min-h-11` (`44px`), kontras tinggi (`slate-900` di atas `white`/`slate-50`), dan label teks eksplisit pada grafik KMS/status (bukan mengandalkan warna saja).
4. **Idempotensi & Ketahanan Luring:** Bangkitkan UUID v4 (`crypto.randomUUID()`) di klien saat menyimpan ke `dexie`; selalu pertahankan item di `sync_queue` bila jaringan gagal; jaga ukuran bundel awal hasil `npm run build` tetap **`<= 5 MB`** (hindari *library* raksasa yang tidak terpakai).

### 5.4 Testing & Quality Gate Sebelum Merge
- Backend wajib menyertakan PHPUnit test di `tests/Feature/` atau `tests/Unit/` untuk **jalur sukses, jalur gagal (`401`/`403`/`409`/`422`/`429`), dan nilai tepi (*Boundary Value Analysis*)**.
- Frontend wajib lulus `npm run build` tanpa error serta diverifikasi langsung pada mode **Offline** di Chrome DevTools (`Application -> Service Workers -> Offline` & `IndexedDB`).

---

## 6. Backlog Eksekusi Lengkap (15 Tiket Siap Konversi ke GitHub Issues)

Seluruh **31 kebutuhan (`REQ-F01..F15`, `REQ-N01..N09`, `REQ-D01..D07`)** dipetakan habis ke dalam **15 tiket** pada 4 Milestone:

| No | Tiket & Judul Singkat | Milestone | Label Utama | Prioritas | Cakupan REQ & UC |
| :-: | :--- | :--- | :--- | :--- | :--- |
| 01 | Seeder Standar Permenkes 2/2020 & >= 20 Balita Sintetis | M1 | `backend`, `testing-seed`, `domain-antropometri` | `Must` | `REQ-D01, F03, N06` |
| 02 | Auth Sanctum, RBAC Middleware, Lockout 5x, & NikCrypto | M1 | `backend`, `security-pdp` | `Must` | `REQ-F14, N06, N07, D04, D05` |
| 03 | App Shell PWA, Halaman Login, Token, & Initial Sync Pull | M1 | `frontend`, `pwa-offline` | `Must` | `REQ-N02, N04, F13` (`UC-08`) |
| 04 | Pendaftaran Balita & Wali Offline-First + Consent UU PDP | M2 | `frontend`, `pwa-offline`, `security-pdp` | `Must` | `REQ-F01, D05, N02` (`UC-01`) |
| 05 | Mesin Antropometri Z-Score, Koreksi ±0,7 cm, KBM, & 4 Rujukan | M2 | `frontend`, `backend`, `domain-antropometri` | `Must` + `Should` | `REQ-F03, F04, D01..03, N05` (`UC-03`) |
| 06 | Form Penimbangan 1 Layar + Deteksi Risiko & Kotak Rujukan | M2 | `frontend`, `pwa-offline`, `domain-antropometri` | `Must` | `REQ-F02, F04, N01, N02, D07` (`UC-02`) |
| 07 | Endpoint `GET /sync/pull` & `POST /sync/push` Idempoten | M2 | `backend`, `pwa-offline` | `Must` | `REQ-F13, N03, N07` (`UC-08`) |
| 08 | Auto-Sync Worker (<= 60 dtk) & Status Bar (`DARING \| LURING`) | M2 | `frontend`, `pwa-offline` | `Must` | `REQ-F13, N02, N03` (`UC-08`) |
| 09 | Penerbitan Tiket `TKT-XXXXXX` & Share Mock WA / QR Luring | M3 | `frontend`, `backend`, `pwa-offline`, `security-pdp` | `Must` + `Should` | `REQ-F05, F06, D04, D05` (`UC-04`) |
| 10 | Antrean Rujukan Bidan, QR Scanner, State Machine, & TERTUNDA | M3 | `frontend`, `backend` | `Must` | `REQ-F07, F15, D04, N07` (`UC-05`) |
| 11 | Kelola Akun Kader & Layar Jejak Audit (*Append-Only*) Bidan | M3 | `frontend`, `backend`, `security-pdp` | `Must` | `REQ-F14, F15, N07` (`UC-09`) |
| 12 | Riwayat Penimbangan Luring (`N/T/BELUM`) & Grafik KMS BB/U | M4 | `frontend`, `backend`, `pwa-offline` | `Should` | `REQ-F08, F09` (`UC-06`) |
| 13 | Kalkulator & Ekspor Rekap SKDN (PDF/Excel) + Pengingat Tgl 25 | M4 | `frontend`, `backend`, `pwa-offline` | `Should` + `Could` | `REQ-F11, F12, F15, D05` (`UC-07`) |
| 14 | Portal KMS Ibu Balita via OTP Simulasi 6 Digit | M4 | `frontend`, `backend`, `security-pdp` | `Could` | `REQ-F10, N06, N07, D05` (`UC-06`) |
| 15 | Retensi 60–300 Bln, Backup Harian Terenkripsi, & Suite QA NFR | M4 | `backend`, `testing-seed`, `security-pdp` | `Should` + `Could` | `REQ-D06, N07, N08, N09` |

> Rincian *Scope*, *Checklist Angka & `meta`*, *Best Practices*, *Acceptance Criteria*, dan *Expected Output* setiap tiket dibuat lengkap dan siap langsung diimpor ke **GitHub Issues** `ndhika/cakap`.

---

## 7. Spesifikasi Lengkap Per Tiket (Mirror GitHub Issues)

### [TICKET-01] Seeder Standar Antropometri Permenkes 2/2020 & Data Demo Sintetis (>= 20 Balita)

## 1. Konteks & Ruang Lingkup (Scope)
- **Milestone:** `M1: Fondasi Data, Standar Antropometri & Auth RBAC`
- **Prioritas & Label:** `backend`, `priority: must`, `domain-antropometri`, `testing-seed`
- **Referensi Kebutuhan:** `REQ-D01, REQ-F03, REQ-N06` | **Use Case:** `UC-03, UC-06, UC-07`
- **Ketergantungan:** Setup Monorepo & Migrasi 11 Tabel (Sudah tersedia di `main`)
- **Saran Branch Git:** `feat/ticket-01-seeder-standar-demo`
- **Target Berkas / Endpoint Utama:**
  - `backend/database/seeders/StandarAntropometriSeeder.php`
  - `backend/database/seeders/DatabaseSeeder.php`
  - `backend/tests/Feature/SeederTest.php`

- **In-Scope:**
  - Mengisi tabel `standar_antropometri` lengkap sesuai **Permenkes No. 2 Tahun 2020** untuk seluruh indeks (`BB_U`, `PB_U`, `TB_U`, `BB_PB`, `BB_TB`, `KBM`) dan kedua jenis kelamin (`L` dan `P`).
  - Mengisi data demo sintetis yang idempoten (`updateOrInsert` / `firstOrCreate`) agar aman dijalankan ulang (`php artisan migrate:fresh --seed`).
  - Menyediakan minimal `2` Posyandu (`Posyandu Melati 01` dan `Posyandu Mawar 02`) agar uji isolasi wilayah antar-kader (*anti-IDOR*) langsung dapat dilakukan.
  - Menyediakan `>= 20` balita dummy sintetis beserta riwayat penimbangan multi-bulan untuk mensimulasikan skenario normal, `1T`, `2T`, `BGM`, `Wasting`, `Turun Ekstrem`, dan tiket rujukan `TERTUNDA > 7 hari`.
- **Out-of-Scope:**
  - **Dilarang keras** menggunakan NIK, nomor HP, atau nama lengkap penduduk asli (wajib 100% fiktif/sintetis sesuai UU PDP No. 27/2022).
  - Jangan membuat endpoint CRUD untuk mengubah `standar_antropometri` dari UI.

---

## 2. Checklist Angka, Batasan Fitur, & Kontrak Response `meta`
- [ ] Jumlah baris `balita` hasil seeding **`>= 20` anak** tersebar pada minimal `2` Posyandu.
- [ ] Rentang acuan `standar_antropometri`: `BB_U` (`0..60` bln), `PB_U` (`0..23` bln), `TB_U` (`24..60` bln), `BB_PB` (`45.0..110.0` cm step `0.5`), `BB_TB` (`65.0..120.0` cm step `0.5`), `KBM` (`1..60` bln: `1=800`, `2=900`, `3=800`, `4=600`, `5=500`, `6=400`, `7=400`, `8..11=300`, `12..60=200` gram).
- [ ] Akun demo baku: `bidan01` (`bidan`), `kader01` (Posyandu `1`), `kader02` (Posyandu `2`), sandi seluruhnya di-hash `Hash::make('Password123!')`.
- [ ] Minimal `2` tiket rujukan sintetis bertanggal `diterbitkan_pada > 7 hari lalu` untuk memverifikasi lencana `TERTUNDA`.
- [ ] **Kontrak `meta`:** Tidak mengekspos password mentah atau `nik_terenkripsi` ke response JSON apa pun.

---

## 3. Aturan & Best Practices Development
- Simpan dataset Permenkes 2/2020 terstruktur (array/JSON lokal di `database/seeders/data/`) agar mudah diaudit tanpa panggilan jaringan saat `php artisan db:seed`.
- Bungkus proses seeding data demo dalam `DB::transaction(...)` dan gunakan `updateOrInsert` berbasis UUID tetap sehingga `db:seed` bersifat **100% idempoten**.
- Jangan pernah menaruh personal name anggota tim pengembang di dalam data seeder.
- **Aturan Wajib Tim:**
  - Bungkus **seluruh** respons backend melalui `App\Support\ApiResponse::success(...)` / `error(...)` dan aksi/peringatan lokal frontend melalui `createLocalMeta(...)`.
  - Jaga **0 NIK & 0 data pribadi asli** pada log, QR, pesan simulasi, respons API, maupun Git commit.
  - Buat PR dari branch `feat/ticket-01-seeder-standar-demo` ke `main` dengan `Closes #1` setelah seluruh test & build lulus.

---

## 4. Acceptance Criteria (Definition of Done)
- [ ] `php artisan migrate:fresh --seed --force` berjalan sukses (`exit code 0`) pada SQLite 3 maupun MySQL 8 tanpa error constraint FK/CHECK.
- [ ] Tabel `standar_antropometri` terisi lengkap untuk `L` dan `P` pada ke-6 indeks (`BB_U`, `PB_U`, `TB_U`, `BB_PB`, `BB_TB`, `KBM`).
- [ ] Terdapat minimal `20` balita, `>= 2` kader di posyandu berbeda, `>= 1` bidan, dan minimal 1 kasus untuk tiap kondisi `N`, `T`, `2T`, `BGM`, `Wasting`, `Turun Ekstrem`, dan `TERTUNDA`.
- [ ] `nik_terenkripsi` (jika diisi pada contoh wali) dienkripsi menggunakan `NikCryptoService` (`AES-256-GCM`) dan tidak terbaca polos di SQLite dump.

---

## 5. Expected Output (Hasil Akhir yang Wajib Terlihat & Teruji)
1. Berkas `StandarAntropometriSeeder.php`, JSON referensi Permenkes 2/2020, `DatabaseSeeder.php` terbarui, dan `SeederTest.php` lolos di Git branch.
2. Output CLI verifikasi:
   ```text
   php artisan db:show --counts
   -> posyandu: >= 2 | pengguna: >= 3 | wali: >= 15 | balita: >= 20 | penimbangan: >= 30 | rujukan: >= 4 | standar_antropometri: >= 400
   php artisan test --filter=SeederTest -> PASS
   ```

### [TICKET-02] Autentikasi Sanctum (12 Jam), Middleware RBAC, Lockout 5x, & NikCryptoService

## 1. Konteks & Ruang Lingkup (Scope)
- **Milestone:** `M1: Fondasi Data, Standar Antropometri & Auth RBAC`
- **Prioritas & Label:** `backend`, `priority: must`, `security-pdp`
- **Referensi Kebutuhan:** `REQ-F14, REQ-N06, REQ-N07, REQ-D04, REQ-D05` | **Use Case:** `UC-09`
- **Ketergantungan:** #1 (`[TICKET-01]`)
- **Saran Branch Git:** `feat/ticket-02-auth-rbac-nikcrypto`
- **Target Berkas / Endpoint Utama:**
  - `backend/app/Modules/Auth/Controllers/AuthController.php`
  - `backend/app/Modules/Auth/Requests/LoginRequest.php`
  - `backend/app/Http/Middleware/EnsureRole.php`
  - `backend/app/Services/NikCryptoService.php`
  - `backend/routes/api.php`, `backend/bootstrap/app.php`
  - `backend/tests/Feature/AuthRbacTest.php`

- **In-Scope:**
  - Implementasi `POST /api/auth/login` dan `POST /api/auth/logout` memakai `Laravel Sanctum` Bearer Token.
  - Middleware RBAC (`role:kader`, `role:bidan`) + verifikasi akun `aktif === true` di setiap endpoint terproteksi.
  - Rate limiter *brute-force* per kombinasi `username` + IP (`5` gagal -> kunci `15` menit).
  - Unit & feature test untuk `NikCryptoService` (`AES-256-GCM`).
- **Out-of-Scope:**
  - Tidak ada fitur lupa kata sandi via email/SMS, tidak ada registrasi publik mandiri untuk `kader`/`bidan` (hanya dibuat oleh `bidan` di TICKET-11).

---

## 2. Checklist Angka, Batasan Fitur, & Kontrak Response `meta`
- [ ] Token Bearer Sanctum berlaku **`720` menit (`12` jam)** sesuai `config/sanctum.php`.
- [ ] Kegagalan login beruntun **`>= 5` kali** per `username` + IP mengunci login selama **`15` menit (`900` detik)**.
- [ ] Akun berstatus `aktif = false` ditolak login (`401`) dan seluruh token aktifnya dicabut saat dinonaktifkan.
- [ ] **Kontrak `meta` Wajib (`App\Support\ApiResponse`):**
  - Sukses login (`200`): `code: "AUTH_LOGIN_SUCCESS"`, `message: "Berhasil masuk ke sistem CAKAP."`, `data: { token, token_type: "Bearer", expires_in_minutes: 720, user: { pengguna_id, username, nama, peran, posyandu_id } }`.
  - Sukses logout (`200`): `code: "AUTH_LOGOUT_SUCCESS"`, `message: "Sesi Anda berhasil diakhiri."`, `data: null`.
  - Salah sandi / username / nonaktif (`401`): `code: "INVALID_CREDENTIALS"`, `message: "Username atau kata sandi salah, atau akun Anda sedang dinonaktifkan."`.
  - Lockout 5x (`429`): `code: "LOGIN_RATE_LIMITED"`, `message: "Terlalu banyak percobaan masuk gagal. Silakan coba kembali dalam 15 menit."`.
  - Ditolak middleware peran (`403`): `code: "FORBIDDEN_ACCESS"`, `message: "Akses ditolak: peran atau wilayah posyandu Anda tidak memiliki izin untuk tindakan ini."`.

---

## 3. Aturan & Best Practices Development
- Gunakan `LoginRequest` (FormRequest) terpisah untuk validasi input; Controller tidak memanggil `$request->validate()` secara ad-hoc bila kompleks.
- Pastikan password selalu diverifikasi dengan `Hash::check(...)` dan token lama tidak bocor; model `Pengguna` wajib menyembunyikan `password_hash`.
- Catat peristiwa login gagal beruntun dan pencabutan token pada `jejak_audit` atau log server tanpa pernah mencatat password mentah maupun NIK.
- **Aturan Wajib Tim:**
  - Bungkus **seluruh** respons backend melalui `App\Support\ApiResponse::success(...)` / `error(...)` dan aksi/peringatan lokal frontend melalui `createLocalMeta(...)`.
  - Jaga **0 NIK & 0 data pribadi asli** pada log, QR, pesan simulasi, respons API, maupun Git commit.
  - Buat PR dari branch `feat/ticket-02-auth-rbac-nikcrypto` ke `main` dengan `Closes #2` setelah seluruh test & build lulus.

---

## 4. Acceptance Criteria (Definition of Done)
- [ ] `POST /api/auth/login` dengan `kader01` & `bidan01` mengembalikan token + profil dalam format `{ meta, data, errors }`.
- [ ] Percobaan login ke-6 setelah 5 kali salah langsung membalas HTTP `429` dengan `meta.code = "LOGIN_RATE_LIMITED"`.
- [ ] Akun `aktif = false` tidak bisa login dan ditolak `401` (`INVALID_CREDENTIALS`).
- [ ] Route bertanda `role:bidan` menolak token `kader` dengan HTTP `403` (`FORBIDDEN_ACCESS`).
- [ ] Unit test membuktikan `NikCryptoService::encrypt()` -> ciphertext biner (bukan teks polos NIK) dan `decrypt()` mengembalikan NIK asal.

---

## 5. Expected Output (Hasil Akhir yang Wajib Terlihat & Teruji)
1. Contoh respons JSON `POST /api/auth/login` (`200 OK`):
   ```json
   {
     "meta": {
       "success": true,
       "http_status": 200,
       "code": "AUTH_LOGIN_SUCCESS",
       "message": "Berhasil masuk ke sistem CAKAP.",
       "timestamp": "2026-12-10T19:20:00+07:00"
     },
     "data": {
       "token": "1|xxxxxxxxxxxxxxxxxxxx",
       "token_type": "Bearer",
       "expires_in_minutes": 720,
       "user": {
         "pengguna_id": 2,
         "username": "kader01",
         "nama": "Kader Melati Demo",
         "peran": "kader",
         "posyandu_id": 1
       }
     },
     "errors": null
   }
   ```
2. Contoh respons error `429`: `{ "meta": { "success": false, "http_status": 429, "code": "LOGIN_RATE_LIMITED", ... }, "data": null, "errors": null }`.
3. `php artisan test --filter=AuthRbacTest` lulus 100% (happy path + negative path `401`/`403`/`429`).

### [TICKET-03] App Shell PWA, Halaman Login, Persistensi Sesi Luring, & Cache Awal Sync Pull

## 1. Konteks & Ruang Lingkup (Scope)
- **Milestone:** `M1: Fondasi Data, Standar Antropometri & Auth RBAC`
- **Prioritas & Label:** `frontend`, `pwa-offline`, `priority: must`
- **Referensi Kebutuhan:** `REQ-N02, REQ-N04, REQ-F13` | **Use Case:** `UC-08`
- **Ketergantungan:** #2 (`[TICKET-02]`), #5 (`[TICKET-05]` atau endpoint `GET /api/sync/pull` sementara)
- **Saran Branch Git:** `feat/ticket-03-pwa-login-cache`
- **Target Berkas / Endpoint Utama:**
  - `frontend/src/pages/LoginPage.jsx`
  - `frontend/src/components/AlertBanner.jsx`
  - `frontend/src/components/AppLayout.jsx`
  - `frontend/src/services/auth.js`
  - `frontend/src/App.jsx`

- **In-Scope:**
  - Halaman Login Tailwind CSS mobile-first (username & kata sandi + tombol lihat/sembunyi sandi + tautan ke Portal KMS Ibu).
  - Penyimpanan aman sesi login (`cakap_token`, `cakap_user`) sehingga kader yang pernah login di perangkat tetap dapat membuka aplikasi meski sinyal mati total (*mode pesawat*).
  - Pemicu otomatis `GET /api/sync/pull` tepat setelah login `kader` berhasil untuk menyimpan daftar wali, balita, penimbangan, rujukan, dan `standar_antropometri` ke IndexedDB (`dexie`).
  - Komponen `AlertBanner.jsx` generik yang merender seluruh respons `{ meta, data, errors }` (baik sukses, warning, maupun error field-level).
- **Out-of-Scope:**
  - Jangan membuat formulir pendaftaran mandiri untuk `kader` atau `bidan`.

---

## 2. Checklist Angka, Batasan Fitur, & Kontrak Response `meta`
- [ ] Ukuran total bundel build produksi `dist/` tetap **`<= 5 MB`** (target `< 2 MB`).
- [ ] Seluruh rute aplikasi (`/login`, `/kader/...`, `/bidan/...`, `/ibu`) dapat dirender *offline* dari cache Workbox `sw.js`.
- [ ] Sentuhan tombol/input memenuhi tinggi minimal **`min-h-11` (`44px`)** ramah layar sentuh Android `2 GB`.
- [ ] **Kontrak `meta` UI:**
  - Menggunakan `apiRequest()` untuk daring dan `createLocalMeta()` untuk status lokal.
  - Jika cache `standar_antropometri` di IndexedDB kosong saat luring -> tampilkan `STANDAR_CACHE_EMPTY`.
  - Jika login berhasil -> redirect sesuai peran (`/kader/timbang` untuk `kader`, `/bidan/rujukan` untuk `bidan`) sambil menampilkan toast `[AUTH_LOGIN_SUCCESS]`.

---

## 3. Aturan & Best Practices Development
- Pisahkan komponen `AlertBanner` agar menerima objek `{ meta, errors }` langsung — nol duplikasi logika tampilan error di setiap halaman.
- Hindari *library* UI berat atau ikon besar agar target bundel `< 2 MB` (`<= 5 MB`) dan waktu muat 3G `<= 8` detik (`REQ-N04`) tercapai.
- Pastikan `ProtectedRoute` mengecek token lokal tanpa memblokir akses saat `navigator.onLine === false`.
- **Aturan Wajib Tim:**
  - Bungkus **seluruh** respons backend melalui `App\Support\ApiResponse::success(...)` / `error(...)` dan aksi/peringatan lokal frontend melalui `createLocalMeta(...)`.
  - Jaga **0 NIK & 0 data pribadi asli** pada log, QR, pesan simulasi, respons API, maupun Git commit.
  - Buat PR dari branch `feat/ticket-03-pwa-login-cache` ke `main` dengan `Closes #3` setelah seluruh test & build lulus.

---

## 4. Acceptance Criteria (Definition of Done)
- [ ] Login berhasil menyimpan token, memicu `GET /api/sync/pull`, dan mengisi store IndexedDB `dexie` (`standar_antropometri`, `balita`, `wali`, `penimbangan`).
- [ ] Setelah login sekali saat daring, aktifkan **Offline** di Chrome DevTools -> muat ulang halaman -> aplikasi terbuka penuh tanpa layar putih/error jaringan.
- [ ] `401`/`429` dari backend merender pesan `meta.message` baku di `AlertBanner`.
- [ ] `npm run build` selesai sukses dan total aset `dist/` `<= 5 MB`.

---

## 5. Expected Output (Hasil Akhir yang Wajib Terlihat & Teruji)
1. UI Login responsif Tailwind + `AppLayout` dengan navigasi khusus peran `kader` dan `bidan`.
2. Screenshot / verifikasi Chrome DevTools `Application -> IndexedDB -> cakap_local_db` terisi tabel standar & balita, dan `Service Workers -> Offline` reload berhasil `HTTP 200 (from ServiceWorker)`.
3. Output `npm run build` menampilkan ukuran total `dist/` `<= 5 MB` dan `exit code 0`.

### [TICKET-04] Pendaftaran Balita & Wali Offline-First (Progressive Profiling + Consent UU PDP)

## 1. Konteks & Ruang Lingkup (Scope)
- **Milestone:** `M2: Core Offline Kader, Mesin Z-Score & Sinkronisasi`
- **Prioritas & Label:** `frontend`, `pwa-offline`, `priority: must`, `security-pdp`
- **Referensi Kebutuhan:** `REQ-F01, REQ-D05, REQ-N02` | **Use Case:** `UC-01`
- **Ketergantungan:** #3 (`[TICKET-03]`)
- **Saran Branch Git:** `feat/ticket-04-daftar-balita-offline`
- **Target Berkas / Endpoint Utama:**
  - `frontend/src/pages/DaftarBalitaPage.jsx`
  - `frontend/src/db/balitaRepository.js`
  - `frontend/src/db/syncQueue.js`

- **In-Scope:**
  - Form pendaftaran balita & wali baru (bisa memilih wali eksisting atau membuat wali baru) yang berjalan 100% *offline* via IndexedDB `dexie`.
  - Penerapan **Progressive Profiling** (`KD-13`): field wajib minimal hanya `nama` balita, `tanggal_lahir`, `jenis_kelamin`, `nama` wali, dan checkbox `persetujuan_wali`. Field `telepon` dan `nik` bersifat opsional (*bila diisi harus valid*).
  - Pembuatan `wali_id`, `balita_id`, dan `persetujuan_id` menggunakan UUID v4 di klien (`crypto.randomUUID()`) serta masuk ke `sync_queue`.
- **Out-of-Scope:**
  - **Dilarang** menyimpan `nik` ke store permanen `wali` di IndexedDB atau menampilkannya pada daftar balita setelah form disubmit.

---

## 2. Checklist Angka, Batasan Fitur, & Kontrak Response `meta`
- [ ] `nama` balita & `nama` wali: `1..80` karakter; `hubungan` maks. `20` karakter.
- [ ] `tanggal_lahir`: wajib `<= hari_ini`. Jika `> hari_ini` -> tolak keras (`INVALID_BIRTH_DATE`).
- [ ] Umur anak saat daftar **`> 60` bulan** -> munculkan dialog/banner peringatan lunak (`AGE_OUT_OF_RANGE`, `level: "warning"`) dengan tombol konfirmasi lanjut.
- [ ] `telepon` (opsional): jika diisi harus `10..20` digit (`08...`/`628...`).
- [ ] `nik` (opsional): jika diisi harus tepat **`16` digit angka** (`^\d{16}$`); selain itu tolak (`INVALID_NIK_FORMAT`).
- [ ] Checkbox `persetujuan_wali` **wajib `true`** (`versi_teks = "v1"`). Jika belum dicentang -> tolak (`CONSENT_REQUIRED`).
- [ ] **Kontrak `meta` Lokal (`createLocalMeta`):**
  - Sukses simpan luring -> `code: "BALITA_REGISTERED_OFFLINE"`, `message: "Profil balita dan persetujuan wali disimpan di perangkat dan masuk antrean sinkronisasi."`.
  - Gagal validasi -> `CONSENT_REQUIRED` / `INVALID_BIRTH_DATE` / `INVALID_NIK_FORMAT` (`success: false`).

---

## 3. Aturan & Best Practices Development
- Pisahkan logika penyimpanan IndexedDB + penambahan `sync_queue` dalam transaksi `db.transaction('rw', ...)` di `balitaRepository.js` agar tidak terjadi profil balita tersimpan tanpa `persetujuan_wali` atau tanpa masuk `sync_queue`.
- Jika `nik` diisi opsional saat luring, masukkan ke payload sementara pada `sync_queue` terpisah yang langsung dihapus begitu server mengembalikan `synced_ids` (tidak pernah disimpan di tabel tampilan `wali` lokal).
- **Aturan Wajib Tim:**
  - Bungkus **seluruh** respons backend melalui `App\Support\ApiResponse::success(...)` / `error(...)` dan aksi/peringatan lokal frontend melalui `createLocalMeta(...)`.
  - Jaga **0 NIK & 0 data pribadi asli** pada log, QR, pesan simulasi, respons API, maupun Git commit.
  - Buat PR dari branch `feat/ticket-04-daftar-balita-offline` ke `main` dengan `Closes #4` setelah seluruh test & build lulus.

---

## 4. Acceptance Criteria (Definition of Done)
- [ ] Mendaftar balita tanpa `telepon` & `nik` (hanya isian wajib + consent dicentang) berhasil disimpan luring saat mode *Offline*.
- [ ] Mencoba submit tanpa mencentang persetujuan ditolak dengan `meta.code = "CONSENT_REQUIRED"`.
- [ ] Tanggal lahir masa depan ditolak (`INVALID_BIRTH_DATE`); umur `65` bulan menampilkan peringatan konfirmasi (`AGE_OUT_OF_RANGE`).
- [ ] Data tetap utuh (`0` hilang) setelah tab ditutup paksa dan dibuka kembali dalam keadaan *offline*.

---

## 5. Expected Output (Hasil Akhir yang Wajib Terlihat & Teruji)
1. Halaman `/kader/balita/baru` responsif Tailwind dengan pemilih wali eksisting/baru, kotak persetujuan UU PDP v1, dan peringatan lunak terstruktur.
2. Catatan baru muncul di `db.wali`, `db.balita`, `db.persetujuan_wali`, dan `db.sync_queue` (penghitung antrean di header bertambah).
3. `npm run build` exit code `0`.

### [TICKET-05] Mesin Antropometri Z-Score, Koreksi ±0,7 cm, KBM N/T/2T, & 4 Kondisi Rujukan (FE+BE Identik)

## 1. Konteks & Ruang Lingkup (Scope)
- **Milestone:** `M2: Core Offline Kader, Mesin Z-Score & Sinkronisasi`
- **Prioritas & Label:** `frontend`, `backend`, `priority: must`, `domain-antropometri`
- **Referensi Kebutuhan:** `REQ-F03, REQ-F04, REQ-D01, REQ-D02, REQ-D03, REQ-N05` | **Use Case:** `UC-03`
- **Ketergantungan:** #1 (`[TICKET-01]`)
- **Saran Branch Git:** `feat/ticket-05-antropometri-engine`
- **Target Berkas / Endpoint Utama:**
  - `frontend/src/engine/antropometri.js`
  - `backend/app/Services/AntropometriService.php`
  - `backend/tests/Unit/AntropometriServiceTest.php`
  - `frontend/src/engine/antropometri.test.mjs` (uji `node --test`)

- **In-Scope:**
  - Implementasi algoritma identik antara JavaScript (klien luring) dan PHP (verifikasi ulang server) untuk:
    1. Hitung `umur_bulan` penuh pada `tanggal_timbang`.
    2. Koreksi posisi ukur `±0.7 cm` (`REQ-D03`).
    3. Lookup tabel `standar_antropometri` (Permenkes 2/2020) + perhitungan Z-score asimetris 3 indeks (`BB/U`, `PB/U` atau `TB/U`, `BB/PB` atau `BB/TB`) dengan pembulatan **2 desimal *half-up***.
    4. Penentuan kategori tiap indeks tepat pada titik tepi (`PSPEC-2 BR-2`).
    5. Penilaian `N` / `T` / `BELUM` terhadap `kbm_gram` dan penimbangan tepat `1` bulan kalender sebelumnya + deteksi `2T`.
    6. Evaluasi 4 kondisi pemicu rujukan (`C1: 2T`, `C2: BGM`, `C3: Wasting`, `C4: Turun Ekstrem`).
- **Out-of-Scope:**
  - Tidak ada logika diagnosis klinis penyakit ataupun interpolasi di luar spesifikasi Permenkes 2/2020.

---

## 2. Checklist Angka, Batasan Fitur, & Kontrak Response `meta`
- [ ] **Koreksi posisi (`REQ-D03`):** `umur < 24` & `berdiri` -> `+0.7 cm`; `umur >= 24` & `terlentang` -> `-0.7 cm`.
- [ ] **Pembulatan Z-score:** tepat **2 desimal *half-up*** sebelum cek kategori; selisih dengan hitung manual Permenkes `<= 0,01 SD`.
- [ ] **Operator batas tepat (`PSPEC-2 BR-2`):**
  - `BB/U`: `< -3.00` (`Berat badan sangat kurang`, `bgm=true`), `-3.00 <= z < -2.00` (`Berat badan kurang`), `-2.00 <= z <= 1.00` (`Berat badan normal`), `> 1.00` (`Risiko berat badan lebih`).
  - `PB/TB-U`: `< -3.00` (`Sangat pendek`), `-3.00 <= z < -2.00` (`Pendek`), `-2.00 <= z <= 3.00` (`Normal`), `> 3.00` (`Tinggi`).
  - `BB/PB-TB`: `< -3.00` (`Gizi buruk`), `-3.00 <= z < -2.00` (`Gizi kurang`), `-2.00 <= z <= 1.00` (`Gizi baik`), `1.00 < z <= 2.00` (`Berisiko gizi lebih`), `2.00 < z <= 3.00` (`Gizi lebih`), `> 3.00` (`Obesitas`).
- [ ] **Aturan `N/T/2T`:** hanya bandingkan dengan `YYYY-(MM-1)`; absen 1 bulan -> `BELUM` & `dua_t = false`.
- [ ] **4 Pemicu Rujukan:** `C1 (dua_t)`, `C2 (z_bbu < -3.00)`, `C3 (z_bbtb < -2.00)`, `C4 (umur < 24 && delta_gram < -1000)`.
- [ ] **Kinerja (`REQ-N05`):** Eksekusi engine klien `<= 1 detik` (`1000 ms`).
- [ ] **Kontrak `meta` Engine:** Bila tabel kosong -> kembalikan `level: "warning", code: "STANDAR_CACHE_EMPTY"`; bila di luar rentang tabel PMK -> `ANTHROPOMETRY_OUT_OF_TABLE`; bila tanpa riwayat bulan lalu -> `NO_PREVIOUS_MONTH_HISTORY`.

---

## 3. Aturan & Best Practices Development
- Buat fungsi *pure/stateless* tanpa efek samping DOM/DB di `antropometri.js` dan `AntropometriService.php` agar 100% deterministik dan mudah diuji silang dengan *test vector* identik.
- Tangani kasus *edge case* (`tinggi_koreksi` di luar `45..110`/`65..120 cm`, `umur > 60`, atau `standar_antropometri` kosong) tanpa melempar *uncaught exception*.
- **Aturan Wajib Tim:**
  - Bungkus **seluruh** respons backend melalui `App\Support\ApiResponse::success(...)` / `error(...)` dan aksi/peringatan lokal frontend melalui `createLocalMeta(...)`.
  - Jaga **0 NIK & 0 data pribadi asli** pada log, QR, pesan simulasi, respons API, maupun Git commit.
  - Buat PR dari branch `feat/ticket-05-antropometri-engine` ke `main` dengan `Closes #5` setelah seluruh test & build lulus.

---

## 4. Acceptance Criteria (Definition of Done)
- [ ] Seluruh **16 kombinasi Tabel Keputusan `PSPEC-4`** diuji otomatis di PHPUnit DAN Node (`node --test`): 15 kombinasi menghasilkan `perlu_rujukan = true`, kombinasi semua salah menghasilkan `false`.
- [ ] Titik batas tepat (`-3.00`, `-2.00`, `+1.00`, `+2.00`, `+3.00`) pada semua 3 indeks masuk kategori yang tepat.
- [ ] Uji koreksi posisi pada umur `23` bulan (`berdiri` -> `+0.7`) dan `25` bulan (`terlentang` -> `-0.7`) menghasilkan tinggi terkoreksi dan Z-score akurat.
- [ ] Waktu eksekusi klien pada 100 iterasi rata-rata `<= 50 ms` (jauh di bawah batas `<= 1 dtk`).

---

## 5. Expected Output (Hasil Akhir yang Wajib Terlihat & Teruji)
1. Kedua file engine FE & BE lulus test suite dengan vektor uji identik:
   ```text
   php artisan test --filter=AntropometriServiceTest  -> PASS (16 decision table rows + BVA + 5 Permenkes cases)
   node --test frontend/src/engine/antropometri.test.mjs -> PASS
   ```
2. Contoh hasil objek kalkulasi: `{ z_bbu: -3.12, kategori_bbu: "Berat badan sangat kurang", naik_tidak: "T", dua_t: false, bgm: true, perlu_rujukan: true, alasan_rujukan: "BGM (BB/U < -3 SD)" }`.

### [TICKET-06] Form Penimbangan 1 Layar (Offline-First) + Deteksi Risiko & Kotak Rujukan Privat

## 1. Konteks & Ruang Lingkup (Scope)
- **Milestone:** `M2: Core Offline Kader, Mesin Z-Score & Sinkronisasi`
- **Prioritas & Label:** `frontend`, `pwa-offline`, `priority: must`, `domain-antropometri`
- **Referensi Kebutuhan:** `REQ-F02, REQ-F04, REQ-N01, REQ-N02, REQ-D07` | **Use Case:** `UC-02`
- **Ketergantungan:** #4 (`[TICKET-04]`), #5 (`[TICKET-05]`)
- **Saran Branch Git:** `feat/ticket-06-form-timbang-1layar`
- **Target Berkas / Endpoint Utama:**
  - `frontend/src/pages/PenimbanganPage.jsx`
  - `frontend/src/db/penimbanganRepository.js`

- **In-Scope:**
  - Layar utama Kader **Catat Penimbangan 1 Layar** tanpa berpindah halaman: pencarian balita cepat, `tanggal_timbang`, `berat_kg`, `tinggi_cm`, `posisi_ukur` (default otomatis `< 24` bln `terlentang` / `>= 24` bln `berdiri`), tombol **Simpan**, panel hasil Z-score 3 indeks, status `N/T/BELUM`, serta **kotak merah privat "Perlu Rujukan"** (dengan tombol langsung **Terbitkan Tiket Rujukan** bila terpicu).
  - Validasi lengkap input (keras & lunak konfirmasi BBLR/duplikat) terbungkus `createLocalMeta`.
  - Menyimpan `penimbangan` & `status_gizi` ke IndexedDB + antrean `sync_queue` secara *offline* dengan UUID v4.
- **Out-of-Scope:**
  - Jangan menampilkan kotak/tombol diagnosis penyakit atau resep PMT-P medis bagi kader (`REQ-D04`).

---

## 2. Checklist Angka, Batasan Fitur, & Kontrak Response `meta`
- [ ] Seluruh alur input (pilih balita s.d. status tampil) dirancang efisien agar median waktu kader **`<= 45` detik** (`REQ-N01`).
- [ ] `tanggal_timbang`: wajib `tanggal_lahir <= tanggal_timbang <= hari_ini` (`INVALID_WEIGH_DATE`).
- [ ] `berat_kg`: maks. **`2` desimal** (`INVALID_WEIGHT_PRECISION`); `< 0.50` atau `> 40.00` kg ditolak keras (`WEIGHT_OUT_OF_BOUNDS`); `0.50..<1.50` atau `>35.00..40.00` kg memicu dialog konfirmasi (`WEIGHT_CONFIRM_REQUIRED`).
- [ ] `tinggi_cm`: `< 30.0` atau `> 130.0` cm ditolak keras (`HEIGHT_OUT_OF_BOUNDS`).
- [ ] Penimbangan ke-2 di bulan `YYYY-MM` yang sama memicu konfirmasi lunak (`DUPLICATE_MONTH_ENTRY`).
- [ ] Panel hasil & kotak merah Perlu Rujukan tampil **`<= 1 detik`** setelah klik Simpan.
- [ ] **Kontrak `meta` Lokal:**
  - Normal -> `WEIGHING_SAVED_LOCAL_NORMAL`; Perlu Rujukan -> `WEIGHING_SAVED_LOCAL_REFERRAL` (`level: "warning"`).

---

## 3. Aturan & Best Practices Development
- Gunakan `db.transaction('rw', [db.penimbangan, db.status_gizi, db.sync_queue], ...)` agar penyimpanan penimbangan, status gizi, dan antrean sync bersifat atomik (`0` data yatim saat aplikasi ditutup paksa).
- Bila terjadi error/peringatan lunak atau storage penuh, **jangan me-reset isian form** agar kader tidak perlu mengetik ulang di meja timbang (`PSPEC-1 E7`).
- **Aturan Wajib Tim:**
  - Bungkus **seluruh** respons backend melalui `App\Support\ApiResponse::success(...)` / `error(...)` dan aksi/peringatan lokal frontend melalui `createLocalMeta(...)`.
  - Jaga **0 NIK & 0 data pribadi asli** pada log, QR, pesan simulasi, respons API, maupun Git commit.
  - Buat PR dari branch `feat/ticket-06-form-timbang-1layar` ke `main` dengan `Closes #6` setelah seluruh test & build lulus.

---

## 4. Acceptance Criteria (Definition of Done)
- [ ] Seluruh isian wajib + hasil 3 Z-score + status `N/T/BELUM` + kotak merah Perlu Rujukan tampil pada **1 layar** tanpa ganti URL.
- [ ] Input `8.455` ditolak (`INVALID_WEIGHT_PRECISION`), `0.40` / `40.50` ditolak (`WEIGHT_OUT_OF_BOUNDS`), `1.20` memunculkan konfirmasi BBLR (`WEIGHT_CONFIRM_REQUIRED`) dan dapat disimpan setelah dikonfirmasi.
- [ ] Dalam mode *Offline* penuh, input 5 penimbangan -> tutup paksa browser -> buka ulang -> `100%` data & status gizi tetap utuh di IndexedDB.

---

## 5. Expected Output (Hasil Akhir yang Wajib Terlihat & Teruji)
1. Halaman `/kader/timbang` sesuai Wireframe 5.2 (indikator luring/antrean, cari balita cepat, form ukuran, hasil evaluasi <= 1 detik, kotak Perlu Rujukan + `NON_DIAGNOSIS_NOTICE`).
2. `npm run build` sukses (`0` error) dan data tersimpan atomik di `db.penimbangan`, `db.status_gizi`, serta `db.sync_queue`.

### [TICKET-07] Endpoint GET /api/sync/pull & POST /api/sync/push Idempoten Transaksional (Maks. 200 Item)

## 1. Konteks & Ruang Lingkup (Scope)
- **Milestone:** `M2: Core Offline Kader, Mesin Z-Score & Sinkronisasi`
- **Prioritas & Label:** `backend`, `pwa-offline`, `priority: must`, `security-pdp`
- **Referensi Kebutuhan:** `REQ-F13, REQ-N03, REQ-N07` | **Use Case:** `UC-08`
- **Ketergantungan:** #2 (`[TICKET-02]`), #5 (`[TICKET-05]`)
- **Saran Branch Git:** `feat/ticket-07-api-sync-pull-push`
- **Target Berkas / Endpoint Utama:**
  - `backend/app/Modules/Penimbangan/Controllers/SyncController.php`
  - `backend/app/Modules/Penimbangan/Requests/SyncPushRequest.php`
  - `backend/app/Modules/Penimbangan/Services/SyncService.php`
  - `backend/tests/Feature/SyncTest.php`

- **In-Scope:**
  - `GET /api/sync/pull`: khusus peran `kader`; mengembalikan `wali`, `balita`, `persetujuan_wali`, `penimbangan`, `status_gizi`, `rujukan` milik `posyandu_id` kader + seluruh baris `standar_antropometri`.
  - `POST /api/sync/push`: khusus peran `kader`; menerima batch antrean luring (`wali`, `balita`, `persetujuan`, `penimbangan`, `rujukan`) dalam `DB::transaction`, memvalidasi ulang angka & `posyandu_id`, melakukan *upsert* idempoten berdasarkan UUID, menghitung ulang `status_gizi` via `AntropometriService`, mengisi `diterima_server_pada = now()`, dan mengenkripsi `nik` opsional via `NikCryptoService`.
- **Out-of-Scope:**
  - Peran `bidan` ditolak (`403`) mengakses `/sync/pull` & `/sync/push` karena alur luring meja timbang khusus `kader`.

---

## 2. Checklist Angka, Batasan Fitur, & Kontrak Response `meta`
- [ ] Batas paket `POST /api/sync/push`: total item gabungan (`wali + balita + persetujuan + penimbangan + rujukan`) **`<= 200` item/request**. Jika `> 200` -> tolak **`422` (`SYNC_BATCH_TOO_LARGE`)**.
- [ ] Pengiriman ulang paket UUID yang sama berkali-kali menghasilkan **`0` data duplikat** (`updateOrCreate` / `firstOrCreate`).
- [ ] Bila ada `balita.posyandu_id != auth()->user()->posyandu_id` -> gagalkan/tolak dengan **`403` (`FORBIDDEN_ACCESS`)** (`anti-IDOR`).
- [ ] Bila `kode_tiket` rujukan bentrok unik di server, server membuatkan `TKT-XXXXXX` baru dan mengembalikannya di `data.ticket_updates`.
- [ ] **Kontrak `meta` Wajib (`ApiResponse`):**
  - Pull sukses (`200`): `code: "SYNC_PULL_SUCCESS"`, `message: "Data posyandu dan tabel standar antropometri berhasil dimuat."`.
  - Push sukses (`200`): `code: "SYNC_PUSH_COMPLETED"`, `message: "Sinkronisasi data berhasil tanpa duplikasi."`, `data: { synced_ids: [...], ticket_updates: [...], conflicts: [] }`.

---

## 3. Aturan & Best Practices Development
- Proses urutan mutlak di dalam `DB::transaction`: `wali -> balita -> persetujuan -> penimbangan -> rujukan` agar constraint Foreign Key tidak pernah gagal.
- Rekonstruksi `status_gizi` sepenuhnya di server (jangan langsung mempercayai hasil hitung klien mentah-mentah) dan isi `diterima_server_pada` dari jam server (`now()`).
- Pastikan response `pull` maupun `push` tidak pernah mengembalikan kolom `nik_terenkripsi`.
- **Aturan Wajib Tim:**
  - Bungkus **seluruh** respons backend melalui `App\Support\ApiResponse::success(...)` / `error(...)` dan aksi/peringatan lokal frontend melalui `createLocalMeta(...)`.
  - Jaga **0 NIK & 0 data pribadi asli** pada log, QR, pesan simulasi, respons API, maupun Git commit.
  - Buat PR dari branch `feat/ticket-07-api-sync-pull-push` ke `main` dengan `Closes #7` setelah seluruh test & build lulus.

---

## 4. Acceptance Criteria (Definition of Done)
- [ ] Mengirim payload push yang sama `2x` beruntun tidak menambah jumlah baris di tabel DB (`0` duplikat).
- [ ] Mengirim `201` item ditolak `422` dengan `meta.code = "SYNC_BATCH_TOO_LARGE"`.
- [ ] Kader Posyandu 1 mencoba menyusupkan `posyandu_id: 2` ditolak `403` (`FORBIDDEN_ACCESS`).
- [ ] Kolom `diterima_server_pada` terisi otomatis dan `status_gizi` dihitung ulang akurat di server.

---

## 5. Expected Output (Hasil Akhir yang Wajib Terlihat & Teruji)
1. Contoh response `POST /api/sync/push` (`200 OK`):
   ```json
   {
     "meta": {
       "success": true,
       "http_status": 200,
       "code": "SYNC_PUSH_COMPLETED",
       "message": "Sinkronisasi data berhasil tanpa duplikasi.",
       "timestamp": "2026-12-10T19:20:00+07:00"
     },
     "data": {
       "synced_ids": ["550e8400-e29b-41d4-a716-446655440001", "550e8400-e29b-41d4-a716-446655440002"],
       "ticket_updates": [],
       "conflicts": []
     },
     "errors": null
   }
   ```
2. `php artisan test --filter=SyncTest` lulus 100% (termasuk uji 200-item batch & 0 duplikat).

### [TICKET-08] Worker Auto-Sync Luring (<= 60 Detik) & Indikator Status Bar (DARING | LURING | N antre)

## 1. Konteks & Ruang Lingkup (Scope)
- **Milestone:** `M2: Core Offline Kader, Mesin Z-Score & Sinkronisasi`
- **Prioritas & Label:** `frontend`, `pwa-offline`, `priority: must`
- **Referensi Kebutuhan:** `REQ-F13, REQ-N02, REQ-N03` | **Use Case:** `UC-08`
- **Ketergantungan:** #3 (`[TICKET-03]`), #6 (`[TICKET-06]`), #7 (`[TICKET-07]`)
- **Saran Branch Git:** `feat/ticket-08-autosync-worker`
- **Target Berkas / Endpoint Utama:**
  - `frontend/src/services/syncWorker.js`
  - `frontend/src/components/SyncStatusBar.jsx`
  - `frontend/src/pages/HomePage.jsx` / `AppLayout.jsx`

- **In-Scope:**
  - Worker sinkronisasi otomatis yang mendeteksi event `window.addEventListener('online', ...)` serta interval pengecekan ringan saat daring sehingga antrean mulai tersinkron **`<= 60 detik`** setelah sinyal kembali.
  - Pengiriman bertahap (*chunking*) otomatis jika antrean `> 200` item agar tidak melebihi batas `POST /api/sync/push`.
  - Tombol manual **Sinkronkan Sekarang** + indikator visual permanen di header (`DARING | LURING` dan `N antre` / `Tersinkron`).
- **Out-of-Scope:**
  - Jangan menghapus item dari `sync_queue` bila respons server gagal / tidak memuat UUID item di `data.synced_ids`.

---

## 2. Checklist Angka, Batasan Fitur, & Kontrak Response `meta`
- [ ] Pemicu auto-sync berjalan dalam waktu **`<= 60` detik** setelah koneksi kembali `online`.
- [ ] Ukuran batch tiap panggilan API dibatasi **`<= 200` item** (`chunking` otomatis).
- [ ] Jika server mengembalikan `data.ticket_updates` (penggantian kode tiket bentrok), perbarui `kode_tiket` di `db.rujukan` lokal otomatis.
- [ ] **Kontrak `meta` UI:**
  - Saat luring / masih ada antrean -> tampilkan status `OFFLINE_QUEUE_PENDING`.
  - Saat batch sukses -> tampilkan toast `[SYNC_PUSH_COMPLETED]` dan perbarui counter `N antre` menjadi `0`.

---

## 3. Aturan & Best Practices Development
- Gunakan flag mutex `isSyncing` agar tidak terjadi dua proses `syncNow()` berjalan bersamaan (mencegah race condition saat event `online` terpanggil berkali-kali).
- Pastikan urutan payload per chunk menjaga ketergantungan induk (`wali` & `balita` dikirim sebelum `penimbangan` & `rujukan`).
- **Aturan Wajib Tim:**
  - Bungkus **seluruh** respons backend melalui `App\Support\ApiResponse::success(...)` / `error(...)` dan aksi/peringatan lokal frontend melalui `createLocalMeta(...)`.
  - Jaga **0 NIK & 0 data pribadi asli** pada log, QR, pesan simulasi, respons API, maupun Git commit.
  - Buat PR dari branch `feat/ticket-08-autosync-worker` ke `main` dengan `Closes #8` setelah seluruh test & build lulus.

---

## 4. Acceptance Criteria (Definition of Done)
- [ ] Kader mencatat 3 penimbangan saat DevTools **Offline** (`3 antre`) -> matikan Offline -> dalam `<= 60` detik (atau klik manual) antrean terkirim otomatis dan counter turun menjadi `0 antre`.
- [ ] Simulasi server `500`/putus tengah jalan: item tetap aman di `sync_queue` (`0` hilang) dan berhasil tersinkron tanpa duplikat pada percobaan berikutnya.
- [ ] `npm run build` sukses (`0` error).

---

## 5. Expected Output (Hasil Akhir yang Wajib Terlihat & Teruji)
1. Header global menampilkan status real-time `DARING / LURING`, jumlah antrean lokal dari `dexie`, waktu sinkron terakhir, dan tombol Sinkronkan Sekarang.
2. Pengujian Offline -> Input -> Online menghasilkan `0` antrean lokal dan data terlihat utuh di tabel database Laravel.

### [TICKET-09] Penerbitan Tiket Rujukan (TKT-XXXXXX) & Distribusi Mock WhatsApp / QR Code Luring

## 1. Konteks & Ruang Lingkup (Scope)
- **Milestone:** `M3: Tiket Rujukan, QR/WA, Tindak Lanjut Bidan, Akun & Audit`
- **Prioritas & Label:** `frontend`, `backend`, `pwa-offline`, `priority: must`, `priority: should`, `security-pdp`
- **Referensi Kebutuhan:** `REQ-F05, REQ-F06, REQ-D04, REQ-D05` | **Use Case:** `UC-04`
- **Ketergantungan:** #6 (`[TICKET-06]`), #7 (`[TICKET-07]`)
- **Saran Branch Git:** `feat/ticket-09-tiket-qr-mockwa`
- **Target Berkas / Endpoint Utama:**
  - `frontend/src/components/TiketRujukanModal.jsx`
  - `frontend/src/db/rujukanRepository.js`
  - `backend/app/Modules/Rujukan/Controllers/RujukanShareController.php`
  - `backend/app/Services/MockWhatsappService.php`
  - `backend/tests/Feature/RujukanShareTest.php`

- **In-Scope:**
  - Penerbitan tiket rujukan dari penimbangan berstatus `perlu_rujukan = true` di UI Kader (baik luring ke IndexedDB + `sync_queue` maupun langsung tersinkron saat daring).
  - Generator `kode_tiket` format `TKT-XXXXXX` + render **QR Code Luring** di browser menggunakan `qrcode` tanpa akses internet.
  - Endpoint `POST /api/rujukan/{id}/share` (khusus `kader`) untuk mencatat simulasi pengiriman melalui `MockWhatsappService` (`terkirim` / `gagal`) atau fallback `qr_luring` beserta stempel waktu `dikirim_pada`.
- **Out-of-Scope:**
  - **Dilarang keras** memasukkan NIK, nama lengkap anak, atau kalimat diagnosis medis di kartu tiket, payload QR, maupun teks simulasi WA (`REQ-F05, F06, D04, D05`).

---

## 2. Checklist Angka, Batasan Fitur, & Kontrak Response `meta`
- [ ] Maksimal **`1` tiket per `penimbangan_id`** (idempoten lokal & server; klik ganda mengembalikan tiket yang sama atau HTTP `409` `DUPLICATE_REFERRAL_TICKET`).
- [ ] Format `kode_tiket`: `TKT-` + **`6` karakter kapital** `ABCDEFGHJKLMNPQRSTUVWXYZ23456789`.
- [ ] Inisial anak: huruf awal tiap kata nama balita kapital, maks. **`3` huruf** (mis. `"Bima Pratama"` -> `"BP"`).
- [ ] `status_kirim` valid: `'belum' | 'terkirim' | 'gagal' | 'qr_luring'`.
- [ ] **Kontrak `meta` Wajib:**
  - Terbit tiket lokal -> `REFERRAL_TICKET_ISSUED`.
  - Share WA sukses -> `200`, `code: "REFERRAL_SHARED_WA"`, `message: "Simulasi pengiriman tiket melalui WhatsApp berhasil dicatat."`.
  - Fallback QR Luring -> `200` / lokal `code: "REFERRAL_SHARED_QR"`, `message: "Tiket siap dipindai melalui QR Code luring."`, atau warning `REFERRAL_WA_FALLBACK_QR` bila nomor telepon wali kosong/gagal.

---

## 3. Aturan & Best Practices Development
- Pastikan helper generator `inisialNama(nama)` dipakai konsisten di FE dan BE, dan uji dengan *assertion* negatif bahwa string NIK maupun nama lengkap balita tidak pernah muncul pada payload QR JSON (`{ kode_tiket, inisial, umur_bulan, alasan }`).
- Kegagalan simulasi WA tidak boleh menghapus atau membatalkan tiket `rujukan`; tampilkan tombol **Kirim Ulang** dan **Tampilkan QR Luring**.
- **Aturan Wajib Tim:**
  - Bungkus **seluruh** respons backend melalui `App\Support\ApiResponse::success(...)` / `error(...)` dan aksi/peringatan lokal frontend melalui `createLocalMeta(...)`.
  - Jaga **0 NIK & 0 data pribadi asli** pada log, QR, pesan simulasi, respons API, maupun Git commit.
  - Buat PR dari branch `feat/ticket-09-tiket-qr-mockwa` ke `main` dengan `Closes #9` setelah seluruh test & build lulus.

---

## 4. Acceptance Criteria (Definition of Done)
- [ ] Tiket & QR Code (`qrcode`) tampil di layar kader dalam mode *Offline* dan hanya memuat kode tiket, inisial anak, umur bulan, ukuran ringkas, alasan, tanggal, & posyandu.
- [ ] Memicu penerbitan 2x pada `penimbangan_id` yang sama tidak membuat tiket ganda.
- [ ] `POST /api/rujukan/{id}/share` mencatat `status_kirim` & `dikirim_pada` di tabel `rujukan`; peran `bidan` ditolak `403` untuk endpoint share kader (atau hanya kader posyandu terkait yang diizinkan).

---

## 5. Expected Output (Hasil Akhir yang Wajib Terlihat & Teruji)
1. Modal Tiket Rujukan + QR Code SVG/Canvas luring di FE, serta endpoint `POST /api/rujukan/{id}/share` di BE.
2. Contoh payload QR JSON (bebas NIK & nama lengkap): `{"kode_tiket":"TKT-7F3A12","inisial":"BP","umur_bulan":14,"alasan":"2T (Tidak Naik 2 Bulan Berturut-turut)"}`.
3. `php artisan test --filter=RujukanShareTest` lulus 100%.

### [TICKET-10] Antrean Rujukan Bidan, Pemindai QR Luring, State Machine (403/409), & Penanda TERTUNDA

## 1. Konteks & Ruang Lingkup (Scope)
- **Milestone:** `M3: Tiket Rujukan, QR/WA, Tindak Lanjut Bidan, Akun & Audit`
- **Prioritas & Label:** `frontend`, `backend`, `priority: must`, `security-pdp`
- **Referensi Kebutuhan:** `REQ-F07, REQ-F15, REQ-D04, REQ-N07` | **Use Case:** `UC-05`
- **Ketergantungan:** #9 (`[TICKET-09]`)
- **Saran Branch Git:** `feat/ticket-10-bidan-rujukan-statemachine`
- **Target Berkas / Endpoint Utama:**
  - `backend/app/Modules/Rujukan/Controllers/RujukanController.php`
  - `backend/app/Modules/Rujukan/Services/RujukanStateService.php`
  - `frontend/src/pages/BidanRujukanPage.jsx`
  - `frontend/src/components/QrScannerModal.jsx`
  - `backend/tests/Feature/RujukanStateMachineTest.php`

- **In-Scope:**
  - `GET /api/rujukan`: menampilkan antrean tiket untuk `posyandu` milik `kader` atau seluruh `posyandu` binaan `bidan`, diurutkan berdasarkan umur tiket, serta menyertakan flag otomatis `is_tertunda: true` (`TERTUNDA`) bila `status === 'diterbitkan'` dan umur tiket `> 7 hari`.
  - `PATCH /api/rujukan/{id}/tindak-lanjut` (**eksklusif peran `bidan` pembina posyandu**): memvalidasi transisi berurutan *state machine*, menyimpan catatan ke `tindak_lanjut`, memperbarui `rujukan` (`diterima_pada` / `selesai_pada`), dan menulis 1 baris log *append-only* ke `jejak_audit`.
  - UI `BidanRujukanPage.jsx`: tab filter status, badge merah **`TERTUNDA`**, pemindai QR kamera (`html5-qrcode`) + input cari `kode_tiket`, dan formulir tindak lanjut.
- **Out-of-Scope:**
  - Akun `kader` tidak boleh mengisi atau mengubah status tindak lanjut (wajib ditolak `403`, bukan sekadar disembunyikan di tombol UI).

---

## 2. Checklist Angka, Batasan Fitur, & Kontrak Response `meta`
- [ ] Transisi sah (`State Machine`): `diterbitkan -> diterima -> ditindaklanjuti -> selesai` (atau `-> dibatalkan` dari status mana pun sebelum `selesai`).
- [ ] Loncatan status (mis. `diterbitkan` -> `selesai`) atau ubah status setelah `selesai`/`dibatalkan` ditolak **`409` (`INVALID_STATUS_TRANSITION`)**.
- [ ] Akses `PATCH /tindak-lanjut` oleh `kader` atau `bidan` non-pembina ditolak **`403` (`FORBIDDEN_ACCESS`)**.
- [ ] Flag `TERTUNDA`: aktif bila `status === 'diterbitkan'` dan selisih waktu `> 7 hari` (`> 168 jam`) (`REFERRAL_DELAYED_FLAG`).
- [ ] `catatan` tindak lanjut wajib diisi (`FOLLOWUP_NOTE_REQUIRED`, `422` bila kosong).
- [ ] **Kontrak `meta` Wajib:**
  - List sukses -> `200`, `code: "REFERRAL_LIST_LOADED"`, `meta.summary: { total, tertunda }`.
  - Update sukses -> `200`, `code: "FOLLOWUP_SAVED"`, `message: "Tindak lanjut dan pembaruan status rujukan berhasil disimpan."`.

---

## 3. Aturan & Best Practices Development
- Definisikan peta transisi (`ALLOWED_TRANSITIONS`) secara eksplisit sebagai konstanta di `RujukanStateService.php` sehingga mudah diaudit dan diuji seluruh jalur gagalnya.
- Gunakan `DB::transaction` agar pembaruan `rujukan`, pembuatan `tindak_lanjut`, dan pencatatan `jejak_audit` (`jenis_aksi = 'ubah_status_rujukan'`) terjadi secara atomik.
- **Aturan Wajib Tim:**
  - Bungkus **seluruh** respons backend melalui `App\Support\ApiResponse::success(...)` / `error(...)` dan aksi/peringatan lokal frontend melalui `createLocalMeta(...)`.
  - Jaga **0 NIK & 0 data pribadi asli** pada log, QR, pesan simulasi, respons API, maupun Git commit.
  - Buat PR dari branch `feat/ticket-10-bidan-rujukan-statemachine` ke `main` dengan `Closes #10` setelah seluruh test & build lulus.

---

## 4. Acceptance Criteria (Definition of Done)
- [ ] Tiket berumur `> 7 hari` dengan status `diterbitkan` tampil di antrean dengan lencana `TERTUNDA`.
- [ ] `PATCH /api/rujukan/{id}/tindak-lanjut` menolak peran `kader` (`403`), menolak loncat status (`409`), menolak catatan kosong (`422`), dan mengizinkan urutan penuh `diterbitkan -> diterima -> ditindaklanjuti -> selesai` bagi `bidan`.
- [ ] Setiap perubahan status menulis tepat 1 baris log ke `jejak_audit`.
- [ ] Pemindai QR (`html5-qrcode`) atau pencarian `kode_tiket` di layar Bidan membuka detail tiket yang tepat.

---

## 5. Expected Output (Hasil Akhir yang Wajib Terlihat & Teruji)
1. Layar Daftar Rujukan Bidan sesuai Wireframe 5.3 + modal scanner QR.
2. Contoh respons `409`: `{ "meta": { "success": false, "http_status": 409, "code": "INVALID_STATUS_TRANSITION", "message": "Perubahan status rujukan ditolak karena melanggar urutan alur atau tiket sudah berstatus final." }, "data": null, "errors": null }`.
3. `php artisan test --filter=RujukanStateMachineTest` lulus 100%.

### [TICKET-11] Manajemen Akun Kader & Penampil Jejak Audit (Append-Only) Eksklusif Bidan

## 1. Konteks & Ruang Lingkup (Scope)
- **Milestone:** `M3: Tiket Rujukan, QR/WA, Tindak Lanjut Bidan, Akun & Audit`
- **Prioritas & Label:** `frontend`, `backend`, `priority: must`, `security-pdp`
- **Referensi Kebutuhan:** `REQ-F14, REQ-F15, REQ-N07` | **Use Case:** `UC-09`
- **Ketergantungan:** #2 (`[TICKET-02]`)
- **Saran Branch Git:** `feat/ticket-11-kader-audit`
- **Target Berkas / Endpoint Utama:**
  - `backend/app/Modules/Audit/Services/AuditLogger.php`
  - `backend/app/Modules/Audit/Controllers/AuditController.php`
  - `backend/app/Modules/Auth/Controllers/KaderController.php`
  - `frontend/src/pages/BidanKelolaPage.jsx`
  - `backend/tests/Feature/KaderAndAuditTest.php`

- **In-Scope:**
  - Endpoint `GET /api/kader`, `POST /api/kader`, `PATCH /api/kader/{id}` (**eksklusif `bidan`**) untuk melihat daftar kader di posyandu binaannya, membuat kader baru, memindah posyandu, serta mengaktifkan/menonaktifkan (`aktif = false`).
  - Saat kader dinonaktifkan (`aktif = false`), cabut seluruh token Sanctum aktif miliknya saat itu juga.
  - Service terpusat `AuditLogger::record(...)` (*append-only*) untuk menulis peristiwa penting (`ubah_status_rujukan`, `kelola_akun`, `koreksi_timbang`, `ekspor_rekap_skdn`) ke `jejak_audit` tanpa pernah menyertakan NIK.
  - Endpoint `GET /api/audit` (**eksklusif `bidan`**) dengan paginasi & filter (`jenis_aksi`, rentang tanggal) + UI tab Kelola Kader & Jejak Audit di halaman Bidan.
- **Out-of-Scope:**
  - **Dilarang keras** menyediakan endpoint/aksi `PUT`/`PATCH`/`DELETE` untuk mengubah atau menghapus baris `jejak_audit`, dan kader tidak boleh mengubah `peran` atau `posyandu_id` miliknya sendiri.

---

## 2. Checklist Angka, Batasan Fitur, & Kontrak Response `meta`
- [ ] Password kader baru wajib **`>= 8` karakter**; `username` unik `3..40` karakter; `posyandu_id` wajib milik posyandu binaan bidan tersebut.
- [ ] Seluruh endpoint `/api/kader*` dan `/api/audit` menolak peran `kader` dan `ibu` dengan **`403` (`FORBIDDEN_ACCESS`)**.
- [ ] Paginasi `GET /api/audit` default `per_page = 25` (maks. `100`), menyertakan `meta.pagination`.
- [ ] **Kontrak `meta` Wajib:**
  - List kader -> `200` `KADER_LIST_LOADED`; Buat kader -> `201` `KADER_CREATED`; Update/nonaktif kader -> `200` `KADER_UPDATED`; List audit -> `200` `AUDIT_LOGS_LOADED`.

---

## 3. Aturan & Best Practices Development
- Gunakan `AuditLogger::record(...)` secara konsisten di seluruh modul (jangan menuliskan insert mentah `DB::table('jejak_audit')` tersebar di banyak file).
- Pastikan Model `JejakAudit` menonaktifkan fitur update/delete secara defensif dan tidak mencantumkan rute modifikasi di `routes/api.php`.
- **Aturan Wajib Tim:**
  - Bungkus **seluruh** respons backend melalui `App\Support\ApiResponse::success(...)` / `error(...)` dan aksi/peringatan lokal frontend melalui `createLocalMeta(...)`.
  - Jaga **0 NIK & 0 data pribadi asli** pada log, QR, pesan simulasi, respons API, maupun Git commit.
  - Buat PR dari branch `feat/ticket-11-kader-audit` ke `main` dengan `Closes #11` setelah seluruh test & build lulus.

---

## 4. Acceptance Criteria (Definition of Done)
- [ ] Bidan dapat membuat kader baru, memindahkan ke posyandu binaan lain, dan menonaktifkan kader; setiap aksi otomatis menulis log `kelola_akun` di `jejak_audit`.
- [ ] Kader yang dinonaktifkan (`aktif = false`) langsung ditolak (`401`) pada request API berikutnya maupun login ulang.
- [ ] Kader yang mengakses `GET /api/kader` atau `GET /api/audit` langsung ditolak `403`.
- [ ] Daftar audit tampil rapi di UI Bidan lengkap dengan filter aksi & tanggal serta tanpa NIK.

---

## 5. Expected Output (Hasil Akhir yang Wajib Terlihat & Teruji)
1. Halaman `/bidan/kelola` (Tab Akun Kader & Tab Jejak Audit) dengan layout Tailwind bersih.
2. Contoh `GET /api/audit` menampilkan `meta.code = "AUDIT_LOGS_LOADED"`, `meta.pagination`, serta array log `ubah_status_rujukan`, `kelola_akun`, dll.
3. `php artisan test --filter=KaderAndAuditTest` lulus 100%.

### [TICKET-12] Riwayat Penimbangan Balita Luring (N/T/BELUM) & Grafik KMS BB/U Berlabel Teks

## 1. Konteks & Ruang Lingkup (Scope)
- **Milestone:** `M4: Riwayat, Grafik KMS, Rekap SKDN, Portal OTP & QA`
- **Prioritas & Label:** `frontend`, `backend`, `pwa-offline`, `priority: should`, `domain-antropometri`
- **Referensi Kebutuhan:** `REQ-F08, REQ-F09` | **Use Case:** `UC-06`
- **Ketergantungan:** #6 (`[TICKET-06]`)
- **Saran Branch Git:** `feat/ticket-12-riwayat-grafik-kms`
- **Target Berkas / Endpoint Utama:**
  - `backend/app/Modules/Balita/Controllers/RiwayatController.php`
  - `frontend/src/pages/RiwayatKmsPage.jsx`
  - `frontend/src/components/KmsChart.jsx`
  - `backend/tests/Feature/RiwayatBalitaTest.php`

- **In-Scope:**
  - `GET /api/balita/{id}/riwayat`: mengembalikan profil ringkas anak (tanpa NIK), riwayat penimbangan terurut tanggal **terbaru ke terlama**, dan seri kurva acuan BB/U Permenkes 2/2020 (`+1 SD`, `Median`, `-2 SD`, `-3 SD`) sesuai `jenis_kelamin`.
  - Halaman `RiwayatKmsPage.jsx` untuk Kader (berjalan **offline** membaca langsung dari IndexedDB `dexie`) dan Bidan (daring): memuat grafik `chart.js` + `react-chartjs-2` serta tabel riwayat dengan lencana jelas **`N`**, **`T`**, atau **`BELUM`**.
- **Out-of-Scope:**
  - Jangan hanya mengandalkan perbedaan warna kurva (merah/hijau/kuning) tanpa label teks eksplisit pada garis acuan (`REQ-F09`).

---

## 2. Checklist Angka, Batasan Fitur, & Kontrak Response `meta`
- [ ] Urutan baris tabel riwayat: **`tanggal_timbang DESC`** (terbaru paling atas).
- [ ] Setiap titik penimbangan pada grafik `BB/U` wajib **100% cocok** dengan data berat & umur pada tabel riwayat.
- [ ] Grafik wajib menampilkan **label teks eksplisit** pada ke-4 garis acuan: `+1 SD`, `Median`, `-2 SD`, dan `-3 SD (BGM)`.
- [ ] Akses lintas posyandu pada `GET /api/balita/{id}/riwayat` ditolak **`403` (`FORBIDDEN_ACCESS`)**; ID tidak ditemukan -> **`404` (`RESOURCE_NOT_FOUND`)**.
- [ ] **Kontrak `meta` Wajib:** `200`, `code: "BALITA_HISTORY_LOADED"`, `message: "Riwayat penimbangan dan kurva KMS berhasil dimuat."`.

---

## 3. Aturan & Best Practices Development
- Gunakan helper pembangun dataset kurva yang identik untuk tampilan Kader, Bidan, maupun Portal Ibu (TICKET-14) sehingga `KmsChart.jsx` dapat dipakai ulang (*reusable component*).
- Pada layar HP kecil, pastikan tabel riwayat memakai `overflow-x-auto` dan badge status `N` (emerald), `T` (amber), `BELUM` (slate) tetap kontras tinggi.
- **Aturan Wajib Tim:**
  - Bungkus **seluruh** respons backend melalui `App\Support\ApiResponse::success(...)` / `error(...)` dan aksi/peringatan lokal frontend melalui `createLocalMeta(...)`.
  - Jaga **0 NIK & 0 data pribadi asli** pada log, QR, pesan simulasi, respons API, maupun Git commit.
  - Buat PR dari branch `feat/ticket-12-riwayat-grafik-kms` ke `main` dengan `Closes #12` setelah seluruh test & build lulus.

---

## 4. Acceptance Criteria (Definition of Done)
- [ ] Kader dapat membuka riwayat & grafik KMS balita posyandunya saat DevTools **Offline** tanpa error.
- [ ] Baris tabel urut terbaru dan setiap baris menampilkan lencana `N`, `T`, atau `BELUM`.
- [ ] Garis kurva KMS memiliki label teks `+1 SD`, `Median`, `-2 SD`, `-3 SD (BGM)` dan titik plot cocok dengan tabel.
- [ ] `php artisan test --filter=RiwayatBalitaTest` lulus (termasuk uji `403` lintas posyandu & `404`).

---

## 5. Expected Output (Hasil Akhir yang Wajib Terlihat & Teruji)
1. Layar `/kader/balita/:id/kms` dan `/bidan/balita/:id/kms` sesuai Wireframe 5.4 dengan grafik `Chart.js` + tabel riwayat.
2. `GET /api/balita/{id}/riwayat` mengembalikan `{ meta: { success: true, code: "BALITA_HISTORY_LOADED", ... }, data: { balita, riwayat, kurva_bbu }, errors: null }`.

### [TICKET-13] Kalkulator Rekap SKDN, Ekspor PDF/Excel Agregat, Audit Log, & Pengingat Tanggal 25

## 1. Konteks & Ruang Lingkup (Scope)
- **Milestone:** `M4: Riwayat, Grafik KMS, Rekap SKDN, Portal OTP & QA`
- **Prioritas & Label:** `frontend`, `backend`, `pwa-offline`, `priority: should`, `priority: could`
- **Referensi Kebutuhan:** `REQ-F11, REQ-F12, REQ-F15, REQ-D05` | **Use Case:** `UC-07`
- **Ketergantungan:** #6 (`[TICKET-06]`), #11 (`[TICKET-11]`)
- **Saran Branch Git:** `feat/ticket-13-skdn-export-reminder`
- **Target Berkas / Endpoint Utama:**
  - `backend/app/Modules/Skdn/Controllers/SkdnController.php`
  - `backend/app/Modules/Skdn/Services/SkdnCalculator.php`
  - `frontend/src/engine/skdn.js`
  - `frontend/src/pages/RekapSkdnPage.jsx`
  - `frontend/src/components/SkdnReminderBanner.jsx`
  - `backend/tests/Feature/SkdnExportTest.php`

- **In-Scope:**
  - Kalkulator agregat `S`, `K`, `D`, `N`, rasio `D/S (%)`, dan `N/D (%)` berdasarkan `posyandu_id` dan periode `YYYY-MM` (berjalan luring dari `dexie` di FE dan terverifikasi di BE).
  - Ekspor berkas PDF (`jspdf`) dan Excel (`xlsx`) yang **hanya memuat angka agregat** + pemanggilan `POST /api/skdn/export` untuk mengonfirmasi & mencatat baris `jenis_aksi = 'ekspor_rekap_skdn'` ke `jejak_audit` (sebagai dasar metrik `M4` & hilangnya pengingat `REQ-F12`).
  - Banner pengingat di layar utama Kader (`REQ-F12`) yang aktif otomatis mulai tanggal `20` hingga akhir bulan bila belum ada log `ekspor_rekap_skdn` untuk bulan berjalan.
- **Out-of-Scope:**
  - **Dilarang keras** mencantumkan daftar nama balita BGM/gizi buruk atau NIK ke dalam file PDF maupun Excel SKDN (`REQ-F11`, `REQ-D05`).

---

## 2. Checklist Angka, Batasan Fitur, & Kontrak Response `meta`
- [ ] Definisi SKDN bulan `YYYY-MM`: `S` = balita terdaftar umur `<= 60` bln; `K` = `S` dengan `punya_kms = true`; `D` = balita unik `S` ditimbang pada bulan `YYYY-MM`; `N` = balita `D` dengan status penimbangan terakhir di bulan tersebut `= 'N'`.
- [ ] Cegah *division by zero*: jika `S = 0` -> `D/S = 0.0%`; jika `D = 0` -> `N/D = 0.0%`.
- [ ] Pengingat batas tanggal 25 aktif bila **`hari_ini >= 20`** dan belum ada log `ekspor_rekap_skdn` bulan berjalan (`SKDN_DEADLINE_REMINDER`).
- [ ] **Kontrak `meta` Wajib:** `POST /api/skdn/export` mengembalikan `200`, `code: "SKDN_EXPORTED"`, `message: "Rekap agregat bulanan SKDN berhasil diekspor dan dicatat pada jejak audit."`.

---

## 3. Aturan & Best Practices Development
- Bila ekspor PDF/Excel dilakukan saat kader *offline*, buat file tetap bisa diunduh di tempat dari data `dexie` dan catat item audit tertunda atau panggil `POST /api/skdn/export` saat daring untuk menyelaraskan status pengingat.
- Samakan logika perhitungan `skdn.js` (FE) dan `SkdnCalculator.php` (BE) dengan skenario uji 20 balita dari seeder `TICKET-01`.
- **Aturan Wajib Tim:**
  - Bungkus **seluruh** respons backend melalui `App\Support\ApiResponse::success(...)` / `error(...)` dan aksi/peringatan lokal frontend melalui `createLocalMeta(...)`.
  - Jaga **0 NIK & 0 data pribadi asli** pada log, QR, pesan simulasi, respons API, maupun Git commit.
  - Buat PR dari branch `feat/ticket-13-skdn-export-reminder` ke `main` dengan `Closes #13` setelah seluruh test & build lulus.

---

## 4. Acceptance Criteria (Definition of Done)
- [ ] Nilai `S, K, D, N`, `D/S`, dan `N/D` cocok 100% dengan hitungan manual pada data seeder `>= 20` balita.
- [ ] Berkas `.pdf` dan `.xlsx` terunduh rapi tanpa NIK maupun daftar nama balita bermasalah.
- [ ] `POST /api/skdn/export` menulis log `ekspor_rekap_skdn` ke `jejak_audit` dan otomatis menghilangkan `SkdnReminderBanner` pada layar utama Kader.

---

## 5. Expected Output (Hasil Akhir yang Wajib Terlihat & Teruji)
1. Halaman `/skdn` + file terunduh `Rekap_SKDN_<Posyandu>_<YYYY-MM>.pdf` dan `.xlsx`.
2. Baris log baru di `jejak_audit` dengan `jenis_aksi = 'ekspor_rekap_skdn'`.
3. `php artisan test --filter=SkdnExportTest` lulus 100%.

### [TICKET-14] Portal KMS Ibu Balita via Verifikasi OTP 6 Digit Simulasi (Anti-Enumerasi)

## 1. Konteks & Ruang Lingkup (Scope)
- **Milestone:** `M4: Riwayat, Grafik KMS, Rekap SKDN, Portal OTP & QA`
- **Prioritas & Label:** `frontend`, `backend`, `priority: could`, `security-pdp`
- **Referensi Kebutuhan:** `REQ-F10, REQ-N06, REQ-N07, REQ-D05` | **Use Case:** `UC-06`
- **Ketergantungan:** #12 (`[TICKET-12]`)
- **Saran Branch Git:** `feat/ticket-14-portal-ibu-otp`
- **Target Berkas / Endpoint Utama:**
  - `backend/app/Modules/Auth/Controllers/IbuOtpController.php`
  - `backend/app/Services/MockWhatsappService.php`
  - `frontend/src/pages/PortalIbuPage.jsx`
  - `backend/tests/Feature/IbuOtpTest.php`

- **In-Scope:**
  - `POST /api/ibu/otp/request`: menerima nomor telepon wali, membatasi laju `3 permintaan/jam/nomor`, bila nomor terdaftar membangkitkan OTP `6` digit (disimpan hash + `otp_kadaluarsa = now()+5m`, `otp_percobaan = 0`) dan memanggil `MockWhatsappService::kirimOtp()`. Mengembalikan respons `200` seragam baik nomor terdaftar maupun tidak (*anti-enumerasi*).
  - `POST /api/ibu/otp/verify`: membatasi maks. `3` percobaan salah per OTP, memverifikasi hash & masa berlaku `5 menit`, lalu mengembalikan grafik KMS BB/U + ringkasan bahasa awam khusus anak milik `wali_id` tersebut.
  - UI `PortalIbuPage.jsx` menampilkan ringkasan bahasa awam, `KmsChart.jsx`, serta kotak penafian resmi `NON_DIAGNOSIS_NOTICE`.
- **Out-of-Scope:**
  - **Dilarang keras** mengembalikan data balita milik wali lain atau kolom `nik_terenkripsi` pada response `/api/ibu/otp/verify`.

---

## 2. Checklist Angka, Batasan Fitur, & Kontrak Response `meta`
- [ ] Panjang OTP: tepat **`6` digit angka**; disimpan sebagai hash (`Hash::make`), **bukan** teks polos di DB.
- [ ] Masa berlaku OTP: **`5` menit (`300` detik)**; melewati 5 menit wajib ditolak.
- [ ] Batas salah verifikasi: maksimal **`3` kali percobaan** (`otp_percobaan` di `wali`); pada salah ke-3/terkunci kembalikan `429` (`OTP_RATE_LIMITED`).
- [ ] Batas request OTP: maksimal **`3` permintaan per `1` jam** per nomor telepon -> melebihi batas tolak `429` (`OTP_RATE_LIMITED`).
- [ ] **Anti-Enumerasi Mutlak:** Request nomor terdaftar vs tidak terdaftar mengembalikan `200` `OTP_REQUEST_ACCEPTED` **identik**; Verify nomor tidak terdaftar vs OTP salah/kedaluwarsa mengembalikan `401` `OTP_INVALID_OR_EXPIRED` **identik**.
- [ ] **Kontrak `meta` Wajib:** `OTP_REQUEST_ACCEPTED` (`200`), `OTP_VERIFIED_SUCCESS` (`200`), `OTP_INVALID_OR_EXPIRED` (`401`), `OTP_RATE_LIMITED` (`429`), dan disclaimer UI `NON_DIAGNOSIS_NOTICE`.

---

## 3. Aturan & Best Practices Development
- Untuk keperluan demo lokal/UAS tanpa gateway SMS sungguhan, tulis kode OTP simulasi ke `storage/logs/laravel.log` melalui `MockWhatsappService` dan dokumentasikan di `README.md` (jangan pernah mengirim kode OTP ke JSON respons HTTP `/otp/request`!).
- Pastikan query anak pada `verify` di-scope ketat dengan `->where('wali_id', $wali->wali_id)` (`anti-IDOR`).
- **Aturan Wajib Tim:**
  - Bungkus **seluruh** respons backend melalui `App\Support\ApiResponse::success(...)` / `error(...)` dan aksi/peringatan lokal frontend melalui `createLocalMeta(...)`.
  - Jaga **0 NIK & 0 data pribadi asli** pada log, QR, pesan simulasi, respons API, maupun Git commit.
  - Buat PR dari branch `feat/ticket-14-portal-ibu-otp` ke `main` dengan `Closes #14` setelah seluruh test & build lulus.

---

## 4. Acceptance Criteria (Definition of Done)
- [ ] `POST /api/ibu/otp/request` membalas `200` identik untuk nomor terdaftar (`081200000001`) dan nomor acak yang tidak terdaftar.
- [ ] Permintaan OTP ke-4 dalam 1 jam diblokir `429` (`OTP_RATE_LIMITED`).
- [ ] OTP salah 3x diblokir dan OTP berumur `> 5` menit ditolak `401` (`OTP_INVALID_OR_EXPIRED`).
- [ ] Setelah verifikasi sukses, hanya data anak milik wali tersebut yang tampil beserta grafik KMS dan teks `NON_DIAGNOSIS_NOTICE` (tanpa NIK).

---

## 5. Expected Output (Hasil Akhir yang Wajib Terlihat & Teruji)
1. Halaman `/ibu` (input telepon -> input OTP 6 digit -> tampilan KMS ramah awam + `NON_DIAGNOSIS_NOTICE`).
2. `php artisan test --filter=IbuOtpTest` lulus 100% (uji happy path, expiry > 5m, 3x fail lockout, 3 req/jam limit, & anti-enumerasi).

### [TICKET-15] Kebijakan Retensi (60–300 Bln), Otomasi Backup Terenkripsi, & Suite Uji NFR / Anti-IDOR

## 1. Konteks & Ruang Lingkup (Scope)
- **Milestone:** `M4: Riwayat, Grafik KMS, Rekap SKDN, Portal OTP & QA`
- **Prioritas & Label:** `backend`, `priority: should`, `priority: could`, `security-pdp`, `testing-seed`
- **Referensi Kebutuhan:** `REQ-D06, REQ-N07, REQ-N08, REQ-N09` | **Use Case:** `Lintas UC (UC-01..UC-09)`
- **Ketergantungan:** #10 (`[TICKET-10]`), #11 (`[TICKET-11]`), #13 (`[TICKET-13]`)
- **Saran Branch Git:** `feat/ticket-15-retensi-backup-qa`
- **Target Berkas / Endpoint Utama:**
  - `backend/config/cakap.php`
  - `backend/app/Console/Commands/BackupEncryptedDatabase.php`
  - `backend/tests/Feature/SecurityIdorSuiteTest.php`
  - `docs/qa_nfr_checklist.md` (atau `frontend` checklist uji 5 pengguna & 3G)

- **In-Scope:**
  - Konfigurasi retensi data pertumbuhan (`config/cakap.php` + `.env.example` `CAKAP_RETENTION_MONTHS=60`, rentang sah `60..300` bulan / 25 tahun sesuai Permenkes 24/2022 Pasal 39) tanpa fitur/cron penghapusan otomatis (`REQ-D06`).
  - Artisan command `php artisan cakap:backup` untuk mengekspor dump basis data (`sqlite`/MySQL), mengenkripsinya dengan kunci server (`AES-256-CBC/GCM`), dan skrip uji pemulihan ke database kosong (`REQ-N09`).
  - Suite pengujian terpadu **Anti-IDOR (`>= 10` skenario lintas hak `403`, `REQ-N07`)** terhadap seluruh endpoint API.
  - Lembar skenario uji lapang 3T (`Slow 3G <= 8 dtk`, `bundle <= 5 MB`, `offline force-close`, dan lembar tugas uji kegunaan 5 wakil pengguna `REQ-N08`).
- **Out-of-Scope:**
  - Tidak ada fitur penghapusan permanen massal data historis penimbangan balita.

---

## 2. Checklist Angka, Batasan Fitur, & Kontrak Response `meta`
- [ ] `CAKAP_RETENTION_MONTHS`: default **`60`**, batas konfigurabel hingga **`300` bulan (`25 tahun`)**; validasi menolak nilai `< 60` atau `> 300`.
- [ ] Suite `SecurityIdorSuiteTest`: minimal **`>= 10` kasus uji** lintas peran & lintas posyandu wajib mengembalikan **`403` (`FORBIDDEN_ACCESS`)** atau **`401` (`UNAUTHENTICATED`)**.
- [ ] Backup harian menghasilkan arsip terenkripsi (`RPO <= 24` jam) dan lolos uji restore ke database kosong dengan jumlah baris identik `100%`.
- [ ] Target NFR UI: bundel `<= 5 MB`, muat 3G `<= 8` detik, input 1 layar median `<= 45` detik, `>= 4 dari 5` wakil pengguna lulus uji tugas pertama setelah pelatihan `<= 15` menit (`REQ-N08`).

---

## 3. Aturan & Best Practices Development
- Pastikan berkas hasil `php artisan cakap:backup` disimpan ke direktori `storage/app/backups/` yang sudah masuk `.gitignore` agar tidak pernah ter-commit ke Git.
- Susun test IDOR secara deklaratif menggunakan PHPUnit *data provider* mencakup seluruh endpoint sensitif (`/sync/pull`, `/sync/push`, `/rujukan`, `/tindak-lanjut`, `/balita/{id}/riwayat`, `/skdn/export`, `/kader`, `/audit`).
- **Aturan Wajib Tim:**
  - Bungkus **seluruh** respons backend melalui `App\Support\ApiResponse::success(...)` / `error(...)` dan aksi/peringatan lokal frontend melalui `createLocalMeta(...)`.
  - Jaga **0 NIK & 0 data pribadi asli** pada log, QR, pesan simulasi, respons API, maupun Git commit.
  - Buat PR dari branch `feat/ticket-15-retensi-backup-qa` ke `main` dengan `Closes #15` setelah seluruh test & build lulus.

---

## 4. Acceptance Criteria (Definition of Done)
- [ ] `config('cakap.retention_months')` terbaca benar (`60` default, dapat diubah ke `300` di `.env`) dan tidak ada job penghapusan otomatis.
- [ ] `php artisan cakap:backup` membuat file backup terenkripsi dan uji restore menghasilkan `100%` jumlah baris identik.
- [ ] `SecurityIdorSuiteTest` menjalankan `>= 10` kasus lintas hak dan seluruhnya mengembalikan `403` dalam format `{ meta, data, errors }`.
- [ ] Checklist NFR 3G, bundle size, force-close offline, dan lembar uji 5 pengguna terisi lengkap untuk persiapan G3 & demo UAS.

---

## 5. Expected Output (Hasil Akhir yang Wajib Terlihat & Teruji)
1. `config/cakap.php`, command `php artisan cakap:backup`, dan `SecurityIdorSuiteTest.php`.
2. Output verifikasi:
   ```text
   php artisan cakap:backup -> Backup terenkripsi dibuat: storage/app/backups/cakap_YYYYMMDD_HHMMSS.enc
   php artisan test -> SELURUH TEST SUITE PASS (0 failed)
   ```
3. Dokumen panduan uji lapangan & lembar tugas `REQ-N08` siap dipakai untuk Gate 3 (G3).
