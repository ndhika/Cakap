function roundHalfUp2(value) {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

/**
 * Menerapkan koreksi posisi ukur ±0,7 cm sesuai Permenkes No. 2/2020.
 */
export function koreksiTinggiCm(tinggiCm, umurBulan, posisiUkur) {
  const tinggi = Number(tinggiCm);
  if (umurBulan < 24 && posisiUkur === 'berdiri') {
    return Number((tinggi + 0.7).toFixed(2));
  }
  if (umurBulan >= 24 && posisiUkur === 'terlentang') {
    return Number((tinggi - 0.7).toFixed(2));
  }
  return Number(tinggi.toFixed(2));
}

/**
 * Menghitung Z-score asimetris standar WHO / Permenkes No. 2/2020, dibulatkan 2 desimal (half-up).
 */
export function hitungZScore(nilai, median, sdMin1, sdPlus1) {
  if (nilai == null || median == null) {
    return null;
  }
  if (nilai === median) {
    return 0;
  }
  if (nilai > median) {
    const pembagi = sdPlus1 - median;
    if (pembagi <= 0) return null;
    return roundHalfUp2((nilai - median) / pembagi);
  }
  const pembagi = median - sdMin1;
  if (pembagi <= 0) return null;
  return roundHalfUp2((nilai - median) / pembagi);
}

/**
 * Menentukan status kenaikan berat badan (N, T, atau BELUM).
 */
export function evaluasiKenaikanBerat(deltaGram, kbmGram) {
  if (deltaGram == null || kbmGram == null) {
    return 'BELUM';
  }
  return deltaGram >= kbmGram ? 'N' : 'T';
}

/**
 * Mengevaluasi 4 kondisi pemicu rujukan (C1: 2T, C2: BGM, C3: Wasting, C4: Turun Ekstrem).
 */
export function evaluasiPemicuRujukan({ duaT, zBbu, zBbtb, umurBulan, deltaGram }) {
  const alasan = [];
  if (duaT) alasan.push('2T (Tidak Naik 2 Bulan Berturut-turut)');
  if (zBbu != null && zBbu < -3) alasan.push('BGM (BB/U < -3 SD)');
  if (zBbtb != null && zBbtb < -2) alasan.push('Wasting (BB/TB < -2 SD)');
  if (umurBulan < 24 && deltaGram != null && deltaGram < -1000) {
    alasan.push('Turun Ekstrem (> 1.000 g pada usia < 24 bulan)');
  }

  return {
    perluRujukan: alasan.length > 0,
    alasanRujukan: alasan.join('; '),
  };
}
