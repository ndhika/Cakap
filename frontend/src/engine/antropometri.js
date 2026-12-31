import { createLocalMeta } from '../services/api.js';

export const VERSI_STANDAR_DEFAULT = 'Permenkes 2/2020';
export const UMUR_TRANSISI_BULAN = 24;
export const UMUR_MAKS_BULAN = 60;
export const RENTANG_PB_CM = { min: 45.0, max: 110.0 };
export const RENTANG_TB_CM = { min: 65.0, max: 120.0 };

const ALASAN_RUJUKAN = {
  DUA_T: '2T (Tidak Naik 2 Bulan Berturut-turut)',
  BGM: 'BGM (BB/U < -3 SD)',
  WASTING: 'Wasting (BB/TB < -2 SD)',
  TURUN_EKSTREM: 'Turun Ekstrem (> 1.000 g pada usia < 24 bulan)',
};

/**
 * Pembulatan numerik half-up (simetris menjauh dari nol, identik dengan PHP_ROUND_HALF_UP).
 */
export function roundHalfUp(value, decimals = 2) {
  if (value === null || value === undefined || value === '') {
    return null;
  }
  const num = Number(value);
  if (!Number.isFinite(num)) {
    return null;
  }
  if (num === 0) {
    return 0;
  }
  const sign = num < 0 ? -1 : 1;
  const factor = 10 ** decimals;
  const rounded = Math.floor(Math.abs(num) * factor + 0.5 + 1e-12) / factor;
  const result = sign * rounded;
  return Object.is(result, -0) ? 0 : result;
}

function roundHalfUp2(value) {
  return roundHalfUp(value, 2);
}

function parseIsoDate(dateValue) {
  if (dateValue instanceof Date) {
    if (Number.isNaN(dateValue.getTime())) {
      return null;
    }
    return {
      year: dateValue.getUTCFullYear(),
      month: dateValue.getUTCMonth() + 1,
      day: dateValue.getUTCDate(),
    };
  }
  if (typeof dateValue !== 'string') {
    return null;
  }
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(dateValue.trim());
  if (!match) {
    return null;
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) {
    return null;
  }
  const probe = new Date(Date.UTC(year, month - 1, day));
  if (
    probe.getUTCFullYear() !== year ||
    probe.getUTCMonth() + 1 !== month ||
    probe.getUTCDate() !== day
  ) {
    return null;
  }
  return { year, month, day };
}

function toYearMonthKey(dateObj) {
  return `${String(dateObj.year).padStart(4, '0')}-${String(dateObj.month).padStart(2, '0')}`;
}

function prevYearMonthKey(dateObj) {
  if (dateObj.month === 1) {
    return `${String(dateObj.year - 1).padStart(4, '0')}-12`;
  }
  return `${String(dateObj.year).padStart(4, '0')}-${String(dateObj.month - 1).padStart(2, '0')}`;
}

function dateCompareKey(dateObj) {
  return (
    String(dateObj.year).padStart(4, '0') +
    String(dateObj.month).padStart(2, '0') +
    String(dateObj.day).padStart(2, '0')
  );
}

/**
 * Menghitung umur bulan penuh pada tanggal_timbang sesuai PSPEC-1 BR-1.
 */
export function hitungUmurBulan(tanggalLahir, tanggalTimbang) {
  const lahir = parseIsoDate(tanggalLahir);
  const timbang = parseIsoDate(tanggalTimbang);
  if (!lahir || !timbang) {
    return null;
  }
  let months =
    (timbang.year - lahir.year) * 12 + (timbang.month - lahir.month);
  if (timbang.day < lahir.day) {
    months -= 1;
  }
  return months < 0 ? null : months;
}

/**
 * Menerapkan koreksi posisi ukur ±0,7 cm sesuai Permenkes No. 2/2020 (REQ-D03).
 */
export function koreksiTinggiCm(tinggiCm, umurBulan, posisiUkur) {
  if (
    tinggiCm === null ||
    tinggiCm === undefined ||
    tinggiCm === '' ||
    umurBulan === null ||
    umurBulan === undefined
  ) {
    return null;
  }
  const tinggi = Number(tinggiCm);
  const umur = Number(umurBulan);
  if (!Number.isFinite(tinggi) || !Number.isFinite(umur) || umur < 0) {
    return null;
  }
  const posisi =
    typeof posisiUkur === 'string' ? posisiUkur.trim().toLowerCase() : '';
  if (umur < UMUR_TRANSISI_BULAN && posisi === 'berdiri') {
    return roundHalfUp2(tinggi + 0.7);
  }
  if (umur >= UMUR_TRANSISI_BULAN && posisi === 'terlentang') {
    return roundHalfUp2(tinggi - 0.7);
  }
  return roundHalfUp2(tinggi);
}

