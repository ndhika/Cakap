-- =========================================================================
-- SKEMA BASIS DATA LENGKAP PROYEK CAKAP (11 Entitas, G1 v2)
-- Diuji pada SQLite 3 (PRAGMA foreign_keys = ON); tipe setara di MySQL 8.
-- Setiap batasan CHECK dan UNIQUE diturunkan dari REQ-F, REQ-N, dan REQ-D.
-- =========================================================================

PRAGMA foreign_keys = ON;

-- E-01 Posyandu
CREATE TABLE posyandu (
  posyandu_id      INTEGER PRIMARY KEY,
  nama             TEXT NOT NULL,
  desa             TEXT NOT NULL,
  rw               TEXT,
  bidan_pembina_id INTEGER REFERENCES pengguna(pengguna_id)
);

-- E-02 Pengguna (Kader Posyandu & Bidan Desa / Petugas Gizi)
CREATE TABLE pengguna (
  pengguna_id   INTEGER PRIMARY KEY,
  username      TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  nama          TEXT NOT NULL,
  peran         TEXT NOT NULL CHECK (peran IN ('kader','bidan')),
  posyandu_id   INTEGER REFERENCES posyandu(posyandu_id),
  aktif         INTEGER NOT NULL DEFAULT 1 CHECK (aktif IN (0,1)),
  CHECK (peran <> 'kader' OR posyandu_id IS NOT NULL)
);

-- E-03 Wali (UUID buatan perangkat u/ pendaftaran luring; telepon opsional u/ progressive profiling)
CREATE TABLE wali (
  wali_id          TEXT PRIMARY KEY,
  nama             TEXT NOT NULL,
  telepon          TEXT UNIQUE,
  nik_terenkripsi  BLOB,
  hubungan         TEXT,
  otp_hash         TEXT,
  otp_kadaluarsa   TEXT,
  otp_percobaan    INTEGER NOT NULL DEFAULT 0 CHECK (otp_percobaan BETWEEN 0 AND 3),
  otp_diminta_pada TEXT
);

-- E-04 Balita
CREATE TABLE balita (
  balita_id     TEXT PRIMARY KEY,
  nama          TEXT NOT NULL,
  tanggal_lahir TEXT NOT NULL,
  jenis_kelamin TEXT NOT NULL CHECK (jenis_kelamin IN ('L','P')),
  posyandu_id   INTEGER NOT NULL REFERENCES posyandu(posyandu_id),
  wali_id       TEXT NOT NULL REFERENCES wali(wali_id),
  punya_kms     INTEGER NOT NULL DEFAULT 1 CHECK (punya_kms IN (0,1)),
  dibuat_pada   TEXT NOT NULL
);
CREATE INDEX idx_balita_posyandu ON balita(posyandu_id, nama);

-- E-05 PersetujuanWali (UU PDP Pasal 20 & 25)
CREATE TABLE persetujuan_wali (
  persetujuan_id TEXT PRIMARY KEY,
  balita_id      TEXT NOT NULL REFERENCES balita(balita_id),
  wali_id        TEXT NOT NULL REFERENCES wali(wali_id),
  versi_teks     TEXT NOT NULL,
  disetujui_pada TEXT NOT NULL,
  dicatat_oleh   INTEGER NOT NULL REFERENCES pengguna(pengguna_id)
);

-- E-06 Penimbangan (UUID idempotensi sinkron; CHECK batas keras REQ-F02)
CREATE TABLE penimbangan (
  penimbangan_id       TEXT PRIMARY KEY,
  balita_id            TEXT NOT NULL REFERENCES balita(balita_id),
  tanggal_timbang      TEXT NOT NULL,
  berat_kg             NUMERIC NOT NULL CHECK (berat_kg BETWEEN 0.5 AND 40),
  tinggi_cm            NUMERIC NOT NULL CHECK (tinggi_cm BETWEEN 30 AND 130),
  posisi_ukur          TEXT NOT NULL CHECK (posisi_ukur IN ('terlentang','berdiri')),
  umur_bulan           INTEGER NOT NULL CHECK (umur_bulan >= 0),
  dicatat_oleh         INTEGER NOT NULL REFERENCES pengguna(pengguna_id),
  dibuat_pada          TEXT NOT NULL,
  diterima_server_pada TEXT
);
CREATE INDEX idx_timbang_balita_tgl ON penimbangan(balita_id, tanggal_timbang);

