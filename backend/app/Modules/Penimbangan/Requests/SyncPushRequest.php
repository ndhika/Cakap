<?php

namespace App\Modules\Penimbangan\Requests;

use App\Support\ApiResponse;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Http\Exceptions\HttpResponseException;

class SyncPushRequest extends FormRequest
{
    public const MAX_BATCH_ITEMS = 200;

    /**
     * @var array<int, string>
     */
    private const COLLECTIONS = ['wali', 'balita', 'persetujuan', 'penimbangan', 'rujukan'];

    public function authorize(): bool
    {
        $user = $this->user();

        if (! $user || ! $user->aktif || $user->peran !== 'kader' || $user->posyandu_id === null) {
            return false;
        }

        $balitaItems = $this->input('balita');
        if (is_array($balitaItems)) {
            $posyanduId = (int) $user->posyandu_id;
            foreach ($balitaItems as $item) {
                if (
                    is_array($item)
                    && array_key_exists('posyandu_id', $item)
                    && $item['posyandu_id'] !== null
                    && (int) $item['posyandu_id'] !== $posyanduId
                ) {
                    return false;
                }
            }
        }

        return true;
    }

    protected function prepareForValidation(): void
    {
        $total = 0;
        foreach (self::COLLECTIONS as $collection) {
            $items = $this->input($collection);
            if (is_array($items)) {
                $total += count($items);
            }
        }

        if ($total > self::MAX_BATCH_ITEMS) {
            throw new HttpResponseException(
                ApiResponse::error(
                    'SYNC_BATCH_TOO_LARGE',
                    'Jumlah item sinkronisasi melebihi batas maksimum 200 item per permintaan.',
                    422,
                    ['batch' => ["Total item ({$total}) melebihi batas maksimum 200 item."]]
                )
            );
        }
    }

    /**
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        return [
            'wali' => ['sometimes', 'array'],
            'wali.*.wali_id' => ['required', 'uuid'],
            'wali.*.nama' => ['required', 'string', 'max:255'],
            'wali.*.telepon' => ['nullable', 'string', 'max:30'],
            'wali.*.nik' => ['nullable', 'string', 'max:32'],
            'wali.*.hubungan' => ['nullable', 'string', 'max:50'],

            'balita' => ['sometimes', 'array'],
            'balita.*.balita_id' => ['required', 'uuid'],
            'balita.*.nama' => ['required', 'string', 'max:255'],
            'balita.*.tanggal_lahir' => ['required', 'date_format:Y-m-d'],
            'balita.*.jenis_kelamin' => ['required', 'in:L,P'],
            'balita.*.posyandu_id' => ['required', 'integer'],
            'balita.*.wali_id' => ['required', 'uuid'],
            'balita.*.punya_kms' => ['sometimes', 'boolean'],
            'balita.*.dibuat_pada' => ['sometimes', 'nullable', 'string', 'max:40'],

            'persetujuan' => ['sometimes', 'array'],
            'persetujuan.*.persetujuan_id' => ['required', 'uuid'],
            'persetujuan.*.balita_id' => ['required', 'uuid'],
            'persetujuan.*.wali_id' => ['required', 'uuid'],
            'persetujuan.*.versi_teks' => ['required', 'string', 'max:40'],
            'persetujuan.*.disetujui_pada' => ['required', 'string', 'max:40'],
            'persetujuan.*.dicatat_oleh' => ['sometimes', 'nullable', 'integer'],

            'penimbangan' => ['sometimes', 'array'],
            'penimbangan.*.penimbangan_id' => ['required', 'uuid'],
            'penimbangan.*.balita_id' => ['required', 'uuid'],
            'penimbangan.*.tanggal_timbang' => ['required', 'date_format:Y-m-d'],
            'penimbangan.*.berat_kg' => ['required', 'numeric', 'gt:0', 'max:999.99'],
            'penimbangan.*.tinggi_cm' => ['required', 'numeric', 'gt:0', 'max:999.99'],
            'penimbangan.*.posisi_ukur' => ['required', 'string', 'in:terlentang,berdiri'],
            'penimbangan.*.umur_bulan' => ['sometimes', 'nullable', 'integer', 'min:0', 'max:120'],
            'penimbangan.*.dicatat_oleh' => ['sometimes', 'nullable', 'integer'],
            'penimbangan.*.dibuat_pada' => ['sometimes', 'nullable', 'string', 'max:40'],

            'rujukan' => ['sometimes', 'array'],
            'rujukan.*.rujukan_id' => ['required', 'uuid'],
            'rujukan.*.kode_tiket' => ['required', 'string', 'max:30'],
            'rujukan.*.balita_id' => ['required', 'uuid'],
            'rujukan.*.penimbangan_id' => ['required', 'uuid'],
            'rujukan.*.alasan' => ['required', 'string', 'max:255'],
            'rujukan.*.status' => ['sometimes', 'string', 'in:diterbitkan,diterima,ditindaklanjuti,selesai'],
            'rujukan.*.status_kirim' => ['sometimes', 'nullable', 'string', 'in:belum,terkirim,gagal,qr_luring'],
            'rujukan.*.dikirim_pada' => ['sometimes', 'nullable', 'string', 'max:40'],
            'rujukan.*.diterbitkan_pada' => ['sometimes', 'nullable', 'string', 'max:40'],
            'rujukan.*.diterbitkan_oleh' => ['sometimes', 'nullable', 'integer'],
        ];
    }
}