/**
 * Mencari baris acuan pada tabel standar_antropometri berdasarkan indeks, jenis kelamin, dan nilai acuan.
 */
export function cariBarisStandar(
  standarRows,
  indeks,
  jenisKelamin,
  nilaiAcuan,
) {
  if (!standarRows || nilaiAcuan === null || nilaiAcuan === undefined) {
    return null;
  }
  const rows = Array.isArray(standarRows)
    ? standarRows
    : Array.from(standarRows);
  if (rows.length === 0) {
    return null;
  }

  const targetIndeks = String(indeks || '').trim().toUpperCase();
  const targetJk = String(jenisKelamin || '').trim().toUpperCase();
  const isTinggiIndeks = targetIndeks === 'BB_PB' || targetIndeks === 'BB_TB';
  const acuan = isTinggiIndeks
    ? roundHalfUp(Number(nilaiAcuan), 1)
    : Number(nilaiAcuan);

  if (acuan === null || !Number.isFinite(acuan)) {
    return null;
  }

  let exactMatch = null;
  let nearestHalfMatch = null;
  let nearestDiff = Infinity;

  for (let i = 0; i < rows.length; i += 1) {
    const row = rows[i];
    if (!row) continue;
    if (
      String(row.indeks || '').trim().toUpperCase() !== targetIndeks ||
      String(row.jenis_kelamin || '').trim().toUpperCase() !== targetJk
    ) {
      continue;
    }

    const rowAcuan = isTinggiIndeks
      ? roundHalfUp(Number(row.nilai_acuan), 1)
      : Number(row.nilai_acuan);
    if (rowAcuan === null || !Number.isFinite(rowAcuan)) {
      continue;
    }

    if (rowAcuan === acuan) {
      exactMatch = row;
      break;
    }

    if (isTinggiIndeks) {
      const diff = Math.abs(rowAcuan - acuan);
      if (diff <= 0.25 + 1e-9) {
        if (
          diff < nearestDiff - 1e-9 ||
          (Math.abs(diff - nearestDiff) <= 1e-9 &&
            nearestHalfMatch !== null &&
            rowAcuan > Number(nearestHalfMatch.nilai_acuan))
        ) {
          nearestDiff = diff;
          nearestHalfMatch = row;
        }
      }
    }
  }

  return exactMatch || nearestHalfMatch;
}

/**
 * Pendekatan Z-score linier 1-SD per sisi dari tabel acuan Permenkes No. 2/2020
 * (penapisan awal posyandu, bukan rumus klinis WHO LMS); dibulatkan 2 desimal (half-up).
 */
// shortcut: pendekatan linier 1-SD & tabel BB/PB-BB/TB step 0.5 cm untuk skrining awal posyandu; gunakan rumus WHO LMS step 0.1 cm bila ditingkatkan ke evaluasi klinis.
export function hitungZScore(nilai, median, sdMin1, sdPlus1) {
  if (
    nilai === null ||
    nilai === undefined ||
    median === null ||
    median === undefined
  ) {
    return null;
  }
  const x = Number(nilai);
  const m = Number(median);
  if (!Number.isFinite(x) || !Number.isFinite(m)) {
    return null;
  }
  if (x === m) {
    return 0;
  }
  if (x > m) {
    if (sdPlus1 === null || sdPlus1 === undefined) return null;
    const plus1 = Number(sdPlus1);
    const pembagi = plus1 - m;
    if (!Number.isFinite(pembagi) || pembagi <= 0) return null;
    return roundHalfUp2((x - m) / pembagi);
  }
  if (sdMin1 === null || sdMin1 === undefined) return null;
  const min1 = Number(sdMin1);
  const pembagi = m - min1;
  if (!Number.isFinite(pembagi) || pembagi <= 0) return null;
  return roundHalfUp2((x - m) / pembagi);
}

/**
 * Kategori BB/U menurut Permenkes No. 2/2020 dengan operator batas tepat (PSPEC-2 BR-2).
 */