-- E-07 StatusGizi (Relasi 1:1 dengan Penimbangan; kategori 3 indeks REQ-F03)
CREATE TABLE status_gizi (
  penimbangan_id TEXT PRIMARY KEY REFERENCES penimbangan(penimbangan_id),
  z_bbu          NUMERIC,
  z_tbu          NUMERIC,
  z_bbtb         NUMERIC,
  kategori_bbu   TEXT,
  kategori_tbu   TEXT,
  kategori_bbtb  TEXT,
  naik_tidak     TEXT NOT NULL CHECK (naik_tidak IN ('N','T','BELUM')),
  dua_t          INTEGER NOT NULL CHECK (dua_t IN (0,1)),
  bgm            INTEGER NOT NULL CHECK (bgm IN (0,1)),
  perlu_rujukan  INTEGER NOT NULL CHECK (perlu_rujukan IN (0,1)),
  alasan_rujukan TEXT,
  versi_standar  TEXT NOT NULL
);

-- E-08 Rujukan (UNIQUE penimbangan_id = maks. 1 tiket/penimbangan; status_kirim REQ-F06; waktu server M3)
CREATE TABLE rujukan (
  rujukan_id           TEXT PRIMARY KEY,
  kode_tiket           TEXT NOT NULL UNIQUE,
  balita_id            TEXT NOT NULL REFERENCES balita(balita_id),
  penimbangan_id       TEXT NOT NULL UNIQUE REFERENCES penimbangan(penimbangan_id),
  alasan               TEXT NOT NULL,
  status               TEXT NOT NULL CHECK (status IN ('diterbitkan','diterima','ditindaklanjuti','selesai','dibatalkan')),
  status_kirim         TEXT CHECK (status_kirim IN ('belum','terkirim','gagal','qr_luring')),
  dikirim_pada         TEXT,
  diterbitkan_oleh     INTEGER NOT NULL REFERENCES pengguna(pengguna_id),
  diterbitkan_pada     TEXT NOT NULL,
  diterima_server_pada TEXT,
  diterima_pada        TEXT,
  selesai_pada         TEXT
);
CREATE INDEX idx_rujukan_status ON rujukan(status, diterbitkan_pada);

-- E-09 TindakLanjut (eksklusif peran bidan REQ-F07, REQ-D04)
CREATE TABLE tindak_lanjut (
  tindak_lanjut_id TEXT PRIMARY KEY,
  rujukan_id       TEXT NOT NULL REFERENCES rujukan(rujukan_id),
  dicatat_oleh     INTEGER NOT NULL REFERENCES pengguna(pengguna_id),
  catatan          TEXT NOT NULL,
  status_baru      TEXT NOT NULL CHECK (status_baru IN ('diterima','ditindaklanjuti','selesai','dibatalkan')),
  dicatat_pada     TEXT NOT NULL
);

-- E-10 StandarAntropometri (Permenkes 2/2020; dirujuk perhitungan tanpa FK)
CREATE TABLE standar_antropometri (
  standar_id    INTEGER PRIMARY KEY,
  indeks        TEXT NOT NULL CHECK (indeks IN ('BB_U','PB_U','TB_U','BB_PB','BB_TB','KBM')),
  jenis_kelamin TEXT NOT NULL CHECK (jenis_kelamin IN ('L','P')),
  nilai_acuan   NUMERIC NOT NULL,
  sd_min3       NUMERIC,
  sd_min2       NUMERIC,
  sd_min1       NUMERIC,
  median        NUMERIC,
  sd_plus1      NUMERIC,
  sd_plus2      NUMERIC,
  sd_plus3      NUMERIC,
  kbm_gram      INTEGER,
  versi         TEXT NOT NULL
);
CREATE INDEX idx_standar_lookup ON standar_antropometri(indeks, jenis_kelamin, nilai_acuan);

-- E-11 JejakAudit (append-only; mencatat ubah status rujukan, akun, koreksi timbang, & ekspor SKDN)
CREATE TABLE jejak_audit (
  audit_id    TEXT PRIMARY KEY,
  pengguna_id INTEGER NOT NULL REFERENCES pengguna(pengguna_id),
  jenis_aksi  TEXT NOT NULL,
  jenis_objek TEXT NOT NULL,
  objek_id    TEXT NOT NULL,
  detail      TEXT,
  waktu       TEXT NOT NULL
);
CREATE INDEX idx_audit_waktu ON jejak_audit(waktu, jenis_aksi);
