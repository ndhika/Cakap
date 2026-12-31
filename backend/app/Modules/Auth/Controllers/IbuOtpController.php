<?php

declare(strict_types=1);

namespace App\Modules\Auth\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\Auth\Requests\IbuOtpRequest;
use App\Modules\Auth\Requests\IbuOtpVerifyRequest;
use App\Services\MockWhatsappService;
use App\Support\ApiResponse;
use Carbon\CarbonImmutable;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\RateLimiter;

class IbuOtpController extends Controller
{
    private const MAX_REQUESTS_PER_HOUR = 3;

    private const REQUEST_WINDOW_SECONDS = 3600;

    private const OTP_TTL_MINUTES = 5;

    private const MAX_VERIFY_ATTEMPTS = 3;

    private const INVALID_OTP_MESSAGE = 'Kode OTP tidak valid atau sudah kedaluwarsa.';

    private const RATE_LIMIT_REQUEST_MESSAGE = 'Permintaan OTP melebihi batas maksimal 3 kali per jam. Silakan coba lagi nanti.';

    private const RATE_LIMIT_VERIFY_MESSAGE = 'Percobaan verifikasi OTP melebihi batas (3 kali). Silakan minta kode OTP baru.';

    public function __construct(
        private readonly MockWhatsappService $whatsapp
    ) {}

    public function requestOtp(IbuOtpRequest $request): JsonResponse
    {
        $telepon = (string) $request->validated('telepon');
        $rateKey = 'ibu_otp_request:' . sha1($telepon);

        if (RateLimiter::tooManyAttempts($rateKey, self::MAX_REQUESTS_PER_HOUR)) {
            return ApiResponse::error(
                'OTP_RATE_LIMITED',
                self::RATE_LIMIT_REQUEST_MESSAGE,
                429
            );
        }

        // Hit untuk seluruh nomor (terdaftar maupun tidak) demi anti-enumerasi.
        RateLimiter::hit($rateKey, self::REQUEST_WINDOW_SECONDS);

        $wali = DB::table('wali')
            ->where('telepon', $telepon)
            ->first(['wali_id', 'telepon']);

        if ($wali !== null) {
            $otp = str_pad((string) random_int(0, 999999), 6, '0', STR_PAD_LEFT);
            $sekarang = now();

            DB::table('wali')
                ->where('wali_id', $wali->wali_id)
                ->update([
                    'otp_hash' => Hash::make($otp),
                    'otp_kadaluarsa' => $sekarang->copy()->addMinutes(self::OTP_TTL_MINUTES)->toIso8601String(),
                    'otp_percobaan' => 0,
                    'otp_diminta_pada' => $sekarang->toIso8601String(),
                ]);

            $this->whatsapp->kirimOtp($telepon, $otp);
        }

        return ApiResponse::success(
            data: [
                'expires_in_seconds' => self::OTP_TTL_MINUTES * 60,
                'max_attempts' => self::MAX_VERIFY_ATTEMPTS,
            ],
            code: 'OTP_REQUEST_ACCEPTED',
            message: 'Jika nomor terdaftar di posyandu, kode OTP 6 digit telah dikirim dan berlaku selama 5 menit.',
            httpStatus: 200
        );
    }

