import { createLocalMeta } from '../services/api.js';
import {
  UMUR_MAKS_BULAN,
  hitungUmurBulan,
  roundHalfUp,
} from './antropometri.js';

export const SKDN_EXPORTED_EVENT = 'cakap:skdn-exported';

const LOCAL_EXPORTS_KEY = 'cakap_skdn_exports_v1';
const PENDING_AUDITS_KEY = 'cakap_skdn_pending_audits_v1';

const BULAN_ID = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
];

function resolveStorage(storage) {
  if (storage) return storage;
  if (typeof globalThis !== 'undefined' && globalThis.localStorage) {
    return globalThis.localStorage;
  }
  return null;
}

export function formatPeriodeSekarang(now = new Date()) {
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  return `${year}-${month}`;
}

export function geserPeriode(periode, deltaBulan) {
  const match = /^(\d{4})-(\d{2})$/.exec(String(periode || ''));
  if (!match) return formatPeriodeSekarang();
  const d = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1 + deltaBulan, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
}

export function formatLabelPeriode(periode) {
  const match = /^(\d{4})-(\d{2})$/.exec(String(periode || ''));
  if (!match) return String(periode || '');
  const idx = Number(match[2]) - 1;
  return `${BULAN_ID[idx] || match[2]} ${match[1]}`;
}

