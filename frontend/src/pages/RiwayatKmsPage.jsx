import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import AlertBanner from '../components/AlertBanner.jsx';
import KmsChart from '../components/KmsChart.jsx';
import { db } from '../db/dexie.js';
import { apiRequest, createLocalMeta } from '../services/api.js';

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
        const payload = await apiRequest(
          `/balita/${encodeURIComponent(id)}/riwayat`,
          { method: 'GET' }
        );

        if (active) {
          setState({
            loading: false,
            error: null,
            data: { ...payload.data, source: 'online' },
          });
        }
      } catch (err) {
        if (active) {
          const fallbackMsg =
            err?.status === 404
              ? 'Data balita tidak ditemukan.'
              : 'Tidak dapat menjangkau server atau respons tidak valid.';
          setState({
            loading: false,
            error: createLocalMeta({
              success: false,
              level: 'error',
              code: err?.code || 'BALITA_HISTORY_LOAD_FAILED',
              message: err?.meta?.message || err?.message || fallbackMsg,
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
    <div className="mx-auto max-w-4xl space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link
            to={backHref}
            className="inline-flex min-h-11 items-center rounded-[10px] border border-[#b3c8c4] bg-white px-3.5 text-[13px] font-semibold text-[#0b6b63] transition hover:bg-[#e6f4f2]"
          >
            Kembali ke daftar
          </Link>
          <h1 className="mt-2 font-display text-[22px] font-extrabold text-[#10211f]">
            Riwayat &amp; Grafik KMS BB/U
          </h1>
          <p className="text-[13px] text-[#516360]">
            Acuan pertumbuhan anak Permenkes No. 2 Tahun 2020 (bebas NIK)
          </p>
        </div>

        {state.data && (
          <span
            className={`rounded-full px-3 py-1 text-[12px] font-bold ${
              state.data.source === 'offline'
                ? 'bg-[#fef0d5] text-[#7a4d00]'
                : 'bg-[#dff3e7] text-[#176839]'
            }`}
          >
            {state.data.source === 'offline' ? 'Data perangkat' : 'Data server'}
          </span>
        )}
      </div>

      {state.loading && (
        <div className="rounded-[18px] border border-[#cddcd9] bg-white p-8 text-center text-[14px] text-[#516360]">
          Memuat riwayat penimbangan dan kurva KMS...
        </div>
      )}

      {!state.loading && state.error && (
        <AlertBanner response={state.error} />
      )}

      {!state.loading && state.data && (
        <>
          <section className="relative overflow-hidden rounded-[18px] bg-[#084f49] p-5 text-white shadow-[0_4px_16px_rgba(6,61,56,0.14)]">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -top-8 -right-6 h-24 w-24 rounded-full bg-[#f2a93b]/25"
            />
            <div className="relative z-10 flex flex-wrap items-center justify-between gap-4">
              <div>
                <h2 className="font-display text-[20px] font-extrabold text-white">
                  {state.data.balita.nama}
                </h2>
                <p className="mt-0.5 text-[13px] text-[#cce9e5]">
                  {state.data.balita.jenis_kelamin === 'P'
                    ? 'Perempuan'
                    : 'Laki-laki'}
                  {' · '}Lahir {state.data.balita.tanggal_lahir}
                </p>
              </div>
              <div className="rounded-[12px] bg-white/14 px-4 py-2 text-right ring-1 ring-white/20">
                <p className="text-[11.5px] font-medium text-[#cce9e5]">
                  Total Penimbangan
                </p>
                <p className="font-display text-[22px] font-extrabold text-[#f2a93b]">
                  {state.data.riwayat.length}
                </p>
              </div>
            </div>
          </section>

          <section className="rounded-[18px] border border-[#cddcd9] bg-white p-4 shadow-[0_2px_10px_rgba(16,33,31,0.04)] sm:p-5">
            <h3 className="mb-4 font-display text-[16px] font-bold text-[#10211f]">
              Kurva Pertumbuhan BB/U
            </h3>
            <KmsChart
              kurvaBbu={state.data.kurva_bbu}
              riwayat={state.data.riwayat}
              jenisKelamin={state.data.balita.jenis_kelamin}
            />
          </section>

          <section className="rounded-[18px] border border-[#cddcd9] bg-white p-4 shadow-[0_2px_10px_rgba(16,33,31,0.04)] sm:p-5">
            <h3 className="mb-4 font-display text-[16px] font-bold text-[#10211f]">
              Tabel Riwayat Penimbangan (Terbaru di Atas)
            </h3>

            {!state.data.riwayat.length ? (
              <p className="rounded-[12px] bg-[#f2f7f5] py-6 text-center text-[14px] text-[#516360]">
                Belum ada riwayat penimbangan untuk balita ini.
              </p>
            ) : (
              <>
                <div className="hidden overflow-x-auto md:block">
                  <table className="min-w-full divide-y divide-[#cddcd9] text-left text-sm">
                    <thead className="bg-[#e6f4f2] text-xs font-semibold tracking-wide text-[#2f423f] uppercase">
                      <tr>
                        <th className="rounded-l-[10px] px-4 py-3">Tanggal</th>
                        <th className="px-4 py-3">Umur (bln)</th>
                        <th className="px-4 py-3">Berat (kg)</th>
                        <th className="px-4 py-3">Tinggi (cm)</th>
                        <th className="px-4 py-3">Z BB/U</th>
                        <th className="rounded-r-[10px] px-4 py-3 text-center">
                          Status N/T
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#e2ecea] bg-white">
                      {state.data.riwayat.map((row) => (
                        <tr
                          key={row.penimbangan_id}
                          className="hover:bg-[#f2f7f5]"
                        >
                          <td className="whitespace-nowrap px-4 py-3 font-medium text-[#10211f]">
                            {row.tanggal_timbang}
                          </td>
                          <td className="px-4 py-3 text-[#2f423f]">
                            {row.umur_bulan}
                          </td>
                          <td className="px-4 py-3 font-semibold text-[#10211f]">
                            {Number(row.berat_kg).toFixed(2)}
                          </td>
                          <td className="px-4 py-3 text-[#2f423f]">
                            {Number(row.tinggi_cm).toFixed(1)}
                          </td>
                          <td className="px-4 py-3 text-[#2f423f]">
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

                {/* Reflow kartu untuk ponsel (< md) */}
                <div className="space-y-2.5 md:hidden">
                  {state.data.riwayat.map((row) => (
                    <article
                      key={row.penimbangan_id}
                      className="rounded-[12px] border border-[#cddcd9] bg-[#f2f7f5] p-3.5 text-[13px]"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <p className="font-bold text-[#10211f]">
                          {row.tanggal_timbang} ({row.umur_bulan} bln)
                        </p>
                        <StatusBadge status={row.naik_tidak} />
                      </div>
                      <p className="mt-1.5 text-[#2f423f]">
                        Berat:{' '}
                        <strong>{Number(row.berat_kg).toFixed(2)} kg</strong>{' '}
                        &middot; Tinggi:{' '}
                        <strong>{Number(row.tinggi_cm).toFixed(1)} cm</strong>{' '}
                        &middot; Z BB/U:{' '}
                        <strong>
                          {row.z_bbu !== null && row.z_bbu !== undefined
                            ? Number(row.z_bbu).toFixed(2)
                            : '-'}
                        </strong>
                      </p>
                    </article>
                  ))}
                </div>
              </>
            )}
          </section>
        </>
      )}
    </div>
  );
}