export function tentukanKategoriBbu(zBbu) {
  if (zBbu === null || zBbu === undefined || !Number.isFinite(Number(zBbu))) {
    return null;
  }
  const z = Number(zBbu);
  if (z < -3.0) return 'Berat badan sangat kurang';
  if (z < -2.0) return 'Berat badan kurang';
  if (z <= 1.0) return 'Berat badan normal';
  return 'Risiko berat badan lebih';
}

/**
 * Kategori PB/U atau TB/U menurut Permenkes No. 2/2020 dengan operator batas tepat (PSPEC-2 BR-2).
 */
export function tentukanKategoriTbu(zTbu) {
  if (zTbu === null || zTbu === undefined || !Number.isFinite(Number(zTbu))) {
    return null;
  }
  const z = Number(zTbu);
  if (z < -3.0) return 'Sangat pendek';
  if (z < -2.0) return 'Pendek';
  if (z <= 3.0) return 'Normal';
  return 'Tinggi';
}

/**
 * Kategori BB/PB atau BB/TB menurut Permenkes No. 2/2020 dengan operator batas tepat (PSPEC-2 BR-2).
 */
export function tentukanKategoriBbtb(zBbtb) {
  if (
    zBbtb === null ||
    zBbtb === undefined ||
    !Number.isFinite(Number(zBbtb))
  ) {
    return null;
  }
  const z = Number(zBbtb);
  if (z < -3.0) return 'Gizi buruk';
  if (z < -2.0) return 'Gizi kurang';
  if (z <= 1.0) return 'Gizi baik';
  if (z <= 2.0) return 'Berisiko gizi lebih';
  if (z <= 3.0) return 'Gizi lebih';
  return 'Obesitas';
}

/**
 * Menentukan status kenaikan berat badan (N, T, atau BELUM).
 */
export function evaluasiKenaikanBerat(deltaGram, kbmGram) {
  if (
    deltaGram === null ||
    deltaGram === undefined ||
    kbmGram === null ||
    kbmGram === undefined
  ) {
    return 'BELUM';
  }
  const delta = Number(deltaGram);
  const kbm = Number(kbmGram);
  if (!Number.isFinite(delta) || !Number.isFinite(kbm)) {
    return 'BELUM';
  }
  return delta >= kbm ? 'N' : 'T';
}

function resolveKbmGram(standarRows, jenisKelamin, umurBulan) {
  if (umurBulan === null || umurBulan === undefined || umurBulan < 0) {
    return null;
  }
  const kbmRow = cariBarisStandar(standarRows, 'KBM', jenisKelamin, umurBulan);
  if (kbmRow && kbmRow.kbm_gram !== null && kbmRow.kbm_gram !== undefined) {
    const val = Number(kbmRow.kbm_gram);
    return Number.isFinite(val) ? Math.round(val) : null;
  }
  const bbuRow = cariBarisStandar(standarRows, 'BB_U', jenisKelamin, umurBulan);
  if (bbuRow && bbuRow.kbm_gram !== null && bbuRow.kbm_gram !== undefined) {
    const val = Number(bbuRow.kbm_gram);
    return Number.isFinite(val) ? Math.round(val) : null;
  }
  return null;
}

function findLatestInMonth(riwayat, targetYm, maxCompareKey) {
  let latest = null;
  for (let i = 0; i < riwayat.length; i += 1) {
    const item = riwayat[i];
    if (!item) continue;
    const parsedDate = parseIsoDate(item.tanggal_timbang);
    if (!parsedDate) continue;
    if (maxCompareKey && dateCompareKey(parsedDate) > maxCompareKey) {
      continue;
    }
    if (toYearMonthKey(parsedDate) !== targetYm) {
      continue;
    }
    if (!latest) {
      latest = { item, parsedDate };
      continue;
    }
    const itemKey = dateCompareKey(parsedDate);
    const latestKey = dateCompareKey(latest.parsedDate);
    if (itemKey > latestKey) {
      latest = { item, parsedDate };
    } else if (itemKey === latestKey) {
      const itemCreated = String(item.dibuat_pada || '');
      const latestCreated = String(latest.item.dibuat_pada || '');
      if (itemCreated >= latestCreated) {
        latest = { item, parsedDate };
      }
    }
  }
  return latest;
}

/**
 * Mengevaluasi kenaikan berat (N/T/BELUM) terhadap KBM dan penimbangan tepat 1 bulan kalender sebelumnya + 2T.
 */
