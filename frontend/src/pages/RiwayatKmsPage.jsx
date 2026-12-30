import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import AlertBanner from '../components/AlertBanner.jsx';
import KmsChart from '../components/KmsChart.jsx';
import { db } from '../db/dexie.js';
import { createLocalMeta } from '../services/api.js';

function StatusBadge({ status }) {
  const normalized = String(status || 'BELUM').toUpperCase();

  if (normalized === 'N') {
    return (
      <span className="inline-flex min-w-[56px] items-center justify-center rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-bold text-emerald-800">
        N
      </span>
    );
  }

  if (normalized === 'T') {
    return (
      <span className="inline-flex min-w-[56px] items-center justify-center rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-bold text-amber-800">
        T
      </span>
    );
  }

  return (
    <span className="inline-flex min-w-[56px] items-center justify-center rounded-full bg-slate-200 px-2.5 py-0.5 text-xs font-bold text-slate-800">
      BELUM
    </span>
  );
}

async function loadFromDexie(balitaId) {
  const balita = await db.balita.get(balitaId);
  if (!balita) return null;

  const rawPenimbangan = await db.penimbangan
    .where('balita_id')
    .equals(balitaId)
    .toArray();

  const penimbanganIds = rawPenimbangan.map((p) => p.penimbangan_id);
  const statusRows = penimbanganIds.length
    ? await db.status_gizi.where('penimbangan_id').anyOf(penimbanganIds).toArray()
    : [];
  const statusMap = new Map(statusRows.map((s) => [s.penimbangan_id, s]));

  const riwayat = rawPenimbangan
    .map((p) => {
      const sg = statusMap.get(p.penimbangan_id) || {};
      const nt = String(sg.naik_tidak || 'BELUM').toUpperCase();
      return {
        penimbangan_id: p.penimbangan_id,
        tanggal_timbang: String(p.tanggal_timbang || ''),
        umur_bulan: Number(p.umur_bulan ?? 0),
        berat_kg: Number(p.berat_kg ?? 0),
        tinggi_cm: Number(p.tinggi_cm ?? 0),
        posisi_ukur: p.posisi_ukur || '-',
        z_bbu: sg.z_bbu ?? null,
        kategori_bbu: sg.kategori_bbu || '-',
        naik_tidak: ['N', 'T', 'BELUM'].includes(nt) ? nt : 'BELUM',
        perlu_rujukan: Boolean(sg.perlu_rujukan),
      };
    })
    .sort((a, b) => b.tanggal_timbang.localeCompare(a.tanggal_timbang));

  const jk = String(balita.jenis_kelamin || 'L').toUpperCase();
  const standarRows = await db.standar_antropometri
    .filter(
      (row) =>
        String(row.indeks || '').toUpperCase() === 'BB_U' &&
        String(row.jenis_kelamin || '').toUpperCase() === jk
    )
    .toArray();

  const kurvaBbu = standarRows
    .map((row) => ({
      umur_bulan: Number(row.nilai_acuan),
      sd_plus1: row.sd_plus1 !== null ? Number(row.sd_plus1) : null,
      median: row.median !== null ? Number(row.median) : null,
      sd_min2: row.sd_min2 !== null ? Number(row.sd_min2) : null,
      sd_min3: row.sd_min3 !== null ? Number(row.sd_min3) : null,
    }))
    .sort((a, b) => a.umur_bulan - b.umur_bulan);

  return {
    balita: {
      balita_id: balita.balita_id,
      nama: balita.nama,
      tanggal_lahir: balita.tanggal_lahir,
      jenis_kelamin: jk,
      posyandu_id: balita.posyandu_id,
      punya_kms: Boolean(balita.punya_kms),
    },
    riwayat,
    kurva_bbu: kurvaBbu,
    source: 'offline',
  };
}