    public function verifyOtp(IbuOtpVerifyRequest $request): JsonResponse
    {
        $telepon = (string) $request->validated('telepon');
        $otp = (string) $request->validated('otp');

        $wali = DB::table('wali')
            ->where('telepon', $telepon)
            ->first([
                'wali_id',
                'nama',
                'telepon',
                'hubungan',
                'otp_hash',
                'otp_kadaluarsa',
                'otp_percobaan',
                'otp_diminta_pada',
            ]);

        if ($wali === null || $wali->otp_hash === null || $wali->otp_kadaluarsa === null) {
            return ApiResponse::error(
                'OTP_INVALID_OR_EXPIRED',
                self::INVALID_OTP_MESSAGE,
                401
            );
        }

        $kadaluarsa = CarbonImmutable::parse((string) $wali->otp_kadaluarsa);
        if (now()->greaterThan($kadaluarsa)) {
            return ApiResponse::error(
                'OTP_INVALID_OR_EXPIRED',
                self::INVALID_OTP_MESSAGE,
                401
            );
        }

        if ((int) $wali->otp_percobaan >= self::MAX_VERIFY_ATTEMPTS) {
            return ApiResponse::error(
                'OTP_RATE_LIMITED',
                self::RATE_LIMIT_VERIFY_MESSAGE,
                429
            );
        }

        if (! Hash::check($otp, (string) $wali->otp_hash)) {
            $attempts = (int) $wali->otp_percobaan + 1;

            DB::table('wali')
                ->where('wali_id', $wali->wali_id)
                ->update(['otp_percobaan' => $attempts]);

            if ($attempts >= self::MAX_VERIFY_ATTEMPTS) {
                return ApiResponse::error(
                    'OTP_RATE_LIMITED',
                    self::RATE_LIMIT_VERIFY_MESSAGE,
                    429
                );
            }

            return ApiResponse::error(
                'OTP_INVALID_OR_EXPIRED',
                self::INVALID_OTP_MESSAGE,
                401
            );
        }

        // Invalidate OTP setelah berhasil dipakai agar tidak dapat di-replay.
        DB::table('wali')
            ->where('wali_id', $wali->wali_id)
            ->update([
                'otp_hash' => null,
                'otp_kadaluarsa' => null,
                'otp_percobaan' => 0,
            ]);

        $balitaRows = DB::table('balita as b')
            ->join('posyandu as pos', 'pos.posyandu_id', '=', 'b.posyandu_id')
            ->where('b.wali_id', $wali->wali_id)
            ->orderBy('b.nama')
            ->get([
                'b.balita_id',
                'b.nama',
                'b.tanggal_lahir',
                'b.jenis_kelamin',
                'b.posyandu_id',
                'b.punya_kms',
                'pos.nama as posyandu_nama',
                'pos.desa as posyandu_desa',
            ]);

        $balitaIds = $balitaRows->pluck('balita_id')->all();
        $genders = $balitaRows
            ->map(static fn (object $row): string => strtoupper((string) $row->jenis_kelamin))
            ->unique()
            ->values()
            ->all();

        $riwayatByBalita = collect();
        if ($balitaIds !== []) {
            $riwayatByBalita = DB::table('penimbangan as p')
                ->leftJoin('status_gizi as sg', 'sg.penimbangan_id', '=', 'p.penimbangan_id')
                ->whereIn('p.balita_id', $balitaIds)
                ->orderByDesc('p.tanggal_timbang')
                ->orderByDesc('p.dibuat_pada')
                ->get([
                    'p.balita_id',
                    'p.penimbangan_id',
                    'p.tanggal_timbang',
                    'p.umur_bulan',
                    'p.berat_kg',
                    'p.tinggi_cm',
                    'p.posisi_ukur',
                    'sg.z_bbu',
                    'sg.kategori_bbu',
                    'sg.kategori_tbu',
                    'sg.kategori_bbtb',
                    'sg.naik_tidak',
                    'sg.dua_t',
                    'sg.bgm',
                    'sg.perlu_rujukan',
                ])
                ->groupBy('balita_id');
        }

        $kurvaByGender = [];
        if ($genders !== []) {
            $standarRows = DB::table('standar_antropometri')
                ->where('indeks', 'BB_U')
                ->whereIn('jenis_kelamin', $genders)
                ->orderBy('nilai_acuan')
                ->get([
                    'jenis_kelamin',
                    'nilai_acuan',
                    'sd_plus1',
                    'median',
                    'sd_min2',
                    'sd_min3',
                ]);

            foreach ($standarRows as $row) {
                $jk = strtoupper((string) $row->jenis_kelamin);
                $kurvaByGender[$jk][] = [
                    'umur_bulan' => (float) $row->nilai_acuan,
                    'sd_plus1' => $row->sd_plus1 !== null ? (float) $row->sd_plus1 : null,
                    'median' => $row->median !== null ? (float) $row->median : null,
                    'sd_min2' => $row->sd_min2 !== null ? (float) $row->sd_min2 : null,
                    'sd_min3' => $row->sd_min3 !== null ? (float) $row->sd_min3 : null,
                ];
            }
        }

        $anak = $balitaRows->map(function (object $b) use ($riwayatByBalita, $kurvaByGender): array {
            $jk = strtoupper((string) $b->jenis_kelamin);
            $riwayat = ($riwayatByBalita->get($b->balita_id) ?? collect())
                ->map(static function (object $row): array {
                    $statusNt = strtoupper(trim((string) ($row->naik_tidak ?? '')));
                    if (! in_array($statusNt, ['N', 'T', 'BELUM'], true)) {
                        $statusNt = 'BELUM';
                    }

                    return [
                        'penimbangan_id' => $row->penimbangan_id,
                        'tanggal_timbang' => (string) $row->tanggal_timbang,
                        'umur_bulan' => (int) $row->umur_bulan,
                        'berat_kg' => (float) $row->berat_kg,
                        'tinggi_cm' => (float) $row->tinggi_cm,
                        'posisi_ukur' => $row->posisi_ukur,
                        'z_bbu' => $row->z_bbu !== null ? (float) $row->z_bbu : null,
                        'kategori_bbu' => $row->kategori_bbu,
                        'kategori_tbu' => $row->kategori_tbu,
                        'kategori_bbtb' => $row->kategori_bbtb,
                        'naik_tidak' => $statusNt,
                        'dua_t' => (bool) ($row->dua_t ?? false),
                        'bgm' => (bool) ($row->bgm ?? false),
                        'perlu_rujukan' => (bool) ($row->perlu_rujukan ?? false),
                    ];
                })
                ->values()
                ->all();

            return [
                'balita_id' => $b->balita_id,
                'nama' => $b->nama,
                'tanggal_lahir' => (string) $b->tanggal_lahir,
                'jenis_kelamin' => $jk,
                'punya_kms' => (bool) $b->punya_kms,
                'posyandu' => [
                    'posyandu_id' => (int) $b->posyandu_id,
                    'nama' => $b->posyandu_nama,
                    'desa' => $b->posyandu_desa,
                ],
                'ringkasan_awam' => $this->buildRingkasanAwam($riwayat),
                'riwayat' => $riwayat,
                'kurva_bbu' => $kurvaByGender[$jk] ?? [],
            ];
        })->values()->all();

        return ApiResponse::success(
            data: [
                'wali' => [
                    'wali_id' => $wali->wali_id,
                    'nama' => $wali->nama,
                    'hubungan' => $wali->hubungan,
                    'telepon_masked' => $this->maskTelepon((string) $wali->telepon),
                ],
                'disclaimer' => [
                    'code' => 'NON_DIAGNOSIS_NOTICE',
                    'title' => 'Informasi Pemantauan Pertumbuhan (Bukan Diagnosis Medis)',
                    'message' => 'Grafik KMS dan ringkasan ini merupakan hasil pemantauan pertumbuhan Posyandu berdasarkan Permenkes No. 2 Tahun 2020, bukan diagnosis medis. Jika ada tanda risiko atau pertanyaan kesehatan anak, silakan berkonsultasi dengan Bidan Desa atau Puskesmas terdekat.',
                ],
                'anak' => $anak,
            ],
            code: 'OTP_VERIFIED_SUCCESS',
            message: 'Verifikasi berhasil. Menampilkan ringkasan pertumbuhan dan kurva KMS anak Anda.',
            httpStatus: 200
        );
    }