export function evaluasiRiwayatKenaikan({
  beratKg,
  tanggalTimbang,
  umurBulan,
  jenisKelamin,
  riwayat = [],
  standarRows = [],
}) {
  const kbmGram = resolveKbmGram(standarRows, jenisKelamin, umurBulan);
  const currentDate = parseIsoDate(tanggalTimbang);
  const beratNow = Number(beratKg);

  if (
    !currentDate ||
    !Number.isFinite(beratNow) ||
    beratNow <= 0 ||
    !Array.isArray(riwayat) ||
    riwayat.length === 0
  ) {
    return {
      naik_tidak: 'BELUM',
      dua_t: false,
      selisih_gram: null,
      kbm_gram: kbmGram,
      previous_found: false,
    };
  }

  const targetPrevYm = prevYearMonthKey(currentDate);
  const currentCompareKey = dateCompareKey(currentDate);
  const prevMatch = findLatestInMonth(riwayat, targetPrevYm, currentCompareKey);

  if (!prevMatch) {
    return {
      naik_tidak: 'BELUM',
      dua_t: false,
      selisih_gram: null,
      kbm_gram: kbmGram,
      previous_found: false,
    };
  }

  const prevBerat = Number(prevMatch.item.berat_kg);
  if (!Number.isFinite(prevBerat) || prevBerat <= 0) {
    return {
      naik_tidak: 'BELUM',
      dua_t: false,
      selisih_gram: null,
      kbm_gram: kbmGram,
      previous_found: false,
    };
  }

  const selisihGram = Math.round((beratNow - prevBerat) * 1000);
  if (kbmGram === null) {
    return {
      naik_tidak: 'BELUM',
      dua_t: false,
      selisih_gram: selisihGram,
      kbm_gram: null,
      previous_found: true,
    };
  }

  const naikTidak = evaluasiKenaikanBerat(selisihGram, kbmGram);
  let duaT = false;

  if (naikTidak === 'T') {
    const explicitPrevStatus =
      prevMatch.item.naik_tidak ?? prevMatch.item.status_gizi?.naik_tidak;

    if (
      explicitPrevStatus === 'N' ||
      explicitPrevStatus === 'T' ||
      explicitPrevStatus === 'BELUM'
    ) {
      duaT = explicitPrevStatus === 'T';
    } else {
      const targetPrev2Ym = prevYearMonthKey(prevMatch.parsedDate);
      const prev2Match = findLatestInMonth(
        riwayat,
        targetPrev2Ym,
        dateCompareKey(prevMatch.parsedDate),
      );
      if (prev2Match) {
        const prev2Berat = Number(prev2Match.item.berat_kg);
        const prevUmur =
          prevMatch.item.umur_bulan !== undefined &&
          prevMatch.item.umur_bulan !== null
            ? Number(prevMatch.item.umur_bulan)
            : umurBulan !== null && umurBulan > 0
              ? umurBulan - 1
              : null;
        const prevKbm = resolveKbmGram(standarRows, jenisKelamin, prevUmur);
        if (Number.isFinite(prev2Berat) && prev2Berat > 0 && prevKbm !== null) {
          const prevDelta = Math.round((prevBerat - prev2Berat) * 1000);
          duaT = evaluasiKenaikanBerat(prevDelta, prevKbm) === 'T';
        }
      }
    }
  }

  return {
    naik_tidak: naikTidak,
    dua_t: duaT,
    selisih_gram: selisihGram,
    kbm_gram: kbmGram,
    previous_found: true,
  };
}

/**
 * Mengevaluasi 4 kondisi pemicu rujukan (C1: 2T, C2: BGM, C3: Wasting, C4: Turun Ekstrem).
 */
export function evaluasiPemicuRujukan({
  duaT,
  zBbu,
  zBbtb,
  umurBulan,
  deltaGram,
}) {
  const alasan = [];
  if (duaT) {
    alasan.push(ALASAN_RUJUKAN.DUA_T);
  }
  if (zBbu !== null && zBbu !== undefined && Number(zBbu) < -3.0) {
    alasan.push(ALASAN_RUJUKAN.BGM);
  }
  if (zBbtb !== null && zBbtb !== undefined && Number(zBbtb) < -2.0) {
    alasan.push(ALASAN_RUJUKAN.WASTING);
  }
  if (
    umurBulan !== null &&
    umurBulan !== undefined &&
    Number(umurBulan) < UMUR_TRANSISI_BULAN &&
    deltaGram !== null &&
    deltaGram !== undefined &&
    Number(deltaGram) < -1000
  ) {
    alasan.push(ALASAN_RUJUKAN.TURUN_EKSTREM);
  }

  return {
    perluRujukan: alasan.length > 0,
    alasanRujukan: alasan.join('; '),
  };
}

