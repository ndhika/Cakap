# Panduan Berkas Sumber Diagram: Proyek CAKAP (Gate 1 v2)

Folder `diagram/` berisi seluruh berkas sumber diagram, skema basis data (`ddl.sql`), serta skrip pemeriksaan konsistensi (`check_consistency.py`).

## 1. Daftar Berkas
- Sumber vektor `.svg`, `.drawio` (dapat dibuka & disunting di `app.diagrams.net` / VS Code), dan `.mmd` (Mermaid):
  1. `01_usecase.svg` / `.drawio` / `.mmd`: Gambar 4.1 Diagram Use Case (4 aktor, 9 use case)
  2. `02_flowmap_asis.svg` / `.drawio`: Gambar 4.2 Flow Map As-Is
  3. `03_flowmap_tobe.svg` / `.drawio`: Gambar 4.3 Flow Map To-Be
  4. `04_dfd_konteks.svg` / `.drawio` / `.mmd`: Gambar 4.4 DFD Konteks (Level 0)
  5. `05a_dfd_level1_bagA.svg` / `.drawio`: Gambar 4.5a DFD Level 1 Bagian A (P-1 s.d. P-4)
  6. `05b_dfd_level1_bagB.svg` / `.drawio`: Gambar 4.5b DFD Level 1 Bagian B (P-5 s.d. P-8)
  7. `06_dfd_level2_p3.svg` / `.drawio` / `.mmd`: Gambar 4.6 DFD Level 2 Proses P-3
  8. `07_erd.svg` / `.drawio` / `.mmd`: Gambar 4.7 ERD (11 Entitas E-01 s.d. E-11)
  9. `08_arsitektur.svg` / `.drawio`: Gambar 5.1 Arsitektur PWA & Monolit Modular Laravel (SQLite 3 lokal / MySQL 8)
  10. `09_wireframe_1_penimbangan.svg` / `.drawio`: Gambar 5.2 Wireframe Form Penimbangan (Kader)
  11. `10_wireframe_2_rujukan.svg` / `.drawio`: Gambar 5.3 Wireframe Daftar Rujukan (Bidan)
  12. `11_wireframe_3_kms.svg` / `.drawio`: Gambar 5.4 Wireframe Riwayat & Grafik KMS
- `ddl.sql`: Skema lengkap 11 tabel basis data (teruji pada SQLite 3, kompatibel MySQL 8).
- `check_consistency.py`: Skrip verifikasi konsistensi silang aktor, ERD, DFD, dan MoSCoW.

## 2. Cara Membuka & Menyunting
- **Berkas `.drawio`:** Buka https://app.diagrams.net/ -> *Open Existing Diagram*, atau pakai ekstensi VS Code *Draw.io Integration*.
- **Berkas `.svg`:** Buka di peramban web, Inkscape, Figma, atau Adobe Illustrator.
- **Berkas `.mmd`:** Buka https://mermaid.live/ lalu salin-tempel isi berkas.
- **Uji `ddl.sql`:** Jalankan `sqlite3 :memory: < ddl.sql`.

## 3. Catatan Penyelarasan Prototipe
Berkas vektor `.svg`, `.drawio`, dan `.mmd` di folder ini telah diselaraskan dengan batasan implementasi aktual prototipe (penapisan Z-score 1-SD step `0,5 cm` bukan diagnosis klinis, tabel acuan disimpan di `IndexedDB` bukan `Service Worker`, basis data uji SQLite 3 dengan skema kompatibel MySQL 8, serta simulasi WhatsApp/OTP). Berkas PDF historis di `docs/` dan gambar render statis lama tetap disimpan sebagai arsip tahap Gate 1.