    /**
     * @param  array<int, array<string, mixed>>  $riwayat
     * @return array<string, mixed>
     */
    private function buildRingkasanAwam(array $riwayat): array
    {
        if ($riwayat === []) {
            return [
                'tingkat' => 'belum_ada_data',
                'status_label' => 'Belum ada catatan penimbangan',
                'penjelasan' => 'Belum ada hasil penimbangan anak yang tercatat di Posyandu.',
                'saran' => 'Yuk datang ke jadwal Posyandu terdekat untuk mulai memantau tumbuh kembang anak.',
                'penimbangan_terakhir' => null,
            ];
        }

        $terakhir = $riwayat[0];
        $penimbanganTerakhir = [
            'tanggal_timbang' => $terakhir['tanggal_timbang'],
            'umur_bulan' => $terakhir['umur_bulan'],
            'berat_kg' => $terakhir['berat_kg'],
            'tinggi_cm' => $terakhir['tinggi_cm'],
            'naik_tidak' => $terakhir['naik_tidak'],
        ];

        if ($terakhir['perlu_rujukan'] || $terakhir['bgm'] || $terakhir['dua_t']) {
            return [
                'tingkat' => 'perhatian',
                'status_label' => 'Perlu pendampingan bidan',
                'penjelasan' => 'Catatan pertumbuhan terakhir menunjukkan berat badan anak perlu diperiksa lebih lanjut bersama tenaga kesehatan.',
                'saran' => 'Silakan temui Bidan Desa atau Puskesmas terdekat sesuai jadwal agar anak mendapat pemeriksaan dan saran asupan gizi yang tepat.',
                'penimbangan_terakhir' => $penimbanganTerakhir,
            ];
        }

        if ($terakhir['naik_tidak'] === 'T') {
            return [
                'tingkat' => 'pantau',
                'status_label' => 'Perlu dipantau bulan depan',
                'penjelasan' => 'Pada penimbangan terakhir, kenaikan berat badan anak belum mencapai target bulanan.',
                'saran' => 'Tetap lanjutkan pemberian makanan bergizi seimbang dan timbang kembali anak di Posyandu bulan depan.',
                'penimbangan_terakhir' => $penimbanganTerakhir,
            ];
        }

        if ($terakhir['naik_tidak'] === 'N') {
            return [
                'tingkat' => 'baik',
                'status_label' => 'Tumbuh baik',
                'penjelasan' => 'Berat badan anak naik sesuai harapan pada penimbangan terakhir. Pertahankan ya, Bu!',
                'saran' => 'Teruskan pola makan bergizi, ASI/MP-ASI sesuai usia, dan rutin hadir di Posyandu setiap bulan.',
                'penimbangan_terakhir' => $penimbanganTerakhir,
            ];
        }

        return [
            'tingkat' => 'baik',
            'status_label' => 'Tercatat di Posyandu',
            'penjelasan' => 'Data penimbangan anak sudah tersimpan. Perlu satu kali penimbangan berikutnya untuk melihat kenaikan berat badan bulanan.',
            'saran' => 'Jangan lupa hadir kembali di jadwal Posyandu bulan depan untuk memantau perkembangan anak.',
            'penimbangan_terakhir' => $penimbanganTerakhir,
        ];
    }

    private function maskTelepon(string $telepon): string
    {
        $len = strlen($telepon);
        if ($len <= 6) {
            return str_repeat('*', $len);
        }

        return substr($telepon, 0, 4) . '****' . substr($telepon, -2);
    }
}
