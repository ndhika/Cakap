import React, { useMemo } from 'react';
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  Tooltip,
  Legend,
} from 'chart.js';
import { Line } from 'react-chartjs-2';

ChartJS.register(
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  Tooltip,
  Legend
);

const CURVE_META = [
  { key: 'sd_plus1', label: '+1 SD', color: '#0b6b63', dash: [6, 4] },
  { key: 'median', label: 'Median', color: '#0f766e', dash: [] },
  { key: 'sd_min2', label: '-2 SD', color: '#d97706', dash: [6, 4] },
  { key: 'sd_min3', label: '-3 SD (BGM)', color: '#dc2626', dash: [4, 4] },
];

/**
 * Helper pembangun dataset kurva KMS BB/U yang dapat dipakai ulang
 * untuk tampilan Kader, Bidan, maupun Portal Ibu (TICKET-14).
 */
export function buildKmsDatasets(kurvaBbu = [], riwayat = []) {
  const sortedKurva = [...kurvaBbu].sort(
    (a, b) => Number(a.umur_bulan) - Number(b.umur_bulan)
  );

  const referenceDatasets = CURVE_META.map(({ key, label, color, dash }) => ({
    label,
    data: sortedKurva
      .filter((row) => row[key] !== null && row[key] !== undefined)
      .map((row) => ({
        x: Number(row.umur_bulan),
        y: Number(row[key]),
      })),
    borderColor: color,
    backgroundColor: color,
    borderWidth: key === 'median' ? 2.2 : 1.6,
    borderDash: dash,
    pointRadius: 0,
    pointHoverRadius: 3,
    tension: 0.25,
    fill: false,
    isReference: true,
    curveLabel: label,
  }));

  const childPoints = [...riwayat]
    .filter((item) => item.berat_kg !== null && item.berat_kg !== undefined)
    .sort((a, b) => {
      const ageDiff = Number(a.umur_bulan) - Number(b.umur_bulan);
      if (ageDiff !== 0) return ageDiff;
      return String(a.tanggal_timbang || '').localeCompare(
        String(b.tanggal_timbang || '')
      );
    })
    .map((item) => ({
      x: Number(item.umur_bulan),
      y: Number(item.berat_kg),
      tanggal_timbang: item.tanggal_timbang,
      naik_tidak: item.naik_tidak,
    }));

  const childDataset = {
    label: 'Berat Balita (kg)',
    data: childPoints,
    borderColor: '#12211f',
    backgroundColor: '#12211f',
    borderWidth: 2.5,
    pointRadius: 5,
    pointHoverRadius: 7,
    pointBackgroundColor: '#0b6b63',
    pointBorderColor: '#ffffff',
    pointBorderWidth: 2,
    tension: 0.15,
    fill: false,
    isReference: false,
  };

  return [...referenceDatasets, childDataset];
}

// Plugin inline untuk menggambar label teks eksplisit di ujung kanan 4 garis acuan
const curveEndLabelPlugin = {
  id: 'curveEndLabelPlugin',
  afterDatasetsDraw(chart) {
    const { ctx } = chart;
    ctx.save();
    ctx.font = '600 11px system-ui, -apple-system, sans-serif';
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';

    chart.data.datasets.forEach((dataset, index) => {
      if (!dataset.isReference || !dataset.curveLabel) return;
      const meta = chart.getDatasetMeta(index);
      if (meta.hidden || !meta.data.length) return;

      const lastPoint = meta.data[meta.data.length - 1];
      const x = lastPoint.x + 6;
      const y = lastPoint.y;

      ctx.fillStyle = dataset.borderColor || '#334155';
      ctx.fillText(dataset.curveLabel, x, y);
    });

    ctx.restore();
  },
};

export default function KmsChart({ kurvaBbu = [], riwayat = [], jenisKelamin = 'L' }) {
  const datasets = useMemo(
    () => buildKmsDatasets(kurvaBbu, riwayat),
    [kurvaBbu, riwayat]
  );

  const maxAge = useMemo(() => {
    const kurvaMax = kurvaBbu.reduce(
      (max, row) => Math.max(max, Number(row.umur_bulan) || 0),
      24
    );
    const childMax = riwayat.reduce(
      (max, row) => Math.max(max, Number(row.umur_bulan) || 0),
      0
    );
    return Math.max(kurvaMax, childMax, 24);
  }, [kurvaBbu, riwayat]);

  const options = useMemo(
    () => ({
      responsive: true,
      maintainAspectRatio: false,
      animation: false,
      layout: {
        padding: {
          right: 84, // ruang untuk label teks eksplisit (+1 SD .. -3 SD (BGM))
          top: 8,
          bottom: 4,
        },
      },
      interaction: {
        mode: 'nearest',
        intersect: false,
      },
      plugins: {
        legend: {
          position: 'top',
          labels: {
            usePointStyle: true,
            boxWidth: 10,
            font: { size: 12 },
          },
        },
        tooltip: {
          callbacks: {
            title(items) {
              if (!items.length) return '';
              const raw = items[0].raw;
              return raw?.tanggal_timbang
                ? `Umur ${raw.x} bln (${raw.tanggal_timbang})`
                : `Umur ${items[0].parsed.x} bulan`;
            },
            label(ctx) {
              const suffix = ctx.raw?.naik_tidak
                ? ` · Status ${ctx.raw.naik_tidak}`
                : '';
              return `${ctx.dataset.label}: ${ctx.parsed.y} kg${suffix}`;
            },
          },
        },
      },
      scales: {
        x: {
          type: 'linear',
          min: 0,
          max: maxAge,
          title: {
            display: true,
            text: 'Umur (bulan)',
            font: { weight: '600' },
          },
          ticks: {
            stepSize: maxAge > 24 ? 6 : 2,
          },
        },
        y: {
          title: {
            display: true,
            text: 'Berat Badan (kg)',
            font: { weight: '600' },
          },
          beginAtZero: false,
        },
      },
    }),
    [maxAge]
  );

  if (!kurvaBbu.length) {
    return (
      <div className="rounded-xl border border-slate-200 bg-slate-50 p-6 text-center text-sm text-slate-600">
        Data kurva acuan BB/U ({jenisKelamin === 'P' ? 'Perempuan' : 'Laki-laki'}) belum tersedia.
      </div>
    );
  }

  return (
    <div className="w-full">
      <div className="h-[320px] w-full sm:h-[380px]">
        <Line data={{ datasets }} options={options} plugins={[curveEndLabelPlugin]} />
      </div>
      <div className="mt-3 flex flex-wrap gap-2 text-xs text-slate-600">
        <span className="rounded-md bg-teal-50 px-2 py-1 font-medium text-teal-800">+1 SD</span>
        <span className="rounded-md bg-emerald-50 px-2 py-1 font-medium text-emerald-800">Median</span>
        <span className="rounded-md bg-amber-50 px-2 py-1 font-medium text-amber-800">-2 SD</span>
        <span className="rounded-md bg-red-50 px-2 py-1 font-medium text-red-700">-3 SD (BGM)</span>
      </div>
    </div>
  );
}