/**
 * Mesin evaluasi antropometri terpadu (pure/stateless) untuk klien luring.
 * Menangani seluruh kasus tepi tanpa melempar uncaught exception dan mengembalikan kontrak meta.
 */
export function evaluasiAntropometri(input = {}) {
  const {
    berat_kg: beratRaw,
    tinggi_cm: tinggiRaw,
    posisi_ukur: posisiUkur = 'terlentang',
    jenis_kelamin: jenisKelaminRaw = '',
    tanggal_lahir: tanggalLahir = null,
    tanggal_timbang: tanggalTimbang = null,
    umur_bulan: umurInput = null,
    riwayat = [],
    standar_rows: standarRows = [],
    versi_standar: versiStandarInput = null,
  } = input || {};

  const rows = Array.isArray(standarRows)
    ? standarRows
    : standarRows
      ? Array.from(standarRows)
      : [];

  const umurBulan =
    umurInput !== null && umurInput !== undefined && Number.isFinite(Number(umurInput))
      ? Math.trunc(Number(umurInput))
      : hitungUmurBulan(tanggalLahir, tanggalTimbang);

  const tinggiKoreksiCm = koreksiTinggiCm(tinggiRaw, umurBulan, posisiUkur);
  const beratKg =
    beratRaw !== null && beratRaw !== undefined && Number.isFinite(Number(beratRaw))
      ? Number(beratRaw)
      : null;
  const jenisKelamin = String(jenisKelaminRaw || '').trim().toUpperCase();

  const warnings = [];
  const catatan = [];

  const isStandarEmpty = rows.length === 0;
  if (isStandarEmpty) {
    warnings.push({
      level: 'warning',
      code: 'STANDAR_CACHE_EMPTY',
      message:
        'Tabel standar antropometri belum tersedia secara lokal; Z-score tidak dapat dihitung.',
    });
    catatan.push('status tidak dapat dihitung');
  }

  const isUmurValid =
    umurBulan !== null && umurBulan >= 0 && umurBulan <= UMUR_MAKS_BULAN;
  const isUnder24 = umurBulan !== null && umurBulan < UMUR_TRANSISI_BULAN;

  let zBbu = null;
  let zTbu = null;
  let zBbtb = null;
  let outOfTable = false;
  let versiStandar = versiStandarInput || VERSI_STANDAR_DEFAULT;

  if (!isStandarEmpty) {
    if (!isUmurValid) {
      outOfTable = true;
      catatan.push('umur di luar rentang standar (0-60 bulan)');
    } else if (jenisKelamin !== 'L' && jenisKelamin !== 'P') {
      outOfTable = true;
      catatan.push('jenis kelamin tidak valid untuk tabel standar');
    } else {
      const rowBbu = cariBarisStandar(rows, 'BB_U', jenisKelamin, umurBulan);
      if (rowBbu && beratKg !== null) {
        zBbu = hitungZScore(
          beratKg,
          rowBbu.median,
          rowBbu.sd_min1,
          rowBbu.sd_plus1,
        );
        if (!versiStandarInput && rowBbu.versi) {
          versiStandar = rowBbu.versi;
        }
      } else {
        outOfTable = true;
      }

      const indeksTbu = isUnder24 ? 'PB_U' : 'TB_U';
      const rowTbu = cariBarisStandar(rows, indeksTbu, jenisKelamin, umurBulan);
      if (rowTbu && tinggiKoreksiCm !== null) {
        zTbu = hitungZScore(
          tinggiKoreksiCm,
          rowTbu.median,
          rowTbu.sd_min1,
          rowTbu.sd_plus1,
        );
        if (!versiStandarInput && rowTbu.versi) {
          versiStandar = rowTbu.versi;
        }
      } else {
        outOfTable = true;
      }

      const indeksBbtb = isUnder24 ? 'BB_PB' : 'BB_TB';
      const rentang = isUnder24 ? RENTANG_PB_CM : RENTANG_TB_CM;
      const isTinggiInRange =
        tinggiKoreksiCm !== null &&
        tinggiKoreksiCm >= rentang.min &&
        tinggiKoreksiCm <= rentang.max;

      if (!isTinggiInRange) {
        outOfTable = true;
        catatan.push(
          isUnder24
            ? 'BB/PB tidak dapat dihitung'
            : 'BB/TB tidak dapat dihitung',
        );
      } else {
        const rowBbtb = cariBarisStandar(
          rows,
          indeksBbtb,
          jenisKelamin,
          tinggiKoreksiCm,
        );
        if (rowBbtb && beratKg !== null) {
          zBbtb = hitungZScore(
            beratKg,
            rowBbtb.median,
            rowBbtb.sd_min1,
            rowBbtb.sd_plus1,
          );
          if (!versiStandarInput && rowBbtb.versi) {
            versiStandar = rowBbtb.versi;
          }
        } else {
          outOfTable = true;
          catatan.push(
            isUnder24
              ? 'BB/PB tidak dapat dihitung'
              : 'BB/TB tidak dapat dihitung',
          );
        }
      }
    }

    if (outOfTable) {
      warnings.push({
        level: 'warning',
        code: 'ANTHROPOMETRY_OUT_OF_TABLE',
        message:
          'Sebagian atau seluruh indeks berada di luar rentang tabel Permenkes 2/2020.',
      });
    }
  }

  const kategoriBbu = tentukanKategoriBbu(zBbu);
  const kategoriTbu = tentukanKategoriTbu(zTbu);
  const kategoriBbtb = tentukanKategoriBbtb(zBbtb);
  const bgm = zBbu !== null && zBbu < -3.0;

  const kenaikan = evaluasiRiwayatKenaikan({
    beratKg,
    tanggalTimbang,
    umurBulan,
    jenisKelamin,
    riwayat,
    standarRows: rows,
  });

  if (kenaikan.naik_tidak === 'BELUM') {
    warnings.push({
      level: 'warning',
      code: 'NO_PREVIOUS_MONTH_HISTORY',
      message:
        'Riwayat penimbangan tepat 1 bulan kalender sebelumnya atau KBM tidak tersedia.',
    });
    catatan.push('riwayat belum ada');
  }

  const deltaUntukRujukan =
    kenaikan.naik_tidak === 'BELUM' ? null : kenaikan.selisih_gram;

  const rujukan = evaluasiPemicuRujukan({
    duaT: kenaikan.dua_t,
    zBbu,
    zBbtb,
    umurBulan,
    deltaGram: deltaUntukRujukan,
  });

  const primaryWarning = warnings[0] || null;
  const envelopeMeta = createLocalMeta({
    success: true,
    level: primaryWarning ? primaryWarning.level : 'info',
    code: primaryWarning ? primaryWarning.code : 'ANTHROPOMETRY_OK',
    message: primaryWarning
      ? primaryWarning.message
      : 'Perhitungan status gizi Permenkes 2/2020 berhasil.',
    extraMeta: {
      warnings,
    },
  }).meta;

  return {
    umur_bulan: umurBulan,
    tinggi_koreksi_cm: tinggiKoreksiCm,
    z_bbu: zBbu,
    z_tbu: zTbu,
    z_bbtb: zBbtb,
    kategori_bbu: kategoriBbu,
    kategori_tbu: kategoriTbu,
    kategori_bbtb: kategoriBbtb,
    naik_tidak: kenaikan.naik_tidak,
    dua_t: kenaikan.dua_t,
    bgm,
    selisih_gram: kenaikan.selisih_gram,
    kbm_gram: kenaikan.kbm_gram,
    perlu_rujukan: rujukan.perluRujukan,
    alasan_rujukan: rujukan.alasanRujukan,
    versi_standar: versiStandar,
    catatan,
    meta: envelopeMeta,
  };
}

/**
 * Membungkus hasil evaluasi antropometri ke envelope standar { meta, data, errors } lewat createLocalMeta.
 */
export function evaluasiAntropometriEnvelope(input = {}) {
  const result = evaluasiAntropometri(input);
  return createLocalMeta({
    success: true,
    level: result.meta.level,
    code: result.meta.code,
    message: result.meta.message,
    data: result,
    extraMeta: {
      warnings: result.meta.warnings,
    },
  });
}