export function getEndOfMonthIso(periode) {
  const match = /^(\d{4})-(\d{2})$/.exec(String(periode || ''));
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  if (month < 1 || month > 12) return null;
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`;
}

export function hitungPersenSkdn(numerator, denominator) {
  if (!denominator || denominator <= 0) {
    return 0.0;
  }
  return roundHalfUp((numerator / denominator) * 100, 1) ?? 0.0;
}

/**
 * Kalkulator agregat SKDN luring (100% selaras dengan SkdnCalculator.php).
 * Hanya mengembalikan angka agregat S, K, D, N, D/S %, dan N/D % (0 NIK, 0 nama balita).
 */
export function hitungRekapSkdn({
  balitaList = [],
  penimbanganList = [],
  statusGiziList = [],
  posyanduId = null,
  periode = formatPeriodeSekarang(),
} = {}) {
  const endOfMonth = getEndOfMonthIso(periode);
  if (!endOfMonth) {
    return {
      periode,
      posyandu_id: posyanduId,
      s: 0,
      k: 0,
      d: 0,
      n: 0,
      ds_persen: 0.0,
      nd_persen: 0.0,
    };
  }

  const eligibleIds = new Set();
  let kCount = 0;

  for (const balita of balitaList) {
    if (!balita || !balita.balita_id) continue;
    if (
      posyanduId !== null &&
      posyanduId !== undefined &&
      Number(balita.posyandu_id) !== Number(posyanduId)
    ) {
      continue;
    }

    const umurBulan = hitungUmurBulan(balita.tanggal_lahir, endOfMonth);
    if (umurBulan === null || umurBulan < 0 || umurBulan > UMUR_MAKS_BULAN) {
      continue;
    }

    eligibleIds.add(String(balita.balita_id));
    if (balita.punya_kms === true || balita.punya_kms === 1) {
      kCount += 1;
    }
  }

  const sCount = eligibleIds.size;
  let dCount = 0;
  let nCount = 0;

  if (sCount > 0) {
    const statusMap = new Map();
    for (const sg of statusGiziList) {
      if (sg && sg.penimbangan_id) {
        statusMap.set(String(sg.penimbangan_id), sg);
      }
    }

    const monthWeighings = penimbanganList
      .filter((p) => {
        if (!p || !p.balita_id || !p.tanggal_timbang) return false;
        return (
          eligibleIds.has(String(p.balita_id)) &&
          String(p.tanggal_timbang).slice(0, 7) === periode
        );
      })
      .sort((a, b) => {
        const tglCmp = String(a.tanggal_timbang).localeCompare(
          String(b.tanggal_timbang),
        );
        if (tglCmp !== 0) return tglCmp;
        const buatCmp = String(a.dibuat_pada || '').localeCompare(
          String(b.dibuat_pada || ''),
        );
        if (buatCmp !== 0) return buatCmp;
        return String(a.penimbangan_id || '').localeCompare(
          String(b.penimbangan_id || ''),
        );
      });

    const latestStatusByBalita = new Map();
    for (const row of monthWeighings) {
      const sg = statusMap.get(String(row.penimbangan_id));
      const naik =
        sg?.naik_tidak ?? row.naik_tidak ?? null;
      latestStatusByBalita.set(
        String(row.balita_id),
        naik ? String(naik).trim().toUpperCase() : null,
      );
    }

    dCount = latestStatusByBalita.size;
    for (const statusNaik of latestStatusByBalita.values()) {
      if (statusNaik === 'N') {
        nCount += 1;
      }
    }
  }

  return {
    periode,
    posyandu_id: posyanduId,
    s: sCount,
    k: kCount,
    d: dCount,
    n: nCount,
    ds_persen: hitungPersenSkdn(dCount, sCount),
    nd_persen: hitungPersenSkdn(nCount, dCount),
  };
}

/**
 * Pengingat pelaporan SKDN (REQ-F12): aktif mulai tanggal 20 sampai akhir bulan
 * berjalan bila belum ada ekspor/log ekspor_rekap_skdn untuk periode tersebut.
 */
export function evaluasiPengingatSkdn({
  today = new Date(),
  periode = formatPeriodeSekarang(today),
  sudahDiekspor = false,
} = {}) {
  if (sudahDiekspor) {
    return null;
  }

  const currentPeriode = formatPeriodeSekarang(today);
  if (periode !== currentPeriode) {
    return null;
  }

  const day = today.getDate();
  if (day < 20) {
    return null;
  }

  const sisaHari = 25 - day;
  const labelBulan = formatLabelPeriode(periode);
  const message =
    sisaHari > 0
      ? `Batas pelaporan Rekap SKDN ${labelBulan} jatuh pada tanggal 25 (${sisaHari} hari lagi). Ekspor PDF atau Excel sekarang.`
      : sisaHari === 0
        ? `Hari ini (tanggal 25) adalah batas pelaporan Rekap SKDN ${labelBulan}. Segera ekspor laporan agregat.`
        : `Pelaporan Rekap SKDN ${labelBulan} melewati batas tanggal 25 (${Math.abs(sisaHari)} hari lewat). Segera ekspor laporan agregat.`;

  return createLocalMeta({
    success: true,
    level: 'warning',
    code: 'SKDN_DEADLINE_REMINDER',
    message,
    data: {
      periode,
      hari_ini: day,
      jatuh_tempo: 25,
      sisa_hari: sisaHari,
    },
  });
}

export function buildSkdnFilename(posyanduNama, periode, ext) {
  const safeName = String(posyanduNama || 'Posyandu')
    .trim()
    .replace(/[^a-zA-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '') || 'Posyandu';
  const safePeriode = String(periode || formatPeriodeSekarang()).replace(
    /[^0-9-]/g,
    '',
  );
  const safeExt = ext === 'xlsx' ? 'xlsx' : 'pdf';
  return `Rekap_SKDN_${safeName}_${safePeriode}.${safeExt}`;
}

/**
 * Membangun baris tabel ekspor agregat murni (tanpa NIK dan tanpa daftar nama balita).
 */
export function buildSkdnExportRows({
  ringkasan,
  posyanduRows = [],
  posyanduNama = 'Posyandu',
  periode,
}) {
  const rows =
    Array.isArray(posyanduRows) && posyanduRows.length > 0
      ? posyanduRows.map((row) => ({
          posyandu: String(row.posyandu_nama || posyanduNama),
          periode: String(row.periode || periode),
          s: Number(row.s ?? 0),
          k: Number(row.k ?? 0),
          d: Number(row.d ?? 0),
          n: Number(row.n ?? 0),
          ds_persen: Number(row.ds_persen ?? 0),
          nd_persen: Number(row.nd_persen ?? 0),
        }))
      : [
          {
            posyandu: String(posyanduNama),
            periode: String(periode),
            s: Number(ringkasan?.s ?? 0),
            k: Number(ringkasan?.k ?? 0),
            d: Number(ringkasan?.d ?? 0),
            n: Number(ringkasan?.n ?? 0),
            ds_persen: Number(ringkasan?.ds_persen ?? 0),
            nd_persen: Number(ringkasan?.nd_persen ?? 0),
          },
        ];

  return rows;
}

export async function exportSkdnToPdf({
  ringkasan,
  posyanduRows = [],
  posyanduNama = 'Posyandu',
  periode,
}) {
  const { jsPDF } = await import('jspdf');
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const rows = buildSkdnExportRows({
    ringkasan,
    posyanduRows,
    posyanduNama,
    periode,
  });
  const filename = buildSkdnFilename(posyanduNama, periode, 'pdf');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.setTextColor(11, 107, 99);
  doc.text('CAKAP - Rekapitulasi Agregat SKDN Bulanan', 14, 20);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(11);
  doc.setTextColor(58, 74, 71);
  doc.text(`Unit / Wilayah : ${posyanduNama}`, 14, 29);
  doc.text(`Periode        : ${formatLabelPeriode(periode)} (${periode})`, 14, 35);
  doc.text(`Dicetak pada   : ${new Date().toLocaleString('id-ID')}`, 14, 41);

  // Ringkasan Total
  doc.setFillColor(230, 244, 242);
  doc.roundedRect(14, 48, 182, 22, 2, 2, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(18, 33, 31);
  doc.text(`S (Sasaran <=60 bln): ${ringkasan.s}`, 18, 56);
  doc.text(`K (Punya KMS): ${ringkasan.k}`, 78, 56);
  doc.text(`D (Ditimbang): ${ringkasan.d}`, 128, 56);
  doc.text(`N (Naik BB): ${ringkasan.n}`, 168, 56);
  doc.text(`Cakupan D/S: ${Number(ringkasan.ds_persen).toFixed(1)}%`, 18, 64);
  doc.text(`Keberhasilan N/D: ${Number(ringkasan.nd_persen).toFixed(1)}%`, 78, 64);

  // Tabel Agregat per Posyandu
  let y = 82;
  doc.setFillColor(11, 107, 99);
  doc.rect(14, y - 6, 182, 8, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(9.5);
  doc.text('Posyandu', 16, y);
  doc.text('S', 98, y, { align: 'right' });
  doc.text('K', 114, y, { align: 'right' });
  doc.text('D', 130, y, { align: 'right' });
  doc.text('N', 146, y, { align: 'right' });
  doc.text('D/S (%)', 170, y, { align: 'right' });
  doc.text('N/D (%)', 194, y, { align: 'right' });

  y += 8;
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(18, 33, 31);

  for (const row of rows) {
    doc.text(row.posyandu.slice(0, 38), 16, y);
    doc.text(String(row.s), 98, y, { align: 'right' });
    doc.text(String(row.k), 114, y, { align: 'right' });
    doc.text(String(row.d), 130, y, { align: 'right' });
    doc.text(String(row.n), 146, y, { align: 'right' });
    doc.text(`${row.ds_persen.toFixed(1)}%`, 170, y, { align: 'right' });
    doc.text(`${row.nd_persen.toFixed(1)}%`, 194, y, { align: 'right' });
    doc.setDrawColor(221, 229, 227);
    doc.line(14, y + 2.5, 196, y + 2.5);
    y += 8;
  }

  doc.setFontSize(9);
  doc.setTextColor(95, 111, 108);
  doc.text(
    'Catatan Privasi (UU PDP): Dokumen ini hanya berisi angka agregat S, K, D, N tanpa NIK maupun daftar nama balita.',
    14,
    Math.min(y + 12, 280),
  );

  doc.save(filename);
  return filename;
}

export async function exportSkdnToExcel({
  ringkasan,
  posyanduRows = [],
  posyanduNama = 'Posyandu',
  periode,
}) {
  const XLSX = await import('xlsx');
  const rows = buildSkdnExportRows({
    ringkasan,
    posyanduRows,
    posyanduNama,
    periode,
  });
  const filename = buildSkdnFilename(posyanduNama, periode, 'xlsx');

  const sheetData = [
    ['CAKAP - Rekapitulasi Agregat SKDN Bulanan (Tanpa NIK / Data Pribadi)'],
    [`Unit / Wilayah: ${posyanduNama}`, `Periode: ${periode}`],
    [],
    [
      'Posyandu',
      'Periode',
      'S (Sasaran <=60 bln)',
      'K (Punya KMS)',
      'D (Ditimbang)',
      'N (Naik BB)',
      'D/S (%)',
      'N/D (%)',
    ],
    ...rows.map((row) => [
      row.posyandu,
      row.periode,
      row.s,
      row.k,
      row.d,
      row.n,
      Number(row.ds_persen.toFixed(1)),
      Number(row.nd_persen.toFixed(1)),
    ]),
  ];

  if (rows.length > 1) {
    sheetData.push([
      'TOTAL',
      periode,
      Number(ringkasan.s ?? 0),
      Number(ringkasan.k ?? 0),
      Number(ringkasan.d ?? 0),
      Number(ringkasan.n ?? 0),
      Number(Number(ringkasan.ds_persen ?? 0).toFixed(1)),
      Number(Number(ringkasan.nd_persen ?? 0).toFixed(1)),
    ]);
  }

  const worksheet = XLSX.utils.aoa_to_sheet(sheetData);
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, 'Rekap_SKDN');
  XLSX.writeFile(workbook, filename);
  return filename;
}

function readJsonStore(key, fallback, storage) {
  const store = resolveStorage(storage);
  if (!store) return fallback;
  try {
    const raw = store.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function writeJsonStore(key, value, storage) {
  const store = resolveStorage(storage);
  if (!store) return;
  try {
    store.setItem(key, JSON.stringify(value));
  } catch {
    // Abaikan jika storage penuh.
  }
}

function exportKey(posyanduId, periode) {
  return `${posyanduId ?? 'all'}:${periode}`;
}

export function isSkdnExportedLocally(posyanduId, periode, storage) {
  const map = readJsonStore(LOCAL_EXPORTS_KEY, {}, storage);
  return Boolean(map[exportKey(posyanduId, periode)]);
}

export function markSkdnExportedLocally(
  posyanduId,
  periode,
  exportedAt = new Date().toISOString(),
  storage,
) {
  const map = readJsonStore(LOCAL_EXPORTS_KEY, {}, storage);
  map[exportKey(posyanduId, periode)] = exportedAt;
  writeJsonStore(LOCAL_EXPORTS_KEY, map, storage);

  if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
    window.dispatchEvent(
      new CustomEvent(SKDN_EXPORTED_EVENT, {
        detail: { posyanduId, periode, exportedAt },
      }),
    );
  }
}

export function queuePendingSkdnAudit(entry, storage) {
  const list = readJsonStore(PENDING_AUDITS_KEY, [], storage);
  const deduped = list.filter(
    (item) =>
      !(
        item.periode === entry.periode &&
        item.format === entry.format &&
        item.posyandu_id === entry.posyandu_id
      ),
  );
  deduped.push({
    ...entry,
    queued_at: new Date().toISOString(),
  });
  writeJsonStore(PENDING_AUDITS_KEY, deduped, storage);
}

export async function flushPendingSkdnAudits({ request, storage } = {}) {
  const list = readJsonStore(PENDING_AUDITS_KEY, [], storage);
  if (!Array.isArray(list) || list.length === 0 || typeof request !== 'function') {
    return 0;
  }

  const remaining = [];
  let flushed = 0;

  for (const item of list) {
    try {
      const res = await request('/skdn/export', {
        method: 'POST',
        body: JSON.stringify({
          periode: item.periode,
          format: item.format,
          ...(item.posyandu_id ? { posyandu_id: item.posyandu_id } : {}),
        }),
      });
      markSkdnExportedLocally(
        item.posyandu_id,
        item.periode,
        res?.data?.diekspor_pada || new Date().toISOString(),
        storage,
      );
      flushed += 1;
    } catch {
      remaining.push(item);
    }
  }

  writeJsonStore(PENDING_AUDITS_KEY, remaining, storage);
  return flushed;
}