export default function RiwayatKmsPage({ role = 'kader' }) {
  const { id } = useParams();
  const [state, setState] = useState({
    loading: true,
    error: null,
    data: null,
  });

  useEffect(() => {
    let active = true;

    async function fetchData() {
      setState({ loading: true, error: null, data: null });

      // Mode Kader: utamakan pembacaan luring langsung dari Dexie
      if (role === 'kader' || !navigator.onLine) {
        try {
          const local = await loadFromDexie(id);
          if (local && active) {
            setState({ loading: false, error: null, data: local });
            return;
          }
        } catch {
          // Lanjut fallback ke API bila daring
        }
      }

      if (!navigator.onLine) {
        if (active) {
          setState({
            loading: false,
            error: createLocalMeta({
              success: false,
              level: 'error',
              code: 'RESOURCE_NOT_FOUND',
              message: 'Data balita tidak ditemukan di penyimpanan luring.',
            }),
            data: null,
          });
        }
        return;
      }

      try {
        const token = localStorage.getItem('cakap_token');
        const res = await fetch(`/api/balita/${id}/riwayat`, {
          headers: {
            Accept: 'application/json',
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
          },
        });
        const payload = await res.json().catch(() => null);

        if (!res.ok || !payload?.meta?.success) {
          const fallbackMsg =
            res.status === 404
              ? 'Data balita tidak ditemukan.'
              : 'Tidak dapat menjangkau server atau respons tidak valid.';
          throw new Error(payload?.meta?.message || fallbackMsg);
        }

        if (active) {
          setState({
            loading: false,
            error: null,
            data: { ...payload.data, source: 'online' },
          });
        }
      } catch (err) {
        if (active) {
          setState({
            loading: false,
            error: createLocalMeta({
              success: false,
              level: 'error',
              code: 'BALITA_HISTORY_LOAD_FAILED',
              message: err.message || 'Terjadi kesalahan saat memuat riwayat.',
            }),
            data: null,
          });
        }
      }
    }

    fetchData();
    return () => {
      active = false;
    };
  }, [id, role]);

  const backHref = role === 'bidan' ? '/bidan/riwayat' : '/kader/timbang';

  return (
    <div className="mx-auto max-w-4xl space-y-6 px-4 py-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link
            to={backHref}
            className="text-sm font-semibold text-[#0b6b63] hover:underline"
          >
            &larr; Kembali
          </Link>
          <h1 className="mt-1 font-display text-2xl font-extrabold text-[#12211f]">
            Riwayat &amp; Grafik KMS BB/U
          </h1>
          <p className="text-sm text-[#5f6f6c]">
            Standar Antropometri Anak Permenkes No. 2 Tahun 2020 (bebas NIK)
          </p>
        </div>

        {state.data && (
          <span
            className={`rounded-full px-3 py-1 text-xs font-semibold ${
              state.data.source === 'offline'
                ? 'bg-amber-100 text-amber-800'
                : 'bg-emerald-100 text-emerald-800'
            }`}
          >
            {state.data.source === 'offline' ? 'Mode Luring (IndexedDB)' : 'Tersinkron Server'}
          </span>
        )}
      </div>

      {state.loading && (
        <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-600">
          Memuat riwayat penimbangan dan kurva KMS...
        </div>
      )}

      {!state.loading && state.error && (
        <AlertBanner response={state.error} />
      )}

      {!state.loading && state.data && (
        <>
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <h2 className="text-lg font-bold text-[#12211f]">
                  {state.data.balita.nama}
                </h2>
                <p className="text-sm text-[#5f6f6c]">
                  {state.data.balita.jenis_kelamin === 'P' ? 'Perempuan' : 'Laki-laki'}
                  {' · '}Lahir {state.data.balita.tanggal_lahir}
                </p>
              </div>
              <div className="text-right">
                <p className="text-xs font-medium text-[#5f6f6c]">Total Penimbangan</p>
                <p className="text-xl font-extrabold text-[#0b6b63]">
                  {state.data.riwayat.length}
                </p>
              </div>
            </div>
          </section>

          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <h3 className="mb-4 text-base font-bold text-[#12211f]">
              Kurva Pertumbuhan BB/U
            </h3>
            <KmsChart
              kurvaBbu={state.data.kurva_bbu}
              riwayat={state.data.riwayat}
              jenisKelamin={state.data.balita.jenis_kelamin}
            />
          </section>

          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <h3 className="mb-4 text-base font-bold text-[#12211f]">
              Tabel Riwayat Penimbangan (Terbaru di Atas)
            </h3>

            {!state.data.riwayat.length ? (
              <p className="py-6 text-center text-sm text-slate-500">
                Belum ada riwayat penimbangan untuk balita ini.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
                  <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-600">
                    <tr>
                      <th className="px-4 py-3">Tanggal</th>
                      <th className="px-4 py-3">Umur (bln)</th>
                      <th className="px-4 py-3">Berat (kg)</th>
                      <th className="px-4 py-3">Tinggi (cm)</th>
                      <th className="px-4 py-3">Z BB/U</th>
                      <th className="px-4 py-3 text-center">Status N/T</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 bg-white">
                    {state.data.riwayat.map((row) => (
                      <tr key={row.penimbangan_id} className="hover:bg-slate-50">
                        <td className="whitespace-nowrap px-4 py-3 font-medium text-[#12211f]">
                          {row.tanggal_timbang}
                        </td>
                        <td className="px-4 py-3 text-slate-700">{row.umur_bulan}</td>
                        <td className="px-4 py-3 font-semibold text-[#12211f]">
                          {Number(row.berat_kg).toFixed(2)}
                        </td>
                        <td className="px-4 py-3 text-slate-700">
                          {Number(row.tinggi_cm).toFixed(1)}
                        </td>
                        <td className="px-4 py-3 text-slate-700">
                          {row.z_bbu !== null && row.z_bbu !== undefined
                            ? Number(row.z_bbu).toFixed(2)
                            : '-'}
                        </td>
                        <td className="px-4 py-3 text-center">
                          <StatusBadge status={row.naik_tidak} